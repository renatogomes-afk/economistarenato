"""Radar EUDR do MS: coleta e cálculo por município (roda no GitHub Actions, sem IA).

Fontes (todas públicas e gratuitas):
  - MapBiomas Coleção 11: cobertura e uso da terra por município; desmatamento anual por município.
  - PRODES/INPE (TerraBrasilis, WFS): polígonos anuais de desmatamento no Cerrado, Pantanal e Mata Atlântica.
  - IBGE: lista e malha dos municípios; PPM (rebanho bovino) e PAM (soja) via SIDRA.
  - CAR/SICAR: tentativa via GeoServer (o servidor usa TLS antigo; se falhar, o radar sai sem CAR e diz isso).

Saídas:
  scripts/jabiru/dados/radar_ms.csv    tabela por município (uma linha por município)
  scripts/jabiru/dados/fontes.json     o que foi baixado, de onde, quando e qual ano
  site/jabiru/radar/radar_ms.json      a mesma tabela para a página
  scripts/jabiru/dados/_coleta.txt     registro da execução
"""
import csv, datetime as dt, io, json, os, ssl, traceback, zipfile
import requests, time

AQUI = os.path.dirname(os.path.abspath(__file__))
RAIZ = os.path.dirname(os.path.dirname(AQUI))
OUT = os.path.join(AQUI, "dados")
SITE = os.path.join(RAIZ, "site", "jabiru", "radar")
os.makedirs(OUT, exist_ok=True); os.makedirs(SITE, exist_ok=True)
UA = {"User-Agent": "Mozilla/5.0 (radar-jabiru; dados publicos)"}
CORTE = 2021  # primeiro ano inteiro depois da data de corte da EUDR (31/12/2020)
LOG, FONTES, POLIS = [], {}, []  # POLIS: polígonos do PRODES desde 2021, para cruzar com os embargos
HOJE = dt.date.today().isoformat()

URL = {
    "mb_cobertura": "https://drive.usercontent.google.com/download?id=1otOqymHuixvkRGVl65zTTNyfaHo46Gqk&export=download&confirm=t",
    "mb_desmatamento": "https://brasil.mapbiomas.org/wp-content/uploads/sites/3/2026/10/MAPBIOMAS-BRAZIL-DEFORESTATION-ANNUAL-MUNICIPALITY-COLLECTION_11.xlsx",
    "ibge_municipios": "https://servicodados.ibge.gov.br/api/v1/localidades/estados/50/municipios",
    "ibge_malha": "https://servicodados.ibge.gov.br/api/v3/malhas/estados/50?intrarregiao=municipio&formato=application/vnd.geo+json&qualidade=intermediaria",
    "ibge_area": "https://servicodados.ibge.gov.br/api/v3/malhas/estados/50/metadados",
    "ppm_bovinos": "https://apisidra.ibge.gov.br/values/t/3939/n6/in%20n3%2050/v/105/p/last%201/c79/2670",
    "embargos": "https://dadosabertos.ibama.gov.br/dados/SIFISC/termo_embargo/termo_embargo/termo_embargo_csv.zip",
    "asv": "https://pamgia.ibama.gov.br/server/rest/services/SINAFLORGEO/sinaflor_proj_externo_merge_a/FeatureServer/6/query",
    "pam_soja": "https://apisidra.ibge.gov.br/values/t/5457/n6/in%20n3%2050/v/8331/p/last%201/c782/40124",
}
PRODES = {  # workspace: (rótulo, como o campo state grafa MS)
    "prodes-cerrado-nb": ("Cerrado", ["MATO GROSSO DO SUL", "MS"]),
    "prodes-pantanal-nb": ("Pantanal", ["MS", "MATO GROSSO DO SUL"]),
    "prodes-mata-atlantica-nb": ("Mata Atlântica", ["MS", "MATO GROSSO DO SUL"]),
}
# Classes da legenda MapBiomas Coleção 11 usadas no radar
CLASSES = {
    "soja": {39}, "cana": {20}, "outras_lavouras": {40, 41, 46, 47, 48, 62, 35}, "pasto": {15},
    "silvicultura": {9}, "mosaico": {21}, "form_florestal": {3}, "form_savanica": {4},
    "outra_veg_nativa": {5, 6, 11, 12, 13, 49, 50},
}


def log(*a):
    s = " ".join(str(x) for x in a); print(s, flush=True); LOG.append(s)


