"""Gera as páginas do Radar EUDR (PT e EN) em site/jabiru/radar/ e site/jabiru/en/radar/.

O texto editorial fica aqui (muda uma vez por edição). Os números do painel e da tabela vêm de
radar_ms.json, que o robô atualiza sozinho; a página só lê o arquivo. Rodar à mão depois de mudar o texto:
    python scripts/jabiru/gera_radar_pagina.py
"""
import json, os

RAIZ = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

LOGO = ('<svg aria-hidden="true" width="34" height="34" viewBox="0 0 48 48"><path d="M13 48 C13 38 11.5 30 13.5 21 L22.5 21 '
        'C22 30 22.5 38 25 48 Z" fill="currentColor"></path><path d="M12.6 37 L23.2 37 L24 44 L12.9 44 Z" fill="#C8102E"></path>'
        '<circle cx="18" cy="15" r="7.5" fill="currentColor"></circle><path d="M22 10.5 L47 7 L24.5 20.5 Z" fill="currentColor"></path>'
        '<circle cx="19.5" cy="13" r="1.3" fill="var(--bg)"></circle></svg>')

T = {
"pt": dict(
    lang="pt-BR", dir="radar", outro="../en/radar/", outro_rot="EN", outro_aria="View in English", home="../",
    dados="radar_ms.json", csv="radar_ms.csv",
    title="Radar EUDR de Mato Grosso do Sul — jabiru",
    desc="Desmatamento depois de 2020, soja, pasto e vegetação nativa em cada um dos 79 municípios de Mato Grosso do Sul, com dados do PRODES/INPE, MapBiomas, CAR e IBGE.",
    kicker="Radar EUDR · Mato Grosso do Sul · edição de dezembro de 2026",
    h1="O risco europeu de Mato Grosso do Sul mora no Pantanal, não na soja",
    dek="Três de cada quatro hectares desmatados no estado desde 2021 estão em nove municípios do Pantanal. O cinturão da soja quase não aparece. Para quem compra carne, a conta é outra.",
    body="""
<p>Em 30 de dezembro a regra europeia contra o desmatamento (EUDR) passa a valer para os grandes importadores. Soja, carne, couro, madeira e celulose só entram na União Europeia se vierem de área que não foi desmatada depois de 31 de dezembro de 2020. Mato Grosso do Sul exporta quase todos esses produtos. Medimos onde, no estado, está a área que o comprador europeu terá de explicar.</p>
<h2>Onde está o desmatamento?</h2>
<p>O PRODES, o sistema oficial do INPE, registrou cerca de <b>435 mil hectares</b> de vegetação nativa suprimida em MS entre os anos-PRODES 2021 e 2025, nos três biomas do estado. A distribuição é muito concentrada. Corumbá, Aquidauana e Porto Murtinho, que estão no Pantanal e na sua borda, somam <b>62%</b> do total. Os nove municípios com área no Pantanal respondem por <b>75%</b>.</p>
<p>No sul do estado o quadro é o inverso. Os quinze maiores produtores de soja, de Maracaju a Caarapó, têm dois terços da área plantada e apenas <b>5%</b> do desmatamento do período. A expansão da soja (mais 490 mil hectares desde 2020, segundo o MapBiomas) se deu sobretudo sobre pasto antigo, não sobre mata.</p>
<h2>Por que isso importa para a carne?</h2>
<p>Os três municípios que lideram o desmatamento têm 3,7 milhões de cabeças, ou 21% do rebanho do estado (IBGE, 2025). O Pantanal é região de cria: o bezerro nasce lá e é engordado em outro lugar. O frigorífico enxerga a fazenda que vendeu o boi gordo, mas raramente a que vendeu o bezerro. É nessa etapa da cadeia que o risco europeu se esconde. Hoje o radar mostra onde ela está por município; segui-la animal por animal exige a Guia de Trânsito Animal, que não é pública.</p>
<h2>O que o número não diz</h2>
<p>Satélite mostra que a vegetação sumiu, não se a supressão era permitida. A lei brasileira autoriza desmatar parte de cada imóvel, e a EUDR exige as duas coisas: área sem desmatamento depois de 2020 e produção legal. E nem toda vegetação perdida é floresta no sentido estrito da regra europeia: segundo o MapBiomas, só um terço do que o estado perdeu desde 2021 era formação florestal, e nos municípios do Pantanal, menos de um quarto. O resto é savana e campo. Por isso o radar cruza cada polígono com as autorizações do estado.</p>
<p>O embargo federal não preenche essa lacuna. Só <b>0,4%</b> da área desmatada em MS entre 2021 e 2025 está dentro de um polígono de embargo ativo do Ibama. Isso não quer dizer que o resto seja ilegal: no estado, quem autoriza a supressão é o IMASUL, e o Ibama embarga só parte do que fiscaliza. Quer dizer que a consulta à lista de embargos, que muitos compradores usam como filtro, deixa passar quase todo o desmatamento recente.</p>
<h2>Quanto do desmatamento foi autorizado?</h2>
<p>A autorização do estado explica muito mais que o embargo. Cruzamos os polígonos de 4.358 autorizações de supressão de vegetação emitidas pelo IMASUL e registradas no SINAFLOR, o sistema federal de controle florestal, com o desmatamento do PRODES. <b>41%</b> da área desmatada em MS entre 2021 e 2025 está dentro de uma autorização, e em quase toda ela a autorização foi emitida antes do corte, não depois, como regularização. No Pantanal a parcela é parecida, 39%; em Corumbá, 40%.</p>
<p>Daí sai a conclusão que mais importa para quem compra. O desmatamento autorizado é legal no Brasil e, ainda assim, não passa na EUDR quando a vegetação suprimida era floresta: a regra europeia exige as duas condições, e a autorização só cumpre uma. Os outros <b>59%</b> não têm autorização com polígono nessa base. Isso não prova ilegalidade, porque 1.093 autorizações do estado estão no SINAFLOR sem polígono e pode haver licenças fora do sistema. Mas é ali que o comprador precisa pedir o documento ao fornecedor em vez de supor que ele existe.</p>
<p>E há mais pela frente. As autorizações ainda válidas em dezembro de 2026 somam <b>733 mil hectares</b>, e em 682 mil deles o PRODES ainda não registrou desmatamento. É o equivalente a oito anos no ritmo de 2021 a 2025, ou treze no ritmo de 2025. Não é previsão: nem toda autorização é usada, e parte da área autorizada pode já estar aberta ou ser vegetação secundária, que o PRODES não mede. Mas indica a direção. O estado emitiu em 2026 o maior número de autorizações da série, 1.133, para 391 mil hectares, no mesmo período em que o desmatamento medido caiu.</p>
""",
    serie_t="Como mudou desde 2020?", serie_txt='O desmatamento medido pelo PRODES ficou perto de 95 mil hectares por ano entre 2021 e 2024 e caiu quase à metade em 2025, para 51 mil. Quase toda a queda veio do Pantanal: Corumbá passou de uma média de 41 mil hectares por ano para 17 mil. Um ano não faz tendência. A seca e os incêndios de 2024 podem ter mudado o que o satélite consegue ver, e só a próxima edição dirá se a queda se sustenta. Ela também não foi geral: em 15 dos 79 municípios o desmatamento de 2025 superou a média dos quatro anos anteriores, entre eles Ribas do Rio Pardo, centro da expansão do eucalipto.</p><p class=lede>No uso da terra, a direção é clara. Desde 2020 a soja ganhou 490 mil hectares, mais da metade só em 2025, e o eucalipto ganhou 350 mil, enquanto o pasto perdeu 1 milhão. A formação florestal encolheu todos os anos, 4% no período. Campos e áreas úmidas sobem e descem com as cheias do Pantanal, e por isso o total de vegetação nativa oscila de um ano para outro sem que isso signifique recuperação.',
    f1="Desmatamento por ano-PRODES em MS, em mil hectares", f1n="O ano-PRODES vai de agosto a julho. 2026: só Cerrado, preliminar.",
    f2="Mudança no uso da terra, 2020 a {a}, em mil hectares (MapBiomas)",
    usos=["Soja", "Silvicultura", "Cana", "Outras lavouras", "Pasto", "Vegetação nativa"], biomas=["Cerrado", "Pantanal", "Mata Atlântica"],
    painel="Os números de hoje", fig_top="Desmatamento por município desde 2021 (PRODES), em hectares",
    tab="Os 79 municípios", busca="Buscar município", baixar="Baixar a tabela (CSV)",
    cols=["Município", "Bioma", "Soja (mil ha)", "Pasto (mil ha)", "Veg. nativa (% da área)", "PRODES 2021–25 (ha)", "MapBiomas 2021–25 (ha)", "Rebanho (mil cab.)", "Imóveis no CAR", "Veg. nativa 2020→{a} (%)", "PRODES 2025 vs média 2021–24", "PRODES 2021–25 sob embargo do Ibama (%)", "Embargos ativos do Ibama", "PRODES 2021–25 em área com autorização no SINAFLOR (%)", "…com autorização emitida antes do desmate (%)"],
    kpi=["ha desmatados desde 2021 (PRODES 2021–2025)", "do desmatamento em 3 municípios", "da soja nos 15 maiores produtores", "do desmatamento nesses 15", "do desmatamento desde 2021 está sob embargo do Ibama", "do desmatamento desde 2021 tinha autorização do IMASUL emitida antes"],
    ler_t="Como ler",
    ler="""<li><b>Isto é contexto, não certificado.</b> O radar diz onde o risco se concentra. A conformidade de um lote depende do polígono da fazenda, que é a próxima etapa do serviço.</li>
<li><b>O ano-PRODES vai de agosto a julho.</b> O ano 2021 inclui agosto a dezembro de 2020, antes da data de corte. Por isso os números superestimam um pouco o desmatamento posterior ao corte. O ano 2026 do Cerrado é preliminar, e o Pantanal e a Mata Atlântica ainda não têm 2026.</li>
<li><b>PRODES e MapBiomas medem coisas parecidas, não iguais.</b> O MapBiomas compara mapas anuais de 30 metros e inclui a perda de vegetação secundária. A diferença entre os dois é informação, não erro.</li>
<li><b>O CAR é autodeclarado.</b> Ele conta os imóveis rurais inscritos (cerca de 90 mil em MS). A área declarada se sobrepõe entre vizinhos e soma mais que o território do estado, e a maioria dos cadastros ainda não foi analisada pelo órgão ambiental.</li>
<li><b>Embargo é do Ibama, não do estado.</b> Contamos os termos de embargo federais ativos e cruzamos os seus polígonos com o desmatamento do PRODES. Embargos do IMASUL ainda não entram, e só cerca de um terço dos termos ativos em MS traz o polígono da área. Área sem embargo não quer dizer área autorizada.</li>
<li><b>As autorizações vêm do SINAFLOR, não de todo registro do estado.</b> Cerca de um quinto das autorizações do estado no sistema não tem polígono, e licenças emitidas fora do SINAFLOR não aparecem. Desmatamento sem autorização encontrada é pergunta para o fornecedor, não constatação de ilegalidade.</li>""",
    met_t="Fontes e método",
    met="""<p>PRODES/INPE (Cerrado, Pantanal e Mata Atlântica), polígonos anuais desde 2021, atribuídos ao município pelo ponto interno de cada polígono na malha do IBGE. MapBiomas Coleção 11: cobertura e uso da terra e desmatamento anual por município. CAR/SICAR: imóveis inscritos em MS, lidos no serviço público do SFB. Ibama: termos de embargo (dados abertos), só agregados por município. SINAFLOR (Ibama): autorizações de supressão e de uso alternativo do solo em MS com polígono, cruzadas com o PRODES; a autorização conta como anterior quando a validade começa até 31 de julho do ano-PRODES do corte. IBGE: Pesquisa da Pecuária Municipal (rebanho bovino) e Produção Agrícola Municipal (soja). Tudo público e gratuito. A coleta roda num robô aberto, sem intervenção manual, e o código está no repositório do site.</p>""",
    cit_t="Como citar", cit="jabiru. Radar EUDR de Mato Grosso do Sul, edição de dezembro de 2026. economistarenato.com.br/jabiru/radar",
    st_ok="Fontes conferidas em {d}. Dados de {g}.", st_err="Atenção: em {d}, a checagem encontrou falha em {e}. A página mostra os últimos dados bons, de {g}.",
    num_loc="pt-BR", carreg="Carregando os dados…",
),
"en": dict(
    lang="en", dir="en/radar", outro="../../radar/", outro_rot="PT", outro_aria="Ver em português", home="../",
    dados="../../radar/radar_ms.json", csv="../../radar/radar_ms.csv",
    title="EUDR Radar for Mato Grosso do Sul — jabiru",
    desc="Deforestation after 2020, soy, pasture and native vegetation in each of Mato Grosso do Sul's 79 municipalities, from PRODES/INPE, MapBiomas, the CAR land registry and IBGE.",
    kicker="EUDR Radar · Mato Grosso do Sul · December 2026 edition",
    h1="Mato Grosso do Sul's European risk lives in the Pantanal, not in soy",
    dek="Three in every four hectares cleared in the state since 2021 lie in nine Pantanal municipalities. The soy belt barely registers. For beef buyers the sums look different.",
    body="""
<p>On December 30th the EU Deforestation Regulation (EUDR) starts to apply to large importers. Soy, beef, leather, timber and pulp may enter the European Union only if they come from land not cleared after December 31st 2020. Mato Grosso do Sul exports almost all of them. We measured where, inside the state, lies the land a European buyer will have to account for.</p>
<h2>Where is the clearing?</h2>
<p>PRODES, the official monitoring system of Brazil's space agency (INPE), recorded about <b>435,000 hectares</b> of native vegetation cleared in the state between PRODES years 2021 and 2025, across its three biomes. It is highly concentrated. Corumbá, Aquidauana and Porto Murtinho, in and on the edge of the Pantanal, account for <b>62%</b>. The nine municipalities with land in the Pantanal account for <b>75%</b>.</p>
<p>The south of the state is the mirror image. The fifteen largest soy municipalities, from Maracaju to Caarapó, hold two-thirds of the planted area and just <b>5%</b> of the period's clearing. Soy's expansion (490,000 more hectares since 2020, according to MapBiomas) came mostly on old pasture, not on forest.</p>
<h2>Why it matters for beef</h2>
<p>The three municipalities that lead in clearing hold 3.7m head of cattle, 21% of the state's herd (IBGE, 2025). The Pantanal is breeding country: calves are born there and fattened elsewhere. Meatpackers see the farm that sold the finished steer, rarely the one that sold the calf. That is where the European risk hides in the chain. The radar shows where it sits by municipality; following it animal by animal requires movement permits (GTAs), which are not public.</p>
<h2>What the number does not say</h2>
<p>Satellites show that vegetation disappeared, not whether clearing was permitted. Brazilian law allows part of each property to be cleared, and the EUDR requires both: no deforestation after 2020 and legal production. Nor is all the lost vegetation forest in the regulation's strict sense: according to MapBiomas, only a third of what the state has lost since 2021 was forest formation, and in the Pantanal municipalities less than a quarter. The rest is savanna and grassland. That is why the radar matches each polygon against state permits.</p>
<p>Federal embargoes do not fill the gap. Only <b>0.4%</b> of the area cleared in the state in 2021–25 lies inside an active Ibama embargo polygon. That does not make the rest illegal: in Mato Grosso do Sul clearing permits are issued by the state agency, IMASUL, and Ibama embargoes only part of what it inspects. It does mean that screening against the embargo list, a check many buyers rely on, lets almost all recent clearing through.</p>
<h2>How much of the clearing was permitted?</h2>
<p>State permits explain far more than embargoes. We matched the polygons of 4,358 vegetation-clearing permits issued by IMASUL and recorded in SINAFLOR, the federal forest-control system, against PRODES clearing. <b>41%</b> of the area cleared in the state in 2021–25 lies inside a permit, and nearly all of those permits were issued before the clearing, not afterwards as a regularisation. In the Pantanal the share is similar, 39%; in Corumbá, 40%.</p>
<p>That leads to the point that matters most for buyers. Permitted clearing is legal in Brazil and still fails the EUDR when what was cleared was forest: the European rule demands both conditions, and a permit meets only one. The remaining <b>59%</b> has no permit with a polygon in this database. That is not proof of illegality, since 1,093 state permits sit in SINAFLOR without a polygon and some licences may sit outside the system. But it is where a buyer has to ask the supplier for the document rather than assume it exists.</p>
<p>And more is coming. Permits still valid in December 2026 cover <b>733,000 hectares</b>, and on 682,000 of them PRODES has not yet recorded any clearing. That equals eight years at the 2021–25 pace, or thirteen at the 2025 pace. It is not a forecast: not every permit is used, and part of the permitted area may already be open land or secondary vegetation, which PRODES does not measure. But it shows the direction. In 2026 the state issued the largest number of permits in the series, 1,133 covering 391,000 hectares, in the same period that measured clearing fell.</p>
""",
    serie_t="How has it changed since 2020?", serie_txt="Clearing measured by PRODES held near 95,000 hectares a year in 2021–24 and almost halved in 2025, to 51,000. Nearly all of the fall came from the Pantanal: Corumbá went from an average of 41,000 hectares a year to 17,000. One year is not a trend. The drought and fires of 2024 may have changed what satellites can see, and only the next edition will show whether the fall holds. Nor was it universal: in 15 of the 79 municipalities clearing in 2025 exceeded the previous four-year average, among them Ribas do Rio Pardo, the hub of eucalyptus expansion.</p><p class=lede>In land use the direction is clear. Since 2020 soy has gained 490,000 hectares, more than half of it in 2025 alone, and eucalyptus 350,000, while pasture lost 1m. Forest formation shrank every year, by 4% over the period. Grassland and wetlands rise and fall with the Pantanal's floods, so total native vegetation swings from year to year without that meaning recovery.",
    f1="Clearing by PRODES year in the state, '000 hectares", f1n="The PRODES year runs from August to July. 2026: Cerrado only, preliminary.",
    f2="Change in land use, 2020 to {a}, '000 hectares (MapBiomas)",
    usos=["Soy", "Planted forest", "Sugar cane", "Other crops", "Pasture", "Native vegetation"], biomas=["Cerrado", "Pantanal", "Atlantic Forest"],
    painel="Today's numbers", fig_top="Clearing by municipality since 2021 (PRODES), hectares",
    tab="All 79 municipalities", busca="Search municipality", baixar="Download the table (CSV)",
    cols=["Municipality", "Biome", "Soy ('000 ha)", "Pasture ('000 ha)", "Native veg. (% of area)", "PRODES 2021–25 (ha)", "MapBiomas 2021–25 (ha)", "Cattle ('000 head)", "CAR properties", "Native veg. 2020→{a} (%)", "PRODES 2025 vs 2021–24 avg.", "PRODES 2021–25 under Ibama embargo (%)", "Active Ibama embargoes", "PRODES 2021–25 inside a SINAFLOR permit (%)", "…with the permit issued before clearing (%)"],
    kpi=["ha cleared since 2021 (PRODES 2021–2025)", "of clearing in 3 municipalities", "of soy in the 15 largest producers", "of clearing in those 15", "of clearing since 2021 is under an Ibama embargo", "of clearing since 2021 had a state permit issued beforehand"],
    ler_t="How to read it",
    ler="""<li><b>This is context, not certification.</b> The radar shows where risk concentrates. Whether a given shipment complies depends on the farm polygon, the service's next stage.</li>
<li><b>The PRODES year runs from August to July.</b> Year 2021 includes August–December 2020, before the cut-off, so the figures slightly overstate post-cut-off clearing. Cerrado's 2026 figure is preliminary; Pantanal and Atlantic Forest have no 2026 data yet.</li>
<li><b>PRODES and MapBiomas measure similar, not identical, things.</b> MapBiomas compares annual 30-metre maps and includes loss of secondary vegetation. The gap between them is information, not error.</li>
<li><b>The CAR is self-declared.</b> It counts registered rural properties (about 90,000 in the state). Declared areas overlap between neighbours and add up to more than the state itself, and most registrations have not yet been reviewed by the environmental agency.</li>
<li><b>Embargoes are federal (Ibama), not state.</b> We count active federal embargo notices and overlay their polygons on PRODES clearing. State (IMASUL) embargoes are not yet included, and only about a third of active notices in the state carry a polygon. Land with no embargo is not the same as land cleared with a permit.</li>
<li><b>Permits come from SINAFLOR, not from every state record.</b> About a fifth of the state's permits in the system have no polygon, and licences issued outside SINAFLOR do not show. A clearing with no permit found is a question for the supplier, not a finding of illegality.</li>""",
    met_t="Sources and method",
    met="""<p>PRODES/INPE (Cerrado, Pantanal and Atlantic Forest), annual polygons since 2021, assigned to municipalities by each polygon's interior point on IBGE's boundaries. MapBiomas Collection 11: land cover and use, and annual deforestation by municipality. CAR/SICAR: properties registered in the state, read from the Forest Service's public endpoint. Ibama: embargo notices (open data), aggregated by municipality only. SINAFLOR (Ibama): clearing and land-use-change permits in the state with a polygon, overlaid on PRODES; a permit counts as prior when its validity starts by 31 July of the PRODES year of the clearing. IBGE: municipal livestock (cattle herd) and crop (soy) surveys. All public and free. Collection runs on an open robot with no manual step; the code sits in the site's repository.</p>""",
    cit_t="How to cite", cit="jabiru. EUDR Radar for Mato Grosso do Sul, December 2026 edition. economistarenato.com.br/jabiru/en/radar",
    st_ok="Sources checked on {d}. Data as of {g}.", st_err="Warning: on {d} the check found a failure in {e}. The page shows the last good data, from {g}.",
    num_loc="en-GB", carreg="Loading data…",
),
}

