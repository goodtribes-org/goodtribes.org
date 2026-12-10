import html, os
H = os.path.dirname(os.path.abspath(__file__))
E=html.escape
out=[]
import json
D=json.load(open(H + "/data.json"))
def box(x,y,w,h,title,lines=(),kind="ok",sub=None,ts=13,k=None):
    if k:
        n=len(D["box"][k]["i"]); dups=sum(1 for i in D["box"][k]["i"] if i["dup"] and i["s"] in("dup","old"))
        out.append(f'<g class="hit" data-k="{k}" tabindex="0" role="button" aria-label="{E(D["box"][k]["t"])}: visa {n} delar">')
    cls={"ok":"b","bad":"b bad","soft":"b soft","dark":"b dark","frame":"fr","framebad":"fr bad"}[kind]
    out.append(f'<rect class="{cls}" x="{x}" y="{y}" width="{w}" height="{h}" rx="6"/>')
    ty=y+18 if lines or sub else y+h/2+4.5
    tcls="t bw" if kind=="dark" else ("t rd" if kind in("bad","framebad") else "t")
    out.append(f'<text class="{tcls}" x="{x+10}" y="{ty}" style="font-size:{ts}px;font-weight:600">{E(title)}</text>')
    if sub: out.append(f'<text class="s{" bw" if kind=="dark" else ""}" x="{x+10}" y="{ty+16}">{E(sub)}</text>')
    for i,l in enumerate(lines):
        out.append(f'<text class="s{" bw" if kind=="dark" else ""}" x="{x+10}" y="{ty+18+i*16+(16 if sub else 0)}">{E(l)}</text>')
    if k:
        lab=f"{n}" + (" ⧉" if dups else "")
        out.append(f'<text class="cnt{" bw" if kind=="dark" else ""}" x="{x+w-8}" y="{y+16}" text-anchor="end">{lab}</text>')
        out.append('</g>')
def arrow(pts,label=None,lx=None,ly=None,bad=False,anchor="middle"):
    d="M"+" L".join(f"{x},{y}" for x,y in pts)
    out.append(f'<path class="ar{" bad" if bad else ""}" d="{d}" marker-end="url(#{"ah2" if bad else "ah"})"/>')
    if label:
        out.append(f'<text class="lb{" rd" if bad else ""}" x="{lx}" y="{ly}" text-anchor="{anchor}">{E(label)}</text>')
def num(x,y,n):
    out.append(f'<circle class="nm" cx="{x}" cy="{y}" r="11"/><text class="nt" x="{x}" y="{y+4.5}" text-anchor="middle">{n}</text>')
def head(x,y,t,c=""):
    out.append(f'<text class="h{c}" x="{x}" y="{y}">{E(t)}</text>')

# Vägar in
head(16,48,"Vägar in")
ins=[("Startsidan, drömrutan","ok"),("Idéflödet","ok"),("Utmaningar (organisationer)","ok"),("Utlysningar (finansiärer)","ok"),
     ("Idéverkstaden","bad"),("Drömväggen","bad"),("Flödet /feed","bad"),("Hitta projekt, småuppgifter","soft"),("Event med QR-kod","soft")]
IK=['in-start', 'in-ideas', 'in-challenges', 'in-utlys', 'in-ideaverkstad', 'in-dreamwall', 'in-feed', 'in-find', 'in-event']
for i,(t,k) in enumerate(ins):
    y=62+i*48; box(16,y,212,38,t,kind=k,k=IK[i])
    if i<7: arrow([(228,y+19),(258,y+19),(258,y+19)] if False else [(228,y+19),(262,262)])
num(16,62+4*48+2,1)
box(268,232,136,62,"Drömguiden",sub="5 frågor, med eller",lines=["utan AI-utkast"],kind="dark",k="dream")
out.append('<text class="s" x="268" y="224">startar ett projekt</text>')
arrow([(404,263),(436,263)])
arrow([(228,62+7*48+19),(436,62+7*48+19)],"går med",332,62+7*48+12)
arrow([(228,62+8*48+19),(330,62+8*48+19),(330,62+7*48+32)])
box(268,318,136,70,"Utanför projekt",lines=["canvas, värdeerbj.,","whiteboard"],kind="bad",k="outside")
num(404,318,5)

# Projektet
box(436,30,600,600,"",kind="frame")
out.append('<text class="t" x="452" y="54" style="font-size:17px;font-weight:700">Ett projekt</text>')
out.append('<text class="s" x="562" y="54">utkast tills det publiceras, sedan sex faser med en grind mellan varje</text>')
ph=["Dröm","Uppstart","Lansering","Etablera","Skala","Impact"]
for i,p in enumerate(ph):
    x=452+i*96; box(x,70,86,36,p,kind="dark",k=f"ph-{i+1}")
    if i<5: arrow([(x+86,88),(x+96,88)])
out.append('<text class="s" x="452" y="124">Fassidorna: stegen, AI-utkast, grindbeslut och fasbonus</text>')
box(452,134,278,44,"Verktyg i fasen",lines=["canvas, intervjuer, omvärld, värdeerbj., impactmodell"],ts=12,k="tools")
box(740,134,280,44,"Förslag och kommentarer",lines=["på varje fält, ledare godkänner"],ts=12,k="proposals")
out.append('<text class="s rd" x="452" y="198">Äldre sidor som visar samma sak som fassidorna</text>')
old=[("Guide","sprintar"),("Projekt-","plan"),("Lanserings-","plan, pilot"),("Etablerings-","plan, granskn."),("Skalnings-","plan, instanser"),("Impact-","uppföljning")]
for i,(a,b) in enumerate(old):
    x=452+i*96; box(x,206,86,46,a,lines=[b],kind="bad",ts=12,k=f"old-{i+1}")