def baixa(chave, url=None, **kw):
    url = url or URL[chave]
    r = requests.get(url, headers=UA, timeout=600, **kw)
    r.raise_for_status()
    FONTES[chave] = {"url": url, "baixado_em": HOJE, "bytes": len(r.content)}
    log(f"{chave}: {len(r.content):,} bytes")
    return r


def num(v):
    try: return float(v)
    except (TypeError, ValueError): return 0.0


def ano_col(k):
    """'y2024', '2024' ou 2024 -> 2024; outra coisa -> None."""
    k = str(k).strip().lower().lstrip("y")
    return int(k) if k.isdigit() and len(k) == 4 else None


def linhas_xlsx(conteudo, aba):
    """Itera as linhas de MS numa aba de planilha do MapBiomas, como dicionários de chaves em MAIÚSCULAS."""
    import openpyxl
    if conteudo[:2] == b"PK":
        z = zipfile.ZipFile(io.BytesIO(conteudo))
        nomes = z.namelist()
        if "[Content_Types].xml" not in nomes:  # zip que contém a planilha
            log("zip com:", nomes[:10])
            conteudo = z.read(next(n for n in nomes if n.lower().endswith(".xlsx")))
    wb = openpyxl.load_workbook(io.BytesIO(conteudo), read_only=True)
    ws = next((wb[n] for n in wb.sheetnames if n.upper().startswith(aba)), None) or max(wb.worksheets, key=lambda w: w.max_row or 0)
    log("aba", ws.title, "de", wb.sheetnames)
    it = ws.iter_rows(values_only=True)
    for i, row in enumerate(it):  # o cabeçalho pode não estar na primeira linha
        cab = [str(c).strip().upper() if c is not None else "" for c in row]
        if "STATE" in cab or "ESTADO" in cab: break
        if i > 15: raise ValueError(f"cabeçalho não encontrado em {ws.title}")
    log("cabeçalho:", cab[:20], "...")
    ie = cab.index("STATE") if "STATE" in cab else cab.index("ESTADO")
    for row in it:
        if str(row[ie]).strip() in ("Mato Grosso do Sul", "MS", "MATO GROSSO DO SUL"):
            yield dict(zip(cab, row))


def geocode(d):
    for k in ("GEOCODE", "GEOCODIGO", "CD_MUN", "MUNICIPALITY_CODE", "IBGE_CODE"):
        if d.get(k): return str(d[k]).split(".")[0]
    return ""


# ---------- IBGE ----------
def municipios():
    lista = baixa("ibge_municipios").json()
    m = {str(x["id"]): {"geocode": str(x["id"]), "municipio": x["nome"],
                        "regiao_imediata": x["regiao-imediata"]["nome"]} for x in lista}
    return m


def sidra(chave):
    dados = baixa(chave).json()[1:]
    FONTES[chave]["ano"] = dados[0]["D3N"] if dados else None
    return {d["D1C"]: num(d["V"]) for d in dados}


# ---------- MapBiomas ----------
def mb_cobertura(m):
    r = baixa("mb_cobertura")
    anos = None; biomas = {}
    for d in linhas_xlsx(r.content, "COVERAGE"):
        g = geocode(d)
        if g not in m: continue
        if anos is None:
            anos = {ano_col(k): k for k in d if ano_col(k)}
            fim = max(anos); FONTES["mb_cobertura"]["ano"] = fim
        ult = num(d.get(anos[fim]))
        cid = int(num(d.get("CLASS_ID") or d.get("CLASS")))
        biomas.setdefault(g, set()).add(d.get("BIOME"))
        x = m[g]
        x["area_mapeada_ha"] = x.get("area_mapeada_ha", 0) + ult
        for nome, ids in CLASSES.items():
            if cid in ids:
                x[nome + "_ha"] = x.get(nome + "_ha", 0) + ult
                for a in anos:  # série anual desde 2020 (ano anterior à data de corte da EUDR)
                    if a >= 2020:
                        k = f"{nome}_{a}_ha"; x[k] = x.get(k, 0) + num(d.get(anos[a]))
    for g, b in biomas.items():
        m[g]["biomas"] = " / ".join(sorted(x for x in b if x))
    return fim if anos else None