CSS = """
:root{--bg:#fff;--ink:#121212;--mut:#5c5b56;--line:#e4e2dc;--band:#f4f3ef;--red:#C8102E}
*{box-sizing:border-box;min-width:0}
body{margin:0;background:var(--bg);color:var(--ink);font:17px/1.6 Inter,system-ui,sans-serif;overflow-x:clip}
a{color:var(--red)}a:hover{color:#9E0B22}
.w{max-width:1200px;margin:0 auto;padding:0 24px}
header{border-bottom:1px solid var(--line)}
header .w{display:flex;flex-wrap:wrap;gap:14px;align-items:center;justify-content:space-between;padding-block:16px}
.logo{display:flex;align-items:center;gap:8px;font:600 26px Newsreader,Georgia,serif;color:var(--ink);text-decoration:none}
nav{display:flex;gap:20px;align-items:center;font-size:14px}nav a{color:var(--ink);text-decoration:none}
.lang{border:1px solid var(--ink);padding:6px 10px;font-weight:600}
.kick{margin:56px 0 14px;font-size:13px;font-weight:600;color:var(--red)}
h1{margin:0;font:500 clamp(34px,5.4vw,60px)/1.05 Newsreader,Georgia,serif;letter-spacing:-1px;max-width:960px}
.dek{font-size:20px;color:#3d3d3a;max-width:760px;margin:20px 0 0}
.kpis{background:var(--ink);color:#fff;margin-top:40px}
.kpis .w{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,150px),1fr));gap:24px;padding-block:28px}
.kpis b{display:block;font:500 40px/1.05 Newsreader,Georgia,serif}.kpis b.r{color:#ff5a6e}
.kpis span{font-size:14px;opacity:.8}
.cols{display:grid;grid-template-columns:minmax(0,1.25fr) minmax(0,1fr);gap:56px;padding-block:48px}
@media(max-width:900px){.cols{grid-template-columns:minmax(0,1fr)}}
article h2,.sec h2{font:500 28px/1.2 Newsreader,Georgia,serif;margin:32px 0 10px}
article p{margin:0 0 16px;max-width:68ch}
figure{margin:0;position:sticky;top:16px}
figcaption{font-size:14px;font-weight:600;margin-bottom:14px}
.bar{display:grid;grid-template-columns:9.5em minmax(0,1fr) 5.5em;gap:10px;align-items:center;font-size:14px;padding:5px 0}
.bar i{display:block;height:14px;background:var(--ink)}.bar.p i{background:var(--red)}
.bar em{font-style:normal;text-align:right;font-variant-numeric:tabular-nums}
.note{font-size:13px;color:var(--mut);margin-top:10px}
.sec{border-top:2px solid var(--ink);padding-block:8px 40px}
.tools{display:flex;flex-wrap:wrap;gap:12px;align-items:center;justify-content:space-between;margin:8px 0 16px}
input{font:inherit;font-size:16px;padding:10px 12px;border:1px solid var(--ink);min-height:44px;width:min(100%,320px)}
.btn{display:inline-flex;align-items:center;min-height:44px;padding:0 18px;background:var(--ink);color:#fff;text-decoration:none;font-size:15px}
.btn:hover{color:#fff;background:#333}
.scroll{overflow-x:auto}
table{border-collapse:collapse;width:100%;font-size:14px;font-variant-numeric:tabular-nums}
th{text-align:right;font-weight:600;padding:10px 8px;border-bottom:2px solid var(--ink);cursor:pointer;white-space:nowrap;user-select:none}
th:first-child,td:first-child,th:nth-child(2),td:nth-child(2){text-align:left}
th[aria-sort]::after{content:" ↓"}th[aria-sort=ascending]::after{content:" ↑"}
td{text-align:right;padding:8px;border-bottom:1px solid var(--line);white-space:nowrap}
tr.hi td{background:#fbe9ec}
.sec figure{position:static}.sec .lede{max-width:68ch;margin:0 0 28px}
.yr{display:grid;grid-template-columns:3.5em minmax(0,1fr) 4em;gap:10px;align-items:center;font-size:14px;padding:5px 0}
.yr .st3{display:flex;height:16px}.yr .st3 i{display:block;height:100%}
.leg{display:flex;flex-wrap:wrap;gap:14px;font-size:13px;margin-top:10px}.leg i{display:inline-block;width:10px;height:10px;margin-right:5px}
.dv{display:grid;grid-template-columns:9em minmax(0,1fr) minmax(0,1fr) 4.5em;gap:0 8px;align-items:center;font-size:14px;padding:5px 0}
.dv i{display:block;height:14px}.dv .n{justify-self:end;background:var(--red)}.dv .p{background:var(--ink)}
.dv em{font-style:normal;text-align:right;font-variant-numeric:tabular-nums}
.grid2{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,420px),1fr));gap:40px}
.grid2 ul{padding-left:18px;margin:0}.grid2 li{margin-bottom:10px;font-size:15px}
.grid2 p{font-size:15px;margin:0 0 12px}
.cit{background:var(--band);padding:14px 16px;font-size:14px}
.st{font-size:13px;color:var(--mut);margin-top:14px}.st.err{color:var(--red);font-weight:600}
footer{background:var(--band);border-top:1px solid var(--line);font-size:13px;color:var(--mut)}
footer .w{padding-block:28px}
"""

