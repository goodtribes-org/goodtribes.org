# Ritar målbilden som SVG (malbild.svg) från malbild.json.
# Rader som börjar med "+ " är nya efter granskningen av ChatGPT:s och Googles
# förslag (2026-12-11) och ritas i accentfärg.
import html, json, os
H = os.path.dirname(os.path.abspath(__file__))
E = html.escape
M = json.load(open(H + "/malbild.json"))
out = []

def box(x, y, w, h, title, lines=(), kind="ok", ts=13, k=None, sub=None):
    if k:
        n = len([i for i in M["box"][k]["i"] if i["s"] != "new"])
        out.append(f'<g class="hit" data-k="{k}" tabindex="0" role="button" aria-label="{E(M["box"][k]["t"])}: visa vad som hamnar här">')
    cls = {"ok": "b", "bad": "b bad", "soft": "b soft", "dark": "b dark", "frame": "fr", "new": "b new", "later": "b later"}[kind]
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
        nl = l.startswith("+ ") or l.startswith("  ")
        cls2 = "s nl" + (" bwn" if dk else "") if nl else "s" + (" bw" if dk else "")
        out.append(f'<text class="{cls2}" x="{x+10}" y="{yy+18+i*16}">{E(l)}</text>')
    if kind == "new":
        out.append(f'<text class="nw" x="{x+w-8}" y="{y+16}" text-anchor="end">NY</text>')
    elif k and w >= 100 and n:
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

# Menyn: fyra dörrar efter avsikt
head(16, 48, "Menyn: fyra dörrar")
box(16, 62, 212, 100, "Upptäck", ["vill hjälpa till: projekt,", "uppgifter, idéer, utmaningar", "+ behov och mikrouppgifter", "+ varför den passar dig"], k="t-upptack")
box(16, 172, 212, 66, "Förverkliga", ["vill skapa: en dröm, ett svar", "på en utmaning, en idé"], k="t-forv")
box(16, 248, 212, 66, "Organisationer", ["ställer utmaningar, följer", "svaren, /work går upp här"], k="t-org")
box(16, 324, 212, 82, "Mitt GoodTribes", ["en Att göra för allt", "notiser, profil", "+ veckobrev: uppgifter för dig"], k="t-mitt")

# Vägar in och tröskeln
box(268, 62, 140, 58, "Startsidan", ["drömrutan, Infos", "som exempel"], kind="soft", k="t-start")
box(268, 150, 140, 92, "Drömguiden", ["tröskeln: allt som", "startar något", "går hit"], kind="dark", k="t-dream")
out.append('<text class="s" x="268" y="258">landar på Hem</text>')
arrow([(338, 120), (338, 150)])
arrow([(228, 205), (268, 205)])
arrow([(228, 268), (384, 268), (384, 242)])
arrow([(408, 166), (424, 166), (424, 98), (452, 98)])
arrow([(228, 112), (250, 112), (250, 306), (452, 306)], "tar en mikrouppgift", 350, 298)
arrow([(228, 372), (436, 372)], "dina kort", 332, 364)
box(268, 392, 140, 62, "Länkar och event", ["inbjudan, QR,", "formulär, gästlänk"], kind="soft", ts=12, k="t-invite")
arrow([(408, 434), (436, 434)])

# Projektet
box(436, 30, 600, 520, "", kind="frame")
out.append('<text class="t" x="452" y="54" style="font-size:17px;font-weight:700">Ett projekt, fem rum</text>')
box(452, 66, 568, 66, "Hem", ["+ första vinsten: Din beskrivning är klar. Stämmer den? Vill du bolla med någon?",
                              "nästa steg, coachen, agenternas förslag, det som väntar, pulsen"], kind="dark", k="t-hem")
out.append('<text class="t" x="452" y="152" style="font-weight:700">Resan</text>')
out.append('<text class="s" x="510" y="152">sex fassidor, verktyg och planer i stegen, bevis vid grinden</text>')
ph = [("Dröm", ["canvas", "omvärld", "intervjuer"]), ("Uppstart", ["värdeerbj.", "impactmodell", "projektplan"]),
      ("Lansering", ["lanserings-", "plan, pilot"]), ("Etablera", ["etablerings-", "plan, granskn."]),
      ("Skala", ["skalnings-", "plan, instanser"]), ("Impact", ["uppföljning,", "rapporter"])]
for i, (t, l) in enumerate(ph):
    x = 452 + i * 96
    box(x, 162, 86, 80, t, l, ts=13, k=f"t-ph{i+1}")
    if i < 5:
        arrow([(x + 86, 202), (x + 96, 202)])
