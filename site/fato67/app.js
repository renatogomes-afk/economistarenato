(function () {
  // Dois modos: demonstração (sem login, dados fictícios de data.js) e real (logado, dados do Supabase via nuvem.js)
  let D = window.DEMO;
  const N = window.Nuvem;
  const real = () => !!D.real;
  const brl = v => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  const dt = s => { const [, m, d] = s.split('-'); return `${d}/${m}`; };
  const today = new Date(); today.setHours(0,0,0,0);
  const iso = x => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
  const addDays = n => { const x = new Date(today); x.setDate(x.getDate() + n); return iso(x); };
  const diasAte = s => Math.round((new Date(s + 'T00:00:00') - today) / 864e5);
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const pjF = () => D.saldos.filter(s => s.tipo === 'PJ').reduce((a, s) => a + s.saldo, 0);
  const pfF = () => D.saldos.filter(s => s.tipo === 'PF').reduce((a, s) => a + s.saldo, 0);
  const primeiro = () => { const u = D.usuario, m = (u && u.user_metadata) || {}; const n = u && (m.full_name || m.name || u.email); return n ? String(n).split(/[\s@]/)[0] : 'Roger'; };
  const saudacao = () => { const h = new Date().getHours(); return h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite'; };
  let importadas = [];
  const pagarTodas = () => D.pagar.concat(importadas);
  const abertas = () => pagarTodas().filter(p => p.status !== 'pago');
  const avisar = (txt, cls = 'good') => { const t = document.getElementById('toast'); t.className = 'toast ' + cls; t.textContent = txt; t.hidden = false; clearTimeout(avisar.t); avisar.t = setTimeout(() => { t.hidden = true; }, 4500); };

  // ---- certidões e regra órgão → documentos ----
  const cert = nome => D.certidoes.find(c => c.nome === nome);
  function sitData(validade) {
    if (!validade) return { cls: 'enviado', txt: 'ok' };
    const n = diasAte(validade);
    if (n < 0) return { cls: 'classificar', txt: `vencida há ${-n} d` };
    if (n <= 15) return { cls: 'pendente', txt: `vence em ${n} d` };
    return { cls: 'enviado', txt: `válida até ${dt(validade)}` };
  }
  const vencidasInternas = c => (c.internas || []).filter(i => i.validade && diasAte(i.validade) < 0);
  function situacao(nome) {
    const c = cert(nome);
    if (!c) return { cls: 'classificar', txt: 'falta' };
    if (c.validade && diasAte(c.validade) < 0) return { cls: 'classificar', txt: `vencida há ${-diasAte(c.validade)} d` };
    const venc = vencidasInternas(c);
    if (venc.length) return { cls: 'classificar', txt: `${venc.length} internas vencidas` };
    if (c.semArquivo) return { cls: 'pendente', txt: 'sem arquivo' };
    if (!c.validade) return { cls: 'enviado', txt: 'ok' };
    const n = diasAte(c.validade);
    if (n <= 15) return { cls: 'pendente', txt: `vence em ${n} d` };
    return { cls: 'enviado', txt: `válida até ${dt(c.validade)}` };
  }
  const orgaoDe = nome => D.orgaos.find(x => x.nome === nome);
  // Certidões a renovar no mês: vencidas, sem data ou vencendo nos próximos 30 dias (registros e documentos próprios ficam de fora)
  const ehProprio = n => (D.modelos || []).some(m => m.nome === n) || MODELOS_BASE.some(m => m.nome === n);
  const certidoesRenovaveis = () => D.certidoes.filter(c => !c.internas && !ehRegistro(c.nome) && !ehProprio(c.nome) && !/simples/i.test(c.nome));
  // Quem gera o documento: a própria empresa (declarações, tabela de preços) ou um terceiro (órgão, Receita, TST, Caixa...)
  const EMISSORES = [[/federal e trabalhista/i, 'Receita Federal e TST'], [/trabalhista|tst/i, 'TST'], [/fgts|crf/i, 'Caixa'], [/simples/i, 'Receita Federal (Simples)'],
    [/federal|receita|pgfn/i, 'Receita Federal e PGFN'], [/estadual|sefaz/i, 'SEFAZ (Estado)'], [/municipal|alvar|prefeitura/i, 'Prefeitura'],
    [/fal[eê]ncia|concordata/i, 'Tribunal de Justiça'], [/balan[cç]o/i, 'Contabilidade'], [/contrato social|junta/i, 'Junta Comercial']];
  const quemProprio = () => { const r = empDados().responsavel; return r ? String(r).trim().split(/\s+/)[0] : 'a empresa'; };
  function emissor(nome) {
    const t = (D.tiposDoc || []).find(x => x.tipo === nome) || {};
    const proprio = t.emissor ? t.emissor === 'proprio' : ehProprio(nome) || /declara|tabela|timbrado|carta de/i.test(nome);
    if (proprio) return { proprio: true, txt: `Gerado por ${quemProprio()}`, quem: quemProprio() };
    if (ehRegistro(nome)) { const os = D.orgaos.filter(o => o.registro === nome).map(o => o.nome); return { proprio: false, txt: 'Terceiro', quem: os.length ? os.join(', ') : 'órgão que emite o registro' }; }
    const e = EMISSORES.find(([re]) => re.test(nome)); return { proprio: false, txt: 'Terceiro', quem: e ? e[1] : 'emitido fora da empresa' };
  }
  const paraRenovar = () => certidoesRenovaveis().filter(c => !c.validade || c.semArquivo || diasAte(c.validade) <= 30);
  // Cliente (órgão) mapeado: só a lista que ele exige. Não mapeado (ou "enviar tudo"): todas as certidões, mais o registro desse órgão.
  // Certificado de registro cadastral (CERCA, CRC): um documento só, emitido pelo órgão, que lista certidões internas
  const ehRegistro = n => D.orgaos.some(x => x.registro === n) || /cerca|crc|registro cadastral/i.test(n) || !!(cert(n) && cert(n).internas);
  const registrosDe = o => o ? [...new Set((o.registro ? [o.registro] : []).concat(o.extras.filter(ehRegistro)))] : [];
  const exigidos = (orgao, tudo) => {
    const o = orgaoDe(orgao);
    if (!o || tudo || !o.mapeado) return D.certidoes.filter(c => !ehRegistro(c.nome)).map(c => c.nome).concat(registrosDe(o));
    return o.extras.concat(o.registro && !o.extras.includes(o.registro) ? [o.registro] : []);
  };
  // Mês-competência (AAAA-MM) de um documento, NF ou print
  const mesDe = x => String(x.competencia || x.criado || iso(today)).slice(0, 7);
  const nomeMes = m => { const [a, mm] = m.split('-'); return ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'][+mm - 1] + '/' + a; };
  let mesArq = null;
  // ---- caixa de entrada: leitura do PDF (pdf.js sob demanda) e análise sem IA ----
  const R = window.Reconhece;
  const carregarPdfjs = () => window.pdfjsLib ? Promise.resolve() : new Promise((feito, erro) => {
    const sc = document.createElement('script'); sc.src = 'vendor/pdf.min.js';
    sc.onload = () => { window.pdfjsLib.GlobalWorkerOptions.workerSrc = 'vendor/pdf.worker.min.js'; feito(); };
    sc.onerror = () => erro(new Error('não foi possível carregar o leitor de PDF')); document.head.appendChild(sc); });
  async function lerTexto(blob, nome) {
    if (!/pdf/i.test(blob.type || '') && !/\.pdf$/i.test(nome || blob.name || '')) return '';
    try { await carregarPdfjs(); return await R.textoPdf(await blob.arrayBuffer()); } catch (e) { return ''; }
  }
  const analiseDe = e => { const a = R.analisar({ de: e.de, assunto: e.assunto, nome: e.nome, texto: e.texto || '' }, D.regras || [], D.certidoes.map(c => c.nome)), l = e.lido || {};
    return { ...a, tipo: a.tipo || l.tipo, validade: a.validade || l.validade, valor: a.valor || l.valor, vencimento: a.vencimento || l.vencimento, descricao: a.descricao || l.descricao, categoria: a.categoria || l.categoria }; };
  const DESTINOS = { documento: 'Arquivo', pagar: 'Conta a pagar', ambos: 'Arquivo e conta a pagar', pi: 'PI', ignorar: 'Descartar' };
  // Agência + cliente → destinatário (atendente, senão e-mail padrão) e passos do processo
  const agenciaDe = n => D.agencias.find(a => a.nome === n);
  function destino(agencia, orgao) {
    const a = agenciaDe(agencia); if (!a) return { email: '', txt: 'agência sem cadastro' };
    const at = a.atendentes.find(x => x.cliente === orgao);
    return at ? { email: at.email, txt: `${at.nome}, atendente de ${orgao}` }
      : { email: a.padrao, txt: a.padrao ? 'e-mail padrão da agência (sem atendente para este cliente)' : 'agência ainda sem e-mail cadastrado' };
  }
  // Todos os e-mails possíveis para o processo: atendente, e-mail padrão da agência e e-mail do próprio órgão
  function destinatarios(pi) {
    const a = agenciaDe(pi.cliente), o = orgaoDe(pi.orgao), l = [];
    if (a) a.atendentes.filter(x => x.cliente === pi.orgao).forEach(x => l.push({ email: x.email, txt: `${x.nome || 'atendente'} (${a.nome}, atende ${pi.orgao})` }));
    if (a && a.padrao) l.push({ email: a.padrao, txt: `e-mail padrão da ${a.nome}` });
    if (o && o.email) l.push({ email: o.email, txt: `e-mail de ${o.nome}` });
    return l.filter((x, i) => l.findIndex(y => y.email === x.email) === i);
  }
  const manualDe = (agencia, orgao) => D.manuais.find(m => m.agencia === agencia && m.cliente === orgao);
  const passos = (agencia, orgao) => (manualDe(agencia, orgao) || { passos: D.passosPadrao }).passos;

  // Anexos da PI: começa pela regra do órgão; o Roger marca e desmarca
  const docsPi = pi => (pi.sel = pi.sel || exigidos(pi.orgao).concat(pi.avulsos || []));
  // Dados da empresa (NF, timbrado, e-mail); na demonstração, dados fictícios
  const NFx = window.NF;
  const empDados = () => (real() ? D.empresa : D.empresaDemo) || {};
  // Texto do e-mail: o do cliente (órgão), senão o da agência, senão o padrão da empresa
  function modeloEmail(pi) {
    const o = orgaoDe(pi.orgao) || {}, a = agenciaDe(pi.cliente) || {}, e = empDados();
    return { assunto: o.assunto_email || a.assunto_email || e.assunto_email || NFx.ASSUNTO, corpo: o.texto_email || a.texto_email || e.texto_email || NFx.CORPO,
      origem: o.texto_email ? `texto próprio de ${pi.orgao}` : a.texto_email ? `texto próprio da agência ${pi.cliente}` : e.texto_email ? 'texto padrão da empresa' : 'texto padrão' };
  }
  // Campo sem valor some do texto (e o que ficou pendurado em volta dele)
  const limpaCampos = t => t.replace(/\{[^{}\n]{1,40}\}/g, '').replace(/\(\s*\)/g, '').replace(/[ \t]+([,.:;])/g, '$1').replace(/:\s*\./g, '.').replace(/[ \t]{2,}/g, ' ');
  const assunto = pi => limpaCampos(NFx.preencher(modeloEmail(pi).assunto, NFx.varsPi(pi, empDados()))).trim();
  const corpo = pi => limpaCampos(NFx.preencher(modeloEmail(pi).corpo, NFx.varsPi(pi, empDados())));
  const fmtData = s => s ? NFx.br(String(s).slice(0, 10)) : '';
  const depoisDaBarra = () => { const h = decodeURIComponent(location.hash.slice(1)), k = h.indexOf('/'); return k < 0 ? '' : h.slice(k + 1); };
  const piAtual = () => D.pis.find(p => p.numero === depoisDaBarra());
  // Recebível de uma PI: ligado pela PI ou, nos lançamentos antigos, pela referência "PI <nº>"
  const pagamentoPi = p => { const l = D.recebiveis || D.receber || [];
    const r = l.find(x => x.pi_id && x.pi_id === p.id) || l.find(x => !x.pi_id && new RegExp(`\\bPI\\s*${String(p.numero).replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')}\\b`, 'i').test(x.ref || ''));
    return r ? { id: r.id, recebido: r.recebido || null, previsto: r.venc, valor: +r.valor || 0 } : {}; };
  // Documento da PI recebida da agência: o PDF lido, senão o primeiro anexo avulso
  const docPi = p => { const a = (p.pasta.arquivos || []).filter(x => x.tipo === 'avulso'); const n = (p.avulsos || []).find(x => /pedido de inser|^pi\b/i.test(x));
    return a.find(x => /pedido de inser/i.test(x.nome)) || a[0] || (n ? { nome: n } : null); };
  // Linha do tempo de cada PI: um passo ativo por vez (o primeiro ainda não feito)
  const ETAPAS = ['Ler a PI', 'Pedir a NF', 'NF chega', 'Enviar à agência', 'Receber'];
  const BOTAO_ETAPA = ['Completar os dados', 'Ver a prévia e pedir', 'Anexar a NF', 'Enviar à agência', 'Registrar o recebimento'];
  const ehCadastro = a => /cadastro|tomador não confere/i.test(a);
  function etapasPi(pi) {
    const av = NFx.conferir(pi, orgaoDe(pi.orgao) || {}, empDados()), pg = pagamentoPi(pi);
    // O que falta no CADASTRO (CNPJ/endereço do órgão, dados bancários) não trava a PI: avisa e segue
    const avPi = av.filter(a => !ehCadastro(a)), avCad = av.filter(ehCadastro);
    const feito = [!avPi.length, pi.nf_status === 'solicitada' || !!pi.pasta.nf, !!pi.pasta.nf, pi.status === 'enviada', !!pg.recebido];
    for (let i = 3; i >= 0; i--) if (feito[i + 1]) feito[i] = true;
    return { feito, ativo: feito.indexOf(false), av: avPi, avCad, pg };
  }
  const stepper = (et, mini) => `<ol class="stepper${mini ? ' mini' : ''}">${ETAPAS.map((n, i) => `<li class="${et.feito[i] ? 'feito' : i === et.ativo ? 'ativo' : ''}"><b>${et.feito[i] ? '✓' : i + 1}</b><span>${n}</span></li>`).join('')}</ol>`;
  // PI da agência sendo lida (tela "Ler PI"): origem, texto e resultado da leitura
  let leituraPi = null;
  // NFs que saem das PIs: o pedido consolidado para a contabilidade, uma ficha por PI
  const nfsParaPedir = () => D.pis.filter(p => !p.pasta.nf && p.status !== 'enviada' && p.nf_status !== 'solicitada' && !NFx.conferir(p, orgaoDe(p.orgao) || {}, empDados()).filter(a => !/cadastro|tomador não confere/i.test(a)).length);
  const pedidoNfs = l => { if (!l.length) return ''; const e = empDados();
    return `Pedido de emissão de NF (${l.length} nota${l.length > 1 ? 's' : ''}) · ${e.razao_social || e.nome || ''}\n\n` + l.map((p, i) => `${i + 1}) PI ${p.numero} · ${p.orgao}${p.cliente && p.cliente !== '—' ? ' · agência ' + p.cliente : ''}\n${NFx.ficha(p, orgaoDe(p.orgao), agenciaDe(p.cliente), e)}${p.nf_obs ? `\nOBSERVAÇÃO: ${p.nf_obs}` : ''}`).join('\n\n------------------------------\n\n')
      + '\n\nDepois de emitir, por favor responda com o número e o PDF de cada nota.'; };

  // ---- fluxo de caixa: acumulado de entradas menos saídas a partir de hoje (sem saldo bancário) ----
  function fluxo(dias) {
    const pts = []; let s = 0;
    for (let i = 0; i <= dias; i++) {
      const day = addDays(i);
      // contas vencidas e não pagas entram no primeiro dia
      abertas().filter(p => (i === 0 ? p.venc <= day : p.venc === day)).forEach(p => s -= p.valor);
      D.receber.filter(r => (i === 0 ? r.venc <= day : r.venc === day)).forEach(r => s += r.valor);
      pts.push({ day, s });
    }
    return pts;
  }
  function chart(pts) {
    const W = 720, H = 220, L = 56, R = 16, T = 16, B = 30;
    const vals = pts.map(p => p.s), lo = Math.min(0, ...vals), hi = Math.max(1000, ...vals) * 1.05;
    const X = i => L + i * (W - L - R) / (pts.length - 1), Y = v => T + (hi - v) * (H - T - B) / (hi - lo);
    const ticks = [0, 0.5, 1].map(f => lo + f * (hi - lo));
    const path = pts.map((p, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)} ${Y(p.s).toFixed(1)}`).join('');
    return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Fluxo de caixa projetado 30 dias">
      ${ticks.map(t => `<line x1="${L}" x2="${W - R}" y1="${Y(t)}" y2="${Y(t)}" stroke="var(--line)"/><text x="${L - 8}" y="${Y(t) + 4}" text-anchor="end" font-size="13" fill="var(--muted)">${Math.round(t / 1000)} mil</text>`).join('')}
      ${[0, 10, 20, 30].map(i => `<text x="${X(i)}" y="${H - 8}" text-anchor="middle" font-size="13" fill="var(--muted)">${dt(pts[i].day)}</text>`).join('')}
      <path d="${path}" fill="none" stroke="var(--brand)" stroke-width="3"/></svg>`;
  }

  // ---- importação do grupo de WhatsApp (sem IA: padrões de texto) ----
  function parseWhats(txt) {
    const out = [];
    txt.split(/\r?\n/).forEach(l => {
      const m = l.match(/^\[?(\d{2})\/(\d{2})\/(\d{2,4})[ ,]+\d{1,2}:\d{2}(?::\d{2})?\]?\s*-?\s*[^:]+:\s*(.+)$/);
      if (!m) return;
      const msg = m[4], ano = m[3].length === 2 ? '20' + m[3] : m[3];
      const v = msg.match(/(?:R\$\s*)?(\d{1,3}(?:\.\d{3})*(?:,\d{2})|\d+(?:,\d{2})?)(?!\/)/);
      if (!v) return;
      const valor = parseFloat(v[1].replace(/\./g, '').replace(',', '.'));
      let venc = null, dm = msg.match(/(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?/), dd = msg.match(/dia\s+(\d{1,2})/i);
      const base = new Date(`${ano}-${m[2]}-${m[1]}T00:00:00`);
      if (dm) { const a = dm[3] ? (dm[3].length === 2 ? '20' + dm[3] : dm[3]) : base.getFullYear(); venc = `${a}-${dm[2].padStart(2, '0')}-${dm[1].padStart(2, '0')}`; }
      else if (dd) { const x = new Date(base); x.setDate(+dd[1]); if (x < base) x.setMonth(x.getMonth() + 1); venc = iso(x); }
      const desc = msg.replace(v[0], '').replace(/R\$/g, '').replace(/(venc(imento)?|dia)\s+[\d\/]+/i, '').replace(/\d{1,2}\/\d{1,2}(\/\d{2,4})?/, '').replace(/\s+/g, ' ').trim();
      out.push({ desc: desc.charAt(0).toUpperCase() + desc.slice(1), fornecedor: '—', categoria: 'A classificar', venc: venc || iso(base), valor, origem: 'Grupo do WhatsApp', status: 'pendente', importada: true });
    });
    return out;
  }

  // ---- pasta da PI: ZIP e PDF único ----
  const nomeArq = n => n.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\w]+/g, '_');
  const arquivosPi = pi => docsPi(pi).map((n, i) => `${String(i + 1).padStart(2, '0')}_${nomeArq(n)}.pdf`)
    .concat(pi.pasta.nf ? [pi.pasta.nf] : [], pi.pasta.prints.map(p => 'prints/' + p));
  async function baixarZip(pi) {
    if (!window.JSZip) { return; }
    const zip = new JSZip(), pasta = zip.folder(`PI_${pi.numero}`);
    pasta.file('00_email.txt', `Para: ${destino(pi.cliente, pi.orgao).email}\nAssunto: ${assunto(pi)}\n\n${corpo(pi)}\n`);
    if (real()) {
      const faltam = [], arqs = pi.pasta.arquivos || [];
      const ext = c => (c.match(/\.\w+$/) || ['.pdf'])[0];
      await Promise.all(docsPi(pi).map(async (n, i) => {
        const c = cert(n) || arqs.find(a => a.tipo === 'avulso' && a.nome === n);
        if (!c || !c.arquivo) { faltam.push(n); return; }
        pasta.file(`${String(i + 1).padStart(2, '0')}_${nomeArq(n.replace(/\.\w+$/, ''))}${ext(c.arquivo)}`, await N.baixar(c.arquivo));
      }));
      await Promise.all(arqs.filter(a => a.tipo !== 'avulso').map(async a => pasta.file((a.tipo === 'print' ? 'prints/' : '') + a.nome, await N.baixar(a.arquivo))));
      pasta.file('00_indice.txt', `PI ${pi.numero} · ${pi.orgao} · ${pi.cliente}\n\n` + docsPi(pi).map(f => `- ${f}`).join('\n')
        + (faltam.length ? `\n\nSem arquivo guardado na plataforma (anexar à mão): ${faltam.join(', ')}\n` : '\n'));
    } else {
      pasta.file('00_indice.txt', `PI ${pi.numero} · ${pi.orgao} · ${pi.cliente}\n\n` + arquivosPi(pi).map(f => `- ${f}`).join('\n') + '\n\nDemonstração: os arquivos reais entram aqui na versão final.\n');
    }
    const blob = await zip.generateAsync({ type: 'blob' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `PI_${pi.numero}.zip`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }
  function imprimir(pi) {
    const docs = docsPi(pi);
    const el = document.getElementById('print');
    el.innerHTML = `<section class="pg"><h1>Processo · PI ${esc(pi.numero)}</h1><p>${esc(pi.orgao)}<br>${esc(pi.cliente)}<br>${dt(iso(today))}</p>
      <h2>Índice</h2><ol>${docs.map(n => `<li>${esc(n)}</li>`).join('')}${pi.pasta.nf ? '<li>Nota fiscal</li>' : ''}<li>Comprovantes de veiculação (${pi.pasta.prints.length})</li></ol></section>
      ${docs.map(n => `<section class="pg"><h2>${esc(n)}</h2><p class="muted">${real() ? 'Anexe aqui o documento (no ZIP vão os arquivos guardados).' : 'Na versão final, aqui entram as páginas do documento.'}</p></section>`).join('')}`;
    window.print();
  }

  const fmt = v => v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  // Contas pagas e recebidas, por mês do pagamento
  let mesContas = null;
  function historicoContas() {
    const atual = iso(today).slice(0, 7), M = mesContas || atual;
    const pagas = pagarTodas().filter(p => p.status === 'pago').map(p => ({ d: p.pago || p.venc, txt: p.desc, sub: p.categoria, v: -p.valor }));
    const receb = (D.recebiveis || []).filter(r => r.recebido).map(r => ({ d: r.recebido, txt: r.cliente, sub: r.ref, v: r.valor }));
    const todos = pagas.concat(receb).filter(x => x.d);
    const meses = [...new Set(todos.map(x => x.d.slice(0, 7)).concat([atual]))].sort().reverse();
    const doMes = todos.filter(x => x.d.slice(0, 7) === M).sort((a, b) => a.d.localeCompare(b.d));
    const e = doMes.filter(x => x.v > 0).reduce((a, x) => a + x.v, 0), sai = doMes.filter(x => x.v < 0).reduce((a, x) => a - x.v, 0);
    return `<h2 class="etapa">Pagas e recebidas</h2><div class="card form"><label>Mês<select id="hc-mes">${meses.map(m => `<option value="${m}" ${m === M ? 'selected' : ''}>${nomeMes(m)}</option>`).join('')}</select></label>
      <p class="muted">Recebido ${brl(e)} · pago ${brl(sai)} · resultado <strong class="${e - sai < 0 ? 'bad' : 'good'}">${brl(e - sai)}</strong></p>
      ${doMes.length ? `<table>${doMes.map(x => `<tr><td>${dt(x.d)}</td><td>${esc(x.txt)}${x.sub ? `<div class="muted">${esc(x.sub)}</div>` : ''}</td><td class="num ${x.v < 0 ? 'bad' : 'good'}">${x.v < 0 ? 'pago ' : 'recebido '}${brl(Math.abs(x.v))}</td></tr>`).join('')}</table>` : `<p class="muted">Nada pago ou recebido em ${nomeMes(M)}.</p>`}</div>`;
  }
  // Próxima ação da PI, para o topo da tela e para a lista do dia
  function proximo(pi) {
    if (pi.status === 'enviada') return { cls: 'enviado', txt: 'Enviada.' };
    const ruins = docsPi(pi).filter(n => situacao(n).cls === 'classificar' && !(pi.avulsos || []).includes(n));
    if (ruins.length) return { cls: 'classificar', txt: `Falta atualizar: ${ruins.join(', ')}.`, docs: true };
    const lista = l => l.length > 3 ? `${l.slice(0, 3).join(', ')} e mais ${l.length - 3}` : l.join(', ');
    const semArq = docsPi(pi).filter(n => cert(n) && cert(n).semArquivo);
    if (semArq.length) return { cls: 'pendente', txt: `Falta guardar o PDF de: ${lista(semArq)}.`, docs: true };
    if (!pi.pasta.nf) return pi.nf_status === 'solicitada' ? { cls: 'pendente', txt: `NF pedida em ${fmtData(pi.nf_solicitada)}: anexe o PDF quando chegar.`, nf: true }
      : { cls: 'pendente', txt: 'Falta a NF: preencha os dados e emita ou peça a emissão.', nf: true };
    if (!pi.pasta.prints.length) return { cls: 'pendente', txt: 'Falta anexar os prints de veiculação.', prints: true };
    return { cls: 'enviado', txt: 'Pronta: baixe o ZIP, abra o e-mail, anexe e envie.' };
  }
  function textoResumo() {
    const p7 = abertas().filter(p => p.venc <= addDays(7)).sort((a, b) => a.venc.localeCompare(b.venc));
    const r7 = D.receber.filter(r => r.venc <= addDays(7));
    const pts = fluxo(30), min = pts.reduce((m, p) => p.s < m.s ? p : m, pts[0]);
    const alertas = D.certidoes.filter(c => c.validade && diasAte(c.validade) <= 15);
    return `*${real() ? D.empresa.nome : 'FATO67'} · Resumo de ${dt(iso(today))}*

*A pagar nos próximos 7 dias*
${p7.map(p => `• ${dt(p.venc)} ${p.desc}: ${brl(p.valor)}`).join('\n') || '• nada previsto'}

*A receber nos próximos 7 dias*
${r7.map(r => `• ${dt(r.venc)} ${r.ref || r.cliente}: ${brl(r.valor)}`).join('\n') || '• nada previsto'}

Entradas menos saídas em 30 dias: ${brl(pts[pts.length - 1].s)} (pior ponto: ${brl(min.s)} em ${dt(min.day)})

*Certidões*
${alertas.map(c => `• ${c.nome}: ${situacao(c.nome).txt}`).join('\n') || '• todas em dia'}

Abrir: economistarenato.com.br/fato67`;
  }

  // ---- nota fiscal da PI ----
  function cartaoNf(pi) {
    const o = orgaoDe(pi.orgao) || {}, a = agenciaDe(pi.cliente) || {}, e = empDados();
    const av = NFx.conferir(pi, o, e), desc = NFx.descricao(pi, e), ficha = NFx.ficha(pi, o, a, e);
    const st = pi.pasta.nf ? ['enviado', 'NF anexada'] : pi.nf_status === 'solicitada' ? ['pendente', `pedida em ${fmtData(pi.nf_solicitada)}`] : ['classificar', 'falta emitir'];
    const per = pi.periodos && pi.periodos.length ? pi.periodos : [{}], outros = (pi.outros || []).concat([{}]);
    const dis = real() ? '' : 'disabled title="Demonstração"', emEsc = e.email_escritorio || '';
    const assuntoNf = `Emissão de NF - PI ${pi.numero} ${pi.orgao}`;
    return `      <p class="muted" style="margin-top:0">Todo número que existir vai na descrição: sobrar não tem problema; faltar faz cancelar e reemitir a nota.</p>
      <div class="grid2"><label>Proposta<input id="nf-proposta" value="${esc(pi.proposta || '')}"></label>
        <label>Projeto<input id="nf-projeto" value="${esc(pi.projeto || '')}" placeholder="ex.: #2176"></label>
        <label>Nº do negócio<input id="nf-negocio" value="${esc(pi.negocio || '')}"></label>
        <label>PI<input value="${esc(pi.numero)}" disabled></label></div>
      <p class="mini"><strong>Outros números</strong> <span class="muted">(empenho, autorização, contrato…)</span></p>
      ${outros.map(x => `<div class="grid2 nf-outro"><label>Nome<input class="nf-or" value="${esc(x.rotulo || '')}" placeholder="ex.: Empenho"></label><label>Número<input class="nf-ov" value="${esc(x.valor || '')}"></label></div>`).join('')}
      <label>Campanha / descrição da mídia<input id="nf-campanha" value="${esc(pi.campanha || '')}" placeholder="ex.: Mídia Sites Cursos Técnicos"></label>
      <p class="mini"><strong>Períodos de veiculação</strong></p>
      <div id="nf-pers">${per.map(x => `<div class="grid2 nf-per"><label>De<input type="date" class="nf-ini" value="${esc(x.inicio || '')}"></label><label>Até<input type="date" class="nf-fim" value="${esc(x.fim || '')}"></label></div>`).join('')}</div>
      <button type="button" class="link" id="nf-mais-per">+ outro período</button>
      <label style="margin-top:8px">Valor<input id="nf-valor" inputmode="decimal" value="${pi.valor ? fmt(pi.valor) : ''}" placeholder="ex.: 2.250,00"></label>
      <div class="btns"><button class="primary" id="nf-salvar" ${dis}>Guardar</button></div>
      ${av.length ? `<ul class="alerts">${av.map(x => ehCadastro(x) ? `<li class="muted">${esc(x)} <small>(não trava: corrija em <a href="#cadastros">Cadastros</a>)</small></li>` : `<li class="bad">${esc(x)}</li>`).join('')}</ul>` : '<p class="good">Conferido: nada faltando.</p>'}
      <details style="margin-top:8px"><summary class="muted">Emitir a NF eu mesmo, sem a contabilidade</summary>
      <p class="mini"><strong>Descrição do serviço</strong></p><pre class="mail" id="nf-desc">${esc(desc)}</pre>
      <details><summary>Ficha completa da NF (tomador, intermediário, códigos, valor)</summary><pre class="mail" id="nf-ficha">${esc(ficha)}</pre></details>
      <div class="btns wrap"><button data-copiar="nf-desc">Copiar descrição</button><button data-copiar="nf-ficha">Copiar ficha</button>
        <a class="btn" href="https://www.nfse.gov.br/EmissorNacional" target="_blank" rel="noopener">Abrir o Emissor Nacional</a></div>
      </details>`;
  }

  // ---- Painel: as três datas de cada PI do mês (PI recebida + agência, serviço, pagamento) ----
  function quadroPis(M) {
    const noMes = d => d && String(d).slice(0, 7) === M, hoje = iso(today);
    const per = p => (p.periodos || []).filter(x => x.inicio), ini = p => per(p).map(x => x.inicio).sort()[0], fim = p => per(p).map(x => x.fim || x.inicio).sort().pop();
    const lista = D.pis.filter(p => { const pg = pagamentoPi(p); return noMes(p.data) || noMes(pg.recebido) || (ini(p) && ini(p).slice(0, 7) <= M && fim(p).slice(0, 7) >= M); })
      .sort((a, b) => String(a.data).localeCompare(String(b.data)));
    const dd = s => s ? `${dt(s)}/${String(s).slice(2, 4)}` : '—';
    const linha = p => { const pg = pagamentoPi(p), v = +p.valor || pg.valor || 0, i = ini(p), f = fim(p);
      const pag = pg.recebido ? `<strong class="good">${dd(pg.recebido)}</strong>` : `<span class="${pg.previsto && pg.previsto < hoje ? 'bad' : 'muted'}">${pg.previsto ? 'prev. ' + dd(pg.previsto) : 'a receber'}</span>${real() ? `<button class="link" data-rp3="${esc(p.numero)}">recebi hoje</button>` : ''}`;
      return `<tr><td><a href="#pis/${encodeURIComponent(p.numero)}"><strong>PI ${esc(p.numero)}</strong></a><small>${esc(p.cliente)} · ${esc(p.orgao)}${v ? ' · ' + brl(v) : ''}</small></td>
        <td>${dd(String(p.data || '').slice(0, 10))}</td><td>${i ? (i === f ? dd(i) : `${dd(i)}<br>a ${dd(f)}`) : '<span class="muted">—</span>'}</td><td>${pag}</td></tr>`; };
    return `<div class="card quadro"><h2 class="etapa">PIs do mês: as três datas</h2>${lista.length ? `<div class="tab-rol"><table class="t3"><thead><tr><th>PI · agência</th><th>1 · PI recebida</th><th>2 · Serviço</th><th>3 · Pagamento</th></tr></thead><tbody>${lista.map(linha).join('')}</tbody></table></div>` : '<p class="muted">Nenhuma PI neste mês.</p>'}</div>`;
  }
  // ---- pedido da NF à contabilidade: e-mail sem nenhum anexo, só a ficha e a observação ----
  const textoPedidoNf = (pi, obs) => `Por favor, emitir a NF abaixo.\n\n${NFx.ficha(pi, orgaoDe(pi.orgao), agenciaDe(pi.cliente), empDados())}${obs ? `\n\nOBSERVAÇÃO: ${obs}` : ''}`;
  const assuntoPedidoNf = pi => `Emissão de NF - PI ${pi.numero} ${pi.orgao}`;
  function cartaoPedidoNf(pi) {
    const e = empDados(), para = e.email_escritorio || '', obs = pi.nf_obs || '', av = NFx.conferir(pi, orgaoDe(pi.orgao) || {}, e);
    const st = pi.pasta.nf ? ['enviado', 'NF já anexada'] : pi.nf_status === 'solicitada' ? ['pendente', `pedida em ${fmtData(pi.nf_solicitada)}`] : ['classificar', 'não pedida'];
    return `      <p class="muted" style="margin-top:0">Vai para ${para ? `<strong>${esc(para)}</strong>` : 'a contabilidade (cadastre o e-mail em <a href="#cadastros">Cadastros › Dados da empresa</a>)'}, só com os dados da nota, <strong>sem anexo</strong>.</p>
      <pre class="mail" id="pn-texto">Para: ${esc(para || '—')}\nAssunto: ${esc(assuntoPedidoNf(pi))}\n\n${esc(textoPedidoNf(pi, obs))}</pre>
      <label>Observação para a contabilidade <span class="muted">(opcional, entra no e-mail)</span><textarea id="pn-obs" rows="2" placeholder="ex.: emitir com data de hoje">${esc(obs)}</textarea></label>
      <div class="btns wrap"><a class="btn primary" id="pn-mail" data-pedir="1" href="mailto:${esc(para)}?subject=${encodeURIComponent(assuntoPedidoNf(pi))}&body=${encodeURIComponent(textoPedidoNf(pi, obs))}">${pi.nf_status === 'solicitada' ? 'Enviar de novo' : 'Enviar por e-mail'}</a>
        <a class="btn" id="pn-wa" data-pedir="1" href="https://wa.me/?text=${encodeURIComponent('Pedido de emissão de NF\n\n' + textoPedidoNf(pi, obs))}" target="_blank" rel="noopener">Enviar no WhatsApp</a><button data-copiar="pn-texto">Copiar</button></div>
      ${pi.nf_status !== 'solicitada' && !pi.pasta.nf && real() ? '<p class="muted">Pediu de outro jeito (telefone, outro e-mail)? <button type="button" class="link" id="pn-ja">Já pedi, seguir</button></p>' : ''}
`;
  }

  // ---- envio do processo: e-mail escolhido, destinatários, texto do cliente e anexos ----
  function anexosEnvio(pi) {
    if (!real()) return { lista: arquivosPi(pi).map(n => ({ nome: n })), faltam: [] };
    const arqs = pi.pasta.arquivos || [], lista = [], faltam = [], ext = c => (c.match(/\.\w+$/) || ['.pdf'])[0];
    docsPi(pi).forEach((n, i) => { const c = cert(n) || arqs.find(a => a.tipo === 'avulso' && a.nome === n);
      if (!c || !c.arquivo) faltam.push(n); else lista.push({ caminho: c.arquivo, nome: `${String(i + 1).padStart(2, '0')}_${nomeArq(n.replace(/\.\w+$/, ''))}${ext(c.arquivo)}` }); });
    arqs.filter(a => a.tipo !== 'avulso').forEach(a => lista.push({ caminho: a.arquivo, nome: (a.tipo === 'nf' ? 'NF_' : '') + a.nome }));
    return { lista, faltam };
  }
  function cartaoEnvio(pi) {
    const ds = destinatarios(pi), rems = D.remetentes || [], m = modeloEmail(pi), { lista, faltam } = anexosEnvio(pi), ult = pi.envio;
    const pode = real() && rems.some(r => r.tem_senha);
    const de = rems.length ? `<label>Sair do e-mail<select id="ev-de">${rems.map(r => `<option value="${r.id}">${esc(r.nome ? r.nome + ' · ' : '')}${esc(r.email)}${r.tem_senha ? '' : ' (falta a senha de app)'}</option>`).join('')}</select></label>`
      : `<p class="muted">Para mandar direto daqui, cadastre o e-mail de saída em <a href="#cadastros">Cadastros › E-mails de envio</a>.</p>`;
    return `      ${de}
      <p class="mini"><strong>Para</strong></p>
      ${ds.map((d, i) => `<label class="check"><input type="checkbox" class="ev-para" value="${esc(d.email)}" ${i === 0 ? 'checked' : ''}> <span>${esc(d.email)} <span class="muted">· ${esc(d.txt)}</span></span></label>`).join('') || '<p class="muted">Nenhum e-mail cadastrado para esta agência ou cliente.</p>'}
      <details style="margin:6px 0"><summary class="muted">Mudar destinatários, assunto ou texto</summary>
      <label>Outros destinatários (separe por vírgula)<input id="ev-outros" inputmode="email"></label>
      <label>Cópia (CC)<input id="ev-cc" inputmode="email"></label>
      <label>Assunto<input id="ev-assunto" value="${esc(assunto(pi))}"></label>
      <label>Texto <span class="muted">(${esc(m.origem)}; muda em Cadastros)</span><textarea id="ev-corpo" rows="9">${esc(corpo(pi))}</textarea></label>
      </details>
      <p class="mini"><strong>Anexos (${lista.length})</strong></p><p class="muted" style="margin:0">${lista.map(a => esc(a.nome)).join(' · ') || 'nenhum arquivo guardado'}</p>
      ${faltam.length ? `<p class="bad">Sem PDF guardado na plataforma (não vai junto): ${faltam.map(esc).join(', ')}.</p>` : ''}
      <div class="btns wrap">${pode ? '<button class="primary" id="ev-enviar">Enviar agora</button>' : ''}<button id="ev-share">Compartilhar com anexos</button><button id="ev-mailto">Abrir no meu e-mail</button></div>
      <p class="muted">"Enviar agora" sai do seu e-mail com os anexos e marca a PI como enviada. No celular, "Compartilhar com anexos" abre o Gmail ou o WhatsApp com os arquivos.</p>
      ${ult ? `<p class="muted">Último envio: ${fmtData(ult.em)}, para ${esc((ult.para || []).join(', '))}${ult.cc && ult.cc.length ? ', cópia ' + esc(ult.cc.join(', ')) : ''}; ${(ult.anexos || []).length} anexo(s).</p>` : ''}
    `;
  }

  // ---- documentos próprios com timbrado ----
  const MODELOS_BASE = [
    { nome: 'Declaração de não parentesco', validade_dias: null, corpo: `DECLARAÇÃO DE INEXISTÊNCIA DE PARENTESCO

{empresa}, inscrita no CNPJ sob o nº {cnpj}, com sede em {endereco}, {municipio}, neste ato representada por {responsavel}, {cargo}, DECLARA, para os devidos fins e sob as penas da lei, que seus sócios, administradores e responsáveis não são cônjuges, companheiros ou parentes em linha reta, colateral ou por afinidade, até o terceiro grau, de agentes públicos que exerçam cargo em comissão ou função de confiança no órgão {orgao}, nos termos da Súmula Vinculante nº 13 do Supremo Tribunal Federal.

Por ser expressão da verdade, firma a presente declaração.

{cidade}, {data}.` },
    { nome: 'Declaração de profissionais habilitados', validade_dias: null, corpo: `DECLARAÇÃO DE PROFISSIONAIS HABILITADOS

{empresa}, inscrita no CNPJ sob o nº {cnpj}, com sede em {endereco}, {municipio}, DECLARA, para os devidos fins, que dispõe de profissionais devidamente habilitados para a execução dos serviços de comunicação e veiculação de conteúdo, a saber:

{profissionais}

{cidade}, {data}.` },
    { nome: 'Tabela comercial assinada', validade_dias: null, corpo: `TABELA COMERCIAL DE PREÇOS

{empresa} · CNPJ {cnpj} · {site}

Formato | Período | Valor
Banner topo do site | 7 dias | R$ 0,00
Matéria patrocinada | publicação | R$ 0,00

Valores vigentes em {data_curta}.

{cidade}, {data}.` }];
  const modelosTodos = () => { const l = (D.modelos || []).map(m => ({ ...m, salvo: true })); MODELOS_BASE.forEach(b => { if (!l.some(m => m.nome === b.nome)) l.push({ ...b, base: true }); }); return l; };
  function timbrado(texto) {
    const e = empDados(), razao = e.razao_social || e.nome || '';
    const linhas = String(texto).split(/\n/); let i = linhas.findIndex(l => l.trim());
    const titulo = i >= 0 && linhas[i].trim() === linhas[i].trim().toUpperCase() ? linhas[i].trim() : '';
    const resto = (titulo ? linhas.slice(i + 1) : linhas).join('\n').trim();
    const corpoHtml = resto.split(/\n\s*\n/).map(p => p.includes('|') ? `<table>${p.split('\n').filter(l => l.includes('|')).map((l, k) => `<tr>${l.split('|').map(c => k ? `<td>${esc(c.trim())}</td>` : `<th>${esc(c.trim())}</th>`).join('')}</tr>`).join('')}</table>${p.split('\n').filter(l => !l.includes('|')).map(l => `<p>${esc(l)}</p>`).join('')}` : `<p>${esc(p).replace(/\n/g, '<br>')}</p>`).join('');
    return `<div class="tb"><div class="tb-top"><img src="marca/logo-branco.png" alt=""><div><strong>${esc(razao)}</strong>${e.cnpj ? ` · CNPJ ${esc(NFx.cnpjFmt(e.cnpj))}` : ''}<br>${[e.endereco, e.municipio, e.cep && 'CEP ' + e.cep].filter(Boolean).map(esc).join(' · ')}<br>${[e.telefone, e.email_contato, e.site].filter(Boolean).map(esc).join(' · ')}</div></div>
      ${titulo ? `<h2>${esc(titulo)}</h2>` : ''}<div class="tb-corpo">${corpoHtml}</div>
      <div class="tb-ass"><div class="tb-linha"></div>${esc(e.responsavel || '')}${e.responsavel_cargo ? '<br>' + esc(e.responsavel_cargo) : ''}<br>${esc(razao)}</div></div>`;
  }

  // "Para fazer hoje": tudo que pede um toque, com a ação na própria linha (também alimenta o contador da aba)
  function listaHoje() {
    const t = [];
  const hoje = iso(today);
      abertas().filter(p => p.venc <= addDays(1)).sort((a, b) => a.venc.localeCompare(b.venc)).forEach(p => t.push(
        `<li class="todo"><div><strong>Pagar ${esc(p.desc)}</strong> · ${brl(p.valor)}<div class="${p.venc < hoje ? 'bad' : 'muted'}">${p.venc < hoje ? `vencida em ${dt(p.venc)}` : p.venc === hoje ? 'vence hoje' : 'vence amanhã'}</div></div>${real() && p.id ? `<button data-paga="${p.id}">Paguei</button>` : ''}</li>`));
      D.receber.filter(r => r.venc <= hoje).forEach(r => t.push(
        `<li class="todo"><div><strong>Receber de ${esc(r.cliente)}</strong> · ${brl(r.valor)}<div class="muted">${esc(r.ref)} · previsto para ${dt(r.venc)}</div></div>${real() && r.id ? `<button data-recebi="${r.id}">Recebi</button>` : ''}</li>`));
      const certs = D.certidoes.filter(c => ['classificar'].includes(situacao(c.nome).cls) || (c.validade && diasAte(c.validade) <= 15));
      if (certs.length > 2) t.push(`<li class="todo"><div><strong>Renovar ${certs.length} certidões</strong><div class="muted">${esc(certs.slice(0, 3).map(c => c.nome).join(', '))}${certs.length > 3 ? '…' : ''}</div></div><a class="btn" href="#certidoes">Renovar</a></li>`);
      else certs.forEach(c => t.push(
        `<li class="todo"><div><strong>${esc(c.nome)}</strong><div class="${situacao(c.nome).cls === 'classificar' ? 'bad' : 'muted'}">${situacao(c.nome).txt}</div></div><a class="btn" href="#certidoes">Renovar</a></li>`));
      D.pis.map(p => ({ p, et: etapasPi(p) })).filter(x => x.et.ativo >= 0).forEach(({ p, et }) => t.push(
        `<li class="todo"><div><strong>PI ${esc(p.numero)}</strong> · ${esc(p.orgao)}<div class="muted">Passo ${et.ativo + 1} de 5: ${ETAPAS[et.ativo]}</div></div><a class="btn" href="#pis/${encodeURIComponent(p.numero)}">${BOTAO_ETAPA[et.ativo]}</a></li>`));
      const semConc = (D.extrato || []).filter(x => x.id && !x.conciliado).length;
      // (extrato e conciliação saíram da tela de Contas em 02/12/2026)
      const ents = D.entrada.filter(e => !e.feito);
        if (ents.length) t.unshift(`<li class="todo"><div><strong>Triar ${ents.length} documento(s) que chegaram</strong><div class="muted">${esc(ents.slice(0, 2).map(e => e.nome).join(', '))}${ents.length > 2 ? '…' : ''}</div></div><a class="btn primary" href="#entrada">Triar</a></li>`);
    return t;
  }
  // Contadores de pendências nas abas do menu
  function pendencias() {
    const hoje = iso(today);
    return {
      rotinas: listaHoje().length,
      pis: D.pis.filter(p => p.status !== 'enviada').length,
      painel: abertas().filter(p => p.venc <= hoje).length,
      arquivo: D.certidoes.filter(c => situacao(c.nome).cls !== 'enviado').length };
  }
  function contadores() {
    const n = pendencias();
    document.querySelectorAll('nav a').forEach(a => {
      const k = a.getAttribute('href').slice(1); let b = a.querySelector('.badge');
      if (!b) { b = document.createElement('b'); b.className = 'badge'; a.appendChild(b); }
      b.textContent = n[k] > 99 ? '99+' : n[k] || ''; b.hidden = !n[k];
      b.setAttribute('aria-label', n[k] ? `${n[k]} pendente(s)` : '');
    });
    if (real() && navigator.setAppBadge) (n.rotinas ? navigator.setAppBadge(n.rotinas) : navigator.clearAppBadge()).catch(() => {});
  }

  // ---- navegação: nome de cada tela, botão voltar e busca ----
  const ABAS = { rotinas: 'Rotinas', painel: 'Painel', pis: 'Envios', arquivo: 'Arquivo', cadastros: 'Cadastros',
    entrada: 'Caixa de entrada', programacao: 'Programação financeira', recebiveis: 'A receber por PI', lerpi: 'Ler PI', nfs: 'Notas a emitir', certidoes: 'Renovação de certidões', modelos: 'Documentos com timbrado', resumo: 'Resumo do dia', busca: 'Busca' };
  const rota = h => { const k = h.indexOf('/'), r = k < 0 ? h : h.slice(0, k), x = k < 0 ? undefined : h.slice(k + 1); // número de PI pode ter "/" (ex.: ABC123/2026 - 001)
    return [{ bancos: 'painel', financeiro: 'painel', contas: 'painel', documentos: 'arquivo', envios: 'pis', inicio: 'rotinas', hoje: 'rotinas', '': 'rotinas' }[r] || r, x]; };
  const nomeTela = h => { const [r, x] = rota(h); if (r === 'pis' && x) return x === 'nova' ? 'Nova PI' : 'PI ' + x; if (r === 'modelos' && x) return x; return ABAS[r] || 'Voltar'; };
  const pilha = [], posicoes = {};
  // Volta para a tela de onde veio (com a mesma posição na lista); se abriu direto, para a tela-mãe
  const voltar = mae => { const ant = pilha[pilha.length - 2], alvo = ant !== undefined ? ant : mae;
    return `<div class="volta"><a href="#${esc(alvo)}" data-voltar="${esc(alvo)}"><span aria-hidden="true">‹</span> ${esc(nomeTela(alvo))}</a></div>`; };
  const semAcento = t => String(t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  let buscaQ = '';
  const TELAS = [
    ['Rotinas (início)', 'o que fazer hoje', '#rotinas'], ['Painel financeiro', 'a receber e a pagar, mês a mês', '#painel'],
    ['Envios', 'PIs e processos', '#pis'], ['Nova PI', 'cadastrar pedido de inserção', '#pis/nova'],
    ['Ler PI da agência', 'ler o pedido de inserção recebido e montar a NF', '#lerpi/novo'], ['Notas a emitir', 'pedir as NFs à contabilidade, consolidadas por PI', '#nfs'],
    ['Subir documento', 'caixa de entrada: certidão, boleto, guia, NF', '#entrada'], ['Lançar conta', 'nova conta a pagar ou a receber', '#painel/nova'],
    ['A receber por PI', 'datas: PI recebida, veiculação e pagamento, por mês', '#recebiveis'], ['Programação financeira', 'recebimentos e pagamentos futuros, mês a mês', '#programacao'], ['Arquivo', 'documentos por mês, gavetas', '#arquivo'],
    ['Renovação de certidões', 'onde emitir, o que vence', '#certidoes'], ['Documentos com timbrado', 'declarações, tabela de preços', '#modelos'],
    ['Resumo do dia', 'mensagem para o WhatsApp', '#resumo'], ['Cadastros', 'clientes, agências, e-mails, empresa', '#cadastros']];
  function resultados(q) {
    const palavras = semAcento(q).split(/\s+/).filter(Boolean);
    const bate = (...campos) => { const t = ' ' + semAcento(campos.join(' ')).replace(/[^\w.,@$#-]+/g, ' '); return palavras.every(w => t.includes(' ' + w)); };  // cada palavra casa com o começo de uma palavra
    const valores = v => v ? `${v} ${fmt(v)} ${fmt(v).replace(/\./g, '')} ${brl(v)}` : '';
    const g = [];
    const grupo = (titulo, itens) => { if (itens.length) g.push(`<h2 class="etapa">${titulo} <span class="muted">${itens.length}</span></h2><div class="card"><ul class="alerts busca">${itens.slice(0, 8).map(([t, d, h]) =>
      `<li><a href="${esc(h)}"><strong>${esc(t)}</strong>${d ? `<div class="muted">${esc(d)}</div>` : ''}</a></li>`).join('')}</ul>${itens.length > 8 ? `<p class="muted mini">e mais ${itens.length - 8}: refine a busca.</p>` : ''}</div>`); };
    if (!palavras.length) { grupo('Telas e atalhos', TELAS); return g.join(''); }
    grupo('Telas e atalhos', TELAS.filter(([t, d]) => bate(t, d)));
    grupo('PIs', D.pis.filter(p => bate('pi', p.numero, p.orgao, p.cliente, p.proposta, p.projeto, p.negocio, p.campanha, valores(p.valor), p.status))
      .map(p => [`PI ${p.numero} · ${p.orgao}`, `${p.cliente} · ${p.status === 'enviada' ? 'enviada' : proximo(p).txt}`, '#pis/' + encodeURIComponent(p.numero)]));
    grupo('Contas a pagar', abertas().filter(p => bate(p.desc, p.fornecedor, p.categoria, p.origem, valores(p.valor), 'pagar'))
      .map(p => [p.desc, `${brl(p.valor)} · vence ${dt(p.venc)}${p.fornecedor && p.fornecedor !== '—' ? ' · ' + p.fornecedor : ''}`, '#painel']));
    grupo('A receber', D.receber.filter(r => bate(r.cliente, r.ref, valores(r.valor), 'receber'))
      .map(r => [r.cliente, `${brl(r.valor)} · ${r.ref || ''} · previsto ${dt(r.venc)}`, '#painel']));
    grupo('Documentos', D.certidoes.filter(c => bate(c.nome, 'certidao documento')).map(c => [c.nome, situacao(c.nome).txt, ehRegistro(c.nome) || ehProprio(c.nome) ? '#arquivo' : '#certidoes'])
      .concat(modelosTodos().filter(m => !cert(m.nome) && bate(m.nome, 'timbrado modelo')).map(m => [m.nome, 'documento com timbrado', '#modelos/' + encodeURIComponent(m.nome)])));
    grupo('Caixa de entrada', D.entrada.filter(e => !e.feito && bate(e.nome, e.de, e.assunto)).map(e => [e.nome, e.de ? 'de ' + e.de : 'esperando triagem', '#entrada']));
    grupo('Clientes e agências', D.orgaos.filter(o => bate(o.nome, o.razao_social, o.cnpj, o.email, 'orgao cliente')).map(o => [o.nome, `cliente (órgão)${o.registro ? ' · ' + o.registro : ''}`, '#cadastros'])
      .concat(D.agencias.filter(a => bate(a.nome, a.cnpj, a.padrao, a.atendentes.map(x => x.nome + ' ' + x.email + ' ' + x.cliente).join(' '), 'agencia'))
        .map(a => [a.nome, `agência${a.padrao ? ' · ' + a.padrao : ''}`, '#cadastros'])));
    return g.length ? g.join('') : `<p class="muted">Nada encontrado para "${esc(q)}". Tente o número da PI, o nome do órgão, da agência ou um valor.</p>`;
  }

  const views = {
    busca() {
      return `<h1>Buscar</h1><p class="sub">PI, órgão, agência, conta, valor, documento ou o nome de uma tela.</p>
      <div class="form"><input id="q" type="search" enterkeyhint="search" autocomplete="off" placeholder="ex.: 10234, Assembleia, DAS, 2.250" value="${esc(buscaQ)}" aria-label="Buscar"></div>
      <div id="q-out">${resultados(buscaQ)}</div>`;
    },
    rotinas() {
      const hoje = iso(today);
      const saldoPend = D.saldos.filter(s => s.tipo === 'PJ' && s.data !== hoje);
      const t = listaHoje(), semConc = (D.extrato || []).filter(x => x.id && !x.conciliado).length, ents = D.entrada.filter(e => !e.feito);
      // Rotinas fixas da empresa, cada uma com a situação de agora
      const ext = D.extrato || [], ultExt = ext.length ? ext.map(x => x.data).sort().pop() : null;
      const certRuins = D.certidoes.filter(c => situacao(c.nome).cls !== 'enviado').length;
      const emAndamento = D.pis.filter(p => etapasPi(p).ativo >= 0).length, renovar = paraRenovar().length, vencidas = abertas().filter(p => p.venc <= hoje).length;
      const rot = [
        ['Sempre que chegar', 'Triar documentos e cobranças (caixa de entrada)', ents.length ? ['pendente', `${ents.length} esperando`] : ['enviado', 'vazia'], '#entrada'],
        ['Todo dia', 'Lançar as contas a pagar e a receber (Painel)', vencidas ? ['classificar', `${vencidas} vencida(s)`] : ['enviado', 'em dia'], '#painel'],
        ['Todo mês, dia 1', 'Renovar as certidões que vencem nos próximos 30 dias', renovar ? ['pendente', `${renovar} para renovar`] : ['enviado', 'em dia'], '#certidoes'],
        ['Todo mês', `Arquivo de ${nomeMes(iso(today).slice(0, 7))}: manter certidões e registros em dia`, certRuins ? ['classificar', `${certRuins} para atualizar`] : ['enviado', 'em dia'], '#arquivo'],
        ['A cada PI', 'Pedir as NFs à contabilidade (fichas consolidadas)', nfsParaPedir().length ? ['pendente', `${nfsParaPedir().length} para pedir`] : ['enviado', 'nada para pedir'], '#nfs'],
        ['A cada PI', 'Receber a PI e seguir os 5 passos (Envios)', emAndamento ? ['pendente', `${emAndamento} em andamento`] : ['enviado', 'nenhuma pendente'], '#pis']];
      return `<h1>${saudacao()}, ${esc(primeiro())}</h1><p class="sub">Rotinas de ${dt(hoje)}${real() ? ' · ' + esc(D.empresa.nome) : ''}</p>
      <div class="atalhos">
        <a href="#entrada"><span aria-hidden="true">⇪</span>Subir documento</a><a href="#pis"><span aria-hidden="true">✉</span>Receber PI</a>
        <a href="#programacao"><span aria-hidden="true">⇩</span>Programação</a>
        <a href="#resumo"><span aria-hidden="true">✆</span>Resumo no WhatsApp</a></div>
      <div class="card" style="margin-bottom:12px"><strong>Para fazer hoje</strong>
        ${t.length ? `<ul class="alerts">${t.join('')}</ul>` : '<p class="good" style="margin:8px 0 0">Tudo em dia.</p>'}</div>
      <div class="card"><strong>Rotinas da empresa</strong><ul class="alerts rotlist">${rot.map(([q, o, st, h]) => `<li><a href="${h}"><div><span class="muted">${q}</span><div><strong>${o}</strong></div></div><span class="rot-dir">${st ? `<span class="tag ${st[0]}">${st[1]}</span>` : ''}<span class="seta">›</span></span></a></li>`).join('')}</ul></div>`;
    },
    painel(sel) {
      // Folha do mês, como no Arquivo: à esquerda o que foi lançado (pelo vencimento), à direita o que entrou ou saiu (pela data)
      const atual = iso(today).slice(0, 7);
      const rec = (D.recebiveis || D.receber || []), pag = pagarTodas();
      const ds = rec.map(r => r.venc).concat(rec.map(r => r.recebido), pag.map(p => p.venc), pag.map(p => p.pago)).filter(Boolean).map(d => String(d).slice(0, 7));
      let ini = ds.concat(atual).sort()[0], fim = ds.concat(atual).sort().pop(); const meses = [];
      for (let m = ini; m <= fim;) { meses.unshift(m); const [y, mm] = m.split('-').map(Number); m = mm === 12 ? `${y + 1}-01` : `${y}-${String(mm + 1).padStart(2, '0')}`; }
      const M = sel && meses.includes(sel) ? sel : atual, k = meses.indexOf(M), noMes = d => d && String(d).slice(0, 7) === M;
      const ord = (l, f) => l.slice().sort((a, b) => String(f(a)).localeCompare(String(f(b))));
      const soma = (l, f) => l.reduce((a, x) => a + (+f(x) || 0), 0), hoje = iso(today);
      const linha = (d, txt, sub, v, tag, bt) => `<li><span class="q-d">${dt(d)}</span><span class="q-t">${esc(txt)}${sub ? `<small>${esc(sub)}</small>` : ''}${tag || ''}</span><span class="q-v">${brl(v)}${bt || ''}</span></li>`;
      const col = (titulo, l, vazio, cls) => `<div class="q-col"><div class="q-h"><strong>${titulo}</strong><span class="${cls}">${brl(soma(l.itens, x => x.v))}</span></div>${l.itens.length ? `<ul class="q-l">${l.html}</ul>` : `<p class="muted mini">${vazio}</p>`}</div>`;
      const rL = ord(rec.filter(r => noMes(r.venc)), r => r.venc), rR = ord(rec.filter(r => noMes(r.recebido)), r => r.recebido);
      const pL = ord(pag.filter(p => noMes(p.venc)), p => p.venc), pP = ord(pag.filter(p => p.status === 'pago' && noMes(p.pago)), p => p.pago);
      const lst = (l, f) => ({ itens: l.map(x => ({ v: +x.valor })), html: l.map(f).join('') });
      const tagR = r => r.recebido ? '<span class="tag enviado">recebida</span>' : r.venc < hoje ? '<span class="tag classificar">atrasada</span>' : '';
      const tagP = p => p.status === 'pago' ? '<span class="tag enviado">paga</span>' : p.venc < hoje ? '<span class="tag classificar">vencida</span>' : '';
      const entrou = soma(rR, r => r.valor), saiu = soma(pP, p => p.valor);
      return `<h1>Painel financeiro</h1><p class="sub">Uma folha por mês: o que foi lançado e o que de fato entrou ou saiu.</p>
      <div class="card form mes-nav"><button type="button" class="btn" data-pm="${meses[k + 1] || ''}" ${meses[k + 1] ? '' : 'disabled'} aria-label="Mês anterior">‹</button>
        <select id="pm-mes" aria-label="Mês">${meses.map(m => `<option value="${m}" ${m === M ? 'selected' : ''}>${nomeMes(m)}${m === atual ? ' (atual)' : ''}</option>`).join('')}</select>
        <button type="button" class="btn" data-pm="${meses[k - 1] || ''}" ${meses[k - 1] ? '' : 'disabled'} aria-label="Próximo mês">›</button></div>
      <details class="card form" id="nc-card" style="margin-bottom:12px"><summary><strong>+ Lançar conta a pagar ou a receber</strong></summary>
        <div class="seg" role="group"><button type="button" class="on" data-nc="pagar">A pagar</button><button type="button" data-nc="receber">A receber</button></div><input type="hidden" id="nc-tipo" value="pagar">
        <label><span id="nc-l1">Descrição</span><input id="nc-desc" placeholder="ex.: Aluguel"></label>
        <label><span id="nc-l2">Observação (opcional)</span><input id="nc-ref" placeholder="ex.: fornecedor, nº do boleto"></label>
        <label>Vencimento<input id="nc-venc" type="date"></label>
        <label>Valor<input id="nc-valor" inputmode="decimal" placeholder="ex.: 1.450,00"></label>
        <div class="btns"><button class="primary" id="nc-ok" ${real() ? '' : 'disabled'}>Guardar</button></div></details>
      ${quadroPis(M)}
      <div class="card quadro"><h2 class="etapa">Contas a receber</h2><div class="q-grid">
        ${col('Lançadas', lst(rL, r => linha(r.venc, r.cliente, r.ref, r.valor, tagR(r), !r.recebido && real() && r.id ? `<button class="link" data-recebi="${r.id}">recebi</button>` : '')), 'Nada lançado para o mês.', '')}
        ${col('Recebidas', lst(rR, r => linha(r.recebido, r.cliente, r.ref, r.valor)), 'Nada recebido no mês.', 'good')}</div></div>
      <div class="card quadro"><h2 class="etapa">Contas a pagar</h2><div class="q-grid">
        ${col('Lançadas', lst(pL, p => linha(p.venc, p.desc, p.fornecedor !== '—' ? p.fornecedor : '', p.valor, tagP(p), p.status !== 'pago' && real() && p.id ? `<button class="link" data-paga="${p.id}">paguei</button>` : '')), 'Nada lançado para o mês.', '')}
        ${col('Pagas', lst(pP, p => linha(p.pago, p.desc, p.fornecedor !== '—' ? p.fornecedor : '', p.valor)), 'Nada pago no mês.', 'bad')}</div></div>
      <p class="muted" style="text-align:center">Em ${nomeMes(M)}: recebido ${brl(entrou)} − pago ${brl(saiu)} = <strong class="${entrou - saiu < 0 ? 'bad' : 'good'}">${brl(entrou - saiu)}</strong></p>
      <div class="btns wrap" style="justify-content:center"><a class="btn" href="#programacao">Programação futura</a></div>`;
    },
    pis(sel) {
      if (sel === 'nova') return views.novaPi();
      const pi = D.pis.find(p => p.numero === sel);
      if (pi) {
        const docs = docsPi(pi), regra = exigidos(pi.orgao);
        const o = orgaoDe(pi.orgao);
        const outros = D.certidoes.map(c => c.nome).filter(n => !docs.includes(n));
        const linha = (n, on) => `<li><label class="pick"><input type="checkbox" data-doc="${esc(n)}" ${on ? 'checked' : ''}>
          <span>${esc(n)}${regra.includes(n) || (pi.avulsos || []).includes(n) ? '' : ' <span class="muted">(fora da regra)</span>'}${on && cert(n) && vencidasInternas(cert(n)).length ? `<div class="muted">Atualizar e anexar: ${vencidasInternas(cert(n)).map(i => esc(i.nome)).join(', ')}</div>` : ''}</span>
          ${cert(n) ? `<span class="tag ${situacao(n).cls}">${situacao(n).txt}</span>` : '<span class="tag">avulso</span>'}</label></li>`;
        const dst = destino(pi.cliente, pi.orgao);
        const px = proximo(pi), up = (tipo, txt, multi) => real() ? `<label class="btn up${multi === 'p' ? ' primary' : ''}">${txt}<input type="file" class="pi-up" data-tipo="${tipo}" accept="${tipo === 'print' ? 'image/*,application/pdf' : 'application/pdf,image/*'}" ${tipo === 'print' ? 'multiple' : ''} hidden></label>` : '';
        const mail = real() && dst.email ? `<a class="btn${px.cls === 'enviado' && pi.status !== 'enviada' ? ' primary' : ''}" href="mailto:${esc(dst.email)}?subject=${encodeURIComponent(assunto(pi))}&body=${encodeURIComponent(corpo(pi))}">Abrir e-mail</a>` : '';
        const et = etapasPi(pi), pg = et.pg, per = (pi.periodos || []).filter(x => x.inicio);
        const resumo = [
          [pi.valor ? brl(pi.valor) : '', per.length ? per.map(x => x.inicio === x.fim ? fmtData(x.inicio) : `${fmtData(x.inicio)} a ${fmtData(x.fim)}`).join(', ') : ''].filter(Boolean).join(' · '),
          pi.nf_solicitada ? `pedida em ${fmtData(pi.nf_solicitada)}` : 'pedida', pi.nf_numero ? `NF nº ${esc(pi.nf_numero)}` : 'NF anexada',
          pi.enviada ? `enviada em ${fmtData(pi.enviada)}` : 'enviada', pg.recebido ? `recebido em ${fmtData(pg.recebido)}${pg.valor ? ' · ' + brl(pg.valor) : ''}` : ''];
        const vai = [['Nota fiscal', !!pi.pasta.nf, pi.pasta.nf || 'falta anexar'], ['PDF da PI', !!docPi(pi), docPi(pi) ? docPi(pi).nome : 'não guardado'],
          ['Prints de veiculação', pi.pasta.prints.length > 0, pi.pasta.prints.length ? `${pi.pasta.prints.length} arquivo(s)` : 'falta anexar']]
          .map(([n, ok, t]) => `<li class="${ok ? 'ok' : 'todo'}"><span>${ok ? '✓' : '○'} ${n}</span><span class="muted">${esc(t)}</span></li>`).join('')
          + docs.map(n => `<li class="${cert(n) && situacao(n).cls === 'classificar' ? 'todo' : 'ok'}"><span>${cert(n) && situacao(n).cls === 'classificar' ? '○' : '✓'} ${esc(n)}</span>${cert(n) ? `<span class="tag ${situacao(n).cls}">${situacao(n).txt}</span>` : ''}</li>`).join('');
        const conteudo = [
          `${cartaoNf(pi)}`,
          `${et.avCad.length ? `<p class="pi-aviso">Falta no cadastro (vai em branco na ficha; dá para pedir assim mesmo): ${et.avCad.map(esc).join(' ')} <a href="#cadastros">Abrir Cadastros</a></p>` : ''}${cartaoPedidoNf(pi)}`,
          `<p class="muted" style="margin-top:0">A contabilidade emite a nota e manda de volta. Guarde o número e o PDF aqui (se a NF chegar por e-mail na caixa de entrada, ela é guardada na PI ao triar).</p>
            ${real() ? `<div class="form inline"><input id="nf-num" placeholder="Nº da NF" value="${esc(pi.nf_numero || '')}"><button id="nf-num-ok">Guardar nº</button></div>
            <div class="btns">${up('nf', pi.pasta.nf ? 'Trocar o PDF da NF' : '+ Anexar o PDF da NF', 'p')}</div>` : '<p class="muted">Demonstração.</p>'}`,
          `<p class="mini" style="margin-top:0"><strong>Vai junto no e-mail</strong></p><ul class="alerts vai">${vai}</ul>
            <div class="btns wrap">${up('print', '+ Anexar prints', pi.pasta.prints.length ? '' : 'p')}${px.docs ? '<a class="btn" href="#arquivo">Atualizar certidões</a>' : ''}</div>
            <details style="margin:8px 0"><summary class="muted">Trocar os documentos desta PI</summary><p class="muted">${o && o.mapeado ? 'Marcados pela regra do órgão.' : 'Órgão sem regra: tudo marcado.'}</p>
              <ul class="alerts">${docs.map(n => linha(n, true)).join('')}</ul>${outros.length ? `<details><summary>Incluir outro da biblioteca (${outros.length})</summary><ul class="alerts">${outros.map(n => linha(n, false)).join('')}</ul></details>` : ''}
              <label class="btn up">+ Anexar arquivo só nesta PI<input type="file" class="pi-up" data-tipo="avulso" accept="application/pdf,image/*" hidden></label></details>
            ${cartaoEnvio(pi)}${real() && pi.status !== 'enviada' ? '<p class="muted">Mandou por fora? <button class="link" id="pi-enviada">Marcar como enviada</button></p>' : ''}${real() && pi.status === 'enviada' ? '<p><button class="link" id="pi-desmarcar">Desmarcar envio</button></p>' : ''}`,
          real() ? `<div class="rp form"><input type="hidden" class="rp-data" value="${esc(String(pi.data || '').slice(0, 10))}"><div class="grid2">
              <label>Valor<input class="rp-val" inputmode="decimal" value="${pg.valor || pi.valor ? fmt(pg.valor || pi.valor) : ''}"></label>
              <label>Previsto para<input type="date" class="rp-prev" value="${esc(pg.previsto || '')}"></label>
              <label>Recebido em<input type="date" class="rp-rec" value="${esc(pg.recebido || '')}"></label></div>
              <div class="btns wrap">${pg.recebido ? '' : `<button class="primary" data-rp-hoje="${esc(pi.numero)}">Recebi hoje</button>`}<button data-rp="${esc(pi.numero)}">Guardar</button></div></div>` : '<p class="muted">Demonstração.</p>'];
        const ids = ['nf-card', 'pedido-nf-card', 'nf-chegou', 'envio-card', 'receber-card'];
        const blocos = ETAPAS.map((n, k) => et.feito[k] ? `<details class="card form passo feito" id="${ids[k]}"><summary><span class="ok">✓</span> <strong>${n}</strong> <span class="muted">${resumo[k] || ''}</span></summary>${conteudo[k]}</details>`
          : k === et.ativo ? `<section class="card form passo ativo" id="${ids[k]}"><h2 class="etapa"><span>${k + 1}</span> ${n}</h2>${conteudo[k]}</section>` : '').join('');
        return `${voltar('pis')}<h1>PI ${esc(pi.numero)}</h1><p class="sub">${esc(pi.orgao)} · ${esc(pi.cliente)}</p>
        ${stepper(et)}
        ${et.ativo < 0 ? '<div class="card destaque" style="margin-bottom:12px"><strong>Processo concluído.</strong> <span class="muted">PI paga e documentos enviados.</span></div>' : ''}
        ${blocos}
        ${real() ? '<div style="margin-top:24px;text-align:center"><button class="link perigo" id="pi-excluir">Excluir esta PI</button></div>' : ''}`;
      }
      leituraPi = null; // a tela de Envios sempre começa limpa: nada de leitura antiga
      const LP = window.LeitorPI;
      const chegaram = D.entrada.map((e, i) => ({ e, k: e.id || 'i' + i })).filter(({ e }) => !e.feito && LP && LP.ehPi([e.assunto, e.nome, e.texto, e.corpo].join(' ')));
      const todas = D.pis.map(p => ({ p, et: etapasPi(p) })), andamento = todas.filter(x => x.et.ativo >= 0).sort((a, b) => a.et.ativo - b.et.ativo || String(a.p.data).localeCompare(String(b.p.data)));
      const concluidas = todas.filter(x => x.et.ativo < 0);
      const cartaoPi = ({ p, et }) => `<div class="card pilinha"><a class="pilink" href="#pis/${encodeURIComponent(p.numero)}"><div class="head" style="margin:0"><div><strong>PI ${esc(p.numero)}</strong> · ${esc(p.orgao)}<div class="muted">${esc(p.cliente)}${p.valor ? ' · ' + brl(p.valor) : ''}</div></div>${et.ativo >= 0 ? `<span class="btn${et.ativo === 1 ? ' primary' : ''}">${BOTAO_ETAPA[et.ativo]}</span>` : ''}</div>${stepper(et, true)}</a>${et.ativo >= 0 ? `<div class="pi-x"><button type="button" class="link perigo" data-pi-x="${esc(p.id || '')}" data-num="${esc(p.numero)}">Excluir</button></div>` : ''}</div>`;
      return `<h1>Envios</h1><p class="sub">Suba a PI que a agência mandou. A plataforma lê, você completa o que faltar e segue os passos.</p>
      <div class="card form passo ativo" style="margin:12px 0"><h2 class="etapa"><span>1</span> Incluir uma PI nova</h2>
        <ol class="stepper fluxo-topo">${ETAPAS.map((n, k) => `<li class="${k === 0 ? 'ativo' : ''}"><b>${k + 1}</b><span>${n}</span></li>`).join('')}</ol>
        <div class="btns wrap"><label class="btn up primary">Subir o PDF da PI<input type="file" id="lp-file" accept="application/pdf" hidden></label></div>
        ${chegaram.length ? `<p class="mini"><strong>Chegaram por e-mail (${chegaram.length})</strong></p><ul class="alerts">${chegaram.map(({ e, k }) => `<li class="todo"><div>${esc(e.nome)}<div class="muted">${e.de ? 'de ' + esc(e.de) : ''}</div></div><a class="btn primary" href="#lerpi/${esc(k)}">Ler</a></li>`).join('')}</ul>` : ''}
        <p class="muted" style="margin-bottom:0">Veio escrita no e-mail? <a href="#lerpi/novo">Colar o texto</a> · <a href="#pis/nova">Cadastrar à mão</a></p></div>
      ${andamento.length ? `<details style="margin-top:12px"><summary><strong>Em andamento (${andamento.length})</strong> <span class="muted">PIs já incluídas que ainda não terminaram</span></summary>${andamento.map(cartaoPi).join('')}
        ${nfsParaPedir().length > 1 ? `<p><a class="btn" href="#nfs">Pedir as ${nfsParaPedir().length} NFs prontas num e-mail só</a></p>` : ''}</details>` : ''}
      ${concluidas.length ? `<details style="margin-top:12px"><summary><strong>Concluídas (${concluidas.length})</strong></summary>${concluidas.map(cartaoPi).join('')}</details>` : ''}`;
    },
    // ---- PI da agência: ler, conferir e consolidar os dados da NF ----
    lerpi(sel) {
      const LP = window.LeitorPI;
      if (sel && sel !== 'novo') {
        const i = D.entrada.findIndex((x, j) => (x.id || 'i' + j) === sel), e = D.entrada[i];
        if (e && (!leituraPi || leituraPi.chave !== sel)) {
          if (real() && e.caminho && e.texto == null) return `${voltar('entrada')}<h1>Ler PI</h1><p class="muted">Lendo o PDF… volte em alguns segundos.</p>`;
          leituraPi = { chave: sel, entrada: e, de: e.de, assunto: e.assunto, nome: e.nome, texto: e.texto || '', corpo: e.corpo || '' };
        }
      }
      if (sel === 'novo' && leituraPi && leituraPi.entrada) leituraPi = null;
      const lp = leituraPi, dis = real() ? '' : 'disabled title="Demonstração"';
      const pendentes = D.entrada.map((e, i) => ({ e, k: e.id || 'i' + i })).filter(({ e }) => !e.feito && LP.ehPi([e.assunto, e.nome, e.texto, e.corpo].join(' ')));
      const topo = `${voltar('pis')}<h1>Ler PI da agência</h1><p class="sub">A plataforma lê o pedido de inserção (cada agência manda de um jeito), monta a ficha da NF e você só confere. Cada correção vira regra daquela agência.</p>`;
      const origem = `<details class="card form" style="margin-bottom:12px"${lp ? '' : ' open'}><summary><strong>${lp ? 'Ler outra PI' : 'De onde vem a PI'}</strong></summary>
        ${pendentes.length ? `<p class="mini"><strong>Na caixa de entrada</strong></p><ul class="alerts">${pendentes.map(({ e, k }) => `<li class="todo"><div>${esc(e.nome)}<div class="muted">${e.de ? 'de ' + esc(e.de) : ''}${e.assunto ? ' · ' + esc(e.assunto) : ''}</div></div><a class="btn" href="#lerpi/${esc(k)}">Ler</a></li>`).join('')}</ul>`
          : '<p class="muted">Nenhuma PI esperando na caixa de entrada. As que chegam por e-mail aparecem aqui.</p>'}
        <label class="btn up">Subir o PDF da PI<input type="file" id="lp-file" accept="application/pdf" hidden></label>
        <details style="margin-top:8px"><summary>Ou colar o texto (corpo do e-mail, WhatsApp)</summary><label>Texto da PI<textarea id="lp-txt" rows="6" placeholder="Cole aqui o pedido de inserção"></textarea></label>
          <label>E-mail de quem mandou <span class="muted">(ajuda a achar a agência)</span><input id="lp-de" inputmode="email"></label><div class="btns"><button id="lp-ler">Ler</button></div></details></details>`;
      if (!lp) return topo + origem;
      const r = lp.r = LP.ler({ de: lp.de, assunto: lp.assunto, texto: lp.texto, corpo: lp.corpo },
        { empresa: empDados(), agencias: D.agencias, orgaos: D.orgaos, aprendido: Object.fromEntries(D.agencias.map(a => [a.nome, a.leitura || {}])), hoje: iso(today) });
      const fonte = (k, txt) => { const f = r.fontes[k]; return f ? `<small class="lido">lido: «${esc(f.length > 90 ? f.slice(0, 90) + '…' : f)}»</small>` : `<small class="nao-lido">${txt || 'não achei na PI: confira'}</small>`; };
      const ex = r.numero && D.pis.find(p => p.numero === r.numero);
      const outros = r.outros.concat([{}]), pers = r.periodos.length ? r.periodos : [{}];
      const opc = (lista, atual) => `<option value="">— escolha —</option>${lista.map(x => `<option ${x.nome === atual ? 'selected' : ''}>${esc(x.nome)}</option>`).join('')}`;
      const base = r.valor_bruto && r.valor_liquido ? `<div class="seg wrap" role="group" style="margin:6px 0">${[['bruto', 'Bruto', r.valor_bruto], ['liquido', 'Líquido', r.valor_liquido]].map(([k, n, v]) =>
        `<button type="button" data-lp-base="${fmt(v)}" class="${r.valor_base === k ? 'on' : ''}">${n} ${brl(v)}</button>`).join('')}</div>` : '';
      return `${topo}${origem}
      <div class="card form" id="lp-ficha" style="margin-bottom:12px">
        <div class="head" style="margin:0"><strong>Ficha da PI</strong><span class="tag ${r.faltando.length ? 'pendente' : 'enviado'}">${r.faltando.length ? `conferir: ${esc(r.faltando.join(', '))}` : 'tudo lido'}</span></div>
        <p class="muted" style="margin-top:4px">${esc(lp.nome || 'texto colado')}${lp.de ? ' · de ' + esc(lp.de) : ''}${r.aprendidas ? ` · ${r.aprendidas} regra(s) que esta agência já ensinou` : ''}</p>
        ${r.ehPi ? '' : '<p class="bad">Não parece um pedido de inserção. Confira se é o arquivo certo.</p>'}
        <label>Número da PI<input id="lp-num" value="${esc(r.numero || '')}">${fonte('numero')}</label>
        <p class="muted" id="lp-existe" ${ex ? '' : 'hidden'}>Esta PI já está cadastrada: ao confirmar, ela é atualizada com esta ficha.</p>
        <div class="grid2"><label>Agência<input id="lp-ag" list="dl-ag" value="${esc(r.agencia || '')}" placeholder="digite ou escolha" autocomplete="off"><datalist id="dl-ag">${D.agencias.filter(x => !LP.ehPropria(x, empDados())).map(x => `<option value="${esc(x.nome)}">`).join('')}</datalist>${fonte('agencia', 'não reconheci: digite o nome (se for nova, é cadastrada ao confirmar)')}</label>
          <label>Cliente (órgão, tomador da NF)<input id="lp-org" list="dl-org" value="${esc(r.orgao || '')}" placeholder="digite ou escolha" autocomplete="off"><datalist id="dl-org">${D.orgaos.filter(x => !LP.ehPropria(x, empDados())).map(x => `<option value="${esc(x.nome)}">`).join('')}</datalist>${r.orgao ? fonte('orgao') : `<small class="nao-lido">${r.orgao_lido ? `na PI está «${esc(r.orgao_lido)}»: escolha o cadastro (a plataforma aprende)` : 'não achei o cliente: escolha'}</small>`}</label></div>
        <div class="grid2"><label>Proposta<input id="lp-proposta" value="${esc(r.proposta || '')}">${r.proposta ? fonte('proposta') : ''}</label>
          <label>Projeto<input id="lp-projeto" value="${esc(r.projeto || '')}">${r.projeto ? fonte('projeto') : ''}</label>
          <label>Nº do negócio<input id="lp-negocio" value="${esc(r.negocio || '')}">${r.negocio ? fonte('negocio') : ''}</label></div>
        <p class="mini"><strong>Outros números</strong> <span class="muted">(empenho, contrato, autorização…: todos vão na NF)</span></p>
        <div id="lp-outros">${outros.map(x => `<div class="grid2 lp-outro"><label>Nome<input class="lp-or" value="${esc(x.rotulo || '')}" placeholder="ex.: Empenho"></label><label>Número<input class="lp-ov" value="${esc(x.valor || '')}">${x.valor ? fonte('outros:' + x.valor) : ''}</label></div>`).join('')}</div>
        <button type="button" class="link" id="lp-mais-outro">+ outro número</button>
        <label style="margin-top:8px">Campanha / descrição da mídia<input id="lp-camp" value="${esc(r.campanha || '')}">${fonte('campanha', 'sem campanha na PI (opcional)')}</label>
        <p class="mini"><strong>Períodos de veiculação</strong> ${fonte('periodos')}</p>
        <div id="lp-pers">${pers.map(x => `<div class="grid2 lp-per"><label>De<input type="date" class="lp-ini" value="${esc(x.inicio || '')}"></label><label>Até<input type="date" class="lp-fim" value="${esc(x.fim || '')}"></label></div>`).join('')}</div>
        <button type="button" class="link" id="lp-mais-per">+ outro período</button>
        <p class="mini" style="margin-top:8px"><strong>Valor da NF</strong></p>${base}
        <label><input id="lp-valor" inputmode="decimal" value="${r.valor ? fmt(r.valor) : ''}" placeholder="ex.: 2.250,00" aria-label="Valor da NF">${r.valor_base ? fonte('valor_' + r.valor_base) : fonte('valor_bruto')}</label>
        ${r.desconto ? `<p class="muted">Desconto/comissão da agência na PI: ${brl(r.desconto)}.</p>` : ''}${r.avisoValor ? `<p class="bad">${esc(r.avisoValor)}</p>` : ''}
        <div id="lp-prev"></div>
        <div class="btns"><button class="primary" id="lp-ok" ${dis}>Confirmar e seguir para Pedir a NF</button></div>
        <p class="muted">O arquivo da PI fica na pasta da PI e volta para a agência no processo, junto com a NF, as certidões e os prints.</p></div>
      ${r.pares.length ? `<details class="card"><summary><strong>Tudo que foi lido no documento</strong> <span class="muted">(${r.pares.length})</span></summary><p class="muted">Algum número ficou de fora da ficha? Toque em "+ na NF".</p>
        <table>${r.pares.map(p => `<tr><td>${esc(p.rotulo)}</td><td>${esc(p.valor)}</td><td class="num">${/\d/.test(p.valor) ? `<button class="link" data-lp-add="${esc(p.rotulo)}|${esc(LP.refDe(p.valor) || p.valor)}">+ na NF</button>` : ''}</td></tr>`).join('')}</table></details>` : ''}`;
    },
    nfs() {
      const e = empDados(), ab = D.pis.filter(p => !p.pasta.nf && p.status !== 'enviada');
      const conf = p => NFx.conferir(p, orgaoDe(p.orgao) || {}, e);
      const pedidas = ab.filter(p => p.nf_status === 'solicitada'), resto = ab.filter(p => p.nf_status !== 'solicitada');
      const prontas = resto.filter(p => !conf(p).length), faltam = resto.filter(p => conf(p).length);
      const txt = pedidoNfs(prontas), esc2 = e.email_escritorio || '';
      const cartao = (p, tag) => `<details class="card" style="margin-bottom:8px"><summary><strong>PI ${esc(p.numero)}</strong> · ${esc(p.orgao)} <span class="muted">· ${esc(p.cliente)}${p.valor ? ' · ' + brl(p.valor) : ''}</span> ${tag}</summary>
        ${conf(p).length ? `<ul class="alerts">${conf(p).map(a => `<li class="bad">${esc(a)}</li>`).join('')}</ul>` : ''}
        <pre class="mail" id="nf-f-${esc(p.id || p.numero)}">${esc(NFx.ficha(p, orgaoDe(p.orgao), agenciaDe(p.cliente), e))}</pre>
        <div class="btns wrap"><button data-copiar="nf-f-${esc(p.id || p.numero)}">Copiar ficha</button><a class="btn" href="#pis/${encodeURIComponent(p.numero)}">${p.nf_status === 'solicitada' ? 'Abrir a PI (anexar a NF)' : conf(p).length ? 'Abrir a PI e completar' : 'Abrir a PI'}</a></div></details>`;
      const bloco = (n, t, l, tag, vazio) => `<h2 class="etapa"><span>${n}</span> ${t} <small class="muted">(${l.length})</small></h2>${l.length ? l.map(p => cartao(p, tag(p))).join('') : `<p class="muted">${vazio}</p>`}`;
      return `${voltar('pis')}<h1>Notas a emitir</h1><p class="sub">A NF de cada PI, consolidada a partir da própria PI, para a contabilidade emitir. Ninguém redigita: números, período, tomador, intermediário e valor saem da ficha.</p>
      <div class="grid"><div class="card kpi"><div class="label">Prontas para pedir</div><div class="value">${prontas.length}</div></div>
        <div class="card kpi"><div class="label">Faltam dados</div><div class="value ${faltam.length ? 'bad' : ''}">${faltam.length}</div></div>
        <div class="card kpi"><div class="label">Pedidas, esperando a NF</div><div class="value">${pedidas.length}</div></div></div>
      <div class="card form" style="margin:12px 0"><strong>Pedir à contabilidade</strong>
        ${prontas.length ? `<p class="muted">${prontas.length} ficha(s) num pedido só, para ${esc2 ? esc(esc2) : 'o escritório (cadastre o e-mail em Cadastros › Dados da empresa)'}.</p>
          <details><summary>Ver o pedido</summary><pre class="mail" id="nfs-pedido">${esc(txt)}</pre></details>
          <div class="btns wrap"><a class="btn primary" data-nfs-pedir="${esc(prontas.map(p => p.id || '').join(','))}" href="mailto:${esc(esc2)}?subject=${encodeURIComponent(`Emissão de NF - ${prontas.length} PI(s) - ${e.nome || e.razao_social || ''}`)}&body=${encodeURIComponent(txt)}">Pedir por e-mail</a>
            <a class="btn" data-nfs-pedir="${esc(prontas.map(p => p.id || '').join(','))}" href="https://wa.me/?text=${encodeURIComponent(txt)}" target="_blank" rel="noopener">Pedir no WhatsApp</a><button data-copiar="nfs-pedido">Copiar</button></div>
          <p class="muted">Ao pedir, essas PIs passam para "pedidas". Quando a NF chegar, anexe o PDF na PI (ou mande para a caixa de entrada).</p>`
          : '<p class="muted" style="margin:6px 0 0">Nenhuma nota pronta para pedir agora.</p>'}
        <p class="muted">A contabilidade também pode entrar aqui com login próprio e ver esta lista direto.</p></div>
      <div class="btns wrap" style="margin:0 0 8px"><a class="btn" href="#lerpi/novo">Ler PI da agência</a></div>
      ${bloco(1, 'Prontas para pedir', prontas, () => '<span class="tag enviado">pronta</span>', 'Nada aqui.')}
      ${bloco(2, 'Faltam dados', faltam, p => `<span class="tag classificar">${conf(p).length} pendência(s)</span>`, 'Nenhuma PI com dado faltando.')}
      ${bloco(3, 'Pedidas, esperando a NF', pedidas, p => `<span class="tag pendente">pedida ${p.nf_solicitada ? 'em ' + fmtData(p.nf_solicitada) : ''}</span>`, 'Nenhuma.')}`;
    },
    // ---- A receber por PI: as três datas (PI recebida, veiculação, pagamento), guardadas por mês ----
    recebiveis(sel) {
      const atual = iso(today).slice(0, 7), lista = D.pis.filter(p => p.data);
      const meses = []; const ini = lista.map(p => String(p.data).slice(0, 7)).filter(m => m <= atual).reduce((x, y) => (y < x ? y : x), atual);
      for (let m = ini; m <= atual;) { meses.unshift(m); const [y, mm] = m.split('-').map(Number); m = mm === 12 ? `${y + 1}-01` : `${y}-${String(mm + 1).padStart(2, '0')}`; }
      const abertas = sel === 'abertas', M = !abertas && sel && meses.includes(sel) ? sel : abertas ? null : atual;
      const doMes = abertas ? lista.filter(p => !pagamentoPi(p).recebido).sort((a, b) => String(a.data).localeCompare(String(b.data)))
        : lista.filter(p => String(p.data).slice(0, 7) === M).sort((a, b) => String(a.data).localeCompare(String(b.data)));
      const fim = p => (p.periodos || []).filter(x => x.inicio).map(x => x.fim || x.inicio).sort().pop(), comeco = p => (p.periodos || []).filter(x => x.inicio).map(x => x.inicio).sort()[0];
      const hoje = iso(today), dd = s => s ? `${dt(s)}/${String(s).slice(2, 4)}` : '';
      const soma = l => l.reduce((a, p) => a + (+p.valor || pagamentoPi(p).valor || 0), 0);
      const pagas = doMes.filter(p => pagamentoPi(p).recebido), veic = doMes.filter(p => fim(p) && fim(p) < hoje);
      const cartao = p => { const pg = pagamentoPi(p), doc = docPi(p), c0 = comeco(p), c1 = fim(p), v = +p.valor || pg.valor || 0;
        const stVeic = !c0 ? ['classificar', 'sem período'] : c1 < hoje ? ['enviado', 'veiculada'] : c0 > hoje ? ['pendente', 'a veicular'] : ['pendente', 'veiculando'];
        const stPag = pg.recebido ? ['enviado', 'recebido'] : pg.previsto && pg.previsto < hoje ? ['classificar', 'atrasado'] : ['pendente', pg.previsto ? 'previsto' : 'a receber'];
        const dias = pg.recebido && c1 ? Math.round((new Date(pg.recebido + 'T12:00:00') - new Date(c1 + 'T12:00:00')) / 864e5) : null;
        return `<div class="card rp" style="margin-bottom:10px"><div class="head" style="margin:0"><div><strong><a href="#pis/${encodeURIComponent(p.numero)}">PI ${esc(p.numero)}</a></strong> · ${esc(p.orgao)}<div class="muted">${esc(p.cliente)}${v ? ' · ' + brl(v) : ''}</div></div></div>
          <div class="rp-datas">
            <div><span class="muted mini">1 · PI recebida</span><strong>${dd(p.data)}</strong>${doc ? `<div class="mini">${real() && doc.arquivo ? `<button class="link" data-ver="${esc(doc.arquivo)}">${esc(doc.nome)}</button>` : esc(doc.nome)}</div>` : `<div class="mini nao-lido">documento da PI não anexado</div>`}</div>
            <div><span class="muted mini">2 · Veiculação</span><strong>${c0 ? (c0 === c1 ? dd(c0) : `${dd(c0)} a ${dd(c1)}`) : '—'}</strong>${(p.periodos || []).filter(x => x.inicio).length > 1 ? `<div class="mini muted">${p.periodos.length} períodos</div>` : ''}<span class="tag ${stVeic[0]}">${stVeic[1]}</span></div>
            <div><span class="muted mini">3 · Pagamento</span><strong>${pg.recebido ? dd(pg.recebido) : pg.previsto ? 'prev. ' + dd(pg.previsto) : '—'}</strong>${dias != null ? `<div class="mini muted">${dias} dia(s) depois da veiculação</div>` : ''}<span class="tag ${stPag[0]}">${stPag[1]}</span></div></div>
          ${real() ? `<details class="form"><summary class="muted">Ajustar datas</summary><div class="grid2">
            <label>PI recebida em<input type="date" class="rp-data" value="${esc(String(p.data).slice(0, 10))}"></label>
            <label>Pagamento previsto<input type="date" class="rp-prev" value="${esc(pg.previsto || '')}"></label>
            <label>Pagamento recebido em<input type="date" class="rp-rec" value="${esc(pg.recebido || '')}"></label>
            <label>Valor recebido<input class="rp-val" inputmode="decimal" value="${v ? fmt(pg.valor || v) : ''}"></label></div>
            <p class="muted">O período de veiculação vem da ficha da NF, na <a href="#pis/${encodeURIComponent(p.numero)}">tela da PI</a>.</p>
            <div class="btns"><button class="primary" data-rp="${esc(p.numero)}">Guardar</button>${pg.recebido ? '' : `<button data-rp-hoje="${esc(p.numero)}">Recebi hoje</button>`}</div></details>` : ''}</div>`; };
      return `${voltar('painel')}<h1>A receber por PI</h1><p class="sub">As três datas de cada PI: quando a agência mandou a PI, quando o serviço foi prestado (veiculação) e quando o pagamento entrou. Cada mês guarda as PIs recebidas nele, como no Arquivo.</p>
      <div class="card form" style="margin-bottom:12px"><label>Mês (em que a PI chegou)<select id="rp-mes"><option value="abertas" ${abertas ? 'selected' : ''}>Todas sem pagamento, de qualquer mês</option>${meses.map(m => `<option value="${m}" ${m === M ? 'selected' : ''}>${nomeMes(m)}${m === atual ? ' (mês atual)' : ''}</option>`).join('')}</select></label></div>
      <div class="grid"><div class="card kpi"><div class="label">PIs ${abertas ? 'sem pagamento' : 'recebidas em ' + nomeMes(M)}</div><div class="value">${doMes.length}</div><div class="label">${brl(soma(doMes))}</div></div>
        <div class="card kpi"><div class="label">Já veiculadas</div><div class="value">${veic.length}</div></div>
        <div class="card kpi"><div class="label">Pagas</div><div class="value good">${pagas.length}</div><div class="label">${brl(soma(pagas))}</div></div>
        <div class="card kpi"><div class="label">Falta receber</div><div class="value ${doMes.length - pagas.length ? 'bad' : ''}">${brl(soma(doMes) - soma(pagas))}</div></div></div>
      <div style="margin-top:12px">${doMes.length ? doMes.map(cartao).join('') : `<p class="muted">${abertas ? 'Nenhuma PI esperando pagamento.' : `Nenhuma PI recebida em ${nomeMes(M)}.`}</p>`}</div>`;
    },
    // ---- Programação: recebimentos e pagamentos futuros, mês a mês (entradas − saídas, sem saldo bancário) ----
    programacao() {
      const hoje = iso(today), mesAtual = hoje.slice(0, 7), dd = s => `${dt(s)}/${String(s).slice(2, 4)}`;
      // Entradas: recebíveis em aberto (com a PI, quando houver) e PIs com valor ainda sem recebível lançado
      const recs = (D.recebiveis || D.receber).filter(r => !r.recebido).map(r => { const p = D.pis.find(x => (r.pi_id && x.id === r.pi_id) || (!r.pi_id && new RegExp(`\\bPI\\s*${String(x.numero).replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')}\\b`, 'i').test(r.ref || '')));
        return { d: r.venc, v: +r.valor, txt: p ? `PI ${p.numero} · ${p.orgao}` : `${r.cliente}${r.ref ? ' · ' + r.ref : ''}`, sub: p ? p.cliente : '', h: p ? '#pis/' + encodeURIComponent(p.numero) : '#painel' }; });
      const semData = D.pis.filter(p => { const g = pagamentoPi(p); return p.valor && !g.previsto && !g.recebido; });
      const pags = abertas().map(p => ({ d: p.venc, v: +p.valor, txt: p.desc, sub: p.categoria || '', h: '#painel' }));
      const meses = [...new Set(recs.concat(pags).map(x => (x.d < hoje ? mesAtual : x.d.slice(0, 7))))].sort();
      if (!meses.includes(mesAtual)) meses.unshift(mesAtual);
      let saldo = 0;
      const linha = (x, sinal) => `<li class="todo"><div><strong>${dd(x.d)}</strong>${x.d < hoje ? ' <span class="tag classificar">atrasado</span>' : ''} · <a href="${x.h}">${esc(x.txt)}</a>${x.sub ? `<div class="muted">${esc(x.sub)}</div>` : ''}</div><span class="${sinal > 0 ? 'good' : 'bad'}">${sinal > 0 ? '+' : '−'} ${brl(x.v)}</span></li>`;
      const blocos = meses.map(m => { const no = x => (x.d < hoje ? mesAtual : x.d.slice(0, 7)) === m;
        const e = recs.filter(no).sort((a, b) => a.d.localeCompare(b.d)), s = pags.filter(no).sort((a, b) => a.d.localeCompare(b.d));
        const te = e.reduce((a, x) => a + x.v, 0), ts = s.reduce((a, x) => a + x.v, 0), ini = saldo; saldo += te - ts;
        return `<details class="card" style="margin-bottom:10px"${m === mesAtual ? ' open' : ''}><summary><strong>${nomeMes(m)}</strong> <span class="good">+${brl(te)}</span> <span class="bad">−${brl(ts)}</span> <span class="muted">· resultado do mês: </span><strong class="${te - ts < 0 ? 'bad' : 'good'}">${brl(te - ts)}</strong></summary>
          <p class="muted" style="margin:6px 0">Acumulado desde hoje até o fim de ${nomeMes(m)}: <strong class="${saldo < 0 ? 'bad' : ''}">${brl(saldo)}</strong>.</p>
          <p class="mini"><strong>Recebimentos (${e.length})</strong></p>${e.length ? `<ul class="alerts">${e.map(x => linha(x, 1)).join('')}</ul>` : '<p class="muted">Nenhum previsto.</p>'}
          <p class="mini"><strong>Pagamentos (${s.length})</strong></p>${s.length ? `<ul class="alerts">${s.map(x => linha(x, -1)).join('')}</ul>` : '<p class="muted">Nenhum previsto.</p>'}</details>`; }).join('');
      const totE = recs.reduce((a, x) => a + x.v, 0), totS = pags.reduce((a, x) => a + x.v, 0);
      return `${voltar('painel')}<h1>Programação financeira</h1><p class="sub">O que vai entrar e o que vai sair, mês a mês, e o resultado (entradas menos saídas). Atrasados entram no mês atual.</p>
      <div class="grid">        <div class="card kpi"><div class="label">A receber (todos os meses)</div><div class="value good">${brl(totE)}</div></div>
        <div class="card kpi"><div class="label">A pagar (todos os meses)</div><div class="value bad">${brl(totS)}</div></div>
        <div class="card kpi"><div class="label">Entradas − saídas até ${nomeMes(meses[meses.length - 1])}</div><div class="value ${saldo < 0 ? 'bad' : ''}">${brl(saldo)}</div></div></div>
      <div style="margin-top:12px">${blocos}</div>
      ${semData.length ? `<div class="card"><strong>PIs sem previsão de recebimento (${semData.length})</strong><p class="muted">Têm valor, mas ainda não têm data prevista de pagamento: não entram na conta acima. Informe a data em <a href="#recebiveis/abertas">A receber por PI</a>.</p>
        <ul class="alerts">${semData.map(p => `<li class="todo"><div><a href="#pis/${encodeURIComponent(p.numero)}">PI ${esc(p.numero)} · ${esc(p.orgao)}</a><div class="muted">${esc(p.cliente)}</div></div><span>${brl(+p.valor)}</span></li>`).join('')}</ul></div>` : ''}
      <div class="btns wrap" style="margin-top:12px"><a class="btn" href="#recebiveis">A receber por PI</a><a class="btn" href="#painel/nova">Lançar conta</a></div>`;
    },
    novaPi() {
      return `${voltar('pis')}<h1>Nova PI</h1><p class="sub">Escolha o órgão e a plataforma junta os documentos certos e monta o e-mail.</p>
      <p class="card" style="margin:0 0 12px">Recebeu a PI da agência (PDF ou e-mail)? <a href="#lerpi/novo">Ler a PI</a>: a plataforma preenche os números, o período e o valor da NF.</p>
      <div class="card form"><label>Número da PI<input id="f-num" inputmode="numeric" placeholder="ex.: 10250"></label>
        <label>Cliente final (órgão)<select id="f-org">${D.orgaos.map(o => `<option>${esc(o.nome)}</option>`).join('')}</select></label>
        <label>Agência<select id="f-cli">${D.agencias.map(a => `<option>${esc(a.nome)}</option>`).join('')}</select></label>
        <details open><summary>Outros números (vão todos na NF)</summary><div class="grid2"><label>Proposta<input id="f-proposta"></label><label>Projeto<input id="f-projeto"></label>
          <label>Nº do negócio<input id="f-negocio"></label><label>Campanha<input id="f-campanha" placeholder="ex.: Mídia Sites Cursos Técnicos"></label></div></details>
        <label class="check"><input id="f-tudo" type="checkbox"> Enviar todos os documentos, mesmo os que o órgão não exige</label></div>
      <div id="f-out"></div>`;
    },
    arquivo() {
      const atual = iso(today).slice(0, 7), M = mesArq && mesArq <= atual ? mesArq : atual, agora = M === atual;
      const arqs = D.pis.flatMap(p => (p.pasta.arquivos || [{ tipo: 'nf', nome: p.pasta.nf }].concat(p.pasta.prints.map(n => ({ tipo: 'print', nome: n })))).filter(a => a.nome)
        .map(a => ({ ...a, pi: p, mes: a.competencia ? a.competencia.slice(0, 7) : String(p.data || iso(today)).slice(0, 7) })));
      // Meses com alguma coisa guardada, do mais antigo até o atual (sem buracos)
      const usados = D.certidoes.flatMap(c => [c].concat(c.historico || [])).map(mesDe).concat(arqs.map(a => a.mes), D.pis.filter(p => p.status === 'enviada').map(p => String(p.enviada || p.data || '').slice(0, 7)).filter(Boolean)).filter(m => m <= atual);
      const meses = []; for (let m = usados.reduce((x, y) => (y < x ? y : x), atual); m <= atual;) { meses.unshift(m); const [y, mm] = m.split('-').map(Number); m = mm === 12 ? `${y + 1}-01` : `${y}-${String(mm + 1).padStart(2, '0')}`; }
      const fimMes = m => { const [y, mm] = m.split('-').map(Number); return iso(new Date(y, mm, 0)); };
      // Versão de cada documento que valia na competência: a mais recente guardada até aquele mês
      const vigente = c => [c].concat(c.historico || []).filter(v => mesDe(v) <= M && (v.arquivo || v === c || !real())).sort((x, y) => mesDe(y).localeCompare(mesDe(x)) || String(y.criado || '').localeCompare(String(x.criado || '')))[0];
      const sitMes = v => !v.validade ? { cls: 'enviado', txt: 'sem validade' } : v.validade < M + '-01' ? { cls: 'classificar', txt: `vencida em ${dt(v.validade)}/${v.validade.slice(2, 4)}` }
        : v.validade < fimMes(M) ? { cls: 'pendente', txt: `venceu em ${dt(v.validade)}` } : { cls: 'enviado', txt: 'válida no mês' };
      const ver = x => real() && x.arquivo ? `<button class="link" data-ver="${esc(x.arquivo)}">ver</button>` : '';
      const hist = c => { const hs = (c.historico || []).filter(h => h.arquivo || !real()); return hs.length ? `<details class="hist"><summary>${hs.length} cópia(s) anteriores</summary>${[...hs].sort((x, y) => mesDe(y).localeCompare(mesDe(x))).map(h => `<div class="muted">${nomeMes(mesDe(h))} · ${h.validade ? 'válida até ' + dt(h.validade) + '/' + h.validade.slice(2, 4) : 'sem validade'}${h.descricao ? ' · ' + esc(h.descricao) : ''}${h.arquivo ? ` · ${ver(h)}` : ''}</div>`).join('')}</details>` : ''; };
      // Coluna "Vence": data grande, barra do tempo que resta (180 dias = cheia) e contagem
      const venceCel = (v, ref) => { if (!v) return '<td class="vence"><span class="muted">sem validade</span></td>';
        const n = ref ? Math.round((new Date(v + 'T12:00:00') - new Date(ref + 'T12:00:00')) / 864e5) : diasAte(v), cls = n < 0 ? 'classificar' : n <= 15 ? 'pendente' : n <= 30 ? 'atencao' : 'enviado';
        return `<td class="vence"><strong class="v-data ${cls}">${dt(v)}/${v.slice(2, 4)}</strong><span class="barra" aria-hidden="true"><i class="${cls}" style="width:${n < 0 ? 100 : Math.max(4, Math.min(100, Math.round(n / 1.8)))}%"></i></span>
          <span class="muted">${ref ? (n < 0 ? 'já vencida no mês' : 'válida no mês') : n < 0 ? `vencida há ${-n} d` : n === 0 ? 'vence hoje' : `faltam ${n} d`}</span></td>`; };
      // Coluna "Quem gera": a própria empresa ou terceiro (quem emite); em real, tocar troca
      const origemTag = nome => { const e = emissor(nome), t = `<span class="origem ${e.proprio ? 'proprio' : 'terceiro'}">${e.proprio ? '✎ ' + esc(e.txt) : '⇲ Terceiro'}</span>${e.proprio ? '' : `<div class="muted mini">${esc(e.quem)}</div>`}`;
        return real() ? `<button type="button" class="link origem-bt" data-emissor="${esc(nome)}" data-atual="${e.proprio ? 'proprio' : 'terceiro'}" title="Tocar para trocar entre gerado pela empresa e terceiro">${t}</button>` : t; };
      const cabec = `<thead><tr><th>Documento</th><th class="hide-sm">Quem gera</th><th>Vence</th><th class="num">Situação</th></tr></thead>`;
      const descr = d => d && d.descricao ? `<div class="desc-doc">${esc(d.descricao)}</div>` : '';
      const situ = c => { const s = situacao(c.nome); return s.cls === 'enviado' && c.validade ? { cls: 'enviado', txt: 'em dia' } : s; };
      const linhasAgora = [...D.certidoes].sort((a, b) => (a.validade || '9').localeCompare(b.validade || '9')).map(c => `<tr><td><strong>${esc(c.nome)}</strong>${c.numero ? `<div class="muted">${esc(c.numero)}</div>` : ''}${descr(c)}<div class="so-sm">${origemTag(c.nome)}</div>
            ${!c.semArquivo && mesDe(c) < atual ? `<div class="muted">cópia guardada em ${nomeMes(mesDe(c))}</div>` : ''}${hist(c)}</td>
          <td class="hide-sm">${origemTag(c.nome)}</td>${venceCel(c.validade)}
          <td class="num"><span class="tag ${situ(c).cls}${/^(vencida há|vence em|em dia)/.test(situ(c).txt) ? ' dup' : ''}">${situ(c).txt}</span><div><button class="link" data-up="${esc(c.nome)}">atualizar</button>${ver(c) ? ' · ' + ver(c) : ''}</div></td></tr>
          ${(c.internas || []).map(i => `<tr class="sub-row"><td>↳ ${esc(i.nome)}${descr(i)}</td><td class="hide-sm">${origemTag(i.nome)}</td>${venceCel(i.validade)}<td class="num"><span class="tag dup ${sitData(i.validade).cls}">${i.validade && diasAte(i.validade) >= 0 ? (diasAte(i.validade) <= 15 ? 'vence logo' : 'em dia') : sitData(i.validade).txt}</span><div><button class="link" data-up="${esc(c.nome)}|${esc(i.nome)}">atualizar</button></div></td></tr>`).join('')}`).join('');
      const linhasMes = D.certidoes.map(c => { const v = vigente(c);
        return `<tr><td><strong>${esc(c.nome)}</strong><div class="muted">${v ? `cópia de ${nomeMes(mesDe(v))}` : 'nenhuma cópia guardada até este mês'}</div>${descr(v)}<div class="so-sm">${origemTag(c.nome)}</div></td>
          <td class="hide-sm">${origemTag(c.nome)}</td>${v ? venceCel(v.validade, fimMes(M)) : '<td class="vence"><span class="muted">—</span></td>'}
          <td class="num">${v ? `<span class="tag ${sitMes(v).cls}">${sitMes(v).txt}</span>` : '<span class="tag classificar">falta</span>'}<div>${v && ver(v) ? ver(v) + ' · ' : ''}<button class="link" data-up="${esc(c.nome)}" data-comp="${M}">guardar cópia de ${nomeMes(M)}</button></div></td></tr>`; }).join('');
      const nProprios = D.certidoes.filter(c => emissor(c.nome).proprio).length;
      // NFs por cliente; prints por cliente e, dentro dele, por PI
      const doMes = tipo => arqs.filter(a => a.tipo === tipo && a.mes === M);
      const grupos = l => [...new Set(l.map(a => a.pi.orgao))].sort().map(o => [o, l.filter(a => a.pi.orgao === o)]);
      const item = a => `<li class="todo"><div>${esc(a.nome)}${a.descricao ? `<div class="desc-doc">${esc(a.descricao)}</div>` : ''}<div class="muted">PI ${esc(a.pi.numero)} · ${esc(a.pi.cliente)}</div></div>${ver(a)}</li>`;
      const nfs = doMes('nf'), prints = doMes('print'), avulsos = doMes('avulso');
      const vazio = `<p class="muted">Nada em ${nomeMes(M)}. NFs e prints entram pela tela de cada PI, no mês em que são anexados.</p>`;
      const blocoNf = nfs.length ? grupos(nfs).map(([o, l]) => `<p style="margin:12px 0 4px"><strong>${esc(o)}</strong> <span class="muted">(${l.length})</span></p><ul class="alerts">${l.map(item).join('')}</ul>`).join('') : vazio;
      const blocoPr = prints.length ? grupos(prints).map(([o, l]) => `<p style="margin:12px 0 4px"><strong>${esc(o)}</strong> <span class="muted">(${l.length})</span></p>${[...new Set(l.map(a => a.pi.numero))].map(n => { const da = l.filter(a => a.pi.numero === n);
          return `<details class="hist"><summary>PI ${esc(n)} · ${esc(da[0].pi.cliente)} · ${da.length} print(s)</summary><ul class="alerts">${da.map(a => `<li class="todo"><div>${esc(a.nome)}</div>${ver(a)}</li>`).join('')}</ul></details>`; }).join('')}`).join('') : vazio;
      // Processos enviados: cada PI enviada é uma pasta, no mês em que foi enviada
      const enviadas = D.pis.filter(p => p.status === 'enviada' && String(p.enviada || p.data || '').slice(0, 7) === M);
      const pasta = p => { const docs = docsPi(p);
        return `<details class="hist"><summary>PI ${esc(p.numero)} · ${esc(p.cliente)} · enviada em ${dt(String(p.enviada || p.data).slice(0, 10))}</summary>
          <ul class="alerts"><li><strong>E-mail:</strong> ${esc(assunto(p))}<div class="muted">para ${esc(destino(p.cliente, p.orgao).email || '—')}</div></li>
          <li><strong>Documentos (${docs.length}):</strong> <span class="muted">${docs.map(esc).join(', ') || '—'}</span></li>
          <li><strong>Nota fiscal:</strong> <span class="muted">${esc(p.pasta.nf || 'não anexada')}</span></li>
          <li><strong>Prints:</strong> <span class="muted">${p.pasta.prints.length ? p.pasta.prints.map(esc).join(', ') : 'nenhum'}</span></li></ul>
          <div class="btns"><button data-zip="${esc(p.numero)}">Baixar o processo (ZIP)</button><a class="btn" href="#pis/${encodeURIComponent(p.numero)}">Abrir a PI</a></div></details>`; };
      const blocoEnv = enviadas.length ? grupos(enviadas.map(p => ({ pi: p }))).map(([o, l]) => `<p style="margin:12px 0 4px"><strong>${esc(o)}</strong> <span class="muted">(${l.length})</span></p>${l.map(x => pasta(x.pi)).join('')}`).join('')
        : `<p class="muted">Nenhum processo enviado em ${nomeMes(M)}. A PI entra aqui quando é marcada como enviada.</p>`;
      const comCopia = D.certidoes.filter(c => agora ? !c.semArquivo : vigente(c)).length;
      const gavetas = [['g-cert', 'Certidões e registros', `${comCopia} de ${D.certidoes.length}`], ['g-env', 'Processos enviados', enviadas.length],
        ['g-nf', 'Notas fiscais', nfs.length], ['g-pr', 'Prints de veiculação', prints.length], ['g-out', 'Outros anexos', avulsos.length]];
      const gaveta = (id, n, titulo, corpo, aberta) => `<details class="card gaveta" id="${id}" style="margin-bottom:12px"${aberta ? ' open' : ''}><summary><span class="muted">Gaveta ${n}</span> <strong>${titulo}</strong> <span class="muted">· ${nomeMes(M)}</span></summary>${corpo}</details>`;
      return `<h1>Arquivo da empresa</h1><p class="sub">Um fichário: cada gaveta guarda um tipo de papel, separado por mês-competência. Escolha o mês para abrir as pastas de meses anteriores.</p>
      <div class="card form" style="margin-bottom:12px"><label>Competência<select id="arq-mes">${meses.map(m => `<option value="${m}" ${m === M ? 'selected' : ''}>${nomeMes(m)}${m === atual ? ' (mês atual)' : ''}</option>`).join('')}</select></label>
        <div class="fichario">${gavetas.map(([id, n, q], i) => `<button type="button" data-gaveta="${id}"><span class="muted">${i + 1}</span><strong>${n}</strong><span>${q}</span></button>`).join('')}</div></div>
      <div class="btns wrap" style="margin:0 0 12px"><a class="btn" href="#certidoes">Renovar certidões</a><a class="btn" href="#modelos">Documentos com timbrado</a></div>
      <div id="up-form"></div>
      ${gaveta('g-cert', 1, 'Certidões e registros', `<p class="muted" style="margin:8px 0 0"><span class="origem proprio">✎ ${nProprios} gerado(s) por ${esc(quemProprio())}</span> <span class="origem terceiro">⇲ ${D.certidoes.length - nProprios} de terceiros</span>${real() ? ' · toque na etiqueta para corrigir' : ''}</p>
        <table class="t-gaveta">${cabec}<tbody>${agora ? linhasAgora : linhasMes}</tbody></table>
        ${agora ? `<p class="muted">O certificado de registro (CERCA, CRC) tem validade própria, mas cada certidão listada nele vence antes. Certidão interna vencida precisa ir anexada atualizada junto com o certificado.</p>
        ${real() ? '<div class="form inline"><input id="td-nome" placeholder="Novo tipo de documento (ex.: Alvará)"><button id="td-ok">Adicionar</button></div>' : ''}` : `<p class="muted">Mostra a cópia que valia em ${nomeMes(M)}. Se faltar a do mês, guarde-a aqui; ela entra no histórico sem mudar a versão atual.</p>`}`, true)}
      ${gaveta('g-env', 2, 'Processos enviados', `<p class="muted" style="margin:8px 0 0">Por cliente; cada PI é uma pasta com o e-mail, os documentos, a NF e os prints que foram.</p>${blocoEnv}`, enviadas.length)}
      ${gaveta('g-nf', 3, 'Notas fiscais por cliente', blocoNf, nfs.length)}
      ${gaveta('g-pr', 4, 'Prints de veiculação por cliente e PI', blocoPr, false)}
      ${gaveta('g-out', 5, 'Outros anexos de PI', avulsos.length ? `<ul class="alerts">${avulsos.map(item).join('')}</ul>` : `<p class="muted">Nada em ${nomeMes(M)}.</p>`, false)}`;
    },
    cadastros() {
      // Todos os documentos do Arquivo numa lista só; o certificado de registro (CERCA, CRC) é um deles, marcado como tal
      const docsLib = [...D.certidoes.map(c => c.nome)].sort((x, y) => (ehRegistro(y) - ehRegistro(x)) || x.localeCompare(y));
      const dis = real() ? '' : 'disabled';
      const campoTexto = (pre, k, x) => `<details><summary class="muted">Texto próprio do e-mail (opcional)</summary>
          <label>Assunto<input id="${pre}-ass-${esc(k)}" value="${esc((x && x.assunto_email) || '')}" placeholder="${esc(NFx.ASSUNTO)}"></label>
          <label>Texto<textarea id="${pre}-txt-${esc(k)}" rows="6" placeholder="${esc(NFx.CORPO)}">${esc((x && x.texto_email) || '')}</textarea></label>
          <p class="muted">Vazio = usa o texto ${pre === 'og' ? 'da agência ou o padrão' : 'padrão da empresa'}. Campos: {pi} {orgao} {agencia} {proposta} {projeto} {negocio} {numeros} {campanha} {periodo} {valor} {nf} {empresa} {responsavel}.</p></details>`;
      const formOrg = o => { const k = o ? o.id || o.nome : 'novo', sel = o ? o.extras.concat(registrosDe(o)) : D.padrao, v = c => esc((o && o[c]) || '');
        return `<label>Nome curto<input id="og-nome-${esc(k)}" value="${esc(o ? o.nome : '')}" placeholder="ex.: Prefeitura de Dourados"></label>
        <details${o && !o.cnpj ? ' open' : ''}><summary class="muted">Dados do tomador da NF${o && o.cnpj ? '' : ' (faltam)'}</summary>
          <label>Nome empresarial<input id="og-razao-${esc(k)}" value="${v('razao_social')}" placeholder="como sai na NF"></label>
          <label>CNPJ<input id="og-cnpj-${esc(k)}" value="${v('cnpj')}" inputmode="numeric"></label>
          <label>Endereço<input id="og-end-${esc(k)}" value="${v('endereco')}"></label>
          <div class="grid2"><label>Município / UF<input id="og-mun-${esc(k)}" value="${v('municipio')}" placeholder="CAMPO GRANDE / MS"></label><label>CEP<input id="og-cep-${esc(k)}" value="${v('cep')}"></label></div>
          <label>E-mail do órgão (quando o processo vai direto)<input type="email" id="og-email-${esc(k)}" value="${v('email')}"></label></details>
        ${campoTexto('og', k, o)}
        <label class="check"><input type="radio" name="og-modo-${esc(k)}" value="lista" ${!o || o.mapeado ? 'checked' : ''}> Enviar só os documentos marcados</label>
        <label class="check"><input type="radio" name="og-modo-${esc(k)}" value="tudo" ${o && !o.mapeado ? 'checked' : ''}> Ainda não sei: enviar todas as certidões, mais o certificado de registro marcado</label>
        <p style="margin:12px 0 4px"><strong>Documentos exigidos</strong></p>
        <div class="docs-grid">${docsLib.map(n => `<label class="check"><input type="checkbox" data-og="${esc(k)}" value="${esc(n)}" ${sel.includes(n) ? 'checked' : ''}> ${esc(n)}${ehRegistro(n) ? ' <span class="muted">(certificado de registro)</span>' : ''}</label>`).join('')}</div>
        <div class="btns"><button class="primary" data-og-save="${esc(k)}" ${o && o.id ? `data-id="${o.id}"` : ''} ${dis}>Guardar</button>${o && o.id ? `<button class="link perigo" data-og-del="${o.id}" ${dis}>excluir</button>` : ''}</div>`; };
      const formAg = a => { const k = a ? a.id || a.nome : 'nova';
        return `<label>Nome<input id="ag-nome-${esc(k)}" value="${esc(a ? a.nome : '')}" placeholder="ex.: Agência X"></label>
        <label>CNPJ (sai na NF como "serviço intermediado por")<input id="ag-cnpj-${esc(k)}" value="${esc((a && a.cnpj) || '')}" inputmode="numeric"></label>
        <label>E-mail padrão (vale para todos os clientes sem contato próprio)<input type="email" id="ag-email-${esc(k)}" value="${esc(a ? a.padrao : '')}" placeholder="ex.: midia@agencia.com.br"></label>
        ${campoTexto('ag', k, a)}
        <div class="btns"><button class="primary" data-ag-save="${esc(k)}" ${a && a.id ? `data-id="${a.id}"` : ''} ${dis}>Guardar</button>${a && a.id ? `<button class="link perigo" data-ag-del="${a.id}" ${dis}>excluir</button>` : ''}</div>
        ${a ? `<p style="margin:16px 0 4px"><strong>Contato por cliente</strong></p><p class="muted" style="margin:0 0 8px">Quando a agência tem um atendente para um cliente, o e-mail da PI vai para ele.</p>
          <ul class="alerts">${a.atendentes.map(t => `<li class="todo"><div>${esc(t.cliente)}<div class="muted">${esc(t.nome || '')} ${esc(t.email)}</div></div>${real() && t.id ? `<button class="link perigo" data-at-del="${t.id}">remover</button>` : ''}</li>`).join('') || '<li class="muted">Nenhum: tudo vai para o e-mail padrão.</li>'}</ul>
          ${real() && a.id ? `<div class="form"><label>Cliente<select id="at-org-${a.id}">${D.orgaos.map(o => `<option value="${o.id}">${esc(o.nome)}</option>`).join('')}</select></label><label>Nome do atendente<input id="at-nome-${a.id}"></label><label>E-mail<input type="email" id="at-email-${a.id}"></label><div class="btns"><button data-at-add="${a.id}">+ Adicionar contato</button></div></div>` : ''}` : ''}`; };
      const e = empDados(), ve = c => esc(e[c] || '');
      const ce = (c, rot, ph, area) => area ? `<label>${rot}<textarea id="em-${c}" rows="4" placeholder="${esc(ph || '')}">${ve(c)}</textarea></label>` : `<label>${rot}<input id="em-${c}" value="${ve(c)}" placeholder="${esc(ph || '')}"></label>`;
      const formRem = r => { const k = r ? r.id : 'novo';
        return `<label>Nome que aparece<input id="rm-nome-${k}" value="${esc((r && r.nome) || '')}" placeholder="ex.: Roger · FATO67"></label>
          <label>E-mail<input type="email" id="rm-email-${k}" value="${esc((r && r.email) || '')}"></label>
          <div class="grid2"><label>Servidor<input id="rm-host-${k}" value="${esc((r && r.smtp_host) || 'smtp.gmail.com')}"></label><label>Porta<input id="rm-porta-${k}" inputmode="numeric" value="${esc((r && r.smtp_porta) || 465)}"></label></div>
          <label>Usuário (se for diferente do e-mail)<input id="rm-user-${k}" value="${esc((r && r.smtp_usuario) || '')}"></label>
          <label>Senha de app ${r && r.tem_senha ? '<span class="good">(guardada; digite só para trocar)</span>' : ''}<input type="password" id="rm-senha-${k}" autocomplete="new-password"></label>
          <div class="btns"><button class="primary" data-rm-save="${k}" ${r ? `data-id="${r.id}"` : ''} ${dis}>Guardar</button>${r && r.tem_senha ? `<button data-rm-teste="${r.id}">Testar</button>` : ''}${r ? `<button class="link perigo" data-rm-del="${r.id}">excluir</button>` : ''}</div>`; };
      return `<h1>Cadastros</h1><p class="sub">A base de tudo: quem são os clientes, o que cada um exige e para qual e-mail vai cada processo.</p>
      <h2 class="etapa">Empresa</h2>
      <details class="card form" style="margin-bottom:8px"${e.cnpj && e.dados_bancarios ? '' : ' open'}><summary><strong>Dados da empresa</strong> <span class="muted">NF, timbrado e e-mail</span></summary>
        ${ce('razao_social', 'Nome empresarial')}<div class="grid2">${ce('cnpj', 'CNPJ')}${ce('site', 'Site (vai na NF)', 'https://...')}</div>
        ${ce('endereco', 'Endereço')}<div class="grid2">${ce('municipio', 'Município / UF', 'Campo Grande/MS')}${ce('cep', 'CEP')}</div>
        <div class="grid2">${ce('telefone', 'Telefone')}${ce('email_contato', 'E-mail de contato')}</div>
        <div class="grid2">${ce('responsavel', 'Quem assina')}${ce('responsavel_cargo', 'Cargo', 'Sócio-administrador')}</div>
        ${ce('dados_bancarios', 'Dados bancários (fim da descrição da NF)', 'BANCO ..., AG ..., CONTA CORRENTE ..., CHAVE PIX ...', true)}
        ${ce('nf_codigo_nacional', 'Código de Tributação Nacional', '01.03.01 - ...')}${ce('nf_codigo_municipal', 'Código Complementar Municipal', '01.03.01.002 - ...')}
        ${ce('email_escritorio', 'E-mail para pedir a emissão da NF (escritório)')}
        <details><summary class="muted">Texto padrão do e-mail do processo</summary>${ce('assunto_email', 'Assunto', NFx.ASSUNTO)}${ce('texto_email', 'Texto', NFx.CORPO, true)}
          <p class="muted">Vale para todo cliente e agência sem texto próprio.</p></details>
        <div class="btns"><button class="primary" id="em-ok" ${dis}>Guardar</button></div></details>
      <details class="card form" style="margin-bottom:8px"><summary><strong>E-mails de envio</strong> <span class="muted">${(D.remetentes || []).map(r => esc(r.email)).join(', ') || 'nenhum'}</span></summary>
        <p class="muted" style="margin-top:0">De onde o processo sai quando você toca em "Enviar agora". Gmail: ative a verificação em duas etapas e crie uma <a href="https://myaccount.google.com/apppasswords" target="_blank" rel="noopener">senha de app</a>; cole aqui (a senha não aparece de novo para ninguém). E-mail do domínio (cPanel): servidor e porta 465 do provedor.</p>
        ${(D.remetentes || []).map(r => `<details class="card form" style="margin-bottom:8px"><summary><strong>${esc(r.email)}</strong> <span class="tag ${r.tem_senha ? 'enviado' : 'pendente'}">${r.tem_senha ? 'pronto' : 'falta a senha'}</span></summary>${formRem(r)}</details>`).join('')}
        <details><summary><strong>+ Novo e-mail de envio</strong></summary>${formRem(null)}</details></details>
      <div class="btns wrap" style="margin:0 0 8px"><a class="btn" href="#modelos">Documentos com timbrado</a><a class="btn" href="#certidoes">Onde emitir as certidões</a></div>
      <h2 class="etapa">Clientes (órgãos)</h2>
      <p class="muted" style="margin-top:0">CERCA e CRC são um documento só: o certificado de registro cadastral que o órgão emite depois de conferir um conjunto de certidões. Por isso aparece aqui como um dos documentos exigidos; as certidões que ele lista, com vencimentos próprios, ficam no Arquivo, dentro dele.</p>
      ${D.orgaos.map(o => `<details class="card form" style="margin-bottom:8px"><summary><strong>${esc(o.nome)}</strong> <span class="tag ${o.mapeado ? 'enviado' : 'pendente'}">${o.mapeado ? `${exigidos(o.nome).length} docs exigidos` : 'envia tudo'}</span></summary>${formOrg(o)}</details>`).join('')}
      <details class="card form" style="margin-bottom:8px"><summary><strong>+ Novo cliente</strong></summary>${formOrg(null)}</details>
      <h2 class="etapa">Agências</h2>
      ${D.agencias.map(a => `<details class="card form" style="margin-bottom:8px"><summary><strong>${esc(a.nome)}</strong> <span class="muted">${esc(a.padrao || 'sem e-mail')}</span>${manualDe(a.nome, '') || D.manuais.some(m => m.agencia === a.nome) ? ' <span class="tag enviado">manual</span>' : ''}</summary>${formAg(a)}</details>`).join('')}
      <details class="card form"><summary><strong>+ Nova agência</strong></summary>${formAg(null)}</details>
      <h2 class="etapa">Regras da caixa de entrada</h2>
      <div class="card">${(D.regras || []).length ? `<ul class="alerts">${D.regras.map(r => `<li class="todo"><div>${esc(r.padrao)}<div class="muted">→ ${esc(DESTINOS[r.destino])}${r.tipo_doc ? ' · ' + esc(r.tipo_doc) : ''}${r.descricao ? ' · ' + esc(r.descricao) : ''} · ${r.automatico ? 'faz sozinho' : `só sugere (${r.vezes}x)`}</div></div>${real() ? `<button class="link perigo" data-rg-del="${esc(r.id)}">remover</button>` : ''}</li>`).join('')}</ul>`
        : '<p class="muted" style="margin:0">Nenhuma ainda. Elas nascem das escolhas feitas na caixa de entrada.</p>'}</div>`;
    },
    entrada() {
      const tipos = D.certidoes.map(c => c.nome), mes = iso(today).slice(0, 7);
      const pis = D.pis.filter(p => p.status !== 'enviada').concat(D.pis.filter(p => p.status === 'enviada'));
      const card = (e, i) => { if (real() && e.caminho && e.texto == null) return `<div class="card lendo" style="margin-bottom:12px"><strong>${esc(e.nome)}</strong><p class="muted" style="margin:4px 0 0">${e.de ? 'de ' + esc(e.de) + ' · ' : ''}lendo o PDF…</p></div>`;
        const a = analiseDe(e), rem = R.remetente(e.de), regra = a.regra, sug = a.sugestao || '';
        const tiposOpc = [...new Set(tipos.concat(a.tipo && a.tipo !== 'Nota fiscal' ? [a.tipo] : []))];
        return `<div class="card form tri" data-i="${i}" data-dest="${sug}" style="margin-bottom:12px">
          <div style="display:flex;justify-content:space-between;gap:8px"><div><strong>${esc(e.nome)}</strong>
            <div class="muted">${e.de ? 'de ' + esc(e.de) + ' · ' : ''}${e.origem === 'email' ? 'por e-mail' : 'subido aqui'}${e.recebido ? ' · ' + dt(String(e.recebido).slice(0, 10)) : ''}</div>
            <p style="margin:6px 0 10px">${a.sugestao ? `Parece: <strong>${esc(a.motivo)}</strong>` : e.caminho ? '<span class="muted">Não reconhecido: escolha o destino.</span>' : `<span class="muted">${esc((e.texto || e.assunto || '').slice(0, 400))}</span>`}</p></div>
            ${real() && e.caminho ? `<button class="link" data-ver="${esc(e.caminho)}">ver</button>` : ''}</div>
          ${window.LeitorPI.ehPi([e.assunto, e.nome, e.texto, e.corpo].join(' ')) ? (() => { const lp = window.LeitorPI.ler(e, { agencias: D.agencias, orgaos: D.orgaos, hoje: iso(today) });
            return `<div class="pi-aviso"><strong>Parece um pedido de inserção${lp.numero ? ' · PI ' + esc(lp.numero) : ''}</strong>${lp.agencia || lp.orgao ? `<div class="muted">${esc([lp.agencia, lp.orgao].filter(Boolean).join(' · '))}</div>` : ''}<a class="btn primary" href="#lerpi/${esc(e.id || 'i' + i)}">Ler a PI e montar a NF</a></div>`; })() : ''}
          <div class="seg wrap" role="group">${Object.entries(DESTINOS).filter(([k]) => e.caminho || k === 'ignorar').map(([k, n]) => `<button type="button" data-dst="${k}" class="${k === sug ? 'on' : ''}">${k === 'ambos' ? 'Os dois' : n}</button>`).join('')}</div>
          <div class="f-doc"><label>Documento<select class="t-tipo">${tiposOpc.map(n => `<option ${n === a.tipo ? 'selected' : ''}>${esc(n)}</option>`).join('')}<option value="">Outro (novo tipo)…</option></select></label>
            <label class="t-novo" hidden>Nome do novo documento<input class="t-novo-n"></label>
            <label>Válido até<input type="date" class="t-val" value="${a.validade || ''}"></label>
            <label>Competência<input type="month" class="t-comp" value="${mes}" max="${mes}"></label></div>
          <div class="f-desc"><label>Descrição <span class="muted">(opcional)</span><input class="t-ddesc" maxlength="300" placeholder="ex.: certidão pedida pelo pregão 12/2026"></label></div>
          <div class="f-pag"><label>Descrição<input class="t-desc" value="${esc(a.descricao || '')}"></label>
            <label>Valor<input inputmode="decimal" class="t-valor" value="${a.valor ? fmt(a.valor) : ''}" placeholder="ex.: 1.450,00"></label>
            <label>Vencimento<input type="date" class="t-venc" value="${a.vencimento || ''}"></label></div>
          <div class="f-pi"><label>PI<select class="t-pi">${pis.map(p => `<option value="${esc(p.id || '')}">PI ${esc(p.numero)} · ${esc(p.orgao)}</option>`).join('')}</select></label>
            <label>Como<select class="t-pit"><option value="nf">Nota fiscal</option><option value="print">Print de veiculação</option><option value="avulso">Outro anexo</option></select></label></div>
          ${rem ? `<label class="check f-sempre"><input type="checkbox" class="t-sempre" ${regra && regra.automatico ? 'checked' : ''}> Daqui pra frente, fazer isso sozinho com o que vier de ${esc(rem)}</label>${regra ? `<p class="muted" style="margin:4px 0 0">Você já escolheu "${esc(DESTINOS[regra.destino])}" para este remetente ${regra.vezes} vez(es).</p>` : ''}` : ''}
          <div class="btns"><button class="primary t-ok" ${real() ? '' : 'disabled title="Demonstração"'}>Confirmar</button></div></div>`; };
      const lista = D.entrada.map((e, i) => (e.feito ? '' : card(e, i))).join('');
      return `${voltar('rotinas')}<h1>Caixa de entrada</h1><p class="sub">Documentos e cobranças que chegaram. A plataforma lê o PDF e sugere o destino; você confirma ou troca. Cada escolha vira regra para o mesmo remetente.</p>
      <div class="card form" style="margin-bottom:12px"><strong>Subir documento</strong><p class="muted">Certidão, boleto, DAS, nota fiscal, print… pode escolher vários de uma vez.</p>
        <label class="btn up primary">Escolher arquivos<input type="file" id="ent-up" accept="application/pdf,image/*" multiple hidden></label><div id="ent-out"></div></div>
      ${lista || '<p class="muted">Nada esperando triagem.</p>'}`;
    },
    certidoes() {
      const T = D.tiposDoc || [], tipo = n => T.find(t => t.tipo === n) || {}, e = empDados(), dis = real() ? '' : 'disabled';
      const lista = [...certidoesRenovaveis()].sort((a, b) => (a.semArquivo || !a.validade ? '0' : a.validade).localeCompare(b.semArquivo || !b.validade ? '0' : b.validade));
      const pend = paraRenovar();
      const linha = c => { const t = tipo(c.nome), st = situacao(c.nome);
        return `<div class="card" style="margin-bottom:8px"><div class="head" style="margin:0"><div><strong>${esc(c.nome)}</strong><div class="muted">${esc(t.como || '')}${t.validade_dias ? ` Costuma valer ${t.validade_dias} dias.` : ''}</div></div><span class="tag ${st.cls}">${st.txt}</span></div>
          <div class="btns wrap">${t.link ? `<a class="btn${pend.includes(c) ? ' primary' : ''}" href="${esc(t.link)}" target="_blank" rel="noopener">Emitir no site oficial</a>` : '<span class="muted">Sem link cadastrado ainda.</span>'}
            ${e.cnpj ? `<button data-copiar-txt="${esc(NFx.cnpjFmt(e.cnpj).replace(/\D/g, ''))}">Copiar CNPJ</button>` : ''}<button data-up="${esc(c.nome)}">Guardar a nova</button></div>
          <details class="form"><summary class="muted">Link e validade de costume</summary>
            <label>Link do site oficial<input id="td-link-${esc(c.nome)}" value="${esc(t.link || '')}" placeholder="https://..."></label>
            <label>Validade de costume (dias)<input id="td-dias-${esc(c.nome)}" inputmode="numeric" value="${esc(t.validade_dias || '')}"></label>
            <label>Como emitir (lembrete)<input id="td-como-${esc(c.nome)}" value="${esc(t.como || '')}"></label>
            <div class="btns"><button data-td-save="${esc(c.nome)}" ${dis}>Guardar</button></div></details></div>`; };
      return `${voltar('arquivo')}<h1>Renovação de certidões</h1>
      <p class="sub">Todo dia 1 esta lista vai para as Rotinas com as certidões que vencem nos próximos 30 dias, para nenhuma vencer no meio de um processo.</p>
      <div class="card destaque" style="margin-bottom:12px"><strong>${pend.length ? `${pend.length} para renovar agora` : 'Tudo válido pelos próximos 30 dias'}</strong>
        <p class="muted" style="margin:6px 0 0">Para cada uma: toque em "Emitir no site oficial", cole o CNPJ, resolva o "não sou robô" e baixe o PDF. Depois "Guardar a nova" (ou encaminhe o PDF para a caixa de entrada): a plataforma lê a validade sozinha e a nova versão passa a ir nos processos.</p></div>
      <div id="up-form"></div>
      ${lista.map(linha).join('') || '<p class="muted">Nenhuma certidão cadastrada.</p>'}
      <details class="card" style="margin-top:12px"><summary><strong>Por que não é 100% automático?</strong></summary>
        <p>Os sites da Receita, do TST, da Caixa, da SEFAZ e do Tribunal de Justiça exigem o "não sou robô" (captcha) a cada emissão, justamente para impedir robôs. Contornar isso de graça não é confiável nem permitido. Existem serviços pagos por consulta que fazem a emissão automática; quando a plataforma atender mais empresas, dá para ligar um deles aqui sem mudar nada no resto.</p>
        <p>Os certificados de registro (CERCA, CRC) são renovados no próprio órgão e ficam no Arquivo, com as certidões internas de cada um.</p></details>`;
    },
    modelos(sel) {
      const todos = modelosTodos(), dis = real() ? '' : 'disabled title="Demonstração"';
      const m = sel && todos.find(x => x.nome === sel);
      if (m) {
        const vars = NFx.varsEmpresa(empDados(), iso(today)), livres = NFx.faltando(m.corpo, vars), c = cert(m.nome);
        return `${voltar('modelos')}<h1>${esc(m.nome)}</h1><p class="sub">Data e dados da empresa entram sozinhos. Preencha o que for deste documento, gere o PDF e assine com o certificado digital.</p>
        <div class="card form" style="margin-bottom:12px"><label>Data do documento<input type="date" id="tb-data" value="${iso(today)}"></label>
          ${livres.map(k => `<label>${esc(k.replace(/_/g, ' '))}<textarea class="tb-campo" data-k="${esc(k)}" rows="${/profission|tabela|lista/.test(k) ? 4 : 1}"></textarea></label>`).join('')}
          ${c ? `<p class="muted">Versão guardada no Arquivo: <span class="tag ${situacao(m.nome).cls}">${situacao(m.nome).txt}</span></p>` : ''}</div>
        <div class="tb-prev" id="tb-prev">${timbrado(NFx.preencher(m.corpo, vars))}</div>
        <div class="btns wrap"><button class="primary" id="tb-pdf">Gerar PDF</button><button id="tb-copiar">Copiar texto</button></div>
        <div class="card form" style="margin-top:12px"><strong>Assinar e guardar</strong>
          <ol class="muted" style="padding-left:18px"><li>"Gerar PDF" e salve o arquivo (no celular: Compartilhar › Salvar em Arquivos).</li>
            <li>Assine sem custo: com o certificado da empresa (A1 ou A3) no <a href="https://www.serpro.gov.br/links-fixos-superiores/assinador-digital/assinador-serpro" target="_blank" rel="noopener">Assinador Serpro</a> ou no Adobe Acrobat Reader, no computador; ou pela conta gov.br do Roger em <a href="https://assinador.iti.br" target="_blank" rel="noopener">assinador.iti.br</a>, no celular.</li>
            <li>Guarde aqui o PDF assinado: ele vira a versão atual no Arquivo e passa a ir nos processos.</li></ol>
          <label class="btn up primary">Guardar o PDF assinado<input type="file" id="tb-up" accept="application/pdf" hidden ${dis}></label></div>`;
      }
      const form = x => { const k = x.id || 'base-' + x.nome;
        return `<label>Nome (é o nome do documento no Arquivo)<input id="md-nome-${esc(k)}" value="${esc(x.nome)}"></label>
          <label>Texto-base<textarea id="md-corpo-${esc(k)}" rows="12">${esc(x.corpo)}</textarea></label>
          <label>Validade (dias, se o órgão exigir data recente)<input id="md-dias-${esc(k)}" inputmode="numeric" value="${esc(x.validade_dias || '')}"></label>
          <div class="btns"><button class="primary" data-md-save="${esc(k)}" ${x.id ? `data-id="${x.id}"` : ''} ${dis}>${x.base ? 'Usar este texto' : 'Guardar'}</button>${x.id ? `<button class="link perigo" data-md-del="${x.id}" ${dis}>excluir</button>` : ''}</div>`; };
      return `${voltar('arquivo')}<div class="head"><div><h1>Documentos com timbrado</h1><p class="sub">Declarações e tabela de preços que os clientes exigem: o texto-base fica guardado e cada emissão sai com data e dados atualizados.</p></div></div>
      ${todos.map(x => `<div class="card" style="margin-bottom:8px"><div class="head" style="margin:0"><div><strong>${esc(x.nome)}</strong><div class="muted">${x.base ? `texto-base sugerido: revise antes de usar${/\|/.test(x.corpo) ? ' (edite as linhas da tabela uma vez; valem para as próximas)' : ''}` : `campos: ${NFx.campos(x.corpo).map(esc).join(', ') || '—'}`}</div></div>
          ${cert(x.nome) ? `<span class="tag ${situacao(x.nome).cls}">${situacao(x.nome).txt}</span>` : ''}</div>
        <div class="btns wrap"><a class="btn primary" href="#modelos/${encodeURIComponent(x.nome)}">Gerar com timbrado</a></div>
        <details class="form"><summary class="muted">Editar o texto-base</summary>${form(x)}</details></div>`).join('')}
      <details class="card form"><summary><strong>+ Novo documento</strong></summary>${form({ nome: '', corpo: 'TÍTULO DO DOCUMENTO\n\n{empresa}, inscrita no CNPJ sob o nº {cnpj}, declara...\n\n{cidade}, {data}.', base: false, id: '' })}</details>
      <p class="muted">Campos que a plataforma preenche: {empresa} {cnpj} {endereco} {municipio} {cidade} {cep} {telefone} {email} {site} {responsavel} {cargo} {data} {data_curta}. Qualquer outro campo entre chaves (ex.: {orgao}, {profissionais}) vira uma caixa para digitar na hora de gerar. Linhas com "|" viram tabela.</p>`;
    },
    resumo() {
      const msg = textoResumo();
      return `${voltar('painel')}<h1>Resumo do dia</h1><p class="sub">Prévia da mensagem. O envio automático todo dia de manhã vem numa próxima etapa.</p>
      <div class="phone"><div class="bubble">${esc(msg).replace(/\*(.+?)\*/g, '<strong>$1</strong>')}</div></div>
      <div class="btns" style="justify-content:center"><a class="btn primary" href="https://wa.me/?text=${encodeURIComponent(msg)}" target="_blank" rel="noopener">Mandar no WhatsApp</a></div>`;
    }
  };

  // Ação no banco: trava a tela, grava, recarrega e redesenha
  async function acao(fn, okTxt) {
    document.body.classList.add('ocupado');
    try { await fn(); await recarregar(); render(); if (okTxt) avisar(okTxt); }
    catch (e) { avisar('Não foi possível gravar: ' + e.message, 'bad'); }
    finally { document.body.classList.remove('ocupado'); }
  }
  const valorBR = s => window.Extrato.num(s);
  // Banco sem a atualização de 02/12 (descrição, quem gera, regras de leitura da PI): grava o resto e avisa
  const avisoMigracao = () => { if (real() && D.faltaMigracao && D.faltaMigracao()) setTimeout(() => avisar('Guardado. A descrição e as regras de leitura da PI só ficam gravadas depois da atualização do banco.', 'bad'), 4700); };

  function bind(route) {
    const q = document.getElementById('q');
    if (q) q.addEventListener('input', () => { buscaQ = q.value; document.getElementById('q-out').innerHTML = resultados(buscaQ); });
    const go = document.getElementById('wa-go');
    if (go) go.addEventListener('click', () => {
      const keep = document.getElementById('wa').value;
      const novas = parseWhats(keep);
      importadas = novas;
      render(); document.getElementById('wa').value = keep;
      document.getElementById('wa-out').innerHTML = !novas.length ? '<p class="bad">Nenhuma linha com valor encontrada.</p>'
        : real() ? `<p class="good">${novas.length} contas encontradas (marcadas "importada agora" na lista). Confira e guarde.</p><div class="btns"><button class="primary" id="wa-save">Guardar ${novas.length} contas</button><button id="wa-x">Descartar</button></div>`
        : `<p class="good">${novas.length} contas encontradas e adicionadas na lista.</p>`;
      const sv = document.getElementById('wa-save');
      if (sv) sv.onclick = () => acao(async () => { await N.acoes.salvarContas(importadas); importadas = []; }, 'Contas guardadas.');
      const x = document.getElementById('wa-x'); if (x) x.onclick = () => { importadas = []; render(); };
    });
    document.querySelectorAll('input[data-doc]').forEach(cb => cb.addEventListener('change', () => {
      const pi = piAtual(), n = cb.dataset.doc;
      pi.sel = cb.checked ? docsPi(pi).concat([n]) : docsPi(pi).filter(x => x !== n);
      if (real()) acao(() => N.acoes.anexosPi(pi.id, pi.sel)); else render();
    }));
    document.querySelectorAll('input[data-passo]').forEach(cb => cb.addEventListener('change', () => {
      if (!real()) return; const pi = piAtual();
      acao(() => N.acoes.passosPi(pi.id, cb.checked ? +cb.dataset.passo + 1 : +cb.dataset.passo));
    }));
    document.querySelectorAll('input.pi-up').forEach(inp => inp.addEventListener('change', () => {
      const files = [...inp.files]; if (!files.length) return; const pi = piAtual(), tipo = inp.dataset.tipo;
      if (!real()) { pi.sel = docsPi(pi).concat([files[0].name]); render(); return; }
      acao(async () => {
        for (const f of files) await N.acoes.arquivoPi(pi.id, tipo, f);
        if (tipo === 'avulso') await N.acoes.anexosPi(pi.id, docsPi(pi).concat(files.map(f => f.name)));
      }, 'Arquivo guardado na pasta da PI.');
    }));
    const env = document.getElementById('pi-enviada');
    if (env) env.addEventListener('click', () => acao(() => N.acoes.statusPi(piAtual().id, 'enviada'), 'PI marcada como enviada e arquivada.'));
    const des = document.getElementById('pi-desmarcar');
    if (des) des.addEventListener('click', () => acao(() => N.acoes.statusPi(piAtual().id, 'aberta'), 'Envio desmarcado: a PI voltou para a linha de produção.'));
    document.querySelectorAll('button[data-gaveta]').forEach(b => b.addEventListener('click', () => { const g = document.getElementById(b.dataset.gaveta); g.open = true; g.scrollIntoView({ behavior: 'smooth', block: 'start' }); }));
    document.querySelectorAll('button[data-zip]').forEach(b => b.addEventListener('click', () => { b.disabled = true; baixarZip(D.pis.find(p => p.numero === b.dataset.zip)).catch(e => avisar('Erro ao montar o ZIP: ' + e.message, 'bad')).finally(() => { b.disabled = false; }); }));
    // Excluir PI em andamento direto da lista de Envios (dois toques)
    document.querySelectorAll('button[data-pi-x]').forEach(b => b.addEventListener('click', () => {
      if (!real()) { avisar('Demonstração: entre com sua conta para excluir.', 'bad'); return; }
      if (!b.dataset.conf) { b.dataset.conf = '1'; b.textContent = `Toque de novo para excluir a PI ${b.dataset.num} e os arquivos dela`; setTimeout(() => { if (b.isConnected) { delete b.dataset.conf; b.textContent = 'Excluir'; } }, 5000); return; }
      acao(() => N.acoes.excluirPi(b.dataset.piX), `PI ${b.dataset.num} excluída.`);
    }));
    const ex = document.getElementById('pi-excluir');
    if (ex) ex.addEventListener('click', () => {
      // Dois toques: o primeiro pede confirmação, sem janela do navegador
      if (!ex.dataset.conf) { ex.dataset.conf = '1'; ex.textContent = 'Toque de novo para excluir a PI e os arquivos dela'; setTimeout(() => { if (ex.isConnected) { delete ex.dataset.conf; ex.textContent = 'Excluir esta PI'; } }, 5000); return; }
      const pi = piAtual();
      acao(() => N.acoes.excluirPi(pi.id), `PI ${pi.numero} excluída.`).then(() => { location.hash = 'pis'; });
    });
    document.querySelectorAll('button[data-up]').forEach(btn => btn.addEventListener('click', () => {
      const [c, i] = btn.dataset.up.split('|');
      document.getElementById('up-form').innerHTML = `<div class="card form" style="margin-bottom:12px"><strong>Atualizar: ${esc(i || c)}</strong>
        <label>Arquivo (PDF ou foto)<input type="file" id="up-f" accept="application/pdf,image/*"></label>
        <label>Válido até<input type="date" id="up-d"></label>
        <label>Competência (mês a que a cópia pertence)<input type="month" id="up-m" value="${btn.dataset.comp || iso(today).slice(0, 7)}" max="${iso(today).slice(0, 7)}"></label>
        <label>Descrição <span class="muted">(opcional)</span><input id="up-desc" maxlength="300" placeholder="ex.: emitida no site da Receita; vale para o pregão 12/2026"></label>
        <div class="btns"><button class="primary" id="up-ok">Guardar</button><button id="up-x">Cancelar</button></div>
        <p class="muted">${real() ? 'O arquivo vai para o armazenamento privado da empresa. A versão anterior fica guardada.' : 'Demonstração: o arquivo fica só neste aparelho. Na versão final, vai para o armazenamento da plataforma, com login.'}</p></div>`;
      window.scrollTo(0, 0);
      document.getElementById('up-x').onclick = () => { document.getElementById('up-form').innerHTML = ''; };
      // Escolheu o PDF: a plataforma tenta ler a validade; senão usa a validade de costume da certidão
      document.getElementById('up-f').onchange = async () => { const f = document.getElementById('up-f').files[0], d = document.getElementById('up-d'); if (!f || d.value) return;
        const a = R.analisar({ nome: f.name, texto: await lerTexto(f, f.name) }, [], [i || c]), t = (D.tiposDoc || []).find(x => x.tipo === (i || c));
        if (a.validade) { d.value = a.validade; avisar('Validade lida do PDF: ' + fmtData(a.validade) + '. Confira.'); } else if (t && t.validade_dias) d.value = addDays(t.validade_dias); };
      document.getElementById('up-ok').onclick = () => {
        const v = document.getElementById('up-d').value, f = document.getElementById('up-f').files[0];
        if (!v && !f) { document.getElementById('up-d').focus(); return; }
        const alvo = cert(c);
        const comp = (document.getElementById('up-m').value || iso(today).slice(0, 7)) + '-01', antiga = !i && comp.slice(0, 7) < mesDe(alvo) && !alvo.semArquivo;
        const desc = document.getElementById('up-desc').value.trim();
        if (real()) { acao(() => N.acoes.atualizarDocumento(alvo, i, f, v || null, comp, desc), antiga ? `Cópia de ${nomeMes(comp.slice(0, 7))} guardada no histórico.` : 'Documento atualizado.').then(avisoMigracao); return; }
        if (antiga) { (alvo.historico = alvo.historico || []).push({ nome: alvo.nome, validade: v || null, competencia: comp, descricao: desc }); render(); return; }
        const x = i ? alvo.internas.find(y => y.nome === i) : alvo; x.validade = v; if (desc) x.descricao = desc; render();
      };
    }));
    document.querySelectorAll('button[data-ver]').forEach(b => b.addEventListener('click', async () => {
      try { const blob = await N.baixar(b.dataset.ver); window.open(URL.createObjectURL(blob), '_blank'); } catch (e) { avisar(e.message, 'bad'); }
    }));
    document.querySelectorAll('button[data-emissor]').forEach(b => b.addEventListener('click', () => {
      const novo = b.dataset.atual === 'proprio' ? 'terceiro' : 'proprio';
      acao(async () => { if (!(await N.acoes.salvarEmissor(b.dataset.emissor, novo))) throw new Error('o banco ainda não tem o campo "quem gera" (falta aplicar a atualização do banco)'); },
        `${b.dataset.emissor}: ${novo === 'proprio' ? 'gerado por ' + quemProprio() : 'de terceiro'}.`);
    }));
    // Caixa de entrada
    document.querySelectorAll('.tri').forEach(card => {
      const e = D.entrada[+card.dataset.i], q = c => card.querySelector(c), tt = q('.t-tipo');
      card.querySelectorAll('button[data-dst]').forEach(b => { b.onclick = () => { card.dataset.dest = b.dataset.dst; card.querySelectorAll('button[data-dst]').forEach(x => x.classList.toggle('on', x === b)); }; });
      if (tt) tt.onchange = () => { q('.t-novo').hidden = !!tt.value; };
      q('.t-ok').onclick = () => {
        const destino = card.dataset.dest; if (!destino) { avisar('Escolha o destino.', 'bad'); return; }
        const x = { destino, sempre: !!(q('.t-sempre') && q('.t-sempre').checked) };
        if (destino === 'documento' || destino === 'ambos') {
          x.tipo = tt.value || q('.t-novo-n').value.trim(); if (!x.tipo) { avisar('Informe o nome do documento.', 'bad'); return; }
          x.validade = q('.t-val').value; x.competencia = (q('.t-comp').value || iso(today).slice(0, 7)) + '-01';
        }
        if (destino === 'pagar' || destino === 'ambos') {
          x.descricao = q('.t-desc').value.trim(); x.valor = valorBR(q('.t-valor').value); x.vencimento = q('.t-venc').value; x.categoria = analiseDe(e).categoria;
          if (!x.descricao || !x.vencimento || !(x.valor > 0)) { avisar('Preencha descrição, valor e vencimento.', 'bad'); return; }
        }
        if (destino === 'pi') { x.pi = q('.t-pi').value; x.tipoPi = q('.t-pit').value; if (!x.pi) { avisar('Escolha a PI.', 'bad'); return; } }
        x.descricaoDoc = q('.t-ddesc') ? q('.t-ddesc').value.trim() : '';
        acao(() => N.acoes.triar(e, x, cert(x.tipo), R.remetente(e.de)), { documento: 'Guardado no Arquivo.', pagar: 'Conta a pagar lançada.', ambos: 'Guardado no Arquivo e lançado em Contas.', pi: 'Anexado à PI.', ignorar: 'Descartado.' }[destino]).then(avisoMigracao);
      };
    });
    const eu = document.getElementById('ent-up');
    if (eu) eu.addEventListener('change', () => {
      const files = [...eu.files]; if (!files.length) return;
      if (!real()) { avisar('Demonstração: entre com sua conta para subir documentos.', 'bad'); return; }
      document.getElementById('ent-out').innerHTML = '<p class="muted">Lendo os arquivos…</p>';
      acao(async () => {
        for (const f of files) { const texto = await lerTexto(f, f.name); await N.acoes.subirEntrada(f, texto, R.analisar({ nome: f.name, texto }, D.regras, D.certidoes.map(c => c.nome))); }
        await recarregar(); await processarEntrada();
      }, `${files.length} arquivo(s) na caixa de entrada.`);
    });
    document.querySelectorAll('button[data-rg-del]').forEach(b => b.addEventListener('click', () => acao(() => N.acoes.excluirRegra(b.dataset.rgDel), 'Regra removida.')));
    document.querySelectorAll('button[data-paga]').forEach(b => b.addEventListener('click', () => acao(() => N.acoes.marcarPaga(b.dataset.paga), 'Conta marcada como paga.')));
    document.querySelectorAll('button[data-recebi]').forEach(b => b.addEventListener('click', () => acao(() => N.acoes.marcarRecebido(b.dataset.recebi), 'Marcado como recebido.')));
    document.querySelectorAll('button[data-nc]').forEach(b => b.addEventListener('click', () => {
      const rec = b.dataset.nc === 'receber';
      document.querySelectorAll('button[data-nc]').forEach(x => x.classList.toggle('on', x === b));
      document.getElementById('nc-tipo').value = b.dataset.nc;
      document.getElementById('nc-l1').textContent = rec ? 'De quem (cliente ou agência)' : 'Descrição';
      document.getElementById('nc-desc').placeholder = rec ? 'ex.: Agência X' : 'ex.: Aluguel';
      document.getElementById('nc-l2').textContent = rec ? 'Referência (opcional)' : 'Observação (opcional)';
      document.getElementById('nc-ref').placeholder = rec ? 'ex.: PI 58820' : 'ex.: fornecedor, nº do boleto';
    }));
    // Conciliação
    const extDe = id => (D.extrato || []).find(x => x.id === id);
    document.querySelectorAll('button[data-conc]').forEach(b => b.addEventListener('click', () => { const [x, c] = b.dataset.conc.split('|'); acao(() => N.acoes.conciliar(extDe(x), c), 'Conciliado: a conta foi dada como quitada.'); }));
    document.querySelectorAll('button[data-lanc]').forEach(b => b.addEventListener('click', () => acao(() => N.acoes.lancarDoExtrato(extDe(b.dataset.lanc)), 'Lançado como conta quitada.')));
    document.querySelectorAll('button[data-ign]').forEach(b => b.addEventListener('click', () => acao(() => N.acoes.ignorarExtrato(b.dataset.ign), 'Ignorado.')));
    // Cadastros
    const val = id => { const e = document.getElementById(id); return e ? e.value.trim() : ''; };
    document.querySelectorAll('button[data-og-save]').forEach(b => b.addEventListener('click', () => {
      const k = b.dataset.ogSave, nome = val('og-nome-' + k); if (!nome) { avisar('Informe o nome do cliente.', 'bad'); return; }
      const modo = (document.querySelector(`input[name="og-modo-${CSS.escape(k)}"]:checked`) || {}).value;
      const extras = [...document.querySelectorAll(`input[data-og="${CSS.escape(k)}"]:checked`)].map(i => i.value);
      const cnpj = val('og-cnpj-' + k); if (cnpj && !NFx.cnpjValido(cnpj)) { avisar('O CNPJ não confere. Confira os números.', 'bad'); return; }
      acao(() => N.acoes.salvarOrgao({ id: b.dataset.id, nome, registro: extras.find(ehRegistro) || null, extras, mapeado: modo === 'lista',
        razao_social: val('og-razao-' + k), cnpj: cnpj ? NFx.cnpjFmt(cnpj) : '', endereco: val('og-end-' + k), municipio: val('og-mun-' + k), cep: val('og-cep-' + k),
        email: val('og-email-' + k), assunto_email: val('og-ass-' + k), texto_email: val('og-txt-' + k) }), 'Cliente guardado.');
    }));
    document.querySelectorAll('button[data-og-del]').forEach(b => b.addEventListener('click', () => {
      if (!b.dataset.conf) { b.dataset.conf = 1; b.textContent = 'toque de novo para excluir'; return; }
      acao(() => N.acoes.excluirOrgao(b.dataset.ogDel), 'Cliente excluído.');
    }));
    document.querySelectorAll('button[data-ag-save]').forEach(b => b.addEventListener('click', () => {
      const k = b.dataset.agSave, nome = val('ag-nome-' + k); if (!nome) { avisar('Informe o nome da agência.', 'bad'); return; }
      const cnpj = val('ag-cnpj-' + k); if (cnpj && !NFx.cnpjValido(cnpj)) { avisar('O CNPJ não confere. Confira os números.', 'bad'); return; }
      acao(() => N.acoes.salvarAgencia({ id: b.dataset.id, nome, email: val('ag-email-' + k), cnpj: cnpj ? NFx.cnpjFmt(cnpj) : '', assunto_email: val('ag-ass-' + k), texto_email: val('ag-txt-' + k) }), 'Agência guardada.');
    }));
    document.querySelectorAll('button[data-ag-del]').forEach(b => b.addEventListener('click', () => {
      if (!b.dataset.conf) { b.dataset.conf = 1; b.textContent = 'toque de novo para excluir'; return; }
      acao(() => N.acoes.excluirAgencia(b.dataset.agDel), 'Agência excluída.');
    }));
    document.querySelectorAll('button[data-at-add]').forEach(b => b.addEventListener('click', () => {
      const a = b.dataset.atAdd, email = val('at-email-' + a); if (!email) { avisar('Informe o e-mail do contato.', 'bad'); return; }
      acao(() => N.acoes.salvarAtendente({ agencia: a, orgao: val('at-org-' + a), nome: val('at-nome-' + a), email }), 'Contato adicionado.');
    }));
    document.querySelectorAll('button[data-at-del]').forEach(b => b.addEventListener('click', () => acao(() => N.acoes.excluirAtendente(b.dataset.atDel), 'Contato removido.')));
    // ---- NF, envio, certidões, documentos com timbrado, empresa e e-mails de envio ----
    const copiar = txt => (navigator.clipboard ? navigator.clipboard.writeText(txt) : Promise.reject(new Error('sem área de transferência')));
    document.querySelectorAll('[data-abrir]').forEach(b => b.addEventListener('click', ev => { ev.preventDefault(); const d = document.getElementById(b.dataset.abrir); if (d) { d.open = true; d.scrollIntoView({ behavior: 'smooth', block: 'start' }); } }));
    document.querySelectorAll('button[data-copiar]').forEach(b => b.addEventListener('click', () => copiar(document.getElementById(b.dataset.copiar).textContent).then(() => avisar('Copiado.'), e => avisar(e.message, 'bad'))));
    document.querySelectorAll('button[data-copiar-txt]').forEach(b => b.addEventListener('click', () => copiar(b.dataset.copiarTxt).then(() => avisar('Copiado: ' + b.dataset.copiarTxt), e => avisar(e.message, 'bad'))));
    const maisPer = document.getElementById('nf-mais-per');
    if (maisPer) maisPer.addEventListener('click', () => { const l = document.getElementById('nf-pers'), n = l.lastElementChild.cloneNode(true); n.querySelectorAll('input').forEach(i => { i.value = ''; }); l.appendChild(n); });
    const nfSalvar = document.getElementById('nf-salvar');
    if (nfSalvar) nfSalvar.addEventListener('click', () => {
      const pi = piAtual(), outros = [...document.querySelectorAll('.nf-outro')].map(d => ({ rotulo: d.querySelector('.nf-or').value.trim(), valor: d.querySelector('.nf-ov').value.trim() })).filter(o => o.valor);
      const periodos = [...document.querySelectorAll('.nf-per')].map(d => ({ inicio: d.querySelector('.nf-ini').value, fim: d.querySelector('.nf-fim').value || d.querySelector('.nf-ini').value })).filter(x => x.inicio);
      const vt = val('nf-valor'), valor = vt ? valorBR(vt) : null; if (vt && !(valor > 0)) { avisar('Valor inválido (ex.: 2.250,00).', 'bad'); return; }
      acao(() => N.acoes.dadosNf(pi.id, { proposta: val('nf-proposta'), projeto: val('nf-projeto'), negocio: val('nf-negocio'), campanha: val('nf-campanha'), outros, periodos, valor }), 'Dados da NF guardados.')
        .then(() => { const d = document.getElementById('nf-card'); if (d) { d.open = true; d.scrollIntoView({ block: 'start' }); } });
    });
    const pnObs = document.getElementById('pn-obs');
    if (pnObs) pnObs.addEventListener('input', () => { const pi = piAtual(), o = pnObs.value.trim(), e = empDados(), t = textoPedidoNf(pi, o);
      document.getElementById('pn-mail').href = `mailto:${e.email_escritorio || ''}?subject=${encodeURIComponent(assuntoPedidoNf(pi))}&body=${encodeURIComponent(t)}`;
      document.getElementById('pn-wa').href = 'https://wa.me/?text=' + encodeURIComponent('Pedido de emissão de NF\n\n' + t);
      document.getElementById('pn-texto').textContent = `Para: ${e.email_escritorio || '—'}\nAssunto: ${assuntoPedidoNf(pi)}\n\n${t}`; });
    document.querySelectorAll('a[data-pedir]').forEach(a => a.addEventListener('click', () => { const pi = piAtual(); if (!real() || !pi) return;
      const o = pnObs ? pnObs.value.trim() : null, tarefas = [];
      if (o !== null && o !== (pi.nf_obs || '')) tarefas.push(N.acoes.obsNf(pi.id, o));
      if (pi.nf_status === 'pendente' && !pi.pasta.nf) tarefas.push(N.acoes.nfStatus(pi.id, 'solicitada'));
      if (tarefas.length) Promise.all(tarefas).then(recarregar).then(render).catch(e => avisar('Não consegui marcar a NF como pedida: ' + e.message, 'bad')); }));
    const pnJa = document.getElementById('pn-ja');
    if (pnJa) pnJa.addEventListener('click', () => { const pi = piAtual(), o = pnObs ? pnObs.value.trim() : '';
      acao(async () => { if (o !== (pi.nf_obs || '')) await N.acoes.obsNf(pi.id, o); await N.acoes.nfStatus(pi.id, 'solicitada'); }, 'NF marcada como pedida.'); });
    const nfNum = document.getElementById('nf-num-ok');
    if (nfNum) nfNum.addEventListener('click', () => { const pi = piAtual(); acao(() => N.acoes.nfStatus(pi.id, pi.pasta.nf ? 'emitida' : pi.nf_status === 'pendente' ? 'solicitada' : pi.nf_status, val('nf-num')), 'Número da NF guardado.'); });
    // Envio do processo
    const lerEnvio = () => { const sep = t => t.split(/[,;\s]+/).map(x => x.trim()).filter(Boolean);
      return { para: [...document.querySelectorAll('.ev-para:checked')].map(i => i.value).concat(sep(val('ev-outros'))), cc: sep(val('ev-cc')), assunto: val('ev-assunto'), corpo: document.getElementById('ev-corpo').value }; };
    const evEnviar = document.getElementById('ev-enviar');
    if (evEnviar) evEnviar.addEventListener('click', () => {
      const pi = piAtual(), x = lerEnvio(), rem = (D.remetentes || []).find(r => r.id === val('ev-de'));
      if (!x.para.length) { avisar('Escolha pelo menos um destinatário.', 'bad'); return; }
      if (!rem || !rem.tem_senha) { avisar('Este e-mail de envio ainda não tem a senha de app (Cadastros).', 'bad'); return; }
      if (!evEnviar.dataset.conf) { evEnviar.dataset.conf = 1; evEnviar.textContent = `Toque de novo para enviar a ${x.para.join(', ')}`; setTimeout(() => { if (evEnviar.isConnected) { delete evEnviar.dataset.conf; evEnviar.textContent = 'Enviar agora'; } }, 6000); return; }
      acao(() => N.acoes.enviarProcesso({ pi_id: pi.id, remetente_id: rem.id, ...x, anexos: anexosEnvio(pi).lista }), `E-mail enviado de ${rem.email}. A PI foi arquivada como enviada.`);
    });
    const evShare = document.getElementById('ev-share');
    if (evShare) evShare.addEventListener('click', async () => {
      const pi = piAtual(), x = lerEnvio(); evShare.disabled = true;
      try {
        if (x.para.length) await copiar(x.para.join(', ')).catch(() => {});
        const files = real() ? await Promise.all(anexosEnvio(pi).lista.map(async a => { const b = await N.baixar(a.caminho); return new File([b], a.nome, { type: b.type || 'application/pdf' }); })) : [];
        const dados = { title: x.assunto, text: `${x.assunto}\n\n${x.corpo}`, files };
        if (!navigator.share || (files.length && !(navigator.canShare && navigator.canShare(dados)))) { avisar('Este aparelho não compartilha arquivos. Use "Abrir no meu e-mail" e o ZIP.', 'bad'); return; }
        await navigator.share(dados);
        if (real()) await N.acoes.registrarEnvio(pi.id, { de: 'compartilhado do aparelho', para: x.para, cc: x.cc, assunto: x.assunto, anexos: files.map(f => f.name), em: new Date().toISOString(), por: D.usuario && D.usuario.email });
        avisar('Compartilhado. Quando o e-mail sair, toque em "Marcar como enviada".'); await recarregar(); render();
      } catch (e) { if (e.name !== 'AbortError') avisar('Não deu para compartilhar: ' + e.message, 'bad'); }
      finally { evShare.disabled = false; }
    });
    const evMail = document.getElementById('ev-mailto');
    if (evMail) evMail.addEventListener('click', () => { const x = lerEnvio();
      location.href = `mailto:${x.para.map(encodeURIComponent).join(',')}?${x.cc.length ? 'cc=' + x.cc.map(encodeURIComponent).join(',') + '&' : ''}subject=${encodeURIComponent(x.assunto)}&body=${encodeURIComponent(x.corpo)}`; });
    // Certidões: link e validade de costume
    document.querySelectorAll('button[data-td-save]').forEach(b => b.addEventListener('click', () => { const t = b.dataset.tdSave, g = id => document.getElementById(id + t).value.trim();
      acao(() => N.acoes.salvarTipoDoc({ tipo: t, link: g('td-link-'), validade_dias: parseInt(g('td-dias-'), 10) || null, como: g('td-como-') }), 'Guardado.'); }));
    // Documentos com timbrado
    document.querySelectorAll('button[data-md-save]').forEach(b => b.addEventListener('click', () => { const k = b.dataset.mdSave, nome = val('md-nome-' + k), corpoTxt = document.getElementById('md-corpo-' + k).value;
      if (!nome || !corpoTxt.trim()) { avisar('Informe o nome e o texto.', 'bad'); return; }
      acao(() => N.acoes.salvarModelo({ id: b.dataset.id, nome, corpo: corpoTxt, validade_dias: parseInt(val('md-dias-' + k), 10) || null }), 'Texto-base guardado.'); }));
    document.querySelectorAll('button[data-md-del]').forEach(b => b.addEventListener('click', () => {
      if (!b.dataset.conf) { b.dataset.conf = 1; b.textContent = 'toque de novo para excluir'; return; }
      acao(() => N.acoes.excluirModelo(b.dataset.mdDel), 'Texto-base excluído.'); }));
    const tbPrev = document.getElementById('tb-prev');
    if (tbPrev) {
      const m = modelosTodos().find(x => x.nome === depoisDaBarra());
      const texto = () => { const data = val('tb-data') || iso(today), v = NFx.varsEmpresa(empDados(), data);
        document.querySelectorAll('.tb-campo').forEach(c => { if (c.value.trim()) v[c.dataset.k] = c.value.trim(); }); return NFx.preencher(m.corpo, v); };
      const atualiza = () => { tbPrev.innerHTML = timbrado(texto()); };
      document.querySelectorAll('.tb-campo, #tb-data').forEach(i => i.addEventListener('input', atualiza));
      document.getElementById('tb-copiar').onclick = () => copiar(texto()).then(() => avisar('Texto copiado.'));
      document.getElementById('tb-pdf').onclick = () => { const falta = NFx.campos(texto()); if (falta.length) { avisar('Preencha: ' + falta.join(', '), 'bad'); return; }
        document.getElementById('print').innerHTML = `<section class="pg tb-pg">${timbrado(texto())}</section>`; window.print(); };
      const tu = document.getElementById('tb-up');
      if (tu) tu.addEventListener('change', () => { const f = tu.files[0]; if (!f) return; if (!real()) { avisar('Demonstração: entre com sua conta.', 'bad'); return; }
        const dias = m.validade_dias, validade = dias ? addDays(dias) : null, alvo = cert(m.nome) || { nome: m.nome };
        acao(() => N.acoes.atualizarDocumento(alvo, null, f, validade, iso(today).slice(0, 8) + '01'), 'PDF assinado guardado no Arquivo: é a versão que vai nos processos.'); });
    }
    // Empresa e e-mails de envio
    const emOk = document.getElementById('em-ok');
    if (emOk) emOk.addEventListener('click', () => { const x = {}; document.querySelectorAll('[id^="em-"]').forEach(i => { if (i.id !== 'em-ok') x[i.id.slice(3)] = i.value.trim() || null; });
      if (x.cnpj && !NFx.cnpjValido(x.cnpj)) { avisar('O CNPJ não confere.', 'bad'); return; } if (x.cnpj) x.cnpj = NFx.cnpjFmt(x.cnpj);
      acao(() => N.acoes.salvarEmpresa(x), 'Dados da empresa guardados.'); });
    document.querySelectorAll('button[data-rm-save]').forEach(b => b.addEventListener('click', () => { const k = b.dataset.rmSave, email = val('rm-email-' + k);
      if (!email) { avisar('Informe o e-mail.', 'bad'); return; }
      const senha = document.getElementById('rm-senha-' + k).value.replace(/\s+/g, '');
      acao(() => N.acoes.salvarRemetente({ id: b.dataset.id, nome: val('rm-nome-' + k), email, host: val('rm-host-' + k), porta: val('rm-porta-' + k), usuario: val('rm-user-' + k), senha }), senha ? 'E-mail de envio guardado. Toque em "Testar".' : 'E-mail de envio guardado.'); }));
    document.querySelectorAll('button[data-rm-del]').forEach(b => b.addEventListener('click', () => {
      if (!b.dataset.conf) { b.dataset.conf = 1; b.textContent = 'toque de novo para excluir'; return; }
      acao(() => N.acoes.excluirRemetente(b.dataset.rmDel), 'E-mail de envio excluído.'); }));
    document.querySelectorAll('button[data-rm-teste]').forEach(b => b.addEventListener('click', async () => { b.disabled = true;
      try { await N.acoes.enviarProcesso({ remetente_id: b.dataset.rmTeste, teste: true }); avisar('Funcionou: o servidor de e-mail aceitou o login.'); } catch (e) { avisar(e.message, 'bad'); } finally { b.disabled = false; } }));
    const am = document.getElementById('arq-mes');
    if (am) am.addEventListener('change', () => { mesArq = am.value; render(); });
    const td = document.getElementById('td-ok');
    if (td) td.addEventListener('click', () => { const n = val('td-nome'); if (!n) return; if (cert(n)) { avisar('Esse documento já existe.', 'bad'); return; } acao(() => N.acoes.novoTipoDoc(n), 'Documento adicionado. Toque em "atualizar" para guardar o PDF.'); });
    const nc = document.getElementById('nc-ok');
    if (nc) nc.addEventListener('click', () => {
      const g = id => document.getElementById(id).value.trim();
      const valor = valorBR(g('nc-valor')), venc = g('nc-venc'), desc = g('nc-desc');
      if (!desc || !venc || !(valor > 0)) { avisar('Preencha os campos, o vencimento e o valor.', 'bad'); return; }
      acao(() => g('nc-tipo') === 'receber' ? N.acoes.novoReceber({ cliente: desc, ref: g('nc-ref'), venc, valor }) : N.acoes.novaConta({ desc: g('nc-ref') ? `${desc} (${g('nc-ref')})` : desc, venc, valor, categoria: 'A classificar' }), 'Guardado.');
    });
    const z = document.getElementById('dl-zip'), pd = document.getElementById('dl-pdf');
    if (z) z.addEventListener('click', () => { z.disabled = true; baixarZip(piAtual()).catch(e => avisar('Erro ao montar o ZIP: ' + e.message, 'bad')).finally(() => { z.disabled = false; }); });
    if (pd) pd.addEventListener('click', () => imprimir(piAtual()));
    // ---- Ler PI: origem (PDF, texto colado), ficha com prévia da NF, criar ou somar à PI, aprender ----
    const lpFile = document.getElementById('lp-file');
    if (lpFile) lpFile.addEventListener('change', async () => { const f = lpFile.files[0]; if (!f) return;
      const texto = await lerTexto(f, f.name); if (!texto.trim()) { avisar('Não consegui ler texto neste PDF (é imagem escaneada?). Cole o texto abaixo.', 'bad'); return; }
      leituraPi = { chave: 'arq', arquivo: f, nome: f.name, texto, de: '', assunto: '' }; if (location.hash !== '#lerpi/novo') location.hash = 'lerpi/novo'; else render(); });
    const lpLer = document.getElementById('lp-ler');
    if (lpLer) lpLer.addEventListener('click', () => { const t = val('lp-txt'); if (!t) { document.getElementById('lp-txt').focus(); return; }
      leituraPi = { chave: 'txt', nome: 'texto colado', texto: t, de: val('lp-de'), assunto: '' }; if (location.hash !== '#lerpi/novo') location.hash = 'lerpi/novo'; else render(); });
    const ficha = document.getElementById('lp-ficha');
    if (ficha) {
      const lerFicha = () => ({ numero: val('lp-num'), cliente: val('lp-ag'), agencia: val('lp-ag'), orgao: val('lp-org'),
        proposta: val('lp-proposta'), projeto: val('lp-projeto'), negocio: val('lp-negocio'), campanha: val('lp-camp'),
        outros: [...document.querySelectorAll('.lp-outro')].map(d => ({ rotulo: d.querySelector('.lp-or').value.trim() || 'Nº', valor: d.querySelector('.lp-ov').value.trim() })).filter(o => o.valor),
        periodos: [...document.querySelectorAll('.lp-per')].map(d => ({ inicio: d.querySelector('.lp-ini').value, fim: d.querySelector('.lp-fim').value || d.querySelector('.lp-ini').value })).filter(x => x.inicio),
        valor: valorBR(val('lp-valor')) || null });
      const prev = () => { const f = lerFicha(), o = orgaoDe(f.orgao) || {}, av = NFx.conferir(f, o, empDados());
        if (!f.orgao) av.unshift('Informe o cliente (órgão): é o tomador da NF.');
        const novos = [f.agencia && !agenciaDe(f.agencia) ? `agência «${f.agencia}»` : '', f.orgao && !orgaoDe(f.orgao) ? `cliente «${f.orgao}»` : ''].filter(Boolean);
        document.getElementById('lp-existe').hidden = !D.pis.some(p => p.numero === f.numero);
        document.getElementById('lp-prev').innerHTML = `${novos.length ? `<p class="pi-aviso">Novo no cadastro: ${esc(novos.join(' e '))}. É cadastrado ao confirmar; depois complete CNPJ e endereço em Cadastros.</p>` : ''}<p class="mini" style="margin-top:12px"><strong>Descrição que vai na NF</strong></p><pre class="mail">${esc(NFx.descricao(f, empDados()))}</pre>
          ${av.length ? `<ul class="alerts">${av.map(x => ehCadastro(x) ? `<li class="pi-aviso">${esc(x)} <small>(não impede de seguir)</small></li>` : `<li class="bad">${esc(x)}</li>`).join('')}</ul>` : '<p class="good">Conferido: nada faltando para a NF.</p>'}`; };
      ficha.addEventListener('input', prev); ficha.addEventListener('change', prev); prev();
      const clona = (lista, cls) => { const l = document.getElementById(lista), n = l.querySelector(cls).cloneNode(true); n.querySelectorAll('input').forEach(i => { i.value = ''; }); n.querySelectorAll('small').forEach(x => x.remove()); l.appendChild(n); return n; };
      document.getElementById('lp-mais-per').onclick = () => clona('lp-pers', '.lp-per');
      document.getElementById('lp-mais-outro').onclick = () => clona('lp-outros', '.lp-outro');
      document.querySelectorAll('button[data-lp-base]').forEach(b => b.addEventListener('click', () => { document.getElementById('lp-valor').value = b.dataset.lpBase;
        document.querySelectorAll('button[data-lp-base]').forEach(x => x.classList.toggle('on', x === b)); prev(); }));
      document.querySelectorAll('button[data-lp-add]').forEach(b => b.addEventListener('click', () => { const [rot, v] = b.dataset.lpAdd.split('|');
        let vazio = [...document.querySelectorAll('.lp-outro')].find(d => !d.querySelector('.lp-ov').value.trim()) || clona('lp-outros', '.lp-outro');
        vazio.querySelector('.lp-or').value = rot; vazio.querySelector('.lp-ov').value = v; prev(); vazio.scrollIntoView({ block: 'center' }); avisar(`${rot} ${v} vai na NF.`); }));
      document.getElementById('lp-ok').addEventListener('click', () => {
        const f = lerFicha(), lp = leituraPi; if (!f.numero) { avisar('Informe o número da PI.', 'bad'); document.getElementById('lp-num').focus(); return; }
        const propria = n => n && window.LeitorPI.ehPropria({ nome: n, ...(orgaoDe(n) || agenciaDe(n) || {}) }, empDados());
        if (propria(f.orgao) || propria(f.agencia)) { avisar(`${empDados().nome || 'A empresa'} é quem emite a NF: não pode ser o cliente (tomador) nem a agência.`, 'bad'); return; }
        if (!f.orgao) { avisar('Informe o cliente (órgão): é o tomador da NF.', 'bad'); document.getElementById('lp-org').focus(); return; }
        if (!real()) { avisar('Demonstração: entre com sua conta para criar a PI.', 'bad'); return; }
        const ex = D.pis.find(p => p.numero === f.numero); let o = orgaoDe(f.orgao), a = agenciaDe(f.agencia);
        const nomeArq = `PI ${f.numero.replace(/[\\/:*?"<>|]+/g, '-')} - pedido de insercao.pdf`, temArq = !!((lp.entrada && lp.entrada.caminho) || lp.arquivo);
        let feito = false, novas = 0;
        acao(async () => {
          let id;
          // Agência ou cliente digitados que ainda não existem: cadastra na hora (o e-mail escrito na PI vai junto)
          if ((f.agencia && !a) || !o) {
            const mail = ((lp.texto || '') + ' ' + (lp.de || '')).match(/[\w.+-]+@[\w-]+(\.[\w-]+)+/);
            if (f.agencia && !a) await N.acoes.salvarAgencia({ nome: f.agencia, email: mail ? mail[0] : null });
            if (!o) await N.acoes.salvarOrgao({ nome: f.orgao });
            await recarregar(); a = agenciaDe(f.agencia); o = orgaoDe(f.orgao);
          }
          if (ex) {
            // PI já cadastrada: atualiza com a ficha conferida (sem somar nada)
            await N.acoes.dadosNf(ex.id, { proposta: f.proposta, projeto: f.projeto, negocio: f.negocio, campanha: f.campanha, outros: f.outros, periodos: f.periodos, valor: f.valor }); id = ex.id;
          } else {
            id = (await N.acoes.criarPi({ numero: f.numero, orgao: (o || {}).id || null, agencia: (a || {}).id || null, anexos: exigidos(f.orgao).concat(temArq ? [nomeArq] : []),
              proposta: f.proposta || null, projeto: f.projeto || null, negocio: f.negocio || null, campanha: f.campanha || null, outros: f.outros, periodos: f.periodos, valor: f.valor, entrada: lp.entrada && lp.entrada.id,
              data: lp.entrada && lp.entrada.recebido ? String(lp.entrada.recebido).slice(0, 10) : null })).id;
          }
          leituraPi = null; feito = true;
          // Daqui para baixo é complemento: se falhar, a PI já está salva e o fluxo segue
          try {
            const jaTem = ex && ((ex.pasta.arquivos || []).some(x => x.nome === nomeArq));
            if (lp.entrada && lp.entrada.id) await N.acoes.entradaParaPi(lp.entrada, id, nomeArq);
            else if (lp.arquivo && !jaTem) await N.acoes.arquivoPi(id, 'avulso', lp.arquivo, nomeArq);
            if (ex && temArq && !docsPi(ex).includes(nomeArq)) await N.acoes.anexosPi(ex.id, docsPi(ex).concat([nomeArq]));
          } catch (e) { setTimeout(() => avisar('PI salva, mas o PDF não foi guardado na pasta dela: ' + e.message, 'bad'), 4800); }
          try { if (a && lp.r) { const ap = window.LeitorPI.aprender(lp.r, f, a.leitura); if (await N.acoes.salvarLeitura(a.id, ap.aprendido)) novas = ap.novas; } } catch (e) { /* aprender é opcional */ }
        }, ex ? `PI ${f.numero} atualizada.` : `PI ${f.numero} criada.`).then(() => {
          if (!feito) return; location.hash = 'pis/' + encodeURIComponent(f.numero);
          if (novas) setTimeout(() => avisar(`Aprendi ${novas} regra(s) com a ${f.agencia}: a próxima PI dela sai mais completa.`), 4700); else avisoMigracao();
        });
      });
    }
    document.querySelectorAll('button[data-rp3]').forEach(b => b.addEventListener('click', () => { const p = D.pis.find(x => x.numero === b.dataset.rp3), pg = pagamentoPi(p);
      acao(() => N.acoes.receberPi(p, { id: pg.id, data: iso(today), previsto: pg.previsto || '', valor: pg.valor || +p.valor || 0, cliente: p.cliente }), `Pagamento da PI ${p.numero} recebido hoje.`); }));
    const pmMes = document.getElementById('pm-mes');
    if (pmMes) pmMes.addEventListener('change', () => { location.hash = 'painel/' + pmMes.value; });
    document.querySelectorAll('button[data-pm]').forEach(b => b.addEventListener('click', () => { if (b.dataset.pm) location.hash = 'painel/' + b.dataset.pm; }));
    const hc = document.getElementById('hc-mes');
    if (hc) hc.addEventListener('change', () => { mesContas = hc.value; render(); });
    // A receber por PI: mês e datas
    const rpMes = document.getElementById('rp-mes');
    if (rpMes) rpMes.addEventListener('change', () => { location.hash = 'recebiveis/' + rpMes.value; });
    const guardaRp = (numero, hojeJa) => { const p = D.pis.find(x => x.numero === numero), c = document.querySelector(`button[data-rp="${CSS.escape(numero)}"]`).closest('.rp'), g = k => c.querySelector(k).value.trim();
      const pg = pagamentoPi(p), data = hojeJa ? iso(today) : g('.rp-rec'), valor = valorBR(g('.rp-val')) || +p.valor || 0;
      acao(async () => {
        if (g('.rp-data') && g('.rp-data') !== String(p.data).slice(0, 10)) await N.acoes.dataPi(p.id, g('.rp-data'));
        if (data || g('.rp-prev') || pg.id) await N.acoes.receberPi(p, { id: pg.id, data, previsto: g('.rp-prev'), valor, cliente: p.cliente });
      }, data && !pg.recebido ? `Pagamento da PI ${numero} recebido em ${fmtData(data)}.` : 'Datas guardadas.'); };
    document.querySelectorAll('button[data-rp]').forEach(b => b.addEventListener('click', () => guardaRp(b.dataset.rp)));
    document.querySelectorAll('button[data-rp-hoje]').forEach(b => b.addEventListener('click', () => guardaRp(b.dataset.rpHoje, true)));
    // Notas a emitir: ao pedir, as PIs passam para "NF pedida"
    document.querySelectorAll('a[data-nfs-pedir]').forEach(a => a.addEventListener('click', () => { const ids = a.dataset.nfsPedir.split(',').filter(Boolean); if (!real() || !ids.length) return;
      setTimeout(() => acao(() => Promise.all(ids.map(id => N.acoes.nfStatus(id, 'solicitada'))), `${ids.length} NF(s) marcada(s) como pedida(s).`), 300); }));
    const num = document.getElementById('f-num');
    if (num) {
      const upd = () => {
        const pi = { numero: num.value || '_____', orgao: document.getElementById('f-org').value, cliente: document.getElementById('f-cli').value };
        const dst = destino(pi.cliente, pi.orgao);
        const o = orgaoDe(pi.orgao), tudo = document.getElementById('f-tudo').checked;
        const docs = exigidos(pi.orgao, tudo);
        document.getElementById('f-out').innerHTML = `<div class="card" style="margin-top:12px"><strong>Documentos que vão anexados (${docs.length})</strong>${o && !o.mapeado ? '<p class="muted">Este órgão ainda não tem regra; por segurança vai tudo.</p>' : ''}<ul class="alerts">
          ${docs.map(n => `<li><span class="tag ${situacao(n).cls}">${situacao(n).txt}</span> ${esc(n)}</li>`).join('')}</ul>
          <strong>Passos</strong>${manualDe(pi.cliente, pi.orgao) ? '' : '<span class="muted"> (padrão, sem manual para esta combinação)</span>'}<ol>${passos(pi.cliente, pi.orgao).map(t => `<li>${esc(t)}</li>`).join('')}</ol>
          <strong>E-mail</strong><p class="muted">Para: ${esc(dst.txt)}</p><pre class="mail">Para: ${esc(dst.email || '—')}\nAssunto: ${esc(assunto(pi))}\n\n${esc(corpo(pi))}</pre>
          <div class="btns"><button class="primary" id="f-ok" ${real() ? '' : 'disabled title="Desativado na demonstração"'}>Criar PI</button></div></div>`;
        const fo = document.getElementById('f-ok');
        if (fo && real()) fo.onclick = () => {
          const numero = num.value.trim(); if (!numero) { num.focus(); return; }
          if (D.pis.some(p => p.numero === numero)) { avisar('Já existe uma PI com esse número.', 'bad'); return; }
          acao(() => N.acoes.criarPi({ numero, orgao: (o || {}).id || null, agencia: (agenciaDe(pi.cliente) || {}).id || null, anexos: docs,
            proposta: val('f-proposta') || null, projeto: val('f-projeto') || null, negocio: val('f-negocio') || null, campanha: val('f-campanha') || null }), 'PI criada.')
            .then(() => { location.hash = 'pis/' + encodeURIComponent(numero); });
        };
      };
      ['f-num', 'f-org', 'f-cli', 'f-tudo'].forEach(id => document.getElementById(id).addEventListener('input', upd)); document.getElementById('f-tudo').addEventListener('change', upd); ['f-org', 'f-cli'].forEach(id => document.getElementById(id).addEventListener('change', upd)); upd();
    }
  }
  function render() {
    const hash = decodeURIComponent(location.hash.slice(1));
    let [route, sel] = rota(hash);
    // Pilha das telas visitadas: voltar restaura a posição; regravar a mesma tela não pula para o topo
    const topo = pilha[pilha.length - 1]; if (topo !== undefined) posicoes[topo] = window.scrollY;
    let modo = 'nova';
    if (hash === topo) modo = 'mesma';
    else if (pilha.length > 1 && pilha[pilha.length - 2] === hash) { pilha.pop(); modo = 'volta'; }
    else { pilha.push(hash); try { history.replaceState({ ant: topo }, ''); } catch (e) { /* ok */ } }
    const r = views[route] && route !== 'novaPi' ? route : 'rotinas';
    document.getElementById('app').innerHTML = views[r](sel);
    const aba = { entrada: 'rotinas', resumo: 'painel', certidoes: 'arquivo', modelos: 'arquivo', lerpi: 'pis', nfs: 'pis', recebiveis: 'painel', programacao: 'painel' }[r] || r;
    document.querySelectorAll('nav a').forEach(a => { const on = a.getAttribute('href') === '#' + aba; a.classList.toggle('on', on); if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    document.getElementById('buscar').classList.toggle('on', r === 'busca');
    contadores();
    bind(r);
    window.scrollTo(0, modo === 'nova' ? 0 : posicoes[hash] || 0);
    if (modo !== 'nova') return;
    // Atalhos que abrem um pedaço da tela de Contas
    const ir = (id, foco) => { const el = document.getElementById(id); if (!el) return; if (el.tagName === 'DETAILS') el.open = true; el.scrollIntoView({ block: 'start' }); const f = foco && document.getElementById(foco); if (f) f.focus({ preventScroll: true }); };
    if (r === 'painel' && sel === 'nova') ir('nc-card', 'nc-desc');
    if (r === 'busca' && !matchMedia('(pointer:coarse)').matches) document.getElementById('q').focus();
  }
  // Voltar: se a tela anterior é a de onde veio, usa o voltar do navegador (o botão do Android continua coerente)
  document.addEventListener('click', ev => {
    const a = ev.target.closest('[data-voltar]'); if (!a) return;
    if (history.state && history.state.ant === a.dataset.voltar) { ev.preventDefault(); history.back(); }
  });
  // Tocar na aba em que já está: volta para o topo
  document.querySelectorAll('nav a').forEach(a => a.addEventListener('click', () => {
    if (a.getAttribute('href') === '#' + decodeURIComponent(location.hash.slice(1))) window.scrollTo({ top: 0, behavior: 'smooth' }); }));
  document.getElementById('buscar').addEventListener('click', () => { location.hash = 'busca'; });

  // ---- login e troca de modo ----
  let empresaEscolhida = null;
  try { empresaEscolhida = localStorage.getItem('fato67-empresa'); } catch (e) { /* sem storage */ }
  async function recarregar() {
    const dados = await N.carregar(empresaEscolhida);
    if (dados) { D = dados; return true; }
    return false;
  }
  // Lê o texto dos PDFs que chegaram por e-mail e aplica as regras marcadas para fazer sozinho
  async function processarEntrada() {
    if (!real()) return false; let mudou = false; const sozinhos = [];
    for (const e of D.entrada.filter(x => x.caminho && x.texto == null)) {
      try { const blob = await N.baixar(e.caminho); e.texto = await lerTexto(blob, e.nome); await N.acoes.textoEntrada(e.id, e.texto, analiseDe(e)); mudou = true; } catch (x) { /* fica para a próxima */ }
    }
    for (const e of D.entrada.filter(x => !x.feito)) {
      const a = analiseDe(e), r = a.regra; if (!r || !r.automatico || !e.caminho && r.destino !== 'ignorar') continue;
      const doc = r.destino === 'documento' || r.destino === 'ambos', pag = r.destino === 'pagar' || r.destino === 'ambos';
      if ((doc && !a.tipo) || (pag && !(a.valor > 0 && a.vencimento && a.descricao))) continue;   // falta dado: fica para triagem manual
      try { await N.acoes.triar(e, { destino: r.destino, tipo: a.tipo, validade: a.validade, competencia: iso(today).slice(0, 8) + '01', descricao: a.descricao, valor: a.valor, vencimento: a.vencimento, categoria: a.categoria },
        cert(a.tipo), R.remetente(e.de)); e.feito = true; mudou = true; sozinhos.push(e.nome); } catch (x) { /* fica para triagem manual */ }
    }
    if (sozinhos.length) setTimeout(() => avisar(`Guardado sozinho pelas regras: ${sozinhos.join(', ')}.`), 300);
    return mudou;
  }
  function cabecalho() {
    const btn = document.getElementById('login'), banner = document.getElementById('banner'), selE = document.getElementById('empresa');
    if (real()) {
      btn.textContent = `${primeiro()} · sair`; btn.title = (D.usuario && D.usuario.email) || '';
      banner.hidden = true;
      selE.hidden = D.empresas.length < 2;
      selE.innerHTML = D.empresas.map(e => `<option value="${e.id}" ${e.id === D.empresa.id ? 'selected' : ''}>${esc(e.nome)}</option>`).join('');
    } else {
      btn.textContent = 'Entrar'; banner.hidden = false; selE.hidden = true;
    }
  }
  function telaEntrar() {
    document.getElementById('app').innerHTML = `<div class="card form" style="max-width:420px;margin:24px auto"><h1>Entrar</h1>
      <p class="sub">Use a conta Google do e-mail cadastrado pelo escritório.</p>
      <div class="btns"><button class="primary" id="g-ok" style="width:100%">Entrar com Google</button></div>
      <details style="margin-top:16px"><summary>Entrar com link por e-mail</summary>
        <label>E-mail<input id="m-email" type="email" autocomplete="email"></label>
        <div class="btns"><button id="m-ok">Enviar link</button></div></details>
      <p class="muted" style="margin-top:16px"><a href="#rotinas" id="demo">Ver a demonstração</a></p></div>`;
    document.getElementById('g-ok').onclick = () => N.entrarGoogle().catch(e => avisar(/provider is not enabled/i.test(e.message) ? 'O login com Google ainda está sendo ligado. Use o link por e-mail.' : e.message, 'bad'));
    document.getElementById('m-ok').onclick = () => { const em = document.getElementById('m-email').value.trim(); if (!em) return;
      N.entrarEmail(em).then(() => avisar('Link enviado. Abra o e-mail neste aparelho.')).catch(e => avisar(e.message, 'bad')); };
    document.getElementById('demo').onclick = () => setTimeout(render, 0);
  }
  document.getElementById('login').addEventListener('click', async () => {
    if (!N) { avisar('Sem conexão com o servidor.', 'bad'); return; }
    if (real()) { await N.sair(); location.reload(); return; }
    telaEntrar();
  });
  document.getElementById('empresa').addEventListener('change', e => {
    empresaEscolhida = e.target.value; try { localStorage.setItem('fato67-empresa', empresaEscolhida); } catch (x) { /* ok */ }
    acao(async () => {}).then(cabecalho);
  });

  async function iniciar() {
    // Quem já entrou antes vê "carregando" em vez da demonstração
    let temSessao = false;
    try { temSessao = Object.keys(localStorage).some(k => /^sb-.*-auth-token/.test(k)) || /[?&]code=/.test(location.search); } catch (e) { /* ok */ }
    if (N && temSessao) document.getElementById('app').innerHTML = '<p class="muted" style="text-align:center;margin-top:48px">Carregando…</p>';
    else render();
    if (!N) return;
    try {
      const u = await N.sessao();
      if (!u) { if (temSessao) render(); return; }
      if (await recarregar()) { cabecalho(); render(); if (await processarEntrada().catch(() => false)) { await recarregar(); render(); } return; }
      document.getElementById('app').innerHTML = `<div class="card" style="max-width:480px;margin:24px auto"><h1>Acesso ainda não liberado</h1>
        <p>Você entrou como <strong>${esc(u.email)}</strong>, mas este e-mail ainda não está ligado a nenhuma empresa. Peça ao escritório para liberar o acesso.</p>
        <div class="btns"><button id="sair2">Sair</button></div></div>`;
      document.getElementById('login').textContent = 'Sair'; D = { ...D, real: false };
      document.getElementById('sair2').onclick = () => N.sair().then(() => location.reload());
    } catch (e) { console.error('carregar', e && e.stack); render(); avisar('Erro ao carregar os dados: ' + e.message, 'bad'); }
  }
  window.addEventListener('hashchange', render);
  iniciar();
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
})();