def mb_desmatamento(m):
    r = baixa("mb_desmatamento")
    ult = None
    for d in linhas_xlsx(r.content, "ANNUAL_DEFORESTATION"):
        g = geocode(d)
        if g not in m: continue
        anos = sorted(a for a in map(ano_col, d) if a and d.get(f"Y{a}", d.get(str(a))) is not None)
        ult = max(ult or 0, anos[-1])
        tipo = "prim" if "Prim" in str(d.get("TRANSITION_CLASS_NAME")) else "sec"
        for a in anos:
            if a >= CORTE:
                k = f"mb_desm_{a}_ha"
                v = num(d.get(f"Y{a}", d.get(str(a))))
                m[g][k] = m[g].get(k, 0) + v
                m[g][f"mb_desm_{tipo}_desde{CORTE}_ha"] = m[g].get(f"mb_desm_{tipo}_desde{CORTE}_ha", 0) + v
                # vegetação perdida: formação florestal (3), savânica (4) ou outra (campo, área úmida...)
                veg = {3: "florestal", 4: "savanica"}.get(int(num(d.get("CLASS_ID"))), "outra")
                m[g][f"mb_desm_{veg}_desde{CORTE}_ha"] = m[g].get(f"mb_desm_{veg}_desde{CORTE}_ha", 0) + v
    FONTES["mb_desmatamento"]["ano"] = ult
    return ult


# ---------- PRODES ----------
def prodes(m):
    import geopandas as gpd
    malha = gpd.read_file(io.BytesIO(baixa("ibge_malha").content))
    col = next(c for c in malha.columns if c.lower() in ("codarea", "geocodigo", "cd_mun"))
    malha = malha[[col, "geometry"]].rename(columns={col: "geocode"}).set_crs(4326, allow_override=True)
    ult = None
    for ws, (bioma, grafias) in PRODES.items():
        estados = ",".join(f"'{s}'" for s in grafias)
        url = (f"https://terrabrasilis.dpi.inpe.br/geoserver/{ws}/ows?service=WFS&version=2.0.0&request=GetFeature"
               f"&typeName={ws}:yearly_deforestation&outputFormat=application/json&srsName=EPSG:4326"
               f"&CQL_FILTER=year>={CORTE} AND state IN ({estados})")
        try:
            g = gpd.read_file(io.BytesIO(baixa(ws, url).content))
        except Exception:
            log("PRODES falhou", ws, traceback.format_exc()[-500:]); continue
        log(ws, "polígonos MS desde", CORTE, ":", len(g))
        if g.empty: continue
        g = g.set_crs(4326, allow_override=True)
        POLIS.append(g[["year", "geometry"]].assign(bioma=bioma))
        pts = g.copy(); pts["geometry"] = g.to_crs(5880).representative_point().to_crs(4326)
        j = gpd.sjoin(pts, malha, how="left", predicate="within")
        sem = j["geocode"].isna().sum()
        if sem: log("  sem município (fora da malha):", sem)
        FONTES[ws]["ano"] = int(j["year"].max())
        FONTES[ws]["ha_por_ano"] = {int(a): round(v * 100) for a, v in j.groupby("year")["area_km"].sum().items()}
        ult = max(ult or 0, int(j["year"].max()))
        for (cod, ano), area in j.groupby(["geocode", "year"])["area_km"].sum().items():
            cod = str(cod)
            if cod not in m: continue
            m[cod][f"prodes_{int(ano)}_ha"] = m[cod].get(f"prodes_{int(ano)}_ha", 0) + area * 100
            m[cod][f"prodes_desde{CORTE}_ha"] = m[cod].get(f"prodes_desde{CORTE}_ha", 0) + area * 100
    return ult


# ---------- CAR ----------
def sessao_car():
    """O GeoServer do SICAR só aceita TLS antigo; esta sessão abre a exceção só para ele."""
    ctx = ssl.create_default_context()
    ctx.set_ciphers("DEFAULT@SECLEVEL=0")
    ctx.options |= getattr(ssl, "OP_LEGACY_SERVER_CONNECT", 0x4)
    ctx.minimum_version = ssl.TLSVersion.TLSv1

    class Adapt(requests.adapters.HTTPAdapter):
        def init_poolmanager(self, *a, **k):
            k["ssl_context"] = ctx; return super().init_poolmanager(*a, **k)

    s = requests.Session(); s.mount("https://geoserver.car.gov.br", Adapt())
    return s


CAR_WFS = "https://geoserver.car.gov.br/geoserver/sicar/ows"