out.append('<text class="s" x="452" y="260">Ingen fas har en sida till vid sidan om. Gamla adresser skickar vidare.</text>')
box(452, 272, 182, 124, "Arbetet", ["korten: tavla och tidslinje", "möten blir beslut och kort", "+ öppen mikrouppgift", "  i varje nytt projekt", "+ hjälpsignal till mentorer"], ts=13, k="t-arbete")
box(644, 272, 182, 124, "Teamet", ["medlemmar och roller", "chatt och uppdateringar", "wiki och filer", "+ behov: vem vi söker,", "  i vilken form, hur länge"], ts=13, k="t-team")
box(836, 272, 184, 124, "Pengar och beslut", ["omröstningar, tokens", "insamling, ansökningar", "vinst, juridisk form", "AI-krediter"], ts=13, k="t-pengar")
arrow([(736, 242), (736, 272)])
box(452, 408, 568, 50, "Publika sidan", ["projektet, teamet, uppdateringar, stöd, FAQ, presentation", ], kind="soft", k="t-public")
out.append('<text class="s nl" x="452" y="480">+ Från dröm till förverkligat: ensam, med andra eller med AI. Mikrouppgiften är ett erbjudande.</text>')
out.append('<text class="s" x="452" y="498">Steg blir kort, klart kort ger Tribe Tokens, grinden samlar bevisen.</text>')
out.append('<text class="s" x="452" y="516">Hem är den enda sida en medlem behöver öppna varje vecka.</text>')
out.append('<text class="s" x="452" y="534">Allt AI skriver blir utkast, förslag eller kort. Människor beslutar.</text>')

# Runt projekten
head(1060, 48, "Runt projekten")
box(1060, 62, 180, 66, "Gemenskap", ["medlemmar, mentorer", "+ får hjälpsignalen"], ts=13, k="t-gemenskap")
box(1060, 138, 180, 66, "Förtroende", ["Granskningsrådet,", "verifierad impact"], ts=13, k="t-fortroende")
box(1060, 214, 180, 44, "Site-admin", kind="ok", ts=13, k="t-admin")
box(1060, 268, 180, 120, "Senare, när det behövs", ["veckoavstämning", "tre nivåer av belägg", "playbook från Infos", "bildbevis, träffar", "erbjudanden av resurser"], kind="later", ts=12, k="t-later")
box(1060, 398, 180, 152, "Parkerat", ["GT-ekonomin", "Drömväggen, /feed", "Idéverkstaden", "verktyg utanför projekt", "Academy, sprintarna", "göms, data kvar"], kind="bad", ts=13, k="t-park")
box(16, 488, 392, 62, "Kopplingar utåt", ["egen assistent (MCP), publikt API, admin-API, webhooks"], ts=13, k="t-ext")
arrow([(408, 519), (436, 519)])

# Motorer
box(16, 574, 1224, 124, "", kind="frame")
out.append('<text class="t" x="30" y="596" style="font-weight:700">Gemensamma motorer</text>')
eng = [("t-e-ai", "AI-motorn", ["som i dag"], "ok"), ("t-e-prop", "Förslag", ["som i dag"], "ok"), ("t-e-out", "Notiser", ["+ veckobrevet:", "  uppgifter för dig"], "ok"),
       ("t-e-search", "Sök", ["som i dag"], "ok"), ("t-e-mod", "Moderering", ["färre ytor"], "ok"), ("t-e-tok", "Tokens", ["Tribe Tokens"], "ok"),
       ("t-e-mat", "Mätning", ["besök per sida,", "dagar ut ur Dröm,", "till resultat"], "new"), ("t-e-pay", "Betalning", ["Stripe"], "new")]
for i, (k, t, l, kind) in enumerate(eng):
    box(30 + i * 151, 608, 141, 78, t, l, kind=kind, ts=13, k=k)
arrow([(736, 550), (736, 608)])

svg = f'''<svg viewBox="0 0 1256 712" role="img" aria-label="Målbild: menyn har fyra dörrar efter avsikt, Upptäck, Förverkliga, Organisationer och Mitt GoodTribes. Allt som startar något går genom Drömguiden, som landar på projektets Hem. Projektet har fem rum: Hem, Resan med sex fassidor, Arbetet, Teamet och Pengar och beslut. Målet är att drömmen blir förverkligad, ensam, med andra eller med AI. Varje nytt projekt kan öppna en mikrouppgift för den som vill hjälpa. Runt omkring finns Gemenskap, Förtroende och admin, det som väntar tills det behövs, och det som parkeras. Under allt ligger åtta motorer, två av dem nya." xmlns="http://www.w3.org/2000/svg">
<defs><marker id="ah" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="currentColor"/></marker></defs>
{chr(10).join(out)}
</svg>'''
open(H + "/malbild.svg", "w").write(svg)
print("ok")
