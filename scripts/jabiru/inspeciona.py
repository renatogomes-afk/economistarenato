"""Inspeção de fontes novas do radar (só roda em ramos jabiru-insp-*; não publica nada)."""
import io, os, traceback, zipfile, requests
OUT = os.path.join(os.path.dirname(__file__), "dados"); os.makedirs(OUT, exist_ok=True)
LOG = []
def log(*a):
    s = " ".join(str(x) for x in a); print(s, flush=True); LOG.append(s)
UA = {"User-Agent": "Mozilla/5.0 (radar-jabiru; dados publicos)"}

def olha(u, n=1500):
    try:
        r = requests.get(u, headers=UA, timeout=300, stream=True)
        head = r.raw.read(3_000_000, decode_content=True); r.close()
        log("\n===", u, "|", r.status_code, "|", r.headers.get("content-type"), "|", r.headers.get("content-length"))
        if head[:2] == b"PK":
            try: log("zip:", zipfile.ZipFile(io.BytesIO(head)).namelist()[:20])
            except Exception as e: log("zip (parcial):", repr(e)[:200])
        else: log(head[:n].decode("utf-8", "replace"))
        return head
    except Exception as e:
        log("\n=== ERRO", u, repr(e)[:400])

try:
    import json
    for pid in ("fiscalizacao-termo-de-embargo",):
        h = olha(f"https://dadosabertos.ibama.gov.br/api/3/action/package_show?id={pid}", 300)
        try:
            for r in json.loads(h)["result"]["resources"]:
                log("RECURSO |", r.get("name"), "|", r.get("format"), "|", r.get("url"), "|", r.get("last_modified"))
                if r.get("url"): olha(r["url"], 800)
        except Exception: log(traceback.format_exc()[-600:])
    for u in ["https://dadosabertos.ibama.gov.br/dados/SIFISC/termo_embargo/termo_embargo/termo_embargo_csv.zip",
              "https://dadosabertos.ibama.gov.br/dados/SIFISC/termo_embargo/termo_embargo/termo_embargo_shp.zip",
              "https://pamgia.ibama.gov.br/server/rest/services?f=pjson",
              "https://pamgia.ibama.gov.br/geoservicos/services/ows?service=WFS&request=GetCapabilities",
              "https://siscom.ibama.gov.br/geoserver/publica/ows?service=WFS&request=GetCapabilities"]:
        olha(u, 1500)
except Exception:
    log(traceback.format_exc())
finally:
    open(os.path.join(OUT, "_inspecao.txt"), "w").write("\n".join(LOG))
