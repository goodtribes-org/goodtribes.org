# Målbilden: var varje del av dagens sajt hamnar. Läser data.json (dagens
# skiss) och skriver malbild.json. Kör data.py först om koden ändrats.
import json, os
H = os.path.dirname(os.path.abspath(__file__))
D = json.load(open(H + "/data.json"))
P = "/projects/[slug]"

T = {
 "t-start": ("Startsidan", "Ingen meny utan där de flesta kommer in. Drömrutan leder till Drömguiden, och Infos visas som exemplet på ett projekt som gjort skillnad. Om, villkor och hur det fungerar ligger här."),
 "t-upptack": ("Upptäck", "Dörren för den som vill hjälpa till eller hitta något. En sida med flikar: projekt, uppgifter, idéer, utmaningar, utlysningar och avslutade projekt. Projektens behov och öppna mikrouppgifter syns här, med en förklaring till varför de passar dig."),
 "t-forv": ("Förverkliga", "Dörren för den som vill skapa något: starta en dröm, svara på en organisations utmaning eller driva en idé vidare. Alla vägar går genom Drömguiden."),
 "t-later": ("Senare, när det behövs", "Bra idéer från granskningen som får vänta tills mätningen visar projekt som kommit förbi Drömfasen. Före det har de inget att verka på."),
 "t-org": ("Organisationer och finansiärer", "En organisationssida (/org) där en organisation ställer utmaningar, följer svaren och kopplar webhooks. /work går upp här."),
 "t-invite": ("Inbjudningar, event och länkar", "Sådant man når via en länk någon skickat: inbjudan, QR på event, formulär, gästlänk, partnerbekräftelse."),
 "t-dream": ("Drömguiden", "Tröskeln. Allt som startar något går hit: från startsidan, en idé, en utmaning eller en utlysning. Att dela som idé blir ett val i sammanfattningen. Guiden slutar på projektets Hem, inte på en fassida."),
 "t-hem": ("Hem", "Projektets enda veckosida: nästa steg, coachen, agenternas förslag, det som väntar på dig och pulsen. Här landar den som just skapat ett projekt, och här kommer den första vinsten."),
 "t-ph1": ("Dröm", "Fem steg. Canvas, omvärld, intervjuer och brainstorm finns i stegen. Grinden visar hur många intervjuer som gjorts."),
 "t-ph2": ("Uppstart", "Värdeerbjudande, impactmodell och projektplan i stegen."),
 "t-ph3": ("Lansering", "Lanseringsplan och pilotutvärdering i stegen. Grinden visar pilotens data."),
 "t-ph4": ("Etablera", "Etableringsplan och granskningsbegäran i stegen."),
 "t-ph5": ("Skala", "Skalningsplan och regionala instanser i stegen."),
 "t-ph6": ("Impact", "Uppföljning, mätning och rapporter. Grinden visar verifierade rapporter."),
 "t-arbete": ("Arbetet", "Ett sätt att planera: korten. Tavlan och tidslinjen är två vyer av samma kort. Möten blir beslut och kort. Varje nytt projekt har en mikrouppgift som vem som helst kan ta, och den som kör fast kan räcka upp handen."),
 "t-team": ("Teamet", "Människorna, samtalen och det gemensamma: medlemmar, chatt, uppdateringar, wiki, filer och inställningar. Teamet säger vem det söker, i vilken form och hur mycket tid det tar."),
 "t-pengar": ("Pengar och beslut", "Röster, tokens, insamling, ansökningar, vinst, juridisk form och AI-krediter."),
 "t-public": ("Publika sidan", "Det besökare ser. Som i dag."),
 "t-mitt": ("Mitt GoodTribes", "Den fjärde dörren. En Att göra för allt som väntar på dig, i alla projekt. Notiser, profil och inställningar. Veckobrevet föreslår uppgifter som passar dig."),
 "t-gemenskap": ("Gemenskap", "Medlemmar, mentorer och kompetenser. Mentorerna får signalen när någon kör fast."),
 "t-fortroende": ("Förtroende", "Granskningsrådet och verifierad impact. Det finansiärer och partner litar på."),
 "t-admin": ("Site-admin", "Som i dag."),
 "t-park": ("Parkerat", "Göms ur menyerna och skickar vidare. Datan ligger kvar tills du beslutat."),
 "t-ext": ("Kopplingar utåt", "Som i dag."),
 "t-e-ai": ("AI-motorn", ""), "t-e-prop": ("Förslagsmotorn", ""), "t-e-out": ("Notiser och outbox", "Som i dag, plus veckobrevet med uppgifter som passar dig."),
 "t-e-search": ("Sök", ""), "t-e-mod": ("Moderering", ""), "t-e-tok": ("Tokens", ""),
 "t-e-mat": ("Mätning", "Ny. Anonym räkning av besök per sida och dag, utan cookies, dagar från skapat projekt ut ur Drömfasen och dagar till första verifierade levererade resultat. Avgör vad som används och var folk faller bort."),
 "t-e-pay": ("Betalning", "Ny i produktionen. Stripe för insamlingar och AI-krediter (ops#9)."),
}

