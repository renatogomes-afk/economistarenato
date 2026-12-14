"""Inspeção de fontes novas do radar (só roda em ramos jabiru-insp-*; não publica nada)."""
import io, json, os, zipfile, requests
OUT = os.path.join(os.path.dirname(__file__), "dados"); os.makedirs(OUT, exist_ok=True)
LOG = []
def log(*a):
    s = " ".join(str(x) for x in a); print(s, flush=True); LOG.append(s)
UA = {"User-Agent": "Mozilla/5.0 (radar-jabiru; dados publicos)"}
try:
    for pid in ("fiscalizacao-termo-de-embargo", "fiscalizacao-auto-de-infracao"):
        j = requests.get(f"https://dadosabertos.ibama.gov.br/api/3/action/package_show?id={pid}", headers=UA, timeout=120).json()
        for r in j["result"]["resources"]:
            log(pid, "|", r.get("name"), "|", r.get("format"), "|", r.get("url"), "|", r.get("size"), "|", r.get("last_modified"))
    j = requests.get("https://dadosabertos.ibama.gov.br/api/3/action/package_show?id=fiscalizacao-termo-de-embargo", headers=UA, timeout=120).json()
    for r in j["result"]["resources"]:
        u = r.get("url") or ""
        try:
            resp = requests.get(u, headers=UA, timeout=600, stream=True)
            head = resp.raw.read(3_000_000, decode_content=True); resp.close()
            log("\n===", u, resp.status_code, resp.headers.get("content-type"), resp.headers.get("content-length"))
            if head[:2] == b"PK":
                try: log("zip:", zipfile.ZipFile(io.BytesIO(head)).namelist()[:20])
                except Exception as e: log("zip parcial", repr(e)[:200])
            else:
                log(head[:1500].decode("utf-8", "replace"))
        except Exception as e:
            log("ERRO", u, repr(e)[:300])
    for u in ["https://pamgia.ibama.gov.br/server/rest/services?f=pjson",
              "https://pamgia.ibama.gov.br/geoservicos/rest/services?f=pjson"]:
        try:
            r = requests.get(u, headers=UA, timeout=120); log("\n===", u, r.status_code); log(r.text[:2000])
        except Exception as e: log("ERRO", u, repr(e)[:300])
finally:
    open(os.path.join(OUT, "_inspecao.txt"), "w").write("\n".join(LOG))
