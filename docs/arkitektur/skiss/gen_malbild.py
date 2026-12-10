# Ritar målbilden som SVG (malbild.svg) från malbild.json.
import html, json, os
H = os.path.dirname(os.path.abspath(__file__))
E = html.escape
M = json.load(open(H + "/malbild.json"))
out = []

def box(x, y, w, h, title, lines=(), kind="ok", ts=13, k=None, sub=None):
    if k:
        n = len([i for i in M["box"][k]["i"] if i["s"] != "new"])
        out.append(f'<g class="hit" data-k="{k}" tabindex="0" role="button" aria-label="{E(M["box"][k]["t"])}: visa vad som hamnar här">')
    cls = {"ok": "b", "bad": "b bad", "soft": "b soft", "dark": "b dark", "frame": "fr", "new": "b new"}[kind]
    out.append(f'<rect class="{cls}" x="{x}" y="{y}" width="{w}" height="{h}" rx="6"/>')
    ty = y + 18 if (lines or sub) else y + h / 2 + 4.5
    dk = kind == "dark"
    tc = "t bw" if dk else ("t rd" if kind == "bad" else "t")
    out.append(f'<text class="{tc}" x="{x+10}" y="{ty}" style="font-size:{ts}px;font-weight:600">{E(title)}</text>')
    yy = ty
    if sub:
        yy += 16
        out.append(f'<text class="s{" bw" if dk else ""}" x="{x+10}" y="{yy}">{E(sub)}</text>')
    for i, l in enumerate(lines):
        out.append(f'<text class="s{" bw" if dk else ""}" x="{x+10}" y="{yy+18+i*16}">{E(l)}</text>')
    if kind == "new":
        out.append(f'<text class="nw" x="{x+w-8}" y="{y+16}" text-anchor="end">NY</text>')
    elif k and w >= 100:
        out.append(f'<text class="cnt{" bw" if dk else ""}" x="{x+w-8}" y="{y+16}" text-anchor="end">{n}</text>')
    if k:
        out.append("</g>")

def arrow(pts, label=None, lx=None, ly=None, anchor="middle"):
    d = "M" + " L".join(f"{x},{y}" for x, y in pts)
    out.append(f'<path class="ar" d="{d}" marker-end="url(#ah)"/>')
    if label:
        out.append(f'<text class="lb" x="{lx}" y="{ly}" text-anchor="{anchor}">{E(label)}</text>')

def head(x, y, t):
    out.append(f'<text class="h" x="{x}" y="{y}">{E(t)}</text>')

# Fyra dörrar
head(16, 48, "Fyra dörrar")
box(16, 62, 212, 56, "Startsidan", ["drömrutan"], k="t-start")
box(16, 128, 212, 112, "Upptäck", ["projekt, uppgifter, idéer,", "utmaningar, utlysningar,", "avslutade projekt", "en sida, flikar och sök"], k="t-upptack")
box(16, 250, 212, 72, "Organisationer, finansiärer", ["ställer utmaningar,", "följer svaren"], k="t-org")
box(16, 332, 212, 72, "Inbjudningar och länkar", ["inbjudan, event, formulär,", "gästlänk"], k="t-invite")
box(268, 150, 140, 92, "Drömguiden", ["tröskeln: allt som", "startar något", "går hit"], kind="dark", k="t-dream")
arrow([(228, 90), (268, 180)])
arrow([(228, 170), (268, 196)])
arrow([(228, 286), (268, 214)])
out.append('<text class="s" x="268" y="140">startar</text>')
arrow([(408, 196), (436, 196)])
arrow([(228, 215), (360, 215), (360, 290), (436, 290)], "hjälper till", 300, 284)
arrow([(228, 368), (436, 368)], "går med", 332, 360)

# Projektet
box(436, 30, 600, 520, "", kind="frame")
out.append('<text class="t" x="452" y="54" style="font-size:17px;font-weight:700">Ett projekt, fem rum</text>')
box(452, 66, 568, 52, "Hem", ["nästa steg, coachen, agenternas förslag, det som väntar, pulsen"], kind="dark", k="t-hem")
out.append('<text class="t" x="452" y="140" style="font-weight:700">Resan</text>')
out.append('<text class="s" x="510" y="140">sex fassidor, verktyg och planer i stegen, bevis vid grinden</text>')
ph = [("Dröm", ["canvas", "omvärld", "intervjuer"]), ("Uppstart", ["värdeerbj.", "impactmodell", "projektplan"]),
      ("Lansering", ["lanserings-", "plan, pilot"]), ("Etablera", ["etablerings-", "plan, granskn."]),
      ("Skala", ["skalnings-", "plan, instanser"]), ("Impact", ["uppföljning,", "rapporter"])]
