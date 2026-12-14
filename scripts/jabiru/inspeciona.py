"""Inspeção de fontes novas do radar (só roda em ramos jabiru-insp-*; não publica nada).
Alvo: autorizações de supressão de vegetação (ASV) em MS — SINAFLOR/Ibama (pamgia) e Diário Oficial do MS."""
import json, os, re, traceback, requests
OUT = os.path.join(os.path.dirname(__file__), "dados"); os.makedirs(OUT, exist_ok=True)
LOG = []
def log(*a):
    s = " ".join(str(x) for x in a); print(s, flush=True); LOG.append(s)
UA = {"User-Agent": "Mozilla/5.0 (radar-jabiru; dados publicos)"}
def get(u, **kw):
    r = requests.get(u, headers=UA, timeout=180, **kw); return r
try:
    base = "https://pamgia.ibama.gov.br/server/rest/services"
    for pasta in ("SINAFLORGEO", "app_dadosabertos", "01_Publicacoes", "01_Publicacoes_Bases", "23_DIPRO_FISCALIZACAO"):
        try:
            j = get(f"{base}/{pasta}?f=pjson").json()
            log(f"\n## {pasta}:", [s["name"] + ":" + s["type"] for s in j.get("services", [])])
            for s in j.get("services", []):
                if s["type"] not in ("FeatureServer", "MapServer"): continue
                if not re.search(r"(?i)asv|supress|sinaflor|autoriz|dof|uso_alt|uas", s["name"]): continue
                u = f"https://pamgia.ibama.gov.br/server/rest/services/{s['name']}/{s['type']}"
                jj = get(u + "?f=pjson").json()
                log("  ", u, "camadas:", [(l["id"], l["name"]) for l in jj.get("layers", [])])
                for l in jj.get("layers", [])[:6]:
                    lu = f"{u}/{l['id']}"
                    meta = get(lu + "?f=pjson").json()
                    log("    campos", l["name"], [f["name"] for f in meta.get("fields", [])][:40])
                    for w in ("UF='MS'", "uf='MS'", "SG_UF='MS'", "1=1"):
                        q = get(lu + "/query", params={"where": w, "returnCountOnly": "true", "f": "json"}).json()
                        if "count" in q: log("    contagem", w, q["count"]); break
                    q = get(lu + "/query", params={"where": "1=1", "outFields": "*", "returnGeometry": "false", "resultRecordCount": 2, "f": "json"}).json()
                    for f in q.get("features", [])[:2]: log("    ex:", json.dumps(f.get("attributes"), ensure_ascii=False)[:800])
        except Exception:
            log("ERRO pasta", pasta, traceback.format_exc()[-400:])
    for u in ["https://www.spdo.ms.gov.br/diariodoe", "https://www.spdo.ms.gov.br/diariodoe/Index/Download/DO12132_17_04_2026",
              "https://dadosabertos.ibama.gov.br/dados/SINAFLOR/", "https://dadosabertos.ibama.gov.br/dados/"]:
        try:
            r = get(u); log("\n===", u, r.status_code, r.headers.get("content-type")); log(r.text[:1500] if "text" in (r.headers.get("content-type") or "") else r.content[:100])
        except Exception: log("ERRO", u, traceback.format_exc()[-300:])
except Exception:
    log(traceback.format_exc())
finally:
    open(os.path.join(OUT, "_inspecao.txt"), "w").write("\n".join(LOG))
