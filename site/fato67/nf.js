// Nota fiscal, e-mail do processo e documentos com timbrado: regras de texto, sem IA.
// Funciona no navegador (window.NF) e no Node (testes em backend/test/nf.test.js).
(function (raiz) {
  const sem = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
  const br = iso => { const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? `${m[3]}/${m[2]}/${m[1]}` : ''; };
  const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  const extenso = iso => { const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})/); if (!m) return ''; const d = +m[3];
    return `${d === 1 ? '1º' : d} de ${MESES[+m[2] - 1]} de ${m[1]}`; };
  const brl = v => (+v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

  // ---- CNPJ ----
  const digitos = s => String(s || '').replace(/\D/g, '');
  function cnpjValido(s) {
    const d = digitos(s); if (d.length !== 14 || /^(\d)\1+$/.test(d)) return false;
    const dv = n => { let soma = 0, p = n - 7; for (let i = 0; i < n; i++) { soma += +d[i] * p--; if (p < 2) p = 9; } const r = soma % 11; return r < 2 ? 0 : 11 - r; };
    return dv(12) === +d[12] && dv(13) === +d[13];
  }
  const cnpjFmt = s => { const d = digitos(s); return d.length === 14 ? d.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5') : String(s || ''); };

  // ---- números de referência: pecar pelo excesso ----
  // Os órgãos pedem números diferentes (PI, proposta, projeto, nº do negócio...). A regra do Roger:
  // todo número que existir vai na NF; sobrar não tem problema, faltar faz cancelar e reemitir.
  function numeros(pi) {
    const l = [];
    if (pi.proposta) l.push(['Proposta', pi.proposta]);
    if (pi.projeto) l.push(['Projeto', pi.projeto]);
    if (pi.negocio) l.push(['Nº do negócio', pi.negocio]);
    (pi.outros || []).filter(o => o && o.valor).forEach(o => l.push([o.rotulo || 'Nº', o.valor]));
    return l;
  }

  // Períodos de veiculação: "DO DIA 10/11/2026 AO DIA 13/11/2026 E NO DIA 20/11/2026"
  function periodoTxt(periodos) {
    return (periodos || []).filter(p => p && p.inicio).map(p => !p.fim || p.fim === p.inicio ? `NO DIA ${br(p.inicio)}` : `DO DIA ${br(p.inicio)} AO DIA ${br(p.fim)}`).join(' E ');
  }

  // Descrição do serviço prestado, no formato que o Roger já usa
  function descricao(pi, emp) {
    emp = emp || {};
    const partes = [];
    const refs = numeros(pi).map(([r, v]) => `${r}: ${v}`).join(' // ');
    const campanha = String(pi.campanha || '').trim();
    if (refs || campanha) partes.push([refs, campanha].filter(Boolean).join(' . '));
    if (pi.numero) partes.push(`PI NO: ${pi.numero}`);
    const per = periodoTxt(pi.periodos);
    if (per) partes.push(`VEICULADO NO SITE ${String(emp.site || '').toUpperCase() || '(SITE)'} ${per}`.replace(/\s+/g, ' '));
    if (emp.dados_bancarios) partes.push(`DADOS BANCÁRIOS DO FAVORECIDO: ${String(emp.dados_bancarios).trim()}`);
    return partes.join(' // ');
  }

  // Conferência antes de pedir a NF: o que falta ou está estranho
  function conferir(pi, tomador, emp) {
    const av = [];
    if (!pi.numero && !numeros(pi).length) av.push('Nenhum número de referência (PI, proposta, projeto ou negócio).');
    if (!(+pi.valor > 0)) av.push('Falta o valor.');
    const per = (pi.periodos || []).filter(p => p && p.inicio);
    if (!per.length) av.push('Falta o período de veiculação.');
    per.forEach(p => { if (p.fim && p.fim < p.inicio) av.push(`Período com fim antes do início: ${br(p.inicio)} a ${br(p.fim)}.`); });
    if (!tomador || !tomador.cnpj) av.push('O cliente (tomador) está sem CNPJ no cadastro.');
    else if (!cnpjValido(tomador.cnpj)) av.push(`CNPJ do tomador não confere: ${tomador.cnpj}.`);
    if (tomador && !tomador.endereco) av.push('O cliente (tomador) está sem endereço no cadastro.');
    if (emp && !emp.dados_bancarios) av.push('Faltam os dados bancários da empresa (Cadastros › Dados da empresa).');
    return av;
  }

  // Ficha completa da NF, pronta para colar no emissor ou mandar ao escritório
  function ficha(pi, tomador, agencia, emp) {
    tomador = tomador || {}; emp = emp || {};
    const l = ['TOMADOR DO SERVIÇO',
      `CPF / CNPJ / NIF: ${cnpjFmt(tomador.cnpj) || '—'}`,
      `Nome / Nome Empresarial: ${tomador.razao_social || tomador.nome || '—'}`,
      `Endereço: ${tomador.endereco || '—'}`,
      `Município: ${tomador.municipio || '—'}`,
      `CEP: ${tomador.cep || '—'}`];
    if (agencia && agencia.nome) l.push('', 'SERVIÇO INTERMEDIADO POR:', String(agencia.nome).toUpperCase(), `CNPJ: ${cnpjFmt(agencia.cnpj) || '—'}`);
    if (emp.nf_codigo_nacional) l.push('', `Código de Tributação Nacional: ${emp.nf_codigo_nacional}`);
    if (emp.nf_codigo_municipal) l.push('', `Código Complementar Municipal: ${emp.nf_codigo_municipal}`);
    l.push('', `DESCRIÇÃO DO SERVIÇO PRESTADO: ${descricao(pi, emp)}`, '', `VALOR: ${+pi.valor > 0 ? brl(pi.valor) : '—'}`);
    return l.join('\n');
  }

  // ---- textos com campos: {pi}, {orgao}, {data}... ----
  const chave = s => sem(s).replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
  function campos(texto) { return [...new Set([...String(texto || '').matchAll(/\{([^{}\n]{1,40})\}/g)].map(m => chave(m[1])))]; }
  function preencher(texto, vars) {
    const v = {}; Object.entries(vars || {}).forEach(([k, x]) => { v[chave(k)] = x; });
    return String(texto || '').replace(/\{([^{}\n]{1,40})\}/g, (m, k) => { const x = v[chave(k)]; return x == null || x === '' ? m : String(x); });
  }
  // Campos de um texto que a plataforma não sabe preencher: viram caixas para digitar
  const faltando = (texto, vars) => campos(preencher(texto, vars));

  // Variáveis da PI para o e-mail do processo
  function varsPi(pi, emp, extra) {
    emp = emp || {};
    return { pi: pi.numero, orgao: pi.orgao, cliente: pi.orgao, agencia: pi.cliente, proposta: pi.proposta, projeto: pi.projeto, negocio: pi.negocio,
      campanha: pi.campanha, periodo: periodoTxt(pi.periodos).toLowerCase(), valor: +pi.valor > 0 ? brl(pi.valor) : '', nf: pi.nf_numero,
      numeros: numeros(pi).map(([r, v]) => `${r} ${v}`).concat(pi.numero ? [`PI ${pi.numero}`] : []).join(', '),
      empresa: emp.razao_social || emp.nome, responsavel: emp.responsavel, ...(extra || {}) };
  }
  const ASSUNTO = 'Processo - PI {pi} {orgao}';
  const CORPO = 'Prezados,\n\nSegue anexo os documentos referentes ao processo da PI {pi} ({orgao}): {numeros}.\n\nFico à disposição.\n\nAtt\n{responsavel}\n{empresa}';

  // Variáveis da empresa para os documentos com timbrado
  function varsEmpresa(emp, hojeIso) {
    emp = emp || {};
    return { empresa: emp.razao_social || emp.nome, razao_social: emp.razao_social || emp.nome, cnpj: cnpjFmt(emp.cnpj), endereco: emp.endereco, municipio: emp.municipio,
      cidade: String(emp.municipio || '').split('/')[0].trim(), cep: emp.cep, telefone: emp.telefone, email: emp.email_contato, site: emp.site,
      responsavel: emp.responsavel, cargo: emp.responsavel_cargo, data: extenso(hojeIso), data_curta: br(hojeIso) };
  }

  const api = { cnpjValido, cnpjFmt, numeros, periodoTxt, descricao, conferir, ficha, campos, preencher, faltando, varsPi, varsEmpresa, extenso, br, ASSUNTO, CORPO };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else raiz.NF = api;
})(typeof window !== 'undefined' ? window : globalThis);