for i, (t, l) in enumerate(ph):
    x = 452 + i * 96
    box(x, 150, 86, 86, t, l, ts=13, k=f"t-ph{i+1}")
    if i < 5:
        arrow([(x + 86, 193), (x + 96, 193)])
out.append('<text class="s" x="452" y="254">Ingen fas har en sida till vid sidan om. Gamla adresser skickar vidare.</text>')
box(452, 266, 182, 132, "Arbetet", ["korten: tavla och tidslinje", "möten blir beslut och kort", "kalender", "en modell för uppgifter"], ts=13, k="t-arbete")
box(644, 266, 182, 132, "Teamet", ["medlemmar och roller", "chatt och uppdateringar", "wiki och filer", "inställningar"], ts=13, k="t-team")
box(836, 266, 184, 132, "Pengar och beslut", ["omröstningar, tokens", "insamling, ansökningar", "vinst, juridisk form", "AI-krediter"], ts=13, k="t-pengar")
arrow([(736, 236), (736, 266)])
box(452, 412, 568, 50, "Publika sidan", ["projektet, teamet, uppdateringar, stöd, FAQ, kommentarer, presentation"], kind="soft", k="t-public")
out.append('<text class="s" x="452" y="486">Steg blir kort, klart kort ger Tribe Tokens, grinden samlar bevisen.</text>')
out.append('<text class="s" x="452" y="504">Hem är den enda sida en medlem behöver öppna varje vecka.</text>')
out.append('<text class="s" x="452" y="522">Allt AI skriver blir utkast, förslag eller kort. Människor beslutar.</text>')

# Runt projekten
head(1060, 48, "Runt projekten")
box(1060, 62, 180, 92, "Mitt GoodTribes", ["en Att göra för allt", "notiser, profil", "inställningar"], ts=13, k="t-mitt")
box(1060, 164, 180, 72, "Gemenskap", ["medlemmar, mentorer,", "kompetenser"], ts=13, k="t-gemenskap")
box(1060, 246, 180, 72, "Förtroende", ["Granskningsrådet,", "verifierad impact"], ts=13, k="t-fortroende")
box(1060, 328, 180, 50, "Site-admin", kind="ok", ts=13, k="t-admin")
box(1060, 388, 180, 162, "Parkerat", ["GT-ekonomin", "Drömväggen, /feed", "Idéverkstaden", "verktyg utanför projekt", "Academy, sprintarna", "göms, data kvar"], kind="bad", ts=13, k="t-park")
box(16, 438, 392, 62, "Kopplingar utåt", ["egen assistent (MCP), publikt API, admin-API"], ts=13, k="t-ext")
arrow([(408, 469), (436, 469)])

# Motorer
box(16, 574, 1224, 120, "", kind="frame")
out.append('<text class="t" x="30" y="596" style="font-weight:700">Gemensamma motorer</text>')
eng = [("t-e-ai", "AI-motorn", ["som i dag"], "ok"), ("t-e-prop", "Förslag", ["som i dag"], "ok"), ("t-e-out", "Notiser", ["fler jobb på"], "ok"),
       ("t-e-search", "Sök", ["som i dag"], "ok"), ("t-e-mod", "Moderering", ["färre ytor"], "ok"), ("t-e-tok", "Tokens", ["Tribe Tokens"], "ok"),
       ("t-e-mat", "Mätning", ["besök per sida"], "new"), ("t-e-pay", "Betalning", ["Stripe"], "new")]
for i, (k, t, l, kind) in enumerate(eng):
    box(30 + i * 151, 608, 141, 72, t, l, kind=kind, ts=13, k=k)
arrow([(736, 550), (736, 608)])

svg = f'''<svg viewBox="0 0 1256 708" role="img" aria-label="Målbild: fyra dörrar leder till Drömguiden eller in i ett projekt. Projektet har fem rum: Hem, Resan med sex fassidor, Arbetet, Teamet och Pengar och beslut. Runt omkring finns Mitt GoodTribes, Gemenskap, Förtroende och admin. Det som inte används parkeras. Under allt ligger åtta motorer, två av dem nya." xmlns="http://www.w3.org/2000/svg">
<defs><marker id="ah" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="currentColor"/></marker></defs>
{chr(10).join(out)}
</svg>'''
open(H + "/malbild.svg", "w").write(svg)
print("ok")
