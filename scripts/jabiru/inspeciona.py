"""Inspeção de fontes novas do radar (só roda em ramos jabiru-insp-*; não publica nada).
Atual: exportações de MS por produto do escopo da EUDR, UE × resto (ComexStat, base bruta)."""
import csv, io, os, sys, traceback, requests
from collections import defaultdict
OUT = os.path.join(os.path.dirname(__file__), "dados"); os.makedirs(OUT, exist_ok=True)
UA = {"User-Agent": "Mozilla/5.0 (radar-jabiru; dados publicos)"}
BASE = "https://balanca.economia.gov.br/balanca/bd/"
def log(*a): print(" ".join(str(x) for x in a), flush=True)
# Anexo I do Regulamento (UE) 2023/1115, por SH4 (aproximação: alguns itens são subposições)
GRUPOS = {"gado": {"0102", "0201", "0202", "0206", "1602", "4101", "4104", "4107"},
          "soja": {"1201", "1208", "1507", "2304"},
          "madeira_celulose": {f"44{i:02d}" for i in range(1, 22)} | {f"47{i:02d}" for i in range(1, 8)} | {f"48{i:02d}" for i in range(1, 24)} | {"9401", "9403", "9406"},
          "cafe": {"0901"}, "cacau": {"1801", "1802", "1803", "1804", "1805", "1806"},
          "palma": {"1511", "1513", "3823"}, "borracha": {"4001", "4005", "4011", "4012", "4013"}}
def grupo(ncm):
    for g, s in GRUPOS.items():
        if ncm[:4] in s: return g
    return None
try:
    tab = lambda n: list(csv.DictReader(io.StringIO(requests.get(BASE + "tabelas/" + n, headers=UA, timeout=300).content.decode("latin-1")), delimiter=";"))
    pb = tab("PAIS_BLOCO.csv"); log("PAIS_BLOCO colunas:", list(pb[0].keys()))
    ue = {r["CO_PAIS"] for r in pb if "Europeia" in (r.get("NO_BLOCO") or "")}
    log("países UE:", len(ue))
    china = "160"
    for ano in (2024, 2025, 2026):
        tot = defaultdict(float); meses = set()
        with requests.get(BASE + f"comexstat-bd/ncm/EXP_{ano}.csv", headers=UA, timeout=1200, stream=True) as r:
            r.raise_for_status()
            linhas = (l.decode("latin-1") for l in r.iter_lines())
            rd = csv.reader(linhas, delimiter=";"); cab = [c.strip('"') for c in next(rd)]
            i = {c: cab.index(c) for c in ("CO_MES", "CO_NCM", "CO_PAIS", "SG_UF_NCM", "VL_FOB")}
            for x in rd:
                if x[i["SG_UF_NCM"]].strip('"') != "MS": continue
                ncm = x[i["CO_NCM"]].strip('"').zfill(8); p = x[i["CO_PAIS"]].strip('"'); v = float(x[i["VL_FOB"]])
                meses.add(x[i["CO_MES"]]); g = grupo(ncm) or "outros"
                dest = "UE" if p in ue else ("China" if p == china else "resto")
                tot[(g, dest)] += v; tot[("TOTAL", dest)] += v
                if g == "madeira_celulose": tot[("  celulose_47", dest)] += v if ncm[:2] == "47" else 0
                if g == "gado": tot[("  carne_0201_0202", dest)] += v if ncm[:4] in ("0201", "0202") else 0; tot[("  couro_41", dest)] += v if ncm[:2] == "41" else 0
                if g == "soja": tot[("  grao_1201", dest)] += v if ncm[:4] == "1201" else 0; tot[("  farelo_2304", dest)] += v if ncm[:4] == "2304" else 0
        log(f"\n=== MS exportações {ano} (meses: {len(meses)}) US$ milhões FOB ===")
        gs = sorted({k[0] for k in tot}, key=lambda g: -sum(tot[(g, d)] for d in ("UE", "China", "resto")))
        with open(os.path.join(OUT, f"_comex_ms_{ano}.csv"), "w", newline="") as f:
            w = csv.writer(f); w.writerow(["grupo", "UE", "China", "resto"])
            for g in gs:
                u, c, o = (tot[(g, d)] / 1e6 for d in ("UE", "China", "resto"))
                w.writerow([g, round(u, 1), round(c, 1), round(o, 1)])
                log(f"{g:22s} UE {u:9.1f} | China {c:9.1f} | resto {o:9.1f} | UE% {100*u/max(u+c+o,1e-9):5.1f}")
except Exception:
    log("ERRO"); log(traceback.format_exc())