def car(m):
    import re
    s = sessao_car()
    cap = s.get(CAR_WFS + "?service=WFS&version=2.0.0&request=GetCapabilities", headers=UA, timeout=120)
    cap.raise_for_status()
    camadas = re.findall(r"<Name>([^<]+)</Name>", cap.text)
    ms = [c for c in camadas if c.lower().endswith("_ms")]
    log("CAR camadas MS:", ms)
    alvo = "sicar:sicar_imoveis_ms" if "sicar:sicar_imoveis_ms" in ms else next(c for c in ms if "imove" in c.lower() and "hist" not in c.lower())
    campos = "cod_imovel,status_imovel,area,municipio,cod_municipio_ibge,tipo_imovel,m_fiscal"
    url = CAR_WFS + f"?service=WFS&version=2.0.0&request=GetFeature&typeName={alvo}&outputFormat=csv&propertyName={campos}"
    linhas, tam, pag = {}, 0, 10000
    for g in sorted(m):  # um pedido por município: o servidor entrega no máximo 10 mil imóveis por vez
        ini = 0
        while True:
            r = s.get(url + f"&CQL_FILTER=cod_municipio_ibge='{g}'&count={pag}&startIndex={ini}&sortBy=cod_imovel",
                      headers=UA, timeout=600)
            r.raise_for_status(); tam += len(r.content)
            lote = list(csv.DictReader(io.StringIO(r.content.decode("utf-8", "replace"))))
            for d in lote: linhas.setdefault(d["cod_imovel"], d)
            if len(lote) < pag: break
            ini += pag
    dup = 0
    linhas = list(linhas.values())
    FONTES["car"] = {"url": url + "&CQL_FILTER=cod_municipio_ibge='<código IBGE>'", "baixado_em": HOJE, "bytes": tam,
                     "camada": alvo, "imoveis": len(linhas)}
    log("CAR imóveis MS:", len(linhas), "| exemplo:", linhas[0] if linhas else None)
    nomes = {x["municipio"].lower(): g for g, x in m.items()}
    sem = 0
    for d in linhas:
        g = str(d.get("cod_municipio_ibge") or "").split(".")[0]
        if g not in m: g = nomes.get(str(d.get("municipio") or "").strip().lower(), "")
        if g not in m: sem += 1; continue
        x = m[g]
        tipo = (d.get("tipo_imovel") or "").strip().upper() or "NA"
        x[f"car_{tipo}_n"] = x.get(f"car_{tipo}_n", 0) + 1
        if tipo == "IRU":  # imóvel rural; AST = assentamento, PCT = povos e comunidades tradicionais
            x["car_iru_area_ha"] = x.get("car_iru_area_ha", 0) + num(d.get("area"))
            st = (d.get("status_imovel") or "NA").strip().upper()
            x[f"car_iru_status_{st}"] = x.get(f"car_iru_status_{st}", 0) + 1
    log("CAR sem município:", sem)
    return len(linhas)