BOXMAP = {"in-start": "t-start", "in-ideas": "t-upptack", "in-challenges": "t-upptack", "in-utlys": "t-upptack",
 "in-ideaverkstad": "t-park", "in-dreamwall": "t-park", "in-feed": "t-park", "in-find": "t-upptack", "in-event": "t-invite",
 "dream": "t-dream", "outside": "t-park", "arbetsyta": "t-hem", "hub-work": "t-arbete", "hub-docs": "t-team",
 "hub-money": "t-pengar", "hub-chat": "t-team", "hub-settings": "t-team", "public": "t-public", "personal": "t-mitt",
 "community": "t-gemenskap", "council": "t-fortroende", "admin": "t-admin", "gt": "t-park", "external": "t-ext",
 "proposals": "t-hem", "old-1": "t-arbete", "old-2": "t-ph2", "old-3": "t-ph3", "old-4": "t-ph4", "old-5": "t-ph5", "old-6": "t-ph6",
 "e-ai": "t-e-ai", "e-prop": "t-e-prop", "e-out": "t-e-out", "e-search": "t-e-search", "e-mod": "t-e-mod", "e-tok": "t-e-tok"}
for i in range(1, 7):
    BOXMAP[f"ph-{i}"] = f"t-ph{i}"

# Undantag: (målruta, vad som händer)
OV = {
 "/ideas/new": ("t-dream", "Slås ihop med Drömguiden: att dela som idé blir ett val i sammanfattningen."),
 "/ideaverkstad/new": ("t-dream", "Ersätts av Drömguiden."),
 "/ideaverkstad": ("t-park", "Göms. Pågående trådar går att läsa."),
 "/ideaverkstad/[roomId]": ("t-park", "Göms. Pågående trådar går att läsa."),
 "/ideaverkstad/[roomId]/plan": ("t-park", "Göms."),
 "/dream-wall": ("t-park", "Göms. Korta drömmar skrivs i drömrutan på startsidan."),
 "/feed": ("t-park", "Göms. Startsidans gemenskap och projektens Hem visar samma händelser."),
 "/org/[slug]/challenges/new": ("t-org", None),
 "/search": ("t-upptack", "Sökrutan ligger överst i Upptäck."),
 "/hall-of-impact": ("t-upptack", "Blir fliken Avslutade projekt, utan GT-topplista."),
 "/academy": ("t-park", "Göms. Guiderna flyttas till coachens flik Hjälp och guider."),
 "/academy/[id]": ("t-park", "Göms."), "/academy/new": ("t-park", "Göms."),
 "/onboarding": ("t-mitt", "Tas bort. /welcome har ersatt den."),
 "/invite/[token]": ("t-invite", None), "/invite/org/[token]": ("t-invite", None),
 "/shared-profile/[token]": ("t-invite", None), "/bekrafta/[token]": ("t-invite", None),
 "/f/[formSlug]": ("t-invite", None), "/f/[formSlug]/ta-bort": ("t-invite", None), "/gast/[token]": ("t-invite", None),
 "/org": ("t-org", None), "/org/new": ("t-org", None), "/org/[slug]": ("t-org", "Blir organisationens enda sida, med flikarna från /work."),
 "/org/[slug]/edit": ("t-org", None), "/org/[slug]/partnerships": ("t-org", None),
 "/work": ("t-org", "Slås ihop med /org."), "/work/[slug]/tasks": ("t-org", "Slås ihop: organisationens uppgifter blir kort."),
 "/work/[slug]/admin": ("t-org", "Slås ihop med /org/[slug]/edit."),
 "/org/[slug]/webhooks": ("t-org", None),
 "/kanaler": ("t-team", "Slås ihop med Meddelanden."),
 P + "/inkorg": ("t-mitt", "Slås ihop med Att göra, som får en ledarvy per projekt."),
 P + "/activity": ("t-hem", "Blir ett filter i Hems flöde."),
 P + "/puls": ("t-hem", None),
 P + "/presentation": ("t-public", None),
 P + "/changes": ("t-hem", "Väntande förslag syns på Hem och vid fälten. Listan finns kvar för ledare."),
 P + "/legal-type": ("t-pengar", None), P + "/ai-review": ("t-pengar", None),
 P + "/roadmap": ("t-arbete", "Slås ihop med tidslinjen."),
 P + "/sprints": ("t-arbete", "Slås ihop med tidslinjen. En sprint blir en period av kort."),
 P + "/sprints/[sprintId]": ("t-arbete", "Slås ihop med tidslinjen."),
 P + "/guide/[phase]": ("t-ph1", "Tas bort. Fassidorna har ersatt den."),
 P + "/lean-canvas": ("t-ph1", None), P + "/customer-model": ("t-ph1", None), P + "/interviews": ("t-ph1", None),
 P + "/market-scan": ("t-ph1", None),
 P + "/idea-sessions": ("t-ph1", "Brainstorm blir en del av Drömfasen, inte en egen sida."),
 P + "/value-proposition": ("t-ph2", None), P + "/impact-model": ("t-ph2", None),
 P + "/impact": ("t-ph6", "Byter namn till Mätning och rapporter."),
 P + "/scale": ("t-ph5", "Instanserna flyttas in i Skala. Mognadspoängen tas bort, grinden gör jobbet."),
 P + "/review-request": ("t-ph4", "Flyttas in som ett steg i Etablera."),
 "/projects/new/samtal/[roomId]": ("t-dream", "Göms när de påbörjade samtalen är klara."),
}
for p in ("/site-admin/shop", "/site-admin/impact-fund"):
    OV[p] = ("t-park", "Göms med GT-ekonomin.")

