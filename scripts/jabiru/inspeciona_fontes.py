"""Radar EUDR do MS: inspeção das fontes públicas (roda no GitHub Actions).

Baixa cada fonte candidata, registra se respondeu e como os dados vêm organizados,
e grava o relatório em scripts/jabiru/dados/_inspecao.txt. Não publica nada no site.
"""
import io, json, os, re, traceback
import requests

OUT = os.path.join(os.path.dirname(__file__), "dados")
RAW = "/tmp/jabiru_raw"
os.makedirs(OUT, exist_ok=True); os.makedirs(RAW, exist_ok=True)
LOG = []
UA = {"User-Agent": "Mozilla/5.0 (radar-jabiru; dados publicos)"}


def log(*a):
    s = " ".join(str(x) for x in a); print(s); LOG.append(s)


def baixa(nome, url, **kw):
    log(f"\n=== {nome}\n{url}")
    try:
        r = requests.get(url, headers=UA, timeout=300, **kw)
        log("status", r.status_code, "bytes", len(r.content), "tipo", r.headers.get("content-type"))
        open(os.path.join(RAW, nome), "wb").write(r.content)
        return r if r.ok else None
    except Exception as e:
        log("ERRO", repr(e)); return None


def xlsx_resumo(conteudo):
    import openpyxl
    wb = openpyxl.load_workbook(io.BytesIO(conteudo), read_only=True)
    for ws in wb.worksheets:
        log(f"-- aba {ws.title} dims={ws.max_row}x{ws.max_column}")
        ms = 0
        for i, row in enumerate(ws.iter_rows(values_only=True)):
            if i < 3: log("   ", row[:60])
            if any(isinstance(c, str) and c.strip() in ("MS", "Mato Grosso do Sul", "MATO GROSSO DO SUL") for c in row):
                if ms < 3: log("   MS>", row[:60])
                ms += 1
        log("   linhas MS:", ms)


def tenta(f):
    try: f()
    except Exception: log("ERRO\n" + traceback.format_exc())


def mb_cob():  # MapBiomas coleção 11: cobertura por município (Google Drive)
    r = baixa("mb_cobertura.xlsx", "https://drive.usercontent.google.com/download?id=1otOqymHuixvkRGVl65zTTNyfaHo46Gqk&export=download&confirm=t")
    if r and r.content[:2] == b"PK": xlsx_resumo(r.content)
    elif r: log(r.text[:500])


def mb_desm():  # MapBiomas coleção 11: desmatamento anual por município
    for base in ("sites/3", "sites/4"):
        r = baixa("mb_desmatamento.xlsx", f"https://brasil.mapbiomas.org/wp-content/uploads/{base}/2026/10/MAPBIOMAS-BRAZIL-DEFORESTATION-ANNUAL-MUNICIPALITY-COLLECTION_11.xlsx")
        if r and r.content[:2] == b"PK":
            xlsx_resumo(r.content); return


def ibge():
    for nome, url in [
        ("sidra_ppm_bovinos", "https://apisidra.ibge.gov.br/values/t/3939/n6/in%20n3%2050/v/all/p/last%201/c79/2670"),
        ("sidra_pam_soja", "https://apisidra.ibge.gov.br/values/t/5457/n6/in%20n3%2050/v/8331,216/p/last%201/c782/40124"),
        ("ibge_municipios", "https://servicodados.ibge.gov.br/api/v1/localidades/estados/50/municipios"),
        ("ibge_malha", "https://servicodados.ibge.gov.br/api/v3/malhas/estados/50?intrarregiao=municipio&formato=application/vnd.geo+json&qualidade=intermediaria"),
    ]:
        r = baixa(nome, url)
        if r:
            try:
                j = r.json()
                log("itens", len(j) if isinstance(j, list) else list(j)[:10])
                log(json.dumps(j[:3] if isinstance(j, list) else {k: str(v)[:200] for k, v in j.items()}, ensure_ascii=False)[:1500])
            except Exception: log(r.text[:500])


def prodes():  # PRODES/INPE via WFS do TerraBrasilis
    for ws in ("prodes-cerrado-nb", "prodes-pantanal-nb", "prodes-mata-atlantica-nb"):
        base = f"https://terrabrasilis.dpi.inpe.br/geoserver/{ws}/ows"
        r = baixa(f"{ws}_cap.xml", base + "?service=WFS&version=2.0.0&request=GetCapabilities")
        if r: log("camadas:", re.findall(r"<Name>([^<]+)</Name>", r.text)[:30])
        r = baixa(f"{ws}.json", base + f"?service=WFS&version=2.0.0&request=GetFeature&typeName={ws}:yearly_deforestation&outputFormat=application/json&count=3")
        if r:
            try:
                j = r.json(); log("total", j.get("totalFeatures"), j.get("numberMatched"))
                for f in j.get("features", [])[:3]: log("  ", f.get("properties"))
            except Exception: log(r.text[:600])


def car():  # CAR/SICAR via GeoServer
    for url in ["https://geoserver.car.gov.br/geoserver/sicar/ows?service=WFS&version=2.0.0&request=GetCapabilities",
                "https://geoserver.car.gov.br/geoserver/sicar/ows?service=WFS&version=2.0.0&request=GetFeature&typeName=sicar:sicar_imoveis_ms&outputFormat=application/json&count=3"]:
        r = baixa("car.txt", url)
        if r:
            log(re.findall(r"<Name>([^<]+)</Name>", r.text)[:60] if "Capabilities" in r.text[:2000] else r.text[:1500])


for f in (mb_cob, mb_desm, ibge, prodes, car): tenta(f)
open(os.path.join(OUT, "_inspecao.txt"), "w").write("\n".join(LOG))
