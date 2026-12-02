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
    linhas.forEach((l, i) => {
      const cs = celulas(l);
      // Cabeçalho de tabela (só palavras) seguido de uma linha com o mesmo número de células
      const prox = linhas[i + 1] ? celulas(linhas[i + 1]) : [];
      if (cs.length >= 2 && cs.every(c => !/\d/.test(c) && c.length <= 30 && !/:/.test(c)) && prox.length === cs.length && prox.some(c => /\d/.test(c)))
        cs.forEach((c, j) => out.push({ rotulo: bonito(c), valor: prox[j], linha: `${c}: ${prox[j]}` }));
      cs.forEach(c => {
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
    ['numero', /(?:pedido\s+de\s+inser[cç][aã]o|\bp\.?\s?i\.?)\s*(?:n[º°o.]*|numero|nr\.?)?\s*[:#-]?\s*(\d[\d./-]{1,})/i],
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
    let melhor = null;
    (agencias || []).forEach(a => {
      const emails = [a.padrao, a.email].concat((a.atendentes || []).map(x => x.email)).filter(Boolean).map(x => String(x).toLowerCase());
      let p = 0, por = '';
      if (em && emails.includes(em)) { p = 10; por = `remetente ${em}`; }
      else if (dom && emails.some(x => dominio(x) === dom)) { p = 8; por = `domínio do remetente (${dom})`; }
      if (a.cnpj && cs.includes(digitos(a.cnpj)) && p < 9) { p = 9; por = 'CNPJ da agência no documento'; }
      if (rotulo && nomeCasa(a.nome, rotulo) && p < 7) { p = 7; por = `"Agência: ${rotulo}"`; }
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
  function ler(e, ctx) {
    ctx = ctx || {};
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
      else if (campo === 'campanha') pre('campanha', textoDe(p.valor), fonte);
      else if (campo === 'orgao') { if (!rotOrgao) rotOrgao = textoDe(p.valor); }
      else if (campo === 'periodo') periodoTrechos.push(p.valor);
      else if (campo === 'bruto' || campo === 'liquido' || campo === 'desconto') { const v = valorBR(p.valor); if (v != null) moedas.push({ campo, v, fonte, k }); }
      else if (campo === 'outros') outro(ap && ap.includes(':') ? ap.split(':').slice(1).join(':') : p.rotulo, refDe(p.valor), fonte);
    });
    // Padrões livres (títulos, assunto, frases corridas)
    LIVRES.forEach(([campo, re]) => { const m = texto.match(re); if (!m) return;
      const v = campo === 'numero' || campo.startsWith('outros') ? refDe(m[1]) : m[1]; if (!v) return;
      if (campo.startsWith('outros:')) outro(campo.slice(7), v, m[0].trim()); else pre(campo, v.replace(/[./-]+$/, ''), m[0].trim()); });
    // Valores sem dois-pontos: "Total Bruto 1.500,00", "Comissão 20% R$ 300,00"
    [...texto.matchAll(/((?:valor|total|desconto|comiss[aã]o|investimento|l[ií]quido|bruto)[^\n\d:]{0,30}?(?:\d{1,2}\s*%[^\n\d]{0,10})?)\s*[:=]?\s*(?:R\$\s*)?(\d{1,3}(?:\.\d{3})+,\d{2}|\d+,\d{2})(?!\d)/gi)].forEach(m => {
      const campo = campoDoRotulo(m[1].replace(/\d{1,2}\s*%.*/, '').trim()); if (!['bruto', 'liquido', 'desconto'].includes(campo) || moedas.some(x => x.campo === campo)) return;
      moedas.push({ campo, v: valorBR(m[2]), fonte: m[0].trim() }); });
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
    r.valor_base = apr.valorNf === 'liquido' && r.valor_liquido ? 'liquido' : r.valor_bruto ? 'bruto' : r.valor_liquido ? 'liquido' : null;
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

  const api = { ler, aprender, pares, periodosDe, ehPi, campoDoRotulo, valorBR, refDe };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else raiz.LeitorPI = api;
})(typeof window !== 'undefined' ? window : globalThis);
