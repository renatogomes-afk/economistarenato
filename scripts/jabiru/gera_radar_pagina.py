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
<p>Os três municípios que lideram o desmatamento têm 3,7 milhões de cabeças, ou 21% do rebanho do estado (IBGE, 2025). O Pantanal é região de cria: o bezerro nasce lá e é engordado em outro lugar. O frigorífico enxerga a fazenda que vendeu o boi gordo, mas raramente a que vendeu o bezerro. É nessa etapa da cadeia que o risco europeu se esconde, e é ela que o radar passa a acompanhar.</p>
<h2>O que o número não diz</h2>
<p>Satélite mostra que a vegetação sumiu, não se a supressão era permitida. A lei brasileira autoriza desmatar parte de cada imóvel, e a EUDR exige as duas coisas: área sem desmatamento depois de 2020 e produção legal. E nem toda vegetação perdida é floresta no sentido estrito da regra europeia: segundo o MapBiomas, só um terço do que o estado perdeu desde 2021 era formação florestal, e nos municípios do Pantanal, menos de um quarto. O resto é savana e campo. Por isso o próximo passo do radar cruza cada polígono com as autorizações publicadas no Diário Oficial do estado.</p>
""",
    painel="Os números de hoje", fig_top="Desmatamento por município desde 2021 (PRODES), em hectares",
    tab="Os 79 municípios", busca="Buscar município", baixar="Baixar a tabela (CSV)",
    cols=["Município", "Bioma", "Soja (mil ha)", "Pasto (mil ha)", "Veg. nativa (% da área)", "PRODES 2021–25 (ha)", "MapBiomas 2021–25 (ha)", "Rebanho (mil cab.)", "Imóveis no CAR"],
    kpi=["ha desmatados desde 2021 (PRODES 2021–2025)", "do desmatamento em 3 municípios", "da soja nos 15 maiores produtores", "do desmatamento nesses 15"],
    ler_t="Como ler",
    ler="""<li><b>Isto é contexto, não certificado.</b> O radar diz onde o risco se concentra. A conformidade de um lote depende do polígono da fazenda, que é a próxima etapa do serviço.</li>
