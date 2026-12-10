# Bygger de två sidorna i docs/arkitektur/ från mallarna.
# Ordning: python3 data.py && python3 gen.py && python3 malbild.py && python3 gen_malbild.py && python3 bygg.py
import json, os, re
H = os.path.dirname(os.path.abspath(__file__))
A = os.path.dirname(H)
def j(f): return open(H + "/" + f).read().replace("<", "\\u003c")
d = json.load(open(H + "/data.json"))
p = open(H + "/mall.html").read().replace("__SVG__", open(H + "/diagram.svg").read()).replace("__DATA__", j("data.json"))
p = re.sub(r"__T_([a-z-]+)__", lambda m: d["dup"][m.group(1)]["t"], p)
open(A + "/sa-hanger-det-ihop.html", "w").write(p)
m = json.load(open(H + "/malbild.json"))
q = open(H + "/mall_malbild.html").read().replace("__SVG__", open(H + "/malbild.svg").read()).replace("__DATA__", j("malbild.json"))
for k, v in (("__KEEP__", m["cnt"]["keep"]), ("__MERGE__", m["cnt"]["merge"]), ("__PARK__", m["cnt"]["park"])):
    q = q.replace(k, str(v))
open(A + "/malbild.html", "w").write(q)
print("ok")