# ---------- Embargos do Ibama ----------
def embargos(m):
    """Termos de embargo do Ibama em MS: contagem por município e quanto do desmatamento PRODES
    desde 2021 cai dentro de área embargada. Só agregados por município (sem nomes nem CPF/CNPJ)."""
    import sys
    import geopandas as gpd, pandas as pd
    from shapely import wkt
    csv.field_size_limit(sys.maxsize)
    r = baixa("embargos")
    z = zipfile.ZipFile(io.BytesIO(r.content))
    txt = z.read(z.namelist()[0]).decode("utf-8", "replace")
    ms = [d for d in csv.DictReader(io.StringIO(txt), delimiter=";") if (d.get("UF") or "").strip() == "MS"]
    ativos = [d for d in ms if (d.get("SIT_CANCELADO") or "").strip().upper() != "S" and not (d.get("DAT_DESEMBARGO") or "").strip()]
    log("embargos MS:", len(ms), "| ativos:", len(ativos))
    FONTES["embargos"].update({"registros_ms": len(ms), "ativos_ms": len(ativos),
                               "ultima_data": max((d.get("DAT_EMBARGO") or "")[:10] for d in ms)})
    geoms, ruins = [], 0
    for d in ativos:
        g = str(d.get("COD_MUNICIPIO") or "").split(".")[0]
        ano = (d.get("DAT_EMBARGO") or "")[:4]
        if g in m:
            x = m[g]
            x["ibama_embargos_ativos"] = x.get("ibama_embargos_ativos", 0) + 1
            if ano >= str(CORTE): x[f"ibama_embargos_desde{CORTE}"] = x.get(f"ibama_embargos_desde{CORTE}", 0) + 1
        w = (d.get("GEOM_AREA_EMBARGADA") or "").strip()
        if w:
            try:
                geo = wkt.loads(w)
                if geo.area > 0: geoms.append(geo)
            except Exception:
                ruins += 1
    log("geometrias válidas:", len(geoms), "| ilegíveis:", ruins)
    if not POLIS or not geoms: return len(ativos)
    emb = gpd.GeoDataFrame(geometry=geoms, crs=4326).to_crs(5880)
    emb = gpd.GeoDataFrame(geometry=[emb.geometry.buffer(0).union_all()], crs=5880)  # une sobreposições
    pr = gpd.GeoDataFrame(pd.concat(POLIS, ignore_index=True), crs=4326)
    pr = pr[pr["year"] <= 2025].to_crs(5880)
    pr["geometry"] = pr.geometry.buffer(0)
    pts = pr.copy(); pts["geometry"] = pr.representative_point()
    malha = gpd.read_file(io.BytesIO(requests.get(URL["ibge_malha"], headers=UA, timeout=300).content))
    col = next(c for c in malha.columns if c.lower() in ("codarea", "geocodigo", "cd_mun"))
    malha = malha[[col, "geometry"]].rename(columns={col: "geocode"}).set_crs(4326, allow_override=True).to_crs(5880)
    pr["geocode"] = gpd.sjoin(pts, malha, how="left", predicate="within")["geocode"].values
    inter = gpd.overlay(pr, emb, how="intersection", keep_geom_type=True)
    inter["ha"] = inter.area / 1e4
    for cod, ha in inter.groupby("geocode")["ha"].sum().items():
        if str(cod) in m: m[str(cod)]["prodes_2021_25_embargado_ha"] = ha
    log("PRODES 2021–25 dentro de embargo (ha):", round(inter["ha"].sum()))
    return len(ativos)