<li><b>O ano-PRODES vai de agosto a julho.</b> O ano 2021 inclui agosto a dezembro de 2020, antes da data de corte. Por isso os números superestimam um pouco o desmatamento posterior ao corte. O ano 2026 do Cerrado é preliminar, e o Pantanal e a Mata Atlântica ainda não têm 2026.</li>
<li><b>PRODES e MapBiomas medem coisas parecidas, não iguais.</b> O MapBiomas compara mapas anuais de 30 metros e inclui a perda de vegetação secundária. A diferença entre os dois é informação, não erro.</li>
<li><b>O CAR é autodeclarado.</b> Ele conta os imóveis rurais inscritos (cerca de 90 mil em MS). A área declarada se sobrepõe entre vizinhos e soma mais que o território do estado, e a maioria dos cadastros ainda não foi analisada pelo órgão ambiental.</li>""",
    met_t="Fontes e método",
    met="""<p>PRODES/INPE (Cerrado, Pantanal e Mata Atlântica), polígonos anuais desde 2021, atribuídos ao município pelo ponto interno de cada polígono na malha do IBGE. MapBiomas Coleção 11: cobertura e uso da terra e desmatamento anual por município. CAR/SICAR: imóveis inscritos em MS, lidos no serviço público do SFB. IBGE: Pesquisa da Pecuária Municipal (rebanho bovino) e Produção Agrícola Municipal (soja). Tudo público e gratuito. A coleta roda num robô aberto, sem intervenção manual, e o código está no repositório do site.</p>""",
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
<p>The three municipalities that lead in clearing hold 3.7m head of cattle, 21% of the state's herd (IBGE, 2025). The Pantanal is breeding country: calves are born there and fattened elsewhere. Meatpackers see the farm that sold the finished steer, rarely the one that sold the calf. That is where the European risk hides in the chain, and it is what the radar will track next.</p>
<h2>What the number does not say</h2>
<p>Satellites show that vegetation disappeared, not whether clearing was permitted. Brazilian law allows part of each property to be cleared, and the EUDR requires both: no deforestation after 2020 and legal production. Nor is all the lost vegetation forest in the regulation's strict sense: according to MapBiomas, only a third of what the state has lost since 2021 was forest formation, and in the Pantanal municipalities less than a quarter. The rest is savanna and grassland. Hence the radar's next step: matching each polygon against clearing permits published in the state's official gazette.</p>
""",
    painel="Today's numbers", fig_top="Clearing by municipality since 2021 (PRODES), hectares",
    tab="All 79 municipalities", busca="Search municipality", baixar="Download the table (CSV)",
    cols=["Municipality", "Biome", "Soy ('000 ha)", "Pasture ('000 ha)", "Native veg. (% of area)", "PRODES 2021–25 (ha)", "MapBiomas 2021–25 (ha)", "Cattle ('000 head)", "CAR properties"],
    kpi=["ha cleared since 2021 (PRODES 2021–2025)", "of clearing in 3 municipalities", "of soy in the 15 largest producers", "of clearing in those 15"],
    ler_t="How to read it",
    ler="""<li><b>This is context, not certification.</b> The radar shows where risk concentrates. Whether a given shipment complies depends on the farm polygon, the service's next stage.</li>
<li><b>The PRODES year runs from August to July.</b> Year 2021 includes August–December 2020, before the cut-off, so the figures slightly overstate post-cut-off clearing. Cerrado's 2026 figure is preliminary; Pantanal and Atlantic Forest have no 2026 data yet.</li>
<li><b>PRODES and MapBiomas measure similar, not identical, things.</b> MapBiomas compares annual 30-metre maps and includes loss of secondary vegetation. The gap between them is information, not error.</li>
<li><b>The CAR is self-declared.</b> It counts registered rural properties (about 90,000 in the state). Declared areas overlap between neighbours and add up to more than the state itself, and most registrations have not yet been reviewed by the environmental agency.</li>""",
    met_t="Sources and method",
    met="""<p>PRODES/INPE (Cerrado, Pantanal and Atlantic Forest), annual polygons since 2021, assigned to municipalities by each polygon's interior point on IBGE's boundaries. MapBiomas Collection 11: land cover and use, and annual deforestation by municipality. CAR/SICAR: properties registered in the state, read from the Forest Service's public endpoint. IBGE: municipal livestock (cattle herd) and crop (soy) surveys. All public and free. Collection runs on an open robot with no manual step; the code sits in the site's repository.</p>""",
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
  const rows=ms.map(x=>({nome:x.municipio,bio:x.biomas||'',soja:n(x,'soja_ha')/1e3,pasto:n(x,'pasto_ha')/1e3,
    veg:x.area_mapeada_ha?100*n(x,'veg_nativa_ha')/n(x,'area_mapeada_ha'):null,pr:P(x),mb:M(x),boi:n(x,'bovinos_cab')/1e3,car:n(x,'car_IRU_n')||null}));
  const tot=rows.reduce((s,r)=>s+r.pr,0), byP=[...rows].sort((a,b)=>b.pr-a.pr), byS=[...rows].sort((a,b)=>b.soja-a.soja).slice(0,15);
  const sum=(a,f)=>a.reduce((s,r)=>s+f(r),0), totS=sum(rows,r=>r.soja);
  const k=[Math.round(tot/1e3)*1e3, 100*sum(byP.slice(0,3),r=>r.pr)/tot, 100*sum(byS,r=>r.soja)/totS, 100*sum(byS,r=>r.pr)/tot];
  document.getElementById('kpis').innerHTML=k.map((v,i)=>`<div><b class="${i==1?'r':''}">${i?fmt(v)+'%':fmt(v)}</b><span>${L.kpi[i]}</span></div>`).join('');
  const top=byP.slice(0,12), mx=top[0].pr, pant=new Set(rows.filter(r=>r.bio.includes('Pantanal')).map(r=>r.nome));
  document.getElementById('bars').innerHTML=top.map(r=>`<div class="bar ${pant.has(r.nome)?'p':''}"><span>${esc(r.nome)}</span><i style="width:${(100*r.pr/mx).toFixed(1)}%"></i><em>${fmt(r.pr)}</em></div>`).join('');
  const cols=['nome','bio','soja','pasto','veg','pr','mb','boi','car'], dig=[0,0,0,0,0,0,0,0,0];
  let key='pr', asc=false, q='';
  const th=document.querySelectorAll('thead th'), tb=document.querySelector('tbody');
  const draw=()=>{const v=rows.filter(r=>r.nome.toLowerCase().includes(q)).sort((a,b)=>{const x=a[key],y=b[key];
      return (typeof x=='string'?x.localeCompare(y):(x??-1)-(y??-1))*(asc?1:-1)});
    tb.innerHTML=v.map(r=>`<tr class="${byP.indexOf(r)<3?'hi':''}">`+cols.map((c,i)=>`<td>${i<2?esc(r[c]):fmt(r[c],c=='soja'||c=='pasto'?1:0)}</td>`).join('')+'</tr>').join('');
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
    js_cfg = "window.L_=" + json.dumps({"dados": t["dados"], "loc": t["num_loc"], "kpi": t["kpi"], "ok": t["st_ok"], "err": t["st_err"]}, ensure_ascii=False) + ";"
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
