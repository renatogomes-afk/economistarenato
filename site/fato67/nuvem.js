// Camada de dados real (Supabase). Monta o mesmo formato dos dados de demonstração,
// para as telas funcionarem igual nos dois modos. Sem login, nada é lido.
(function () {
  const C = window.FATO67_CONFIG;
  if (!C || !window.supabase) return;
  const sb = window.supabase.createClient(C.url, C.chave, { auth: { flowType: 'pkce', persistSession: true, detectSessionInUrl: true } });
  const hoje = () => { const x = new Date(); x.setMinutes(x.getMinutes() - x.getTimezoneOffset()); return x.toISOString().slice(0, 10); };
  const ok = ({ data, error }) => { if (error) throw new Error(error.message); return data; };
  // Coluna nova que o banco ainda não tem (migração pendente): grava sem ela, em vez de falhar
  const semColuna = r => r && r.error && /column .*does not exist|schema cache|could not find the/i.test(r.error.message);
  let faltaMigracao = false;
  const comOuSem = async (com, sem) => { const r = await com(); if (!semColuna(r)) return ok(r); faltaMigracao = true; return ok(await sem()); };
  const tira = (o, ...ks) => { const x = { ...o }; ks.forEach(k => delete x[k]); return x; };
  const limpa = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\w.-]+/g, '_').slice(-80);
  let emp = null, user = null;

  async function sessao() {
    const { data } = await sb.auth.getSession();
    // Depois do login, tira ?code= da barra de endereço
    if (/[?&]code=/.test(location.search)) history.replaceState(null, '', location.pathname + location.hash);
    user = data.session ? data.session.user : null;
    if (user) await sb.rpc('aceitar_convites');
    return user;
  }
  const destino = () => location.origin + location.pathname;
  const entrarGoogle = () => sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: destino() } }).then(ok);
  const entrarEmail = email => sb.auth.signInWithOtp({ email, options: { emailRedirectTo: destino() } }).then(ok);
  const sair = () => sb.auth.signOut();

  async function empresas() { return ok(await sb.from('empresas').select('*').order('nome')); }

  async function carregar(empresaId) {
    const lista = await empresas();
    if (!lista.length) return null;
    emp = lista.find(e => e.id === empresaId) || lista[0];
    const q = t => sb.from(t).select('*').eq('empresa_id', emp.id);
    let [contas, saldos, docs, orgaos, agencias, pis, pagar, receber, entrada, extrato, regras, tiposDoc, modelos, remetentes] = (await Promise.all([
      q('contas_bancarias').order('ordem'), q('saldos').order('data', { ascending: false }).limit(400),
      q('documentos').order('criado_em', { ascending: false }), q('orgaos').order('nome'), q('agencias').order('nome'),
      q('pis').order('data', { ascending: false }), q('contas_pagar'), q('contas_receber').order('vencimento').limit(2000),
      q('entrada').eq('resolvido', false).order('recebido_em', { ascending: false }),
      q('extrato').order('data', { ascending: false }).limit(200), q('regras').order('criado_em'),
      q('tipos_doc'), q('modelos_doc').order('nome'), q('remetentes_email').order('email')
    ])).map(ok);
    const agIds = agencias.map(a => a.id), piIds = pis.map(p => p.id);
    const [atend, manuais, piArq] = (await Promise.all([
      agIds.length ? sb.from('atendentes').select('*').in('agencia_id', agIds) : { data: [] },
      agIds.length ? sb.from('manuais').select('*').in('agencia_id', agIds) : { data: [] },
      piIds.length ? sb.from('pi_arquivos').select('*').in('pi_id', piIds) : { data: [] }
    ])).map(ok);
    const orgNome = id => (orgaos.find(o => o.id === id) || {}).nome || '—';
    const agNome = id => (agencias.find(a => a.id === id) || {}).nome || '—';
    const ultimo = id => saldos.find(s => s.conta_id === id);
    const doc = d => ({ id: d.id, nome: d.tipo, numero: d.numero, validade: d.validade, arquivo: d.arquivo, semArquivo: !d.arquivo, criado: d.criado_em, competencia: d.competencia || (d.criado_em || '').slice(0, 7) + '-01', descricao: d.descricao || '' });
    const todosDocs = docs; docs = docs.filter(d => d.atual);
    return {
      real: true, empresa: emp, empresas: lista, usuario: user, faltaMigracao: () => faltaMigracao || !('leitura_pi' in (agencias[0] || { leitura_pi: 1 })),
      saldos: contas.map(c => { const s = ultimo(c.id); return { id: c.id, conta: c.nome, tipo: c.tipo, saldo: s ? +s.saldo : 0, data: s ? s.data : null, origem: s ? s.origem : null }; }),
      certidoes: docs.filter(d => !d.pai_id).map(d => ({ ...doc(d), historico: todosDocs.filter(v => !v.atual && v.tipo === d.tipo && !v.pai_id).map(doc), internas: docs.filter(i => i.pai_id === d.id).map(doc) }))
        .map(c => (c.internas.length ? c : { ...c, internas: undefined })),
      padrao: emp.docs_padrao || [],
      passosPadrao: emp.passos_padrao && emp.passos_padrao.length ? emp.passos_padrao : ['Conferir a PI', 'Emitir a NF', 'Juntar os prints', 'Enviar o processo'],
      orgaos: orgaos.map(o => ({ id: o.id, nome: o.nome, registro: o.registro, extras: o.extras || [], mapeado: o.mapeado,
        razao_social: o.razao_social, cnpj: o.cnpj, endereco: o.endereco, municipio: o.municipio, cep: o.cep, email: o.email, assunto_email: o.assunto_email, texto_email: o.texto_email })),
      agencias: agencias.map(a => ({ id: a.id, nome: a.nome, padrao: a.email_padrao || '', cnpj: a.cnpj, leitura: a.leitura_pi || {}, assunto_email: a.assunto_email, texto_email: a.texto_email, atendentes: atend.filter(t => t.agencia_id === a.id).map(t => ({ id: t.id, cliente: orgNome(t.orgao_id), nome: t.nome, email: t.email })) })),
      manuais: manuais.map(m => ({ agencia: agNome(m.agencia_id), cliente: orgNome(m.orgao_id), passos: m.passos })),
      pis: pis.map(p => {
        const arq = piArq.filter(a => a.pi_id === p.id), nf = arq.find(a => a.tipo === 'nf');
        return { id: p.id, numero: p.numero, orgao: orgNome(p.orgao_id), cliente: agNome(p.agencia_id), data: p.data,
          pasta: { nf: nf ? nf.nome : null, prints: arq.filter(a => a.tipo === 'print').map(a => a.nome), arquivos: arq },
          avulsos: arq.filter(a => a.tipo === 'avulso').map(a => a.nome),
          status: p.status === 'aberta' ? 'pendente' : 'enviada', enviada: p.enviada_em, sel: p.anexos || undefined, feitos: p.passos_feitos,
          proposta: p.proposta, projeto: p.projeto, negocio: p.negocio, campanha: p.campanha, outros: p.outros_numeros || [], periodos: p.periodos || [],
          valor: p.valor == null ? null : +p.valor, nf_status: nf ? 'emitida' : p.nf_status, nf_solicitada: p.nf_solicitada_em, nf_numero: p.nf_numero, nf_obs: p.nf_obs || '', envio: p.envio };
      }),
      pagar: pagar.map(p => ({ id: p.id, desc: p.descricao, fornecedor: p.fornecedor || '—', categoria: p.categoria || 'A classificar', venc: p.vencimento, valor: +p.valor, origem: p.origem || 'Manual', status: p.pago_em ? 'pago' : 'pendente', pago: p.pago_em })),
      receber: receber.filter(r => !r.recebido_em).map(r => ({ id: r.id, cliente: r.cliente, ref: r.referencia || '', venc: r.vencimento, valor: +r.valor, pi_id: r.pi_id })),
      // Todos os recebíveis (abertos e recebidos), para as datas por PI
      recebiveis: receber.map(r => ({ id: r.id, cliente: r.cliente, ref: r.referencia || '', venc: r.vencimento, valor: +r.valor, pi_id: r.pi_id, recebido: r.recebido_em })),
      entrada: entrada.map(e => ({ id: e.id, caminho: e.arquivo, nome: e.nome || (e.arquivo ? e.arquivo.split('/').pop().replace(/^[0-9a-f-]{36}-/, '') : (e.assunto || '(sem anexo)')),
        de: e.de || '', assunto: e.assunto || '', texto: e.texto, corpo: e.corpo || '', origem: e.origem, recebido: e.recebido_em,
        lido: { tipo: e.tipo, validade: e.validade, valor: e.valor == null ? null : +e.valor, vencimento: e.vencimento, linha: e.linha_digitavel, descricao: e.descricao, categoria: e.categoria } })),
      regras, tiposDoc, modelos, remetentes,
      extrato: extrato.map(x => ({ id: x.id, conta_id: x.conta_id, data: x.data, valor: +x.valor, descricao: x.descricao, conciliado: x.conciliado, pagar: x.conta_pagar_id, receber: x.conta_receber_id })),
      whatsappExemplo: ''
    };
  }

  async function subir(pasta, file) {
    const caminho = `${emp.id}/${pasta}/${crypto.randomUUID()}-${limpa(file.name)}`;
    ok(await sb.storage.from('arquivos').upload(caminho, file, { contentType: file.type || 'application/octet-stream' }));
    return caminho;
  }
  const baixar = async caminho => ok(await sb.storage.from('arquivos').download(caminho));

  const acoes = {
    async salvarContas(lista) {
      ok(await sb.from('contas_pagar').insert(lista.map(p => ({ empresa_id: emp.id, descricao: p.desc, categoria: p.categoria, vencimento: p.venc, valor: p.valor, origem: p.origem }))));
    },
    async novaConta({ desc, venc, valor, categoria }) {
      ok(await sb.from('contas_pagar').insert({ empresa_id: emp.id, descricao: desc, vencimento: venc, valor, categoria, origem: 'Manual' }));
    },
    async marcarPaga(id) { ok(await sb.from('contas_pagar').update({ pago_em: hoje() }).eq('id', id)); },
    async novoReceber({ cliente, ref, venc, valor }) {
      ok(await sb.from('contas_receber').insert({ empresa_id: emp.id, cliente, referencia: ref, vencimento: venc, valor }));
    },
    // Datas por PI: quando a PI chegou e quando o pagamento dela entrou
    async dataPi(id, data) { ok(await sb.from('pis').update({ data }).eq('id', id)); },
    async receberPi(pi, x) {
      // x: { id (recebível já existente), data (recebido em; vazio desfaz), previsto, valor, cliente }
      const linha = { recebido_em: x.data || null };
      if (x.previsto) linha.vencimento = x.previsto; if (x.valor) linha.valor = x.valor;
      if (x.id) { ok(await sb.from('contas_receber').update({ ...linha, pi_id: pi.id }).eq('id', x.id)); return; }
      ok(await sb.from('contas_receber').insert({ empresa_id: emp.id, cliente: x.cliente || 'Agência', referencia: `PI ${pi.numero}`, pi_id: pi.id,
        vencimento: x.previsto || x.data || hoje(), valor: x.valor || 0, recebido_em: x.data || null }));
    },
    async marcarRecebido(id) { ok(await sb.from('contas_receber').update({ recebido_em: hoje() }).eq('id', id)); },
    async criarPi({ numero, orgao, agencia, anexos, proposta, projeto, negocio, campanha, outros, periodos, valor, entrada, data }) {
      const linha = { empresa_id: emp.id, numero, orgao_id: orgao, agencia_id: agencia, anexos, proposta, projeto, negocio, campanha };
      if (data) linha.data = data;
      if (outros) linha.outros_numeros = outros; if (periodos) linha.periodos = periodos; if (valor) linha.valor = valor; if (entrada) linha.entrada_id = entrada;
      return comOuSem(() => sb.from('pis').insert(linha).select('id').single(), () => sb.from('pis').insert(tira(linha, 'entrada_id')).select('id').single());
    },
    // PI lida da caixa de entrada: o arquivo da agência entra na pasta da PI (volta para a agência no processo) e sai da triagem
    async entradaParaPi(e, piId, nome) {
      if (e.caminho) ok(await sb.from('pi_arquivos').insert({ pi_id: piId, tipo: 'avulso', nome, arquivo: e.caminho }));
      ok(await sb.from('entrada').update({ resolvido: true, destino: 'pi' }).eq('id', e.id));
    },
    // Regras de leitura da PI que a agência ensinou (rótulos, apelidos de cliente, valor da NF)
    async salvarLeitura(agenciaId, leitura) {
      const r = await sb.from('agencias').update({ leitura_pi: leitura }).eq('id', agenciaId);
      if (semColuna(r)) { faltaMigracao = true; return false; } ok(r); return true;
    },
    // ---- nota fiscal da PI ----
    async dadosNf(id, x) {
      ok(await sb.from('pis').update({ proposta: x.proposta || null, projeto: x.projeto || null, negocio: x.negocio || null, campanha: x.campanha || null,
        outros_numeros: x.outros || [], periodos: x.periodos || [], valor: x.valor || null }).eq('id', id));
    },
    // Observação do pedido de NF à contabilidade (banco sem a coluna: segue sem gravar)
    async obsNf(id, obs) { const r = await sb.from('pis').update({ nf_obs: obs || null }).eq('id', id); if (semColuna(r)) { faltaMigracao = true; return false; } ok(r); return true; },
    async nfStatus(id, status, numero) {
      const linha = { nf_status: status };
      if (status === 'solicitada') linha.nf_solicitada_em = new Date().toISOString();
      if (numero !== undefined) linha.nf_numero = numero || null;
      ok(await sb.from('pis').update(linha).eq('id', id));
    },
    // ---- envio do processo pela plataforma (função enviar-processo, SMTP do e-mail escolhido) ----
    async enviarProcesso(corpo) {
      const { data, error } = await sb.functions.invoke('enviar-processo', { body: corpo });
      if (error) { let m = error.message; try { const j = await error.context.json(); m = j.erro || m; } catch (e) { /* sem corpo */ } throw new Error(m); }
      return data;
    },
    async registrarEnvio(id, envio) { ok(await sb.from('pis').update({ envio }).eq('id', id)); },
    async salvarRemetente(r) {
      const linha = { empresa_id: emp.id, nome: r.nome || null, email: r.email, smtp_host: r.host || 'smtp.gmail.com', smtp_porta: +r.porta || 465, smtp_usuario: r.usuario || null };
      const salvo = ok(r.id ? await sb.from('remetentes_email').update(linha).eq('id', r.id).select('id').single() : await sb.from('remetentes_email').insert(linha).select('id').single());
      if (r.senha) ok(await sb.rpc('guardar_senha_email', { rid: salvo.id, s: r.senha }));
      return salvo.id;
    },
    async excluirRemetente(id) { ok(await sb.from('remetentes_email').delete().eq('id', id)); },
    // ---- empresa, certidões e documentos próprios ----
    async salvarEmpresa(x) { ok(await sb.from('empresas').update(x).eq('id', emp.id)); },
    async salvarEmissor(tipo, emissor) {
      const r = await sb.from('tipos_doc').upsert({ empresa_id: emp.id, tipo, emissor });
      if (semColuna(r)) { faltaMigracao = true; return false; } ok(r); return true;
    },
    async salvarTipoDoc(t) { ok(await sb.from('tipos_doc').upsert({ empresa_id: emp.id, tipo: t.tipo, link: t.link || null, validade_dias: t.validade_dias || null, como: t.como || null })); },
    async salvarModelo(m) {
      const linha = { empresa_id: emp.id, nome: m.nome, corpo: m.corpo, validade_dias: m.validade_dias || null, atualizado_em: new Date().toISOString() };
      ok(m.id ? await sb.from('modelos_doc').update(linha).eq('id', m.id) : await sb.from('modelos_doc').upsert(linha, { onConflict: 'empresa_id,nome' }));
      if (!(await sb.from('documentos').select('id').eq('empresa_id', emp.id).eq('tipo', m.nome).limit(1)).data.length)
        ok(await sb.from('documentos').insert({ empresa_id: emp.id, tipo: m.nome, origem: 'cadastro' }));
    },
    async excluirModelo(id) { ok(await sb.from('modelos_doc').delete().eq('id', id)); },
    async anexosPi(id, anexos) { ok(await sb.from('pis').update({ anexos }).eq('id', id)); },
    async passosPi(id, n) { ok(await sb.from('pis').update({ passos_feitos: n }).eq('id', id)); },
    // Exclui a PI, seus registros de arquivo e os arquivos guardados no Storage
    async excluirPi(id) {
      const arqs = ok(await sb.from('pi_arquivos').select('arquivo').eq('pi_id', id));
      if (arqs.length) ok(await sb.storage.from('arquivos').remove(arqs.map(a => a.arquivo)));
      ok(await sb.from('contas_receber').update({ pi_id: null }).eq('pi_id', id));
      ok(await sb.from('pis').delete().eq('id', id));
    },
    async statusPi(id, status) { ok(await sb.from('pis').update({ status, enviada_em: status === 'enviada' ? hoje() : null }).eq('id', id)); },
    async arquivoPi(id, tipo, file, nome) {
      const arquivo = await subir('pis', file);
      ok(await sb.from('pi_arquivos').insert({ pi_id: id, tipo, nome: nome || file.name, arquivo }));
    },
    // Nova versão de documento: guarda o arquivo, cria a versão e aposenta a anterior
    async atualizarDocumento(c, interna, file, validade, competencia, descricao) {
      const velho = interna ? (c.internas || []).find(i => i.nome === interna) : c;
      // Cópia de um mês anterior ao da versão atual entra só no histórico
      const antigo = !!(competencia && velho && velho.id && velho.arquivo && velho.competencia && competencia < velho.competencia);
      const arquivo = typeof file === 'string' ? file : file ? await subir('documentos', file) : (velho && velho.arquivo) || null;
      const linha = { empresa_id: emp.id, tipo: interna || c.nome, numero: velho && velho.numero, validade, arquivo, pai_id: interna ? c.id : null, origem: 'upload', competencia: competencia || undefined, atual: !antigo };
      if (descricao) linha.descricao = descricao;
      const novo = await comOuSem(() => sb.from('documentos').insert(linha).select('id').single(), () => sb.from('documentos').insert(tira(linha, 'descricao')).select('id').single());
      if (velho && velho.id && !antigo) {
        ok(await sb.from('documentos').update({ atual: false }).eq('id', velho.id));
        if (!interna) ok(await sb.from('documentos').update({ pai_id: novo.id }).eq('pai_id', velho.id).eq('atual', true));
      }
    },
    // ---- caixa de entrada (triagem) ----
    async subirEntrada(file, texto, a) {
      const arquivo = await subir('entrada', file);
      ok(await sb.from('entrada').insert({ empresa_id: emp.id, arquivo, nome: file.name, texto, origem: 'upload', sugestao: a.sugestao, tipo: a.tipo, motivo: a.motivo,
        validade: a.validade, valor: a.valor, vencimento: a.vencimento, linha_digitavel: a.linha, descricao: a.descricao, categoria: a.categoria }));
    },
    async textoEntrada(id, texto, a) {
      ok(await sb.from('entrada').update({ texto, sugestao: a.sugestao, tipo: a.tipo, motivo: a.motivo, validade: a.validade, valor: a.valor, vencimento: a.vencimento,
        linha_digitavel: a.linha, descricao: a.descricao, categoria: a.categoria }).eq('id', id));
    },
    // Qualifica um item: Arquivo, conta a pagar, os dois, PI ou descartar; e aprende a regra do remetente
    async triar(e, x, cert, remetente) {
      if (x.destino === 'documento' || x.destino === 'ambos') await acoes.atualizarDocumento(cert || { nome: x.tipo }, null, e.caminho, x.validade || null, x.competencia, x.descricaoDoc);
      if (x.destino === 'pagar' || x.destino === 'ambos') ok(await sb.from('contas_pagar').insert({ empresa_id: emp.id, descricao: x.descricao, vencimento: x.vencimento, valor: x.valor,
        categoria: x.categoria || 'A classificar', origem: e.origem === 'email' ? 'E-mail' : 'Upload', linha_digitavel: e.lido.linha || null, documento: e.caminho }));
      if (x.destino === 'pi') { const l = { pi_id: x.pi, tipo: x.tipoPi || 'nf', nome: e.nome, arquivo: e.caminho, descricao: x.descricaoDoc || null };
        await comOuSem(() => sb.from('pi_arquivos').insert(l), () => sb.from('pi_arquivos').insert(tira(l, 'descricao'))); }
      if (x.destino === 'ignorar' && e.caminho) await sb.storage.from('arquivos').remove([e.caminho]);
      ok(await sb.from('entrada').update({ resolvido: true, destino: x.destino }).eq('id', e.id));
      const padrao = remetente; if (!padrao || x.destino === 'pi') return;
      const velha = ok(await sb.from('regras').select('*').eq('empresa_id', emp.id).eq('campo', 'remetente').eq('padrao', padrao)).at(0);
      const mesma = velha && velha.destino === x.destino;
      const linha = { empresa_id: emp.id, campo: 'remetente', padrao, destino: x.destino, tipo_doc: x.tipo || null, categoria: x.categoria || null,
        descricao: x.destino === 'pagar' || x.destino === 'ambos' ? x.descricao : null, vezes: mesma ? velha.vezes + 1 : 1, automatico: !!x.sempre || (mesma && velha.automatico) };
      ok(await sb.from('regras').upsert(linha, { onConflict: 'empresa_id,campo,padrao' }));
    },
    async excluirRegra(id) { ok(await sb.from('regras').delete().eq('id', id)); },
    async resolverEntrada(id) { ok(await sb.from('entrada').update({ resolvido: true }).eq('id', id)); },
    async saldo(conta, valor, data) {
      ok(await sb.from('saldos').upsert({ empresa_id: emp.id, conta_id: conta, data: data || hoje(), saldo: valor, origem: 'manual' }));
    },
    async importarExtrato(conta, r) {
      const linhas = r.lancamentos.map(l => ({ empresa_id: emp.id, conta_id: conta, data: l.data, valor: l.valor, descricao: l.descricao, chave: l.chave, origem: r.origem }));
      let novos = 0;
      for (let i = 0; i < linhas.length; i += 500) {
        novos += ok(await sb.from('extrato').upsert(linhas.slice(i, i + 500), { onConflict: 'conta_id,chave', ignoreDuplicates: true }).select('id')).length;
      }
      if (r.saldo) ok(await sb.from('saldos').upsert({ empresa_id: emp.id, conta_id: conta, data: r.saldo.data, saldo: r.saldo.valor, origem: r.origem }));
      return novos;
    },
    // ---- cadastros ----
    async salvarOrgao(o) {
      const linha = { empresa_id: emp.id, nome: o.nome, registro: o.registro || null, extras: o.extras || [], mapeado: !!o.mapeado,
        razao_social: o.razao_social || null, cnpj: o.cnpj || null, endereco: o.endereco || null, municipio: o.municipio || null, cep: o.cep || null,
        email: o.email || null, assunto_email: o.assunto_email || null, texto_email: o.texto_email || null };
      ok(o.id ? await sb.from('orgaos').update(linha).eq('id', o.id) : await sb.from('orgaos').insert(linha));
    },
    async excluirOrgao(id) { const r = await sb.from('orgaos').delete().eq('id', id); if (r.error) throw new Error(/foreign key/i.test(r.error.message) ? 'este cliente tem PIs; não dá para excluir' : r.error.message); },
    async salvarAgencia(a) {
      const linha = { empresa_id: emp.id, nome: a.nome, email_padrao: a.email || null, cnpj: a.cnpj || null, assunto_email: a.assunto_email || null, texto_email: a.texto_email || null };
      ok(a.id ? await sb.from('agencias').update(linha).eq('id', a.id) : await sb.from('agencias').insert(linha));
    },
    async excluirAgencia(id) { const r = await sb.from('agencias').delete().eq('id', id); if (r.error) throw new Error(/foreign key/i.test(r.error.message) ? 'esta agência tem PIs; não dá para excluir' : r.error.message); },
    async salvarAtendente(t) { ok(await sb.from('atendentes').insert({ agencia_id: t.agencia, orgao_id: t.orgao, nome: t.nome || null, email: t.email })); },
    async excluirAtendente(id) { ok(await sb.from('atendentes').delete().eq('id', id)); },
    async docsPadrao(lista) { ok(await sb.from('empresas').update({ docs_padrao: lista }).eq('id', emp.id)); },
    async novoTipoDoc(tipo) { ok(await sb.from('documentos').insert({ empresa_id: emp.id, tipo, origem: 'cadastro' })); },
    // ---- conciliação ----
    async conciliar(x, conta) {
      if (x.valor < 0) {
        ok(await sb.from('contas_pagar').update({ pago_em: x.data }).eq('id', conta));
        ok(await sb.from('extrato').update({ conciliado: true, conta_pagar_id: conta }).eq('id', x.id));
      } else {
        ok(await sb.from('contas_receber').update({ recebido_em: x.data }).eq('id', conta));
        ok(await sb.from('extrato').update({ conciliado: true, conta_receber_id: conta }).eq('id', x.id));
      }
    },
    // Lançamento do extrato sem conta correspondente: cria a conta já quitada e liga
    async lancarDoExtrato(x) {
      if (x.valor < 0) {
        const c = ok(await sb.from('contas_pagar').insert({ empresa_id: emp.id, descricao: x.descricao || 'Saída do extrato', vencimento: x.data, valor: -x.valor, pago_em: x.data, origem: 'Extrato', categoria: 'A classificar' }).select('id').single());
        ok(await sb.from('extrato').update({ conciliado: true, conta_pagar_id: c.id }).eq('id', x.id));
      } else {
        const c = ok(await sb.from('contas_receber').insert({ empresa_id: emp.id, cliente: x.descricao || 'Entrada do extrato', vencimento: x.data, valor: x.valor, recebido_em: x.data }).select('id').single());
        ok(await sb.from('extrato').update({ conciliado: true, conta_receber_id: c.id }).eq('id', x.id));
      }
    },
    async ignorarExtrato(id) { ok(await sb.from('extrato').update({ conciliado: true }).eq('id', id)); },
    async convidar(email, papel) { ok(await sb.from('convites').upsert({ email: email.trim().toLowerCase(), empresa_id: emp.id, papel })); }
  };

  window.Nuvem = { sb, sessao, entrarGoogle, entrarEmail, sair, carregar, baixar, acoes, hoje };
})();
