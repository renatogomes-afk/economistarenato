// Leitura do pedido de inserção (PI) das agências, sem IA: rótulos conhecidos, padrões de número,
// datas e valores, e regras que cada agência ensina quando alguém corrige a ficha.
// As PIs não seguem um padrão: cada agência usa outros nomes e outra ordem. Por isso a leitura
// devolve também "de onde tirou" cada campo e todos os pares rótulo/valor que achou, para revisão.
// Funciona no navegador (window.LeitorPI) e no Node (testes em backend/test/pi-leitor.test.js).
(function (raiz) {
  const sem = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const chave = s => sem(s).replace(/[^a-z0-9#]+/g, ' ').trim();
  const compacto = s => sem(s).replace(/[^a-z0-9]+/g, '');
  const PARADAS = new Set(['de', 'do', 'da', 'dos', 'das', 'e', 'em', 'a', 'o', 'para', 'the', 'ltda', 'me', 'eireli', 'sa', 's']);
  const palavras = s => chave(s).split(' ').filter(w => w.length > 1 && !PARADAS.has(w));

  // ---- valores e datas ----
  const DINHEIRO = /(?:r\$\s*)?(\d{1,3}(?:\.\d{3})+,\d{2}|\d+,\d{2})(?!\d)/i;
  const valorBR = s => { const m = String(s).match(DINHEIRO); return m ? +m[1].replace(/\./g, '').replace(',', '.') : null; };
  const DATA = /(\d{1,2})[/.](\d{1,2})(?:[/.](\d{4}|\d{2}))?(?![\d/])/g;
  const ano4 = a => (a ? (String(a).length === 2 ? '20' + a : String(a)) : '');
  const isoDe = (d, m, a) => `${a}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  const valida = (d, m) => +d >= 1 && +d <= 31 && +m >= 1 && +m <= 12;

  // Períodos de veiculação num trecho: "10/11 a 13/11/2026", "de 10/11/2026 até 13/11/2026", "20/11/2026", "16, 17 e 18/11/2026"
  function periodosDe(trecho, anoPadrao) {
    const t = sem(trecho), out = [];
    const toks = []; let m; DATA.lastIndex = 0;
    while ((m = DATA.exec(t))) if (valida(m[1], m[2])) toks.push({ d: +m[1], m: +m[2], a: ano4(m[3]), i: m.index, f: m.index + m[0].length });
    // "16, 17 e 18/11/2026": dias soltos antes de uma data completa
    const soltos = [...t.matchAll(/((?:\b\d{1,2}\s*(?:,|e)\s*)+)(\d{1,2})\/(\d{1,2})\/(\d{2,4})/g)];
    soltos.forEach(s => { const mes = +s[3], a = ano4(s[4]); s[1].split(/,|e/).map(x => x.trim()).filter(Boolean).forEach(d => { if (valida(d, mes)) toks.push({ d: +d, m: mes, a, i: s.index, f: s.index, solto: true }); }); });
    toks.sort((x, y) => x.i - y.i || (x.solto ? -1 : 1));
    // Ano que faltou: o da próxima data com ano; senão o ano padrão
    toks.forEach((k, j) => { if (!k.a) { const prox = toks.slice(j + 1).find(x => x.a); k.a = prox ? prox.a : anoPadrao; } });
    const usados = new Set();
    for (let j = 0; j < toks.length; j++) {
      if (usados.has(j)) continue;
      const k = toks[j], n = toks[j + 1];
      const entre = n && !k.solto ? t.slice(k.f, n.i) : '';
      if (n && !n.solto && /^\s*(?:a|ate|ao|-|–|à|e\s+ate)\s*(?:o\s+dia\s*|dia\s*)?$/.test(entre)) {
        out.push({ inicio: isoDe(k.d, k.m, k.a), fim: isoDe(n.d, n.m, n.a) }); usados.add(j + 1);
      } else out.push({ inicio: isoDe(k.d, k.m, k.a), fim: isoDe(k.d, k.m, k.a) });
    }
    // Junta dias seguidos e tira repetidos
    const lista = out.filter((p, i) => out.findIndex(q => q.inicio === p.inicio && q.fim === p.fim) === i).sort((x, y) => x.inicio.localeCompare(y.inicio));
    const junto = [];
    lista.forEach(p => { const u = junto[junto.length - 1];
      if (u) { const dia = new Date(u.fim + 'T12:00:00Z'); dia.setUTCDate(dia.getUTCDate() + 1);
        if (dia.toISOString().slice(0, 10) >= p.inicio) { if (p.fim > u.fim) u.fim = p.fim; return; } }
      junto.push({ ...p }); });
    return junto;
  }

  // ---- rótulos conhecidos (comparados sem acento, em minúsculas) ----
  // A ordem importa: o primeiro que casar decide o campo do rótulo.
  const ROTULOS = [
    ['ignorar', /^(data( de)? emissao|emissao|emitido|data do pedido|vencimento|pagamento|forma de pagamento|prazo|telefone|fone|e-?mail|endereco|cep|cidade|municipio|uf|inscricao|ie|im|contato|atendimento|responsavel|veiculo|praca|formato|posicao|pagina|secao|caderno|cor|tamanho|cm|col|qtde?|quantidade|unitario|valor unitario|observacao|obs)\b/],
    ['liquido', /liquido|a faturar|valor ao veiculo|valor a receber|valor a pagar ao veiculo/],
    ['desconto', /desconto|comissao|honorario|bv\b/],
    ['bruto', /bruto|valor tabela|valor negociado|valor total|total geral|^total$|^valor$|valor da (insercao|veiculacao|midia)|investimento/],
    ['periodo', /periodo|veiculacao|datas?( de)? (veiculacao|insercao|publicacao)|^datas?$|^dias?$|vigencia|inicio|^de$/],
    ['proposta', /proposta/],
    ['projeto', /projeto/],
    ['negocio', /negocio/],
    ['campanha', /campanha|produto|titulo|^peca|tema|^acao$/],
    ['agencia', /agencia/],
    ['orgao', /cliente|anunciante|orgao|contratante|tomador|entidade|secretaria|^razao social/],
    ['cnpj', /cnpj/],
    ['numero', /^(n[o°º.]*\s*(d[ao]\s*)?)?(pi|p i|pedido de insercao|pedido|autorizacao de (veiculacao|insercao|publicacao)|autorizacao|av|ordem de (veiculacao|insercao)|ov)\b/],
    ['outros', /empenho|^ne\b|contrato|processo|requisicao|solicitacao|ordem de (compra|servico)|^oc\b|^os\b|^af\b|autorizacao de fornecimento|licitacao|pregao|ata\b|^sei\b|protocolo|referencia|^ref\b/]
  ];
  const campoDoRotulo = r => { const k = chave(r).replace(/\s*n[o°º]?$/, '').replace(/^n[o°º]\s+/, 'n '); const x = ROTULOS.find(([, re]) => re.test(k)); return x ? x[0] : null; };
  const bonito = r => { const t = String(r).replace(/\s+/g, ' ').replace(/[\s:.-]+$/, '').trim(); return t.length > 1 && t === t.toUpperCase() ? t.charAt(0) + t.slice(1).toLowerCase() : t; };

  // ---- pares "rótulo: valor" do texto (linhas, células e tabelas de cabeçalho + linha) ----
  function pares(texto) {
    const out = [], linhas = String(texto || '').split(/\r?\n/).map(l => l.replace(/ /g, ' ').trim()).filter(Boolean);
    const celulas = l => l.split(/\t|\s{3,}|\s\|\s|\|/).map(c => c.trim()).filter(Boolean);
    const RE = /^([A-Za-zÀ-ÿ][A-Za-zÀ-ÿ0-9º°ª#./()%\s-]{0,40}?)\s*(?::|=|\s-\s|–)\s*(.+)$/;
    // Vários pares na mesma célula ("Proposta: 2156 Nº Controle Interno: 9911"): corta antes do próximo rótulo, só depois do valor do atual
    const dividir = c => { const partes = []; let ini = 0;
      for (;;) { const dp = c.indexOf(':', ini); if (dp < 0) break;
        const re = /\s+(?=[A-ZÀ-Ú][A-Za-zÀ-ÿº°ª.()%\s]{0,30}:\s)/g; re.lastIndex = dp + 2; const m = re.exec(c); if (!m) break;
        partes.push(c.slice(ini, m.index)); ini = m.index + m[0].length; }
      partes.push(c.slice(ini)); return partes; };
    // Rótulo = as últimas 1 a 3 palavras antes do ":"; fica a mais longa que a plataforma conhece
    const reverso = c => { const res = []; const re = /([^:]*?):/g; let m;
      while ((m = re.exec(c))) { const ws = m[1].trim().split(/\s+/).filter(Boolean); if (!ws.length) continue;
        let n = 1; for (let k = Math.min(3, ws.length - 1); k >= 1; k--) if (campoDoRotulo(ws.slice(-k).join(' '))) { n = k; break; }
        const rot = ws.slice(-n).join(' '), val = ws.slice(0, -n).join(' ').replace(/[\s-]+$/, '');
        if (val && /[A-Za-z0-9À-ÿ]/.test(val)) res.push({ rotulo: bonito(rot), valor: val.slice(0, 160), linha: `${rot}: ${val}`.slice(0, 200) }); }
      return res; };
    linhas.forEach((l, i) => {
      const cs = celulas(l);
      // Cabeçalho de tabela (só palavras) seguido de uma linha com o mesmo número de células
      const prox = linhas[i + 1] ? celulas(linhas[i + 1]) : [];
      if (cs.length >= 2 && cs.every(c => !/\d/.test(c) && c.length <= 30 && !/:/.test(c)) && prox.length === cs.length && prox.some(c => /\d/.test(c)))
        cs.forEach((c, j) => out.push({ rotulo: bonito(c), valor: prox[j], linha: `${c}: ${prox[j]}` }));
      cs.forEach(c => {
        // Valor ANTES do rótulo (célula termina em ":"): "REDE Produto: Rua Tal, 281 - Endereço:"
        if (/:\s*$/.test(c)) { reverso(c).forEach(x => out.push(x)); return; }
        // Vários pares na mesma célula: "Proposta: 2156 Projeto: #2176"
        dividir(c).forEach(p => { const m = p.match(RE);
          if (m && m[2].trim() && !/^\/\//.test(m[2])) out.push({ rotulo: bonito(m[1]), valor: m[2].trim().replace(/\s+/g, ' ').slice(0, 160), linha: p.trim().slice(0, 200) }); });
      });
    });
    return out;
  }

  // Número de referência (precisa ter dígito): 58820, #2176, 2026NE000123, 1234/2026, AV-12
  const TOKEN = /#?[A-Za-z0-9][A-Za-z0-9./-]*\d[A-Za-z0-9./-]*/;
  const refDe = v => { const m = String(v || '').replace(/^\s*(n[º°o.]+\s*|n\s+|numero\s+|nr\.?\s*)/i, '').match(TOKEN); return m ? m[0].replace(/[./-]+$/, '') : null; };
  // Texto livre (campanha): até o fim da frase, sem número de controle grudado
  const textoDe = v => String(v || '').split(/\s{2,}|\s\/\/\s|\s\|\s/)[0].replace(/[\s.;,-]+$/, '').trim().slice(0, 120);

  // Padrões fora de "rótulo: valor" (títulos, assunto do e-mail, frases)
  const LIVRES = [
    // "Pedido de Inserção Nº ABCD1234/2026 - 001": prefixo de letras e sufixo " - 002" fazem parte do número
    ['numero', /(?:pedido\s+de\s+inser[cç][aã]o|\bp\.?\s?i\.?)\s*(?:n[º°o.]*|numero|nr\.?)?\s*[:#-]?\s*([A-Za-z]{0,6}\d[\w./]*(?:\s?-\s?\d{1,4}(?![\d/.,]))?)/i],
    ['numero', /autoriza[cç][aã]o\s+de\s+(?:veicula[cç][aã]o|inser[cç][aã]o|publica[cç][aã]o)\s*(?:\(?av\)?)?\s*(?:n[º°o.]*|numero)?\s*[:#-]?\s*([A-Z]{0,3}[\d][\d./-]*)/i],
    ['numero', /\b(?:AV|OV)\s*(?:n[º°o.]*)?\s*[:#-]?\s*(\d[\d./-]{1,})/],
    ['proposta', /\bproposta\s*(?:comercial)?\s*(?:n[º°o.]*|numero)?\s*[:-]?\s*(#?[A-Za-z]{0,4}\d[\w./-]*)/i],
    ['projeto', /\bprojeto\s*(?:n[º°o.]*|numero)?\s*[:-]?\s*(#?\d[\w./-]*)/i],
    ['negocio', /\bneg[oó]cio\s*(?:n[º°o.]*|numero)?\s*[:-]?\s*(#?\d[\w./-]*)/i],
    ['outros:Empenho', /\b(?:nota\s+de\s+)?empenho\s*(?:n[º°o.]*|numero)?\s*[:#-]?\s*(\d[\w./-]*|\d{4}NE\d+)/i],
    ['outros:Empenho', /\b(\d{4}NE\d{3,})\b/],
    ['outros:Contrato', /\bcontrato\s*(?:n[º°o.]*|numero)?\s*[:#-]?\s*(\d[\d./-]*)/i],
    ['outros:Processo', /\bprocesso\s*(?:administrativo|sei)?\s*(?:n[º°o.]*|numero)?\s*[:#-]?\s*(\d[\d./-]{4,})/i],
    ['outros:Ordem de serviço', /\bordem\s+de\s+servi[cç]o\s*(?:n[º°o.]*)?\s*[:#-]?\s*(\d[\d./-]*)/i],
    ['outros:Requisição', /\brequisi[cç][aã]o\s*(?:n[º°o.]*)?\s*[:#-]?\s*(\d[\d./-]*)/i]
  ];

  const ehPi = t => /pedido\s+de\s+inser[cç][aã]o|autoriza[cç][aã]o\s+de\s+(veicula|inser|publica)|ordem\s+de\s+(veicula|inser)|\bp\.?\s?i\.?\s*(n[º°o.]*|numero|:|#)?\s*\d{2,}/i.test(String(t || ''));

  // ---- quem é quem: agência e cliente (órgão) ----
  const LIVRES_EMAIL = /@(gmail|hotmail|outlook|live|yahoo|uol|bol|terra|icloud|ig)\./i;
  const emailDe = s => { const m = String(s || '').match(/[\w.+-]+@[\w.-]+\.\w+/); return m ? m[0].toLowerCase() : ''; };
  const dominio = e => (e.split('@')[1] || '');
  const cnpjs = t => [...String(t || '').matchAll(/\b(\d{2})\.?(\d{3})\.?(\d{3})\/?(\d{4})-?(\d{2})\b/g)].map(m => m.slice(1).join(''));
  const digitos = s => String(s || '').replace(/\D/g, '');
  // Nome casa com o texto: todas as palavras do nome aparecem; ou a sigla do cadastro aparece inteira
  function nomeCasa(nome, alvo) {
    const a = ' ' + chave(alvo) + ' ', ws = palavras(nome); if (!ws.length) return false;
    if (a.includes(' ' + chave(nome) + ' ')) return true;
    if (ws.length === 1) return ws[0].length >= 3 && new RegExp(`\\b${ws[0]}\\b`).test(a);
    return ws.every(w => a.includes(' ' + w + ' ') || a.includes(' ' + w));
  }
  function acharAgencia(agencias, de, texto, rotulo) {
    const em = emailDe(de), dom = em && !LIVRES_EMAIL.test(em) ? dominio(em) : '', cs = cnpjs(texto);
    // E-mails escritos na própria PI (ex.: "encaminhar os prints para midia@agencia..."): o domínio aponta a agência
    const domsTexto = [...new Set((String(texto).match(/[\w.+-]+@[\w.-]+\.\w+/g) || []).map(x => dominio(x.toLowerCase())).filter(d => d && !LIVRES_EMAIL.test('@' + d)))];
    let melhor = null;
    (agencias || []).forEach(a => {
      const emails = [a.padrao, a.email].concat((a.atendentes || []).map(x => x.email)).filter(Boolean).map(x => String(x).toLowerCase());
      let p = 0, por = '';
      if (em && emails.includes(em)) { p = 10; por = `remetente ${em}`; }
      else if (dom && emails.some(x => dominio(x) === dom)) { p = 8; por = `domínio do remetente (${dom})`; }
      if (a.cnpj && cs.includes(digitos(a.cnpj)) && p < 9) { p = 9; por = 'CNPJ da agência no documento'; }
      if (rotulo && nomeCasa(a.nome, rotulo) && p < 7) { p = 7; por = `"Agência: ${rotulo}"`; }
      const dt = emails.map(dominio).find(d => domsTexto.includes(d)); if (dt && p < 6) { p = 6; por = `e-mail @${dt} escrito na PI`; }
      if (!p && nomeCasa(a.nome, texto)) { p = 5; por = `nome "${a.nome}" no documento`; }
      if (p && (!melhor || p > melhor.p)) melhor = { nome: a.nome, p, por };
    });
    return melhor;
  }
  function acharOrgao(orgaos, texto, rotulo, apelidos) {
    const cs = cnpjs(texto); let melhor = null;
    if (rotulo && apelidos) { const ap = apelidos[chave(rotulo)]; if (ap && (orgaos || []).some(o => o.nome === ap)) return { nome: ap, p: 10, por: `"${rotulo}" (aprendido)` }; }
    (orgaos || []).forEach(o => {
      let p = 0, por = '';
      if (o.cnpj && cs.includes(digitos(o.cnpj))) { p = 10; por = 'CNPJ do cliente no documento'; }
      else if (rotulo && (nomeCasa(o.nome, rotulo) || (o.razao_social && nomeCasa(o.razao_social, rotulo)))) { p = 8; por = `"Cliente: ${rotulo}"`; }
      else if (nomeCasa(o.nome, texto) || (o.razao_social && nomeCasa(o.razao_social, texto))) { p = 5; por = `nome "${o.nome}" no documento`; }
      if (p && (!melhor || p > melhor.p || (p === melhor.p && o.nome.length > melhor.nome.length))) melhor = { nome: o.nome, p, por };
    });
    return melhor;
  }

  // ---- leitura ----
  // e: { de, assunto, texto, corpo }   ctx: { agencias, orgaos, aprendido (por agência), hoje }
  // A empresa dona da plataforma (o veículo) é sempre a EMISSORA da NF: nunca é tomador nem agência
  function ehPropria(x, emp) {
    if (!x || !emp) return false;
    const nomes = [emp.nome, emp.razao_social, emp.fantasia].filter(Boolean).map(compacto).filter(n => n.length >= 4);
    const cx = [x.nome, x.razao_social].filter(Boolean).map(compacto);
    if (emp.cnpj && x.cnpj && digitos(emp.cnpj) === digitos(x.cnpj)) return true;
    if (cx.some(c => nomes.some(n => c === n || c.includes(n) || n.includes(c) && c.length >= 5))) return true;
    const dom = String(emp.email || emp.site || '').toLowerCase().replace(/^.*@|^https?:\/\/(www\.)?/g, '').split('/')[0];
    return !!(dom && [x.email, x.padrao].filter(Boolean).some(m => String(m).toLowerCase().endsWith('@' + dom)));
  }
  function ler(e, ctx) {
    ctx = { ...(ctx || {}) };
    if (ctx.empresa) { ctx.orgaos = (ctx.orgaos || []).filter(o => !ehPropria(o, ctx.empresa)); ctx.agencias = (ctx.agencias || []).filter(a => !ehPropria(a, ctx.empresa)); }
    const texto = [e.assunto || '', e.corpo || '', e.texto || ''].filter(Boolean).join('\n');
    const anoPadrao = String(ctx.hoje || new Date().toISOString()).slice(0, 4);
    const r = { ehPi: ehPi(texto), numero: null, agencia: null, orgao: null, proposta: null, projeto: null, negocio: null, campanha: null,
      outros: [], periodos: [], valor_bruto: null, valor_liquido: null, desconto: null, valor: null, valor_base: null, fontes: {}, pares: [], aprendidas: 0 };
    const ps = pares(texto); r.pares = ps;
    const pre = (campo, valor, fonte) => { if (valor && !r[campo]) { r[campo] = valor; r.fontes[campo] = fonte; return true; } return false; };
    const outro = (rotulo, valor, fonte) => { if (!valor) return; const v = compacto(valor);
      if (['numero', 'proposta', 'projeto', 'negocio'].some(k => r[k] && compacto(r[k]) === v) || r.outros.some(o => compacto(o.valor) === v)) return;
      r.outros.push({ rotulo: bonito(rotulo), valor }); r.fontes['outros:' + valor] = fonte; };

    // Agência primeiro: as regras aprendidas dependem dela
    const rotAg = (ps.find(p => campoDoRotulo(p.rotulo) === 'agencia') || {}).valor;
    const ag = acharAgencia(ctx.agencias, e.de, texto, rotAg);
    if (ag) { r.agencia = ag.nome; r.fontes.agencia = ag.por; }
    const apr = (ag && ctx.aprendido && ctx.aprendido[ag.nome]) || {};
    const rotulosApr = apr.rotulos || {};

    let periodoTrechos = [], rotOrgao = null;
    const moedas = [];
    ps.forEach(p => {
      const k = chave(p.rotulo);
      const ap = rotulosApr[k];
      const campo = ap ? ap.split(':')[0] : campoDoRotulo(p.rotulo);
      if (ap) r.aprendidas++;
      const fonte = (ap ? 'regra aprendida: ' : '') + p.linha;
      if (campo === 'ignorar' || !campo) return;
      if (campo === 'numero') pre('numero', refDe(p.valor), fonte);
      else if (campo === 'proposta' || campo === 'projeto' || campo === 'negocio') pre(campo, refDe(p.valor), fonte);
      else if (campo === 'campanha') { const t = textoDe(p.valor);
        // Endereço, CEP ou outro rótulo não é campanha (ex.: endereço do veículo no campo ao lado)
        if (!/^(rua|r\.|av\.?|avenida|alameda|travessa|rodovia|estrada|pra[cç]a)\b|\d{5}-\d{3}|:\s*$/i.test(t)) pre('campanha', t, fonte); }
      else if (campo === 'orgao') { if (!rotOrgao) rotOrgao = textoDe(p.valor); }
      else if (campo === 'periodo') periodoTrechos.push(p.valor);
      else if (campo === 'bruto' || campo === 'liquido' || campo === 'desconto') { const v = valorBR(p.valor); if (v != null) moedas.push({ campo, v, fonte, k }); }
      else if (campo === 'outros') outro(ap && ap.includes(':') ? ap.split(':').slice(1).join(':') : p.rotulo, refDe(p.valor), fonte);
    });
    // Padrões livres (títulos, assunto, frases corridas)
    LIVRES.forEach(([campo, re]) => { const m = texto.match(re); if (!m) return;
      const v = campo === 'numero' ? m[1].trim().replace(/\s*-\s*/g, ' - ') : campo.startsWith('outros') ? refDe(m[1]) : m[1]; if (!v) return;
      if (campo.startsWith('outros:')) outro(campo.slice(7), v, m[0].trim()); else pre(campo, v.replace(/[./-]+$/, ''), m[0].trim()); });
    // Valores sem dois-pontos: "Total Bruto 1.500,00", "Comissão 20% R$ 300,00"
    [...texto.matchAll(/((?:valor|total|desconto|comiss[aã]o|investimento|l[ií]quido|bruto)[^\n\d:]{0,30}?(?:\d{1,2}\s*%[^\n\d]{0,10})?)\s*[:=]?\s*(?:R\$\s*)?(\d{1,3}(?:\.\d{3})+,\d{2}|\d+,\d{2})(?!\d)/gi)].forEach(m => {
      const campo = campoDoRotulo(m[1].replace(/\d{1,2}\s*%.*/, '').trim()); if (!['bruto', 'liquido', 'desconto'].includes(campo) || moedas.some(x => x.campo === campo)) return;
      moedas.push({ campo, v: valorBR(m[2]), fonte: m[0].trim() }); });
    // Tabela de valores com os rótulos numa linha e os números na de baixo, na mesma ordem
    // ("Total Negociado  T.INS  Desconto Padrão de Agência  Total Faturado" / "12.500,00  5  2.500,00  10.000,00")
    const CABEC = [['bruto', /total negociado|valor negociado|valor bruto|total bruto/g], ['qtd', /\bt\.?\s?ins\b|n[o°º]? de insercoes/g],
      ['desconto', /desconto padrao(?: de agencia)?|comissao(?: da agencia)?|valor do desconto/g], ['liquido', /total faturado|valor faturado|valor liquido|total liquido|a faturar/g]];
    const lins = texto.split(/\r?\n/);
    lins.forEach((l, i) => { const ls = sem(l), achados = [];
      CABEC.forEach(([c, re]) => { re.lastIndex = 0; let m; while ((m = re.exec(ls))) achados.push({ c, i: m.index, t: m[0] }); });
      achados.sort((a, b) => a.i - b.i); if (achados.filter(a => a.c !== 'qtd').length < 2 || !lins[i + 1]) return;
      const nums = lins[i + 1].match(/\d{1,3}(?:\.\d{3})+,\d{2}|\d+,\d{2}|\b\d+\b/g) || []; if (nums.length !== achados.length) return;
      achados.forEach((a, j) => { if (a.c === 'qtd' || !/,\d{2}$/.test(nums[j])) return; const old = moedas.findIndex(x => x.campo === a.c); if (old >= 0) moedas.splice(old, 1);
        moedas.push({ campo: a.c, v: valorBR(nums[j]), fonte: `${l.trim().slice(0, 80)} → ${nums[j]}` }); }); });
    // "Faturar pelo valor Total Faturado": a própria PI diz qual valor vai na NF
    const fat = sem(texto).match(/faturar\s+pelo\s+(?:valor\s+)?["“'(]?\s*(total faturado|valor faturado|liquido|total liquido|valor liquido|bruto|total bruto|total negociado|valor negociado)/);
    const baseDoc = fat ? (/bruto|negociado/.test(fat[1]) ? 'bruto' : 'liquido') : null;
    // O número da PI não é "outro número"
    if (r.numero) r.outros = r.outros.filter(o => compacto(o.valor) !== compacto(r.numero));

    // Cliente (órgão)
    const og = acharOrgao(ctx.orgaos, texto, rotOrgao, apr.orgaos);
    if (og) { r.orgao = og.nome; r.fontes.orgao = og.por; }
    r.orgao_lido = rotOrgao;

    // Períodos: trechos rotulados; senão, frases com "veiculação/período" no texto corrido
    if (!periodoTrechos.length) { const m = sem(texto).match(/(?:periodo|veicula\w*|inser\w*|publica\w*|vigencia)[^\n]{0,160}/g); if (m) periodoTrechos = m; }
    const pers = periodoTrechos.flatMap(t => periodosDe(t, anoPadrao));
    r.periodos = pers.filter((p, i) => pers.findIndex(q => q.inicio === p.inicio && q.fim === p.fim) === i).sort((x, y) => x.inicio.localeCompare(y.inicio));
    if (r.periodos.length) r.fontes.periodos = periodoTrechos.join(' · ').slice(0, 200);

    // Valores: bruto, desconto (comissão da agência) e líquido; sem rótulo, o maior valor do texto
    const pega = c => moedas.filter(x => x.campo === c).sort((a, b) => b.v - a.v)[0];
    const b = pega('bruto'), l = pega('liquido'), d = pega('desconto');
    if (b) { r.valor_bruto = b.v; r.fontes.valor_bruto = b.fonte; }
    if (l) { r.valor_liquido = l.v; r.fontes.valor_liquido = l.fonte; }
    if (d) { r.desconto = d.v; r.fontes.desconto = d.fonte; }
    if (!b && !l) {
      const tods = [...texto.matchAll(/(?:r\$\s*)(\d{1,3}(?:\.\d{3})+,\d{2}|\d+,\d{2})/gi)].map(m => ({ v: valorBR(m[1]), f: texto.slice(Math.max(0, m.index - 40), m.index + m[0].length).replace(/\s+/g, ' ').trim() }));
      const maior = tods.sort((x, y) => y.v - x.v)[0]; if (maior) { r.valor_bruto = maior.v; r.fontes.valor_bruto = '…' + maior.f; }
    }
    if (r.valor_bruto && r.desconto && !r.valor_liquido && r.desconto < r.valor_bruto) r.valor_liquido = Math.round((r.valor_bruto - r.desconto) * 100) / 100;
    // Valor que vai na NF: o que a agência ensinou (bruto ou líquido); sem regra, o bruto
    r.valor_base = baseDoc && r['valor_' + baseDoc] ? baseDoc : apr.valorNf === 'liquido' && r.valor_liquido ? 'liquido' : r.valor_bruto ? 'bruto' : r.valor_liquido ? 'liquido' : null;
    if (baseDoc && r.valor_base === baseDoc) r.fontes['valor_' + baseDoc] = (r.fontes['valor_' + baseDoc] || '') + ` · a PI pede: faturar pelo ${fat[1]}`;
    r.valor = r.valor_base === 'liquido' ? r.valor_liquido : r.valor_bruto;
    if (r.valor_bruto && r.valor_liquido && r.desconto && Math.abs(r.valor_bruto - r.desconto - r.valor_liquido) > 0.05) r.avisoValor = 'Bruto menos desconto não dá o líquido: confira os valores.';

    // O que não achou, para a revisão destacar
    r.faltando = [['numero', 'número da PI'], ['agencia', 'agência'], ['orgao', 'cliente (órgão)'], ['periodos', 'período de veiculação'], ['valor', 'valor']]
      .filter(([k]) => Array.isArray(r[k]) ? !r[k].length : !r[k]).map(([, n]) => n);
    return r;
  }

  // ---- aprender com a ficha conferida ----
  // Compara o que a pessoa confirmou com os pares lidos: rótulo novo que trouxe o valor certo vira regra da agência.
  function aprender(leitura, confirmado, anterior) {
    const a = JSON.parse(JSON.stringify(anterior || {})); a.rotulos = a.rotulos || {}; a.orgaos = a.orgaos || {};
    const alvo = [['numero', confirmado.numero], ['proposta', confirmado.proposta], ['projeto', confirmado.projeto], ['negocio', confirmado.negocio]]
      .concat((confirmado.outros || []).filter(o => o && o.valor).map(o => ['outros:' + (o.rotulo || 'Nº'), o.valor]));
    let novas = 0;
    (leitura.pares || []).forEach(p => {
      const k = chave(p.rotulo), v = compacto(refDe(p.valor) || ''); if (!k || !v) return;
      const achou = alvo.find(([, x]) => x && compacto(x) === v); if (!achou) return;
      const padrao = campoDoRotulo(p.rotulo);
      if (padrao === achou[0].split(':')[0] && !achou[0].includes(':')) return;   // o padrão já acerta
      if (a.rotulos[k] !== achou[0]) { a.rotulos[k] = achou[0]; novas++; }
    });
    // Campanha: rótulo que trouxe o texto confirmado
    if (confirmado.campanha) (leitura.pares || []).forEach(p => { const k = chave(p.rotulo);
      if (compacto(textoDe(p.valor)) === compacto(confirmado.campanha) && campoDoRotulo(p.rotulo) !== 'campanha' && a.rotulos[k] !== 'campanha') { a.rotulos[k] = 'campanha'; novas++; } });
    // Cliente escrito de outro jeito ("TCE/MS") → órgão do cadastro
    if (leitura.orgao_lido && confirmado.orgao && confirmado.orgao !== leitura.orgao) { a.orgaos[chave(leitura.orgao_lido)] = confirmado.orgao; novas++; }
    // Valor da NF: bruto ou líquido, conforme o que foi confirmado
    if (confirmado.valor) {
      const base = leitura.valor_liquido && Math.abs(confirmado.valor - leitura.valor_liquido) < 0.01 ? 'liquido' : leitura.valor_bruto && Math.abs(confirmado.valor - leitura.valor_bruto) < 0.01 ? 'bruto' : null;
      if (base && a.valorNf !== base) { a.valorNf = base; novas++; }
    }
    a.vezes = (a.vezes || 0) + 1;
    return { aprendido: a, novas };
  }

  // ---- grade de veiculação (calendário com um "1" embaixo de cada dia veiculado) ----
  // itens: [{ str, x, y }] de uma página do pdf.js. A linha de dias da semana (D S T Q Q S S) dá as colunas;
  // o mês/ano vem do texto ("DEZEMBRO / 2026"); confere o dia da semana de cada coluna antes de aceitar.
  const MES = ['janeiro', 'fevereiro', 'marco', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  function gradeVeiculacao(itens, texto) {
    const m = sem(texto).match(new RegExp(`(${MES.join('|')})\\s*(?:\\/|de)?\\s*(\\d{4})`)); if (!m) return null;
    const mes = MES.indexOf(m[1]), ano = +m[2];
    const linhas = {}; (itens || []).forEach(it => { const s = String(it.str || '').trim(); if (!s) return; const k = Math.round(it.y); (linhas[k] = linhas[k] || []).push({ s, x: it.x, y: it.y }); });
    const ys = Object.keys(linhas).map(Number).sort((a, b) => b - a);
    const yLetras = ys.find(y => { const l = linhas[y].filter(i => /^[DSTQ]$/.test(i.s)); return l.length >= 7 && l.length >= linhas[y].length * 0.8; }); if (yLetras == null) return null;
    const cols = linhas[yLetras].filter(i => /^[DSTQ]$/.test(i.s)).sort((a, b) => a.x - b.x);
    const LET = 'DSTQQSS', data = d => new Date(Date.UTC(ano, mes, d));
    const passo = cols.length > 1 ? (cols[cols.length - 1].x - cols[0].x) / (cols.length - 1) : 12;
    // O dia da semana se repete a cada 7: o número do dia escrito acima da 1ª coluna desempata (senão, começa no dia 1)
    const cand = []; for (let d0 = -6; d0 <= 8; d0++) if (cols.every((c, i) => LET[data(d0 + i).getUTCDay()] === c.s)) cand.push(d0);
    if (!cand.length) return null;
    let n1 = null; ys.filter(y => y > yLetras && y < yLetras + 3 * passo).forEach(y => linhas[y].forEach(i => { if (n1 == null && Math.abs(i.x - cols[0].x) <= passo * 0.5) { const k = i.s.match(/^\d{1,2}/); if (k) n1 = +k[0]; } }));
    const ini = cand.find(d0 => n1 != null && data(d0).getUTCDate() === n1) ?? (cand.includes(1) ? 1 : cand[0]);
    const dias = new Set();
    ys.filter(y => y < yLetras && y > yLetras - 3 * passo).forEach(y => linhas[y].filter(i => /^[1-9]$/.test(i.s)).forEach(i => {
      const j = cols.findIndex(c => Math.abs(c.x - i.x) <= passo * 0.35); if (j >= 0) dias.add(data(ini + j).toISOString().slice(0, 10)); }));
    if (!dias.size) return null;
    const l = [...dias].sort(), per = [];
    l.forEach(d => { const u = per[per.length - 1], prox = u && new Date(Date.parse(u.fim) + 864e5).toISOString().slice(0, 10);
      if (u && prox === d) u.fim = d; else per.push({ inicio: d, fim: d }); });
    return per;
  }
  // Linha de texto que a leitura entende como período ("Período de veiculação (grade): 03/12/2026 a 07/12/2026")
  const linhaGrade = per => per && per.length ? 'Período de veiculação (grade da PI): ' + per.map(p => p.inicio === p.fim ? br(p.inicio) : `${br(p.inicio)} a ${br(p.fim)}`).join(' e ') : '';
  const br = d => d.split('-').reverse().join('/');

  const api = { ehPropria, gradeVeiculacao, linhaGrade, ler, aprender, pares, periodosDe, ehPi, campoDoRotulo, valorBR, refDe };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else raiz.LeitorPI = api;
})(typeof window !== 'undefined' ? window : globalThis);
