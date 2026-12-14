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
import requests

AQUI = os.path.dirname(os.path.abspath(__file__))
RAIZ = os.path.dirname(os.path.dirname(AQUI))
OUT = os.path.join(AQUI, "dados")
SITE = os.path.join(RAIZ, "site", "jabiru", "radar")
os.makedirs(OUT, exist_ok=True); os.makedirs(SITE, exist_ok=True)
UA = {"User-Agent": "Mozilla/5.0 (radar-jabiru; dados publicos)"}
CORTE = 2021  # primeiro ano inteiro depois da data de corte da EUDR (31/12/2020)
LOG, FONTES = [], {}
HOJE = dt.date.today().isoformat()

URL = {
    "mb_cobertura": "https://drive.usercontent.google.com/download?id=1otOqymHuixvkRGVl65zTTNyfaHo46Gqk&export=download&confirm=t",
    "mb_desmatamento": "https://brasil.mapbiomas.org/wp-content/uploads/sites/3/2026/10/MAPBIOMAS-BRAZIL-DEFORESTATION-ANNUAL-MUNICIPALITY-COLLECTION_11.xlsx",
    "ibge_municipios": "https://servicodados.ibge.gov.br/api/v1/localidades/estados/50/municipios",
    "ibge_malha": "https://servicodados.ibge.gov.br/api/v3/malhas/estados/50?intrarregiao=municipio&formato=application/vnd.geo+json&qualidade=intermediaria",
    "ibge_area": "https://servicodados.ibge.gov.br/api/v3/malhas/estados/50/metadados",
    "ppm_bovinos": "https://apisidra.ibge.gov.br/values/t/3939/n6/in%20n3%2050/v/105/p/last%201/c79/2670",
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


def linhas_xlsx(conteudo, aba):
    """Itera as linhas de MS numa aba de planilha do MapBiomas, como dicionários."""
    import openpyxl
    if conteudo[:2] == b"PK":
        z = zipfile.ZipFile(io.BytesIO(conteudo))
        nomes = z.namelist()
        if "[Content_Types].xml" not in nomes:  # zip que contém a planilha
            log("zip com:", nomes[:10])
            alvo = next(n for n in nomes if n.lower().endswith(".xlsx"))
            conteudo = z.read(alvo)
    wb = openpyxl.load_workbook(io.BytesIO(conteudo), read_only=True)
    ws = wb[aba] if aba in wb.sheetnames else next(w for w in wb.worksheets if w.max_row > 1000)
    log("aba", ws.title)
    it = ws.iter_rows(values_only=True)
    cab = [str(c) if c is not None else "" for c in next(it)]
    ie = cab.index("STATE")
    for row in it:
        if row[ie] == "Mato Grosso do Sul":
            yield dict(zip(cab, row))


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
        g = str(d.get("GEOCODE") or d.get("geocode") or "")
        if g not in m: continue
        if anos is None:
            anos = sorted(int(k[1:]) for k in d if k and k[0] == "y" and k[1:].isdigit())
            FONTES["mb_cobertura"]["ano"] = anos[-1]
        ult = num(d.get(f"y{anos[-1]}")); ref = num(d.get("y2020"))
        cid = int(d.get("CLASS_ID") or 0)
        biomas.setdefault(g, set()).add(d.get("BIOME"))
        x = m[g]
        x["area_mapeada_ha"] = x.get("area_mapeada_ha", 0) + ult
        for nome, ids in CLASSES.items():
            if cid in ids:
                x[nome + "_ha"] = x.get(nome + "_ha", 0) + ult
                x[nome + "_2020_ha"] = x.get(nome + "_2020_ha", 0) + ref
    for g, b in biomas.items():
        m[g]["biomas"] = " / ".join(sorted(x for x in b if x))
    return anos[-1] if anos else None


def mb_desmatamento(m):
    r = baixa("mb_desmatamento")
    ult = None
    for d in linhas_xlsx(r.content, "ANNUAL_DEFORESTATION"):
        g = str(d.get("GEOCODE"))
        if g not in m: continue
        anos = sorted(int(k[1:]) for k in d if k and k[0] == "y" and k[1:].isdigit() and d[k] is not None)
        ult = max(ult or 0, anos[-1])
        tipo = "prim" if "Prim" in str(d.get("TRANSITION_CLASS_NAME")) else "sec"
        for a in anos:
            if a >= CORTE:
                k = f"mb_desm_{a}_ha"
                m[g][k] = m[g].get(k, 0) + num(d[f"y{a}"])
                m[g][f"mb_desm_{tipo}_desde{CORTE}_ha"] = m[g].get(f"mb_desm_{tipo}_desde{CORTE}_ha", 0) + num(d[f"y{a}"])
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
        pts = g.copy(); pts["geometry"] = g.to_crs(5880).representative_point().to_crs(4326)
        j = gpd.sjoin(pts, malha, how="left", predicate="within")
        sem = j["geocode"].isna().sum()
        if sem: log("  sem município (fora da malha):", sem)
        FONTES[ws]["ano"] = int(j["year"].max())
        ult = max(ult or 0, int(j["year"].max()))
        for (cod, ano), area in j.groupby(["geocode", "year"])["area_km"].sum().items():
            cod = str(cod)
            if cod not in m: continue
            m[cod][f"prodes_{int(ano)}_ha"] = m[cod].get(f"prodes_{int(ano)}_ha", 0) + area * 100
            m[cod][f"prodes_desde{CORTE}_ha"] = m[cod].get(f"prodes_desde{CORTE}_ha", 0) + area * 100
    return ult


# ---------- CAR (tentativa) ----------
def car(m):
    ctx = ssl.create_default_context()
    ctx.set_ciphers("DEFAULT@SECLEVEL=0")
    ctx.options |= getattr(ssl, "OP_LEGACY_SERVER_CONNECT", 0x4)
    ctx.minimum_version = ssl.TLSVersion.TLSv1

    class Adapt(requests.adapters.HTTPAdapter):
        def init_poolmanager(self, *a, **k):
            k["ssl_context"] = ctx; return super().init_poolmanager(*a, **k)

    s = requests.Session(); s.mount("https://", Adapt())
    for url in ["https://geoserver.car.gov.br/geoserver/sicar/ows?service=WFS&version=2.0.0&request=GetCapabilities",
                "https://consultapublica.car.gov.br/publico/estados/downloads"]:
        try:
            r = s.get(url, headers=UA, timeout=120)
            log("CAR", url, r.status_code, len(r.content)); log(r.text[:1200])
        except Exception as e:
            log("CAR falhou", url, repr(e)[:300])


def main():
    m = municipios()
    passos = {}
    for nome, f in [("cobertura", mb_cobertura), ("desmatamento", mb_desmatamento), ("prodes", prodes)]:
        try: passos[nome] = f(m)
        except Exception: log(f"ERRO em {nome}\n" + traceback.format_exc())
    for chave, campo in [("ppm_bovinos", "bovinos_cab"), ("pam_soja", "soja_ibge_ha")]:
        try:
            for g, v in sidra(chave).items():
                if g in m: m[g][campo] = v
        except Exception: log(f"ERRO em {chave}\n" + traceback.format_exc())
    try: car(m)
    except Exception: log("ERRO no CAR\n" + traceback.format_exc())

    linhas = sorted(m.values(), key=lambda x: x["municipio"])
    for x in linhas:
        for k, v in list(x.items()):
            if isinstance(v, float): x[k] = round(v, 1)
        nat = sum(x.get(k + "_ha", 0) for k in ("form_florestal", "form_savanica", "outra_veg_nativa"))
        x["veg_nativa_ha"] = round(nat, 1)
        x["mb_desm_desde%d_ha" % CORTE] = round(x.get(f"mb_desm_prim_desde{CORTE}_ha", 0) + x.get(f"mb_desm_sec_desde{CORTE}_ha", 0), 1)
    campos = sorted({k for x in linhas for k in x}, key=lambda k: (k not in ("geocode", "municipio", "regiao_imediata", "biomas"), k))
    with open(os.path.join(OUT, "radar_ms.csv"), "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=campos); w.writeheader(); w.writerows(linhas)
    meta = {"gerado_em": HOJE, "corte_eudr": "2020-12-31", "anos": passos, "fontes": FONTES}
    json.dump(meta, open(os.path.join(OUT, "fontes.json"), "w"), ensure_ascii=False, indent=1)
    json.dump({"meta": meta, "municipios": linhas}, open(os.path.join(SITE, "radar_ms.json"), "w"), ensure_ascii=False, separators=(",", ":"))
    log("municípios:", len(linhas), "| anos:", passos)


try: main()
finally: open(os.path.join(OUT, "_coleta.txt"), "w").write("\n".join(LOG))
