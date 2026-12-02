// Dados de demonstração. Nenhum dado real da FATO67, de clientes ou de órgãos.
(function () {
  const mes = n => { const x = new Date(); x.setDate(1); x.setMonth(x.getMonth() + n); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-01`; };
  const br = s => s.split('-').reverse().join('/');
  const d = n => { const x = new Date(); x.setHours(0,0,0,0); x.setDate(x.getDate() + n); return x.toISOString().slice(0,10); };
  window.DEMO = {
    // Dados fictícios da empresa para NF, timbrado e e-mail
    empresaDemo: { nome: 'Empresa Demonstração', razao_social: 'EMPRESA DEMONSTRACAO COMUNICACAO LTDA', cnpj: '11.222.333/0001-81', site: 'https://empresa.exemplo',
      endereco: 'Rua Exemplo, 100 - Centro', municipio: 'Cidade Exemplo/UF', cep: '00000-000', telefone: '(00) 0000-0000', email_contato: 'contato@empresa.exemplo',
      responsavel: 'Fulano de Tal', responsavel_cargo: 'Sócio-administrador',
      dados_bancarios: 'BANCO EXEMPLO S.A., EMPRESA DEMONSTRACAO COMUNICACAO LTDA, CNPJ:11.222.333/0001-81, AG 0001, CONTA CORRENTE 0000000-0, CHAVE PIX CNPJ: 11222333000181',
      nf_codigo_nacional: '01.03.01 - Processamento de dados, textos, imagens...', nf_codigo_municipal: '01.03.01.002 - PORTAIS, PROVEDORES DE CONTEUDO E OUTROS SERVICOS DE INFORMACOES NA INTERNET',
      email_escritorio: 'fiscal@escritorio.exemplo' },
    tiposDoc: [
      { tipo: 'CND Federal (Receita e PGFN)', link: 'https://servicos.receitafederal.gov.br/servico/certidoes/', validade_dias: 180, como: 'Certidão de débitos federais, pessoa jurídica, pelo CNPJ.' },
      { tipo: 'CND Trabalhista (TST)', link: 'https://cndt-certidao.tst.jus.br/inicio.faces', validade_dias: 180, como: 'Emitir certidão, pelo CNPJ.' },
      { tipo: 'CRF do FGTS', link: 'https://consulta-crf.caixa.gov.br/consultacrf/pages/consultaEmpregador.jsf', validade_dias: 30, como: 'Consulta regularidade do empregador. Vence a cada 30 dias.' }],
    modelos: [],
    remetentes: [{ id: 'demo', nome: 'Fulano · Empresa', email: 'fulano@empresa.exemplo', smtp_host: 'smtp.gmail.com', smtp_porta: 465, tem_senha: true }],
    saldos: [
      { conta: 'C6 Bank PJ', tipo: 'PJ', saldo: 48320.55 },
      { conta: 'C6 Bank PF', tipo: 'PF', saldo: 3120.10 },
      { conta: 'Mercado Pago PF', tipo: 'PF', saldo: 1875.40 },
      { conta: 'Banco do Brasil PF', tipo: 'PF', saldo: 6210.00 }
    ],
    // Certidões e documentos da empresa, reaproveitados em todas as PIs
    certidoes: [
      { nome: 'CND Federal (Receita e PGFN)', validade: d(62), historico: [{ nome: 'CND Federal (Receita e PGFN)', validade: d(-5), competencia: mes(-2) }] },
      { nome: 'CND Trabalhista (TST)', validade: d(9), historico: [{ nome: 'CND Trabalhista (TST)', validade: d(-20), competencia: mes(-1) }, { nome: 'CND Trabalhista (TST)', validade: d(-50), competencia: mes(-2) }] },
      { nome: 'CRF do FGTS', validade: d(21) },
      { nome: 'CND Estadual', validade: d(-3) },
      { nome: 'CND Municipal', validade: d(40) },
      // Certificados de registro: validade própria + certidões internas com vencimento próprio
      { nome: 'CERCA Municipal', validade: d(127), internas: [
        { nome: 'CRF do FGTS', validade: d(-212) }, { nome: 'Certidão municipal', validade: d(-217) },
        { nome: 'Certidão estadual', validade: d(-186) }, { nome: 'Falência e concordata', validade: d(-216) },
        { nome: 'Federal e trabalhista', validade: d(298) }, { nome: 'Alvará', validade: d(36) }, { nome: 'Balanço', validade: d(552) } ] },
      { nome: 'CERCA Estadual', validade: d(148), internas: [
        { nome: 'CRF do FGTS', validade: d(-212) }, { nome: 'Certidão estadual', validade: d(-188) },
        { nome: 'Falência e concordata', validade: d(-218) }, { nome: 'Federal e trabalhista', validade: d(297) }, { nome: 'Balanço', validade: d(552) } ] },
      { nome: 'CRC Município B', validade: d(134), internas: [
        { nome: 'CRF do FGTS', validade: d(-212) }, { nome: 'Certidão municipal', validade: d(-217) },
        { nome: 'Federal e trabalhista', validade: d(298) }, { nome: 'Alvará', validade: d(36) } ] },
      { nome: 'Certidão de falência e concordata', validade: d(27) },
      { nome: 'Comprovante de inscrição no Simples', validade: null },
      { nome: 'Tabela comercial assinada', validade: null },
      { nome: 'Declaração de profissionais habilitados', validade: null }
    ],
    // Regra órgão → documentos exigidos (o certificado de registro muda por órgão)
    padrao: ['CND Trabalhista (TST)', 'Tabela comercial assinada', 'Declaração de profissionais habilitados'],
    orgaos: [
      // mapeado: false = ainda não sabemos o que o órgão exige, então vai tudo (como o Roger faz hoje)
      { nome: 'Prefeitura da Capital', registro: 'CERCA Municipal', extras: [], mapeado: false, razao_social: 'MUNICIPIO DA CAPITAL', cnpj: '11.222.333/0001-81', endereco: 'Praça Central, 1', municipio: 'CAPITAL / UF', cep: '00000-000', email: 'compras@capital.exemplo' },
      { nome: 'Câmara Municipal da Capital', registro: 'CERCA Municipal', extras: [], mapeado: false },
      { nome: 'Governo do Estado', registro: 'CERCA Estadual', extras: ['CND Trabalhista (TST)', 'Tabela comercial assinada', 'Declaração de profissionais habilitados', 'Certidão de falência e concordata', 'Comprovante de inscrição no Simples'], mapeado: true },
      { nome: 'Tribunal de Contas do Estado', registro: 'CERCA Estadual', extras: [], mapeado: false },
      { nome: 'Assembleia Legislativa', registro: 'CERCA Estadual', extras: ['CND Trabalhista (TST)', 'Tabela comercial assinada', 'Declaração de profissionais habilitados'], mapeado: true },
      { nome: 'Prefeitura do Município B', registro: 'CRC Município B', extras: ['CND Trabalhista (TST)', 'Tabela comercial assinada', 'Declaração de profissionais habilitados', 'Certidão de falência e concordata'], mapeado: true }
    ],
    // Agência → e-mail padrão e atendentes por cliente (órgão ou município)
    agencias: [
      { nome: 'Agência Exemplo Um', cnpj: '11.222.333/0001-81', padrao: 'midia@agencia-um.exemplo', atendentes: [
        { cliente: 'Prefeitura do Município B', nome: 'Ana', email: 'ana@agencia-um.exemplo' },
        { cliente: 'Prefeitura da Capital', nome: 'Bruno', email: 'bruno@agencia-um.exemplo' } ] },
      { nome: 'Agência Exemplo Dois', padrao: 'processos@agencia-dois.exemplo', atendentes: [
        { cliente: 'Governo do Estado', nome: 'Carla', email: 'carla@agencia-dois.exemplo' } ] },
      { nome: 'Agência Exemplo Três', padrao: 'financeiro@agencia-tres.exemplo', atendentes: [] }
    ],
    // Passos por combinação agência + cliente (vêm dos manuais em PDF do Roger)
    passosPadrao: ['Conferir a PI assinada', 'Emitir a NF com o número da PI', 'Juntar os prints de veiculação', 'Enviar o processo ao destinatário'],
    manuais: [
      { agencia: 'Agência Exemplo Dois', cliente: 'Governo do Estado', passos: ['Conferir a PI assinada e o período de veiculação', 'Emitir a NF com número da PI e da campanha na descrição', 'Prints com data e horário visíveis, um por inserção', 'Relatório de veiculação assinado', 'Enviar o processo à atendente da conta', 'Guardar o comprovante de entrega'] },
      { agencia: 'Agência Exemplo Um', cliente: 'Assembleia Legislativa', passos: ['Conferir a PI', 'Emitir a NF', 'Anexar certidões e registro estadual atualizados', 'Enviar ao e-mail padrão da agência', 'Levar o processo impresso, se pedido'] }
    ],
    // PI = pedido de inserção: a unidade de organização
    pis: [
      { numero: '10234', orgao: 'Assembleia Legislativa', cliente: 'Agência Exemplo Um', data: d(-2), proposta: '3010', negocio: 'N-4471', periodos: [{ inicio: d(-9), fim: d(-3) }], valor: 9500, nf_status: 'emitida',
        pasta: { nf: 'NFSe_0151.pdf', prints: ['print_veiculacao_1.jpg', 'print_veiculacao_2.jpg'] }, status: 'pronta' },
      { numero: '10241', orgao: 'Prefeitura do Município B', cliente: 'Agência Exemplo Um', data: d(0), nf_status: 'pendente',
        pasta: { nf: null, prints: ['print_veiculacao_1.jpg'] }, status: 'pendente' },
      { numero: '10198', orgao: 'Prefeitura da Capital', cliente: 'Agência Exemplo Um', data: d(-19), proposta: '2156', projeto: '#2176', campanha: 'Mídia Sites Campanha Exemplo',
        periodos: [{ inicio: d(-30), fim: d(-27) }, { inicio: d(-24), fim: d(-23) }], valor: 2250, nf_status: 'emitida',
        pasta: { nf: 'NFSe_0147.pdf', prints: ['print_1.jpg', 'print_2.jpg', 'print_3.jpg'] }, status: 'enviada' }
    ],
    pagar: [
      { desc: 'DAS Simples Nacional', fornecedor: 'Escritório de contabilidade', categoria: 'Impostos', venc: d(3), valor: 3870.40, origem: 'Guia por e-mail', status: 'pendente' },
      { desc: 'Honorários contábeis', fornecedor: 'Escritório de contabilidade', categoria: 'Honorários', venc: d(5), valor: 1450.00, origem: 'Boleto por e-mail', status: 'pendente' },
      { desc: 'Licença de software', fornecedor: 'Fornecedor de software', categoria: 'Fornecedores', venc: d(1), valor: 689.90, origem: 'Boleto por e-mail', status: 'pendente' },
      { desc: 'Aluguel', fornecedor: 'Imobiliária', categoria: 'Despesas fixas', venc: d(8), valor: 4200.00, origem: 'Grupo do WhatsApp', status: 'pendente' },
      { desc: 'Internet e telefone', fornecedor: 'Operadora', categoria: 'Despesas fixas', venc: d(12), valor: 329.90, origem: 'Grupo do WhatsApp', status: 'pendente' },
      { desc: 'Pró-labore', fornecedor: 'Roger', categoria: 'Pessoal', venc: d(15), valor: 6000.00, origem: 'Recorrente', status: 'pendente' }
    ],
    receber: [
      { cliente: 'Agência Exemplo Um', ref: 'PI 10234', venc: d(4), valor: 9500.00 },
      { cliente: 'Agência Exemplo Dois', ref: 'PI 10241', venc: d(20), valor: 6800.00 },
      { cliente: 'Agência Exemplo Um', ref: 'PI 10198', venc: d(10), valor: 15000.00 }
    ],
    // Todos os recebíveis, inclusive os já recebidos (datas por PI)
    recebiveis: [
      { cliente: 'Agência Exemplo Um', ref: 'PI 10234', venc: d(4), valor: 9500.00 },
      { cliente: 'Agência Exemplo Dois', ref: 'PI 10241', venc: d(20), valor: 6800.00 },
      { cliente: 'Agência Exemplo Um', ref: 'PI 10198', venc: d(-12), valor: 2250.00, recebido: d(-10) }
    ],
    // Caixa de entrada (demonstração): o que chegou por e-mail; a plataforma lê o PDF e sugere o destino
    entrada: [
      { nome: 'PI_10255_Assembleia.pdf', de: 'Ana <ana@agencia-um.exemplo>', assunto: 'Pedido de inserção 10255 - Assembleia Legislativa', origem: 'email', recebido: d(0), caminho: 'demo',
        texto: `PEDIDO DE INSERÇÃO Nº 10255\nAgência: Agência Exemplo Um\nCliente: Assembleia Legislativa\nCampanha: Mídia Sites Campanha Exemplo\nProposta: 3120     Nº do negócio: N-4502\nNota de empenho: 2026NE000771\nPeríodo de veiculação: ${br(d(3))} a ${br(d(9))}\nFormato: Banner topo\nValor bruto: R$ 2.812,50\nDesconto padrão (20%): R$ 562,50\nValor líquido: R$ 2.250,00` },
      { nome: 'certidao_trabalhista.pdf', de: 'naoresponda@tst.exemplo', origem: 'email', recebido: d(0), caminho: 'demo',
        texto: `CERTIDÃO NEGATIVA DE DÉBITOS TRABALHISTAS\nValidade: ${br(d(180))}` },
      { nome: 'boleto_honorarios.pdf', de: 'Cobrança WG <cobranca@wg.exemplo>', assunto: 'Honorários contábeis', origem: 'email', recebido: d(0), caminho: 'demo',
        texto: `Honorários contábeis\nVencimento ${br(d(10))}\nValor do documento R$ 1.450,00` },
      { nome: 'DAS_competencia.pdf', de: 'contabilidade@escritorio.exemplo', origem: 'email', recebido: d(-1), caminho: 'demo',
        texto: `Documento de Arrecadação do Simples Nacional\nPagar este documento até ${br(d(20))}\nValor Total do Documento 3.870,40` }
    ],
    regras: [],
    whatsappExemplo: `25/11/2026 08:14 - Roger: pagar contador 1.450,00 dia 30
25/11/2026 08:20 - Roger: luz escritório R$ 312,40 venc 05/12
25/11/2026 09:02 - Roger: lembrar de ligar pra agência
26/11/2026 07:45 - Roger: aluguel 4200 dia 10`
  };
})();