JS = r"""
{
const L=window.L_, fmt=(v,d=0)=>v==null||isNaN(v)?'–':v.toLocaleString(L.loc,{maximumFractionDigits:d,minimumFractionDigits:d});
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const n=(x,k)=>+x[k]||0, P=x=>[2021,2022,2023,2024,2025].reduce((s,a)=>s+n(x,'prodes_'+a+'_ha'),0);
const M=x=>[2021,2022,2023,2024,2025].reduce((s,a)=>s+n(x,'mb_desm_'+a+'_ha'),0);
fetch(L.dados).then(r=>r.json()).then(({meta,municipios:ms})=>{
  const fim=(meta.anos&&meta.anos.cobertura)||2025, sg=v=>v==null?'–':(v>0?'+':'')+fmt(v);
  document.querySelectorAll('th,figcaption').forEach(e=>e.textContent=e.textContent.replace('{a}',fim));
  const F=meta.fontes||{}, ws=['prodes-cerrado-nb','prodes-pantanal-nb','prodes-mata-atlantica-nb'], cor=['#8a8984','#C8102E','#121212'];
  const anos=[...new Set(ws.flatMap(w=>Object.keys((F[w]||{}).ha_por_ano||{})))].sort();
  const porAno=anos.map(a=>ws.map(w=>+(((F[w]||{}).ha_por_ano||{})[a]||0))), mxA=Math.max(...porAno.map(v=>v[0]+v[1]+v[2]));
  document.getElementById('f1').innerHTML=anos.map((a,i)=>`<div class="yr"><span>${esc(a)}</span><span class="st3">${porAno[i].map((v,j)=>`<i style="width:${(100*v/mxA).toFixed(2)}%;background:${cor[j]}"></i>`).join('')}</span><em>${fmt((porAno[i][0]+porAno[i][1]+porAno[i][2])/1e3)}</em></div>`).join('')
    +`<div class="leg">${L.biomas.map((b,j)=>`<span><i style="background:${cor[j]}"></i>${esc(b)}</span>`).join('')}</div>`;
  const us=['soja','silvicultura','cana','outras_lavouras','pasto','veg_nativa'], dv=us.map(u=>ms.reduce((s,x)=>s+n(x,u+'_'+fim+'_ha')-n(x,u+'_2020_ha'),0)/1e3), mxD=Math.max(...dv.map(Math.abs));
  document.getElementById('f2').innerHTML=us.map((u,i)=>{const w=(100*Math.abs(dv[i])/mxD).toFixed(1);return `<div class="dv"><span>${esc(L.usos[i])}</span><span>${dv[i]<0?`<i class="n" style="width:${w}%"></i>`:''}</span><span>${dv[i]>0?`<i class="p" style="width:${w}%"></i>`:''}</span><em>${sg(dv[i])}</em></div>`}).join('');
  const rows=ms.map(x=>({nome:x.municipio,bio:x.biomas||'',soja:n(x,'soja_ha')/1e3,pasto:n(x,'pasto_ha')/1e3,
    veg:x.area_mapeada_ha?100*n(x,'veg_nativa_ha')/n(x,'area_mapeada_ha'):null,pr:P(x),mb:M(x),boi:n(x,'bovinos_cab')/1e3,car:n(x,'car_IRU_n')||null,
    vd:n(x,'veg_nativa_2020_ha')?100*(n(x,'veg_nativa_'+fim+'_ha')-n(x,'veg_nativa_2020_ha'))/n(x,'veg_nativa_2020_ha'):null,
    emb:P(x)>=50?100*n(x,'prodes_2021_25_embargado_ha')/P(x):null, ne:n(x,'ibama_embargos_ativos')||null,
    au:P(x)>=50?100*n(x,'prodes_2021_25_autorizado_ha')/P(x):null, aa:P(x)>=50?100*n(x,'prodes_2021_25_autorizado_antes_ha')/P(x):null,
    tr:(()=>{const b=[2021,2022,2023,2024].reduce((s,a)=>s+n(x,'prodes_'+a+'_ha'),0)/4;return b>=50?100*(n(x,'prodes_2025_ha')-b)/b:null})()}));
  const tot=rows.reduce((s,r)=>s+r.pr,0), byP=[...rows].sort((a,b)=>b.pr-a.pr), byS=[...rows].sort((a,b)=>b.soja-a.soja).slice(0,15);
  const sum=(a,f)=>a.reduce((s,r)=>s+f(r),0), totS=sum(rows,r=>r.soja);
  const k=[Math.round(tot/1e3)*1e3, 100*sum(byP.slice(0,3),r=>r.pr)/tot, 100*sum(byS,r=>r.soja)/totS, 100*sum(byS,r=>r.pr)/tot, 100*ms.reduce((s,x)=>s+n(x,'prodes_2021_25_embargado_ha'),0)/tot, 100*ms.reduce((s,x)=>s+n(x,'prodes_2021_25_autorizado_antes_ha'),0)/tot];
  document.getElementById('kpis').innerHTML=k.map((v,i)=>`<div><b class="${i==1||i==4?'r':''}">${i?fmt(v,i==4&&v<10?1:0)+'%':fmt(v)}</b><span>${L.kpi[i]}</span></div>`).join('');
  const top=byP.slice(0,12), mx=top[0].pr, pant=new Set(rows.filter(r=>r.bio.includes('Pantanal')).map(r=>r.nome));
  document.getElementById('bars').innerHTML=top.map(r=>`<div class="bar ${pant.has(r.nome)?'p':''}"><span>${esc(r.nome)}</span><i style="width:${(100*r.pr/mx).toFixed(1)}%"></i><em>${fmt(r.pr)}</em></div>`).join('');
  const cols=['nome','bio','soja','pasto','veg','pr','mb','boi','car','vd','tr','emb','ne','au','aa'];
  let key='pr', asc=false, q='';
  const th=document.querySelectorAll('thead th'), tb=document.querySelector('tbody');
  const draw=()=>{const v=rows.filter(r=>r.nome.toLowerCase().includes(q)).sort((a,b)=>{const x=a[key],y=b[key];
      return (typeof x=='string'?x.localeCompare(y):(x??-1)-(y??-1))*(asc?1:-1)});
    tb.innerHTML=v.map(r=>`<tr class="${byP.indexOf(r)<3?'hi':''}">`+cols.map((c,i)=>`<td>${i<2?esc(r[c]):c=='vd'||c=='tr'?sg(r[c])+(r[c]==null?'':'%'):c=='emb'||c=='au'||c=='aa'?(r[c]==null?'–':fmt(r[c],r[c]<1&&r[c]>0?1:0)+'%'):fmt(r[c],c=='soja'||c=='pasto'?1:0)}</td>`).join('')+'</tr>').join('');
    th.forEach((t,i)=>cols[i]==key?t.setAttribute('aria-sort',asc?'ascending':'descending'):t.removeAttribute('aria-sort'))};
  th.forEach((t,i)=>t.addEventListener('click',()=>{asc=key==cols[i]?!asc:i<2;key=cols[i];draw()}));
  document.getElementById('q').addEventListener('input',e=>{q=e.target.value.toLowerCase().trim();draw()});
  draw();
  const st=document.getElementById('st'), d=meta.ultima_checagem||meta.gerado_em;
  if(meta.checagem_erros&&meta.checagem_erros.length){st.className='st err';st.textContent=L.err.replace('{d}',d).replace('{e}',meta.checagem_erros.join(', ')).replace('{g}',meta.gerado_em)}
  else st.textContent=L.ok.replace('{d}',d).replace('{g}',meta.gerado_em);
}).catch(e=>{document.getElementById('st').textContent='Erro / error: '+e});
}
"""


