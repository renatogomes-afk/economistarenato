"""Inspeção de fontes novas do radar (só roda em ramos jabiru-insp-*; não publica nada)."""
import csv, io, os, sys, traceback, zipfile, requests
OUT = os.path.join(os.path.dirname(__file__), "dados"); os.makedirs(OUT, exist_ok=True)
LOG = []
def log(*a):
    s = " ".join(str(x) for x in a); print(s, flush=True); LOG.append(s)
UA = {"User-Agent": "Mozilla/5.0 (radar-jabiru; dados publicos)"}
csv.field_size_limit(sys.maxsize)
try:
    r = requests.get("https://dadosabertos.ibama.gov.br/dados/SIFISC/termo_embargo/termo_embargo/termo_embargo_csv.zip", headers=UA, timeout=600)
    z = zipfile.ZipFile(io.BytesIO(r.content)); log("zip:", z.namelist())
    nome = z.namelist()[0]
    raw = z.read(nome)
    for enc in ("utf-8", "latin-1"):
        try: txt = raw.decode(enc); break
        except UnicodeDecodeError: pass
    log("encoding", enc, "primeira linha:", txt[:600])
    sep = ";" if txt[:2000].count(";") > txt[:2000].count(",") else ","
    rd = csv.DictReader(io.StringIO(txt), delimiter=sep)
    log("colunas:", rd.fieldnames)
    ms = [d for d in rd if (d.get("UF") or d.get("SIG_UF") or "").strip() == "MS"]
    log("linhas MS:", len(ms))
    for d in ms[:3]: log({k: (v[:120] if v else v) for k, v in d.items()})
    geo = [k for k in rd.fieldnames if "GEOM" in k.upper() or "WKT" in k.upper()]
    log("colunas de geometria:", geo, "| MS com geometria:", sum(1 for d in ms if any((d.get(k) or "").strip() for k in geo)))
    for k in rd.fieldnames:
        if "DAT" in k.upper(): log("datas", k, sorted({(d.get(k) or "")[:4] for d in ms})[-12:])
except Exception:
    log(traceback.format_exc())
finally:
    open(os.path.join(OUT, "_inspecao.txt"), "w").write("\n".join(LOG))