# ---------- Autorizações de supressão (SINAFLOR/Ibama) ----------
def asv(m):
    """Autorizações de supressão de vegetação em MS registradas no SINAFLOR (Ibama, pamgia), com polígono.
    Mede quanto do desmatamento PRODES 2021–25 cai dentro de área autorizada. Só agregados por município."""
    import geopandas as gpd, pandas as pd
    campos = "objectid,nm_orgao,tipo_atividade,municipio,dt_valid_inicio,dt_valid_fim,status_autorizacao,area_pamgia_ha"
    ids = sorted(requests.get(URL["asv"], headers=UA, timeout=300,
                 params={"where": "uf='MS'", "returnIdsOnly": "true", "f": "json"}).json()["objectIds"])
    total = len(ids)
    def pega(lote, geo, tent=3):
        for t in range(tent):
            r = requests.post(URL["asv"], headers=UA, timeout=300, data={
                "objectIds": ",".join(map(str, lote)), "outFields": campos, "returnGeometry": "true" if geo else "false",
                "outSR": 4326, "f": "geojson" if geo else "json"})
            j = r.json() if r.ok else {"error": r.status_code}
            if "error" not in j: return j.get("features", [])
            time.sleep(5 * (t + 1))
        raise RuntimeError(f"SINAFLOR: erro persistente {j.get('error')}")
    # atributos de todas (sem geometria, lotes grandes) + geometrias em lotes pequenos; o que não tiver polígono é contado à parte
    attrs = [f["attributes"] for i in range(0, total, 500) for f in pega(ids[i:i + 500], False)]
    if len(attrs) < total: raise RuntimeError(f"SINAFLOR: vieram {len(attrs)} de {total} registros")
    geo = {}
    for i in range(0, total, 50):
        for f in pega(ids[i:i + 50], True):
            geo[f["properties"]["objectid"]] = f
    feats = [geo.get(a["objectid"], {"properties": a, "geometry": None}) for a in attrs]
    log("SINAFLOR com geometria:", len(geo), "de", total)
    log("SINAFLOR total MS (contagem do servidor):", total)
    FONTES["asv"] = {"url": URL["asv"] + "?where=uf='MS'", "baixado_em": HOJE, "registros_ms": len(feats)}
    from shapely.geometry import shape
    def geom(f):  # anéis com menos de 4 pontos (comuns no SINAFLOR) são descartados, não derrubam a coleta
        gj = f.get("geometry")
        if not gj: return None
        if gj["type"] == "Polygon": gj = {"type": "MultiPolygon", "coordinates": [gj["coordinates"]]}
        if gj["type"] != "MultiPolygon": return None
        polis = [[a for a in p if len(a) >= 4] for p in gj["coordinates"]]
        polis = [p for p in polis if p and len(p[0]) >= 4]
        try: return shape({"type": "MultiPolygon", "coordinates": polis}).buffer(0) if polis else None
        except Exception: return None
    g = gpd.GeoDataFrame([f.get("properties", {}) for f in feats], geometry=[geom(f) for f in feats], crs=4326)
    log("SINAFLOR MS:", len(g), "| órgãos:", g["nm_orgao"].value_counts().head(5).to_dict())
    log("  tipos:", g["tipo_atividade"].value_counts().head(8).to_dict())
    log("  situação:", g["status_autorizacao"].value_counts().head(8).to_dict())
    ini = pd.to_datetime(g["dt_valid_inicio"], unit="ms", errors="coerce")
    log("  início da validade por ano:", ini.dt.year.value_counts().sort_index().to_dict())
    sup = g[g["tipo_atividade"].str.contains("Supress|Uso Alternativo", case=False, na=False)
            & ~g["status_autorizacao"].str.contains("Cancel|Suspens|Indefer", case=False, na=False)]
    sup = sup[sup.geometry.notna() & ~sup.geometry.is_empty]
    FONTES["asv"].update({"supressao_ms": len(sup), "area_ha": round(float(sup["area_pamgia_ha"].fillna(0).sum()))})
    log("  ASV válidas com polígono:", len(sup), "| área declarada (ha):", round(float(sup["area_pamgia_ha"].fillna(0).sum())))
    import unicodedata
    tira = lambda t: unicodedata.normalize("NFKD", str(t)).encode("ascii", "ignore").decode().upper().strip()
    nomes = {tira(x["municipio"]): k for k, x in m.items()}
    for _, d in sup.iterrows():
        k = nomes.get(tira(d["municipio"]))
        if k:
            m[k]["asv_n"] = m[k].get("asv_n", 0) + 1
            m[k]["asv_area_ha"] = m[k].get("asv_area_ha", 0) + float(d["area_pamgia_ha"] or 0)
    if not POLIS: return len(sup)
    aut = sup.to_crs(5880)
    aut = gpd.GeoDataFrame(geometry=[aut.geometry.buffer(0).union_all()], crs=5880)
    pr = gpd.GeoDataFrame(pd.concat(POLIS, ignore_index=True), crs=4326)
    pr = pr[pr["year"] <= 2025].to_crs(5880)
    pr["geometry"] = pr.geometry.buffer(0)
    pts = pr.copy(); pts["geometry"] = pr.representative_point()
    malha = gpd.read_file(io.BytesIO(requests.get(URL["ibge_malha"], headers=UA, timeout=300).content))
    col = next(c for c in malha.columns if c.lower() in ("codarea", "geocodigo", "cd_mun"))
    malha = malha[[col, "geometry"]].rename(columns={col: "geocode"}).set_crs(4326, allow_override=True).to_crs(5880)
    pr["geocode"] = gpd.sjoin(pts, malha, how="left", predicate="within")["geocode"].values
    inter = gpd.overlay(pr, aut, how="intersection", keep_geom_type=True)
    inter["ha"] = inter.area / 1e4
    for cod, ha in inter.groupby("geocode")["ha"].sum().items():
        if str(cod) in m: m[str(cod)]["prodes_2021_25_autorizado_ha"] = ha
    log("PRODES 2021–25 dentro de ASV (ha):", round(inter["ha"].sum()))
    # Autorização anterior ao desmate: validade iniciada até 31/07 do ano PRODES (o ano PRODES vai de agosto a julho)
    ini = pd.to_datetime(sup["dt_valid_inicio"], unit="ms", errors="coerce")
    sup5880 = sup.to_crs(5880).assign(ini=ini.values)
    ant = []
    for a in range(2021, 2026):
        u = sup5880[sup5880["ini"] <= pd.Timestamp(f"{a}-07-31")]
        if u.empty: continue
        ua = gpd.GeoDataFrame(geometry=[u.geometry.buffer(0).union_all()], crs=5880)
        ant.append(gpd.overlay(pr[pr["year"] == a], ua, how="intersection", keep_geom_type=True))
    if ant:
        ia = pd.concat(ant, ignore_index=True); ia["ha"] = ia.area / 1e4
        for cod, ha in ia.groupby("geocode")["ha"].sum().items():
            if str(cod) in m: m[str(cod)]["prodes_2021_25_autorizado_antes_ha"] = ha
        log("  ...com autorização emitida antes do desmate (ha):", round(ia["ha"].sum()))
    FONTES["asv"]["com_geometria"] = len(sup)
    # Estoque: área com autorização ainda válida que o PRODES (2021 em diante) não viu desmatada = desmate legal à frente
    fim = pd.to_datetime(sup["dt_valid_fim"], unit="ms", errors="coerce")
    vig = sup5880[(fim >= pd.Timestamp(HOJE)).values].copy()
    if not vig.empty:
        vpt = vig.copy(); vpt["geometry"] = vig.representative_point()
        vig["geocode"] = gpd.sjoin(vpt, malha, how="left", predicate="within")["geocode"].values
        vig["geometry"] = vig.geometry.buffer(0)
        vd = vig.dissolve("geocode").reset_index()[["geocode", "geometry"]]
        todo = gpd.GeoDataFrame(pd.concat(POLIS, ignore_index=True), crs=4326).to_crs(5880)
        todo = gpd.GeoDataFrame(geometry=[todo.geometry.buffer(0).union_all()], crs=5880)
        resto = gpd.overlay(vd, todo, how="difference", keep_geom_type=True)
        for cod, a in zip(vd["geocode"], vd.area / 1e4):
            if str(cod) in m: m[str(cod)]["asv_vigente_ha"] = a
        for cod, a in zip(resto["geocode"], resto.area / 1e4):
            if str(cod) in m: m[str(cod)]["asv_estoque_ha"] = a
        FONTES["asv"].update({"vigentes": len(vig), "vigente_ha": round(float(vd.area.sum() / 1e4)), "estoque_ha": round(float(resto.area.sum() / 1e4))})
        log("  autorizações vigentes:", len(vig), "| área (ha):", round(vd.area.sum() / 1e4), "| ainda não desmatada no PRODES (ha):", round(resto.area.sum() / 1e4))
    # Tabela agregada (sem CAR nem nomes) para análise sem nova coleta
    ag = pd.DataFrame({"municipio": g["municipio"], "tipo": g["tipo_atividade"], "orgao": g["nm_orgao"],
                       "ano_inicio": pd.to_datetime(g["dt_valid_inicio"], unit="ms", errors="coerce").dt.year,
                       "ano_fim": pd.to_datetime(g["dt_valid_fim"], unit="ms", errors="coerce").dt.year,
                       "tem_poligono": g.geometry.notna(), "area_ha": g["area_pamgia_ha"]})
    ag.groupby(["municipio", "tipo", "orgao", "ano_inicio", "ano_fim", "tem_poligono"], dropna=False)["area_ha"].agg(["count", "sum"]).reset_index() \
      .to_csv(os.path.join(os.path.dirname(os.path.abspath(__file__)), "dados", "asv_agregado.csv"), index=False)
    return len(sup)