num(1036,229,2)
arrow([(736,252),(736,288)],"stegen blir kort",744,276,anchor="start")
box(452,290,568,212,"",kind="frame")
box(460,298,552,22,"Arbetsytan · navet: vägen, agenternas förslag, nästa steg",kind="soft",ts=12,k="arbetsyta")
hubs=[("Att göra",["Tavla (kort)","Tidslinje","Möten","Kalender","Roadmap"]),
      ("Dokument",["Wiki","Filer","Uppdateringar","Formulär"]),
      ("Pengar, beslut",["Omröstningar","Insamling","Ansökningar","Tribe Tokens","Vinstfördeln."]),
      ("Chatt, inkorg",["Kanaler","Meddelanden","Inkorg (ledare)"]),
      ("Inställningar",["Medlemmar","Partnerskap","Juridisk form","AI-krediter"])]
for i,(t,l) in enumerate(hubs):
    box(464+i*110,328,102,162,t,lines=l,ts=12,k=["hub-work","hub-docs","hub-money","hub-chat","hub-settings"][i])
num(464,328,3)
box(452,516,568,52,"Publika sidan",lines=["projektet, teamet, uppdateringar, stöd, FAQ, kommentarer, formulär"],kind="soft",k="public")
out.append('<text class="s" x="452" y="590">Allt AI skriver blir utkast, förslag eller kort i Granska. Människor beslutar.</text>')
out.append('<text class="s" x="452" y="608">Klart kort ger Tribe Tokens = röst i projektet och vinstandel.</text>')

# Plattformen höger
head(1060,48,"Runt projekten")
box(1060,62,180,104,"Personligt",lines=["Mitt GoodTribes, Att göra","Notiser, Meddelanden","Profil, personliga raden","Coachen i hörnet"],ts=12,k="personal")
box(1060,176,180,104,"Gemenskap",lines=["Projekt, Medlemmar","Mentorer, Kompetenser","Organisationer /org","och /work (två ytor)"],ts=12,k="community")
num(1240,176,6)
box(1060,290,180,62,"Granskningsrådet",lines=["anmälan, ärenden, etik"],ts=12,k="council")
box(1060,362,180,62,"Site-admin",lines=["25 sidor"],ts=12,k="admin")
box(1060,434,180,130,"GT-ekonomin",lines=["Butik","Impact-fonden","Hall of Impact","Rådets val (GT-vikt)","GoodTribes Token"],kind="bad",ts=12,k="gt")
num(1240,434,4)
arrow([(1036,140),(1060,140)])

# Externa
box(16,520,388,78,"Kopplingar utåt",lines=["egen assistent (MCP), publikt API, admin-API, webhooks:","läser och föreslår, som en medlem"],ts=12,k="external")
arrow([(404,551),(436,551)])

# Motorer
box(16,650,1224,128,"",kind="frame")
out.append('<text class="t" x="30" y="672" style="font-weight:700">Gemensamma motorer som alla sidor använder</text>')
eng=[("AI-motorn",["grind, krediter, tak","agenter, coach, jobb"],"ok"),("Förslagsmotorn",["ändringar och kommentarer","per fält, ledare godkänner"],"ok"),
     ("Notiser, outbox",["notiser, webhooks, jobb","enda cron som är på"],"ok"),("Sök",["Meilisearch, kö i Redis"],"ok"),
     ("Moderering",["flaggor, dolt innehåll"],"ok"),("Tokens",["Tribe Tokens: tjänas","GT: tjänas inte sedan #527"],"ok")]
for i,(t,l,k) in enumerate(eng):
    box(30+i*202,684,190,80,t,lines=l,kind=k,ts=13,k=["e-ai","e-prop","e-out","e-search","e-mod","e-tok"][i])
arrow([(736,630),(736,684)],"AI fyller, kort ger tokens, allt loggas",746,644,anchor="start")
arrow([(1150,684),(1150,564)],"bruten länk",1144,630,bad=True,anchor="end")
out.append('<line class="ar bad" x1="1140" y1="600" x2="1160" y2="620"/><line class="ar bad" x1="1160" y1="600" x2="1140" y2="620"/>')
out.append('<text class="s" x="16" y="800">Under allt: Postgres, Redis, Meilisearch, MinIO och Claude API, i Mattias kluster. Push till main rullar ut via ArgoCD.</text>')
svg=f'''<svg viewBox="0 0 1256 812" role="img" aria-label="Åtta vägar leder in i ett projekt, de flesta via Drömguiden. Projektet har sex fassidor, äldre sidor för samma sak, och en arbetsyta. Runt omkring finns personliga sidor, gemenskap, granskningsrådet, admin och GT-ekonomin, som saknar inkomst. Under allt ligger sex gemensamma motorer." xmlns="http://www.w3.org/2000/svg">
<defs><marker id="ah" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="currentColor"/></marker>
<marker id="ah2" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="#e8251a"/></marker></defs>
{chr(10).join(out)}
</svg>'''
open(H + "/diagram.svg","w").write(svg)