def action(x, tgt):
    if x["p"] in OV and OV[x["p"]][1]:
        return OV[x["p"]][1]
    if x["s"] == "redir":
        return "Skickar vidare, som i dag."
    if tgt == "t-park":
        return "Göms, data kvar."
    if x["s"] == "old":
        return "Flyttas in i fassidan. Gamla adressen skickar vidare."
    if x["s"] in ("dup", "gone"):
        return "Slås ihop här."
    return ""

OUT = {k: {"t": t, "a": a, "i": []} for k, (t, a) in T.items()}
moved = 0
for bk, b in D["box"].items():
    for x in b["i"]:
        tgt = OV.get(x["p"], (None,))[0] or BOXMAP[bk]
        a = action(x, tgt)
        OUT[tgt]["i"].append(dict(x, fr=b["t"], act=a))
NEW = {
 "t-upptack": [("Upptäck-sidan", "En sida med flikarna Projekt, Uppgifter, Idéer, Utmaningar, Utlysningar och Avslutade. De nuvarande listorna blir flikar."),
               ("Varför den passar dig", "Varje förslag säger varför: Du har markerat utbildning. Samma regelmönster som utlysningarnas matchning.")],
 "t-org": [("En riktig utmaning till eventet", "Funktionen finns men ingen utmaning är publicerad. Stiftelsen GoodTribes ställer den första (beslut 10). Inte kod.")],
 "t-hem": [("Landningen efter Drömguiden", "Den som just skapat ett projekt möts av: Din beskrivning är klar. Stämmer den? Ett godkännande bockar av första steget. Ingen token, AI:n gjorde texten."),
           ("Vill du bolla med någon?", "Nästa ruta erbjuder att bjuda in en vän med länk eller mejl. Den går att hoppa över. Inbjudan finns i dag, rutan är ny."),
           ("Nästa steg överst", "Hem svarar alltid först på frågan vad jag ska göra nu.")],
 "t-arbete": [("En öppen mikrouppgift i varje nytt projekt", "Drömguiden föreslår den och projektet kan välja bort den (beslut 8). Till exempel: 15 min, läs och tyck till om målgruppen. Öppen för alla (openToPublic finns), syns i Upptäck."),
              ("Behöver hjälp når mentorerna", "Markeringen på kortet finns och meddelar ledarna. Den som markerar kan välja att också fråga mentorer med matchande kompetens (beslut 9).")],
 "t-team": [("Behov med form och tid", "neededSkills byggs ut till behov som Ekonom, 2 tim/mån. Visas på projektkortet i Upptäck och på publika sidan. Ingen marknadsplats än.")],
 "t-forv": [("Förverkliga i menyn", "Ersätter dörren Inbjudningar och länkar i menyn. Länkar och event är vägar in, inte en meny.")],
 "t-gemenskap": [("Mentorer får hjälpsignalen", "När någon räcker upp handen på ett kort.")],
 "t-e-out": [("Veckobrevet med uppgifter för dig", "Tre öppna uppgifter som passar din profil, efter regler, med en förklaring och med samtycke. Veckobrevet finns men är avstängt.")],
 "t-later": [("Veckoavstämning", "Vad gör du i veckan, hur gick det. Ger grupptryck först när teamet är minst två."),
             ("Tre nivåer av belägg", "Självrapporterat, dokumenterat med underlag, oberoende verifierat. Kräver en schemaändring."),
             ("En playbook från Infos", "Insamling av datorer, handskriven. Fler när fler projekt lyckats."),
             ("Bildbevis och fysiska träffar", "Kort saknar bilagor i dag. När Lansering börjar användas."),
             ("Erbjudanden och matchning åt båda hållen", "När det finns trafik på båda sidor. Annars blir det en tom anslagstavla.")],
 "t-ph1": [("Bevis vid grinden", "Grinden visar antal intervjuer och vilka antaganden som prövats. Visas, tvingas inte.")],
 "t-ph3": [("Bevis vid grinden", "Grinden visar pilotens mätetal.")],
 "t-ph6": [("Bevis vid grinden", "Grinden visar verifierade impactrapporter.")],
 "t-mitt": [("En Att göra", "Allt som väntar på dig, i alla projekt, med ledarvyn från inkorgen.")],
 "t-e-mat": [("Besök per sida och dag", "Ingen cookie, inga personuppgifter. En tabell, en rad per sida och dag."),
             ("Från dröm till förverkligat", "Dagar från skapat projekt ut ur Drömfasen, och dagar till första verifierade levererade resultat. Räknas ur data som finns. Mätetalen som alla förslag ska flytta.")],
 "t-e-pay": [("Stripe i produktionen", "Insamlingar och köp av AI-krediter. Hemligheterna läggs in av Mattias (ops#9).")],
}
for k, l in NEW.items():
    for n, d in l:
        OUT[k]["i"].insert(0, {"p": "", "n": n, "d": d, "s": "new", "m": "", "dup": None, "u": None, "f": [], "fr": "", "act": "Nytt"})
# Siffror före/efter
cnt = {"park": 0, "merge": 0, "keep": 0}
for k, b in OUT.items():
    for x in b["i"]:
        if x["s"] == "new" or not x["p"].startswith("/"):
            continue
        if k == "t-park" or x["act"].startswith(("Tas bort", "Göms")):
            cnt["park"] += 1
        elif x["act"] and not x["act"].startswith("Skickar vidare, som"):
            cnt["merge"] += 1
        else:
            cnt["keep"] += 1
json.dump({"box": OUT, "cnt": cnt}, open(H + "/malbild.json", "w"), ensure_ascii=False)
print(cnt, {k: len(v["i"]) for k, v in OUT.items()})