def pagina(t):
    ths = "".join(f"<th scope=col>{c}</th>" for c in t["cols"])
    js_cfg = "window.L_=" + json.dumps({"dados": t["dados"], "loc": t["num_loc"], "kpi": t["kpi"], "ok": t["st_ok"], "err": t["st_err"], "usos": t["usos"], "biomas": t["biomas"]}, ensure_ascii=False) + ";"
    return f"""<!doctype html>
<html lang="{t['lang']}">
<head>
<meta charset="utf-8">
<meta name="robots" content="noindex, nofollow">
<title>{t['title']}</title>
<meta name="description" content="{t['desc']}">
<meta name="viewport" content="width=device-width, initial-scale=1">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=Newsreader:opsz,wght@6..72,400;6..72,500;6..72,600&amp;family=Inter:wght@400;500;600&amp;display=swap" rel="stylesheet">
<style>{CSS}</style>
</head>
<body>
<header><div class="w"><a class="logo" href="{t['home']}">{LOGO}jabiru</a>
<nav><a href="{t['home']}#services">{'Serviços' if t['lang']=='pt-BR' else 'Services'}</a><a class="lang" href="{t['outro']}" aria-label="{t['outro_aria']}">{t['outro_rot']}</a></nav></div></header>
<main>
<div class="w"><p class="kick">{t['kicker']}</p><h1>{t['h1']}</h1><p class="dek">{t['dek']}</p></div>
<section class="kpis" aria-label="{t['painel']}"><div class="w" id="kpis"><div><span>{t['carreg']}</span></div></div></section>
<div class="w cols"><article>{t['body']}</article>
<figure><figcaption>{t['fig_top']}</figcaption><div id="bars"></div>
<p class="note">{'Em vermelho, municípios com área no Pantanal.' if t['lang']=='pt-BR' else 'In red, municipalities with land in the Pantanal.'}</p></figure></div>
<section class="w sec"><h2>{t['serie_t']}</h2><p class="lede">{t['serie_txt']}</p>
<div class="grid2"><figure><figcaption>{t['f1']}</figcaption><div id="f1"></div><p class="note">{t['f1n']}</p></figure>
<figure><figcaption>{t['f2']}</figcaption><div id="f2"></div></figure></div></section>
<section class="w sec"><h2>{t['tab']}</h2>
<div class="tools"><input id="q" type="search" placeholder="{t['busca']}" aria-label="{t['busca']}"><a class="btn" href="{t['csv']}">{t['baixar']}</a></div>
<div class="scroll"><table><thead><tr>{ths}</tr></thead><tbody></tbody></table></div>
<p class="st" id="st"></p></section>
<section class="w sec grid2"><div><h2>{t['ler_t']}</h2><ul>{t['ler']}</ul></div>
<div><h2>{t['met_t']}</h2>{t['met']}<h2>{t['cit_t']}</h2><p class="cit">{t['cit']}</p></div></section>
</main>
<footer><div class="w">jabiru · Campo Grande, Mato Grosso do Sul · {'Dados públicos: PRODES/INPE, MapBiomas, CAR/SFB, IBGE.' if t['lang']=='pt-BR' else 'Public data: PRODES/INPE, MapBiomas, CAR/SFB, IBGE.'}</div></footer>
<script>{js_cfg}</script>
<script>{JS}</script>
</body>
</html>
"""


for chave, t in T.items():
    pasta = os.path.join(RAIZ, "site", "jabiru", t["dir"])
    os.makedirs(pasta, exist_ok=True)
    open(os.path.join(pasta, "index.html"), "w", encoding="utf-8").write(pagina(t))
    print("ok", pasta)