# ---------- Monitoramento ----------
def checa_fontes():
    """Checagem leve (dias sem coleta): confirma que cada fonte responde. Falha = alerta por e-mail do GitHub."""
    erros = []
    testes = {k: URL[k] for k in ("mb_desmatamento", "ibge_municipios", "ppm_bovinos", "embargos")}
    testes["asv"] = URL["asv"] + "?f=json"
    for ws in PRODES:
        testes[ws] = f"https://terrabrasilis.dpi.inpe.br/geoserver/{ws}/ows?service=WFS&version=2.0.0&request=GetCapabilities"
    for k, u in testes.items():
        try:
            r = requests.get(u, headers={**UA, "Range": "bytes=0-2047"}, timeout=120, stream=True)
            log(k, r.status_code); r.close()
            if r.status_code >= 400: erros.append(f"{k}: HTTP {r.status_code}")
        except Exception as e:
            erros.append(f"{k}: {e!r}"[:300])
    try:
        sessao_car().get(CAR_WFS + "?service=WFS&request=GetCapabilities", headers=UA, timeout=120).raise_for_status(); log("car ok")
    except Exception as e:
        erros.append(f"car: {e!r}"[:300])
    return erros


def main():
    arq_meta = os.path.join(OUT, "fontes.json")
    meta_ant = json.load(open(arq_meta)) if os.path.exists(arq_meta) else {}
    forcar = os.environ.get("FORCAR") == "1"
    ok_mes = meta_ant.get("situacao") == "ok" and str(meta_ant.get("gerado_em", ""))[:7] == HOJE[:7]
    if ok_mes and not forcar:
        log("Coleta do mês já feita em", meta_ant["gerado_em"], "- só checando as fontes.")
        erros = checa_fontes()
        meta_ant["ultima_checagem"] = HOJE
        meta_ant["checagem_erros"] = erros
        json.dump(meta_ant, open(arq_meta, "w"), ensure_ascii=False, indent=1)
        atualiza_meta_site(meta_ant)
        return erros

    m = municipios()
    passos, erros = {}, []
    for nome, f in [("cobertura", mb_cobertura), ("desmatamento", mb_desmatamento), ("prodes", prodes), ("car", car), ("embargos", embargos), ("asv", asv)]:
        try: passos[nome] = f(m)
        except Exception:
            log(f"ERRO em {nome}\n" + traceback.format_exc()); erros.append(nome)
    for chave, campo in [("ppm_bovinos", "bovinos_cab"), ("pam_soja", "soja_ibge_ha")]:
        try:
            for g, v in sidra(chave).items():
                if g in m: m[g][campo] = v
        except Exception:
            log(f"ERRO em {chave}\n" + traceback.format_exc()); erros.append(chave)

    if erros:
        # Não sobrescreve o último resultado bom: registra a falha e deixa a página com os dados anteriores.
        meta_ant.update({"ultima_checagem": HOJE, "checagem_erros": erros})
        if meta_ant: json.dump(meta_ant, open(arq_meta, "w"), ensure_ascii=False, indent=1); atualiza_meta_site(meta_ant)
        return erros

    linhas = sorted(m.values(), key=lambda x: x["municipio"])
    for x in linhas:
        x["veg_nativa_ha"] = sum(x.get(k + "_ha", 0) for k in ("form_florestal", "form_savanica", "outra_veg_nativa"))
        for a in range(2020, (passos.get("cobertura") or 2020) + 1):
            x[f"veg_nativa_{a}_ha"] = sum(x.get(f"{k}_{a}_ha", 0) for k in ("form_florestal", "form_savanica", "outra_veg_nativa"))
        x[f"mb_desm_desde{CORTE}_ha"] = x.get(f"mb_desm_prim_desde{CORTE}_ha", 0) + x.get(f"mb_desm_sec_desde{CORTE}_ha", 0)
        for k, v in list(x.items()):
            if isinstance(v, float): x[k] = round(v, 1)
    campos = sorted({k for x in linhas for k in x}, key=lambda k: (k not in ("geocode", "municipio", "regiao_imediata", "biomas"), k))
    for pasta in (OUT, SITE):  # cópia em site/ para o download público
        with open(os.path.join(pasta, "radar_ms.csv"), "w", newline="", encoding="utf-8") as f:
            w = csv.DictWriter(f, fieldnames=campos); w.writeheader(); w.writerows(linhas)
    meta = {"gerado_em": HOJE, "ultima_checagem": HOJE, "situacao": "ok", "checagem_erros": [],
            "corte_eudr": "2020-12-31", "anos": passos, "fontes": FONTES}
    json.dump(meta, open(arq_meta, "w"), ensure_ascii=False, indent=1)
    json.dump({"meta": meta, "municipios": linhas}, open(os.path.join(SITE, "radar_ms.json"), "w"), ensure_ascii=False, separators=(",", ":"))
    log("municípios:", len(linhas), "| anos:", passos)
    return []


def atualiza_meta_site(meta):
    p = os.path.join(SITE, "radar_ms.json")
    if not os.path.exists(p): return
    d = json.load(open(p)); d["meta"].update({k: meta.get(k) for k in ("ultima_checagem", "checagem_erros")})
    json.dump(d, open(p, "w"), ensure_ascii=False, separators=(",", ":"))


if __name__ == "__main__":
    try: falhas = main()
    finally: open(os.path.join(OUT, "_coleta.txt"), "w").write("\n".join(LOG))
    if falhas:
        print("::error::Radar EUDR: fontes com falha:", "; ".join(falhas))
        raise SystemExit(1)
