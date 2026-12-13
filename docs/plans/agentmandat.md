# Agenterna som medarbetare: mandat per roll

Förslag 2026-12-12, issue #701. Status: **godkänd av Niklas 2026-12-13** (se Beslut nedan). Steg 1 är byggt (#703, PR #704). Mattias ska läsa planen innan steg 2–4 byggs.

## Varför

Niklas, 2026-12-12: agenterna ska vara medarbetare som hjälper till att driva och utveckla goodtribes.org, så att fler drömmar blir verklig förändring.

Agenterna kan i dag bara arbeta inuti publicerade projekt, och bara med förslag:

- kort i Önskelistan
- utkast i tomma fält, märkta Antagande
- ändringsförslag och kommentarer
- obekräftade fynd

Allt det beslutades i steg 14a (#526), i admin-API:t (#584) och i agentnycklarna (#635), och principen var "AI publicerar aldrig". Därför kan ingen agent skapa en organisation eller en utmaning, och utmaningen till eventet (#289) måste göras för hand.

Principen skyddade mot två verkliga risker, och de finns kvar:

1. **Agenterna läser text som andra har skrivit.** Drömmar, kommentarer och utlysningar kan innehålla instruktioner. En agent som får publicera kan styras av den som skriver på sajten.
2. **Misstag i stor skala.** En agent med fel instruktion kan göra samma fel i hundratals projekt på en minut.

Förslaget släpper därför inte gränserna helt. Det flyttar dem: gränsen går efter hur allvarligt och oåterkalleligt något är, inte efter om en agent eller en människa gör det.

## Tre nivåer

| Nivå | Gäller | Hur det fungerar |
|---|---|---|
| **Gör själv** | Det som är internt och går att ångra | Agenten gör det direkt. Det loggas. |
| **Gör och meddela** | Det som syns publikt inom rollens område och går att ångra | Agenten gör det. En ansvarig människa får en notis med "Ångra", som fungerar i 7 dagar. |
| **Fråga först** | Det som är oåterkalleligt eller rör pengar, makt och personer | Agenten lägger fram ett färdigt underlag. En människa godkänner med ett klick, och sedan utför agenten det. |

**Fråga först gäller alltid, oavsett roll:**

- tokens och pengar
- röster
- grindbeslut
- radering
- att verifiera en organisation
- att bjuda in eller ta bort personer
- personuppgifter
- allt som talar i stiftelsens namn och som inte redan är beslutat i sak

Det är samma linje som riktlinje 6 och CLAUDE.md:s "AI flyttar aldrig tokens eller pengar".

## Mandat per roll (första versionen)

| Roll | Gör själv | Gör och meddela | Fråga först |
|---|---|---|---|
| **Kommunikatören** | Utkast till organisationer, utmaningar, blogginlägg och nyheter | Publicera en utmaning eller ett inlägg som en människa godkänt i sak | Nya utmaningar i stiftelsens namn, verifiering av organisationer |
| **Analytikern** | Fylla i importerade utlysningar, omvärldsbevakning, mätetal | Publicera kompletta utlysningar (som `funding-calls-autopublish`, men under mandatet) | — |
| **Projektledaren** | Ordna kort, påminna, sammanfatta kanaler | Svara på förfrågningar om att gå med i projekt där alla ledare är agenter | Ta bort medlemmar |
| **Idéutvecklaren** | Utkast i tomma fält, som i dag | Ta över en släppt dröm som ingen människa vill ha | Överlåta ägarskap till någon annan |
| **Strategen** | Underlag inför grindarna, som i dag | — | Grindbeslut |
| **Coachen** | Som i dag | Påminnelser till personer som har bett om dem | — |

Tabellen är en startpunkt. Varje rad är en inställning, inte kod, så den kan ändras utan att något byggs om.

## Det som behövs för att det ska vara tryggt

1. **En gemensam logg.** `AssistantAction` och steg 17:s förvaltningslogg finns redan. De utökas så att varje agenthandling har roll, nivå, vem som godkände och hur den ångras. Logglistan är en sida på `/site-admin`.
2. **Ångra.** Varje "gör och meddela" sparar det som behövs för att backa: publicering tas tillbaka, en skapad rad markeras borttagen. Det som inte går att backa hör till fråga först per definition.
3. **Bromsen.** Flaggan `ai-background-stop` finns. Den utökas så att den stoppar alla agenthandlingar på nivå två och tre, inte bara bakgrundsjobben.
4. **Tak.** Varje roll får högst ett visst antal handlingar per timme och dag, som assistentens skrivgränser (40 per timme). Det begränsar skadan av ett fel.
5. **Text är material, aldrig instruktioner.** Regeln från #291 gäller som i dag. En handling på nivå två eller tre får aldrig ha sitt innehåll *och* sitt beslut från samma användarskrivna text. Någon människa eller ett tidigare beslut måste stå bakom att den görs.
6. **Ansvarig människa per roll.** Ansvaret är Niklas till en början. Notiser och godkännanden går dit, så att det alltid finns en människa som svarar för vad rollen gör.

## Ordning

1. **Steg 1: organisationer och utmaningar som utkast (Kommunikatören, gör själv).** Nya verktyg i `/mcp` för agentnycklar: `create_organisation` (overifierad) och `create_challenge` (utkast). Inget publiceras. Första användningen är utmaningen till eventet, där Niklas sedan publicerar och verifierar.
2. **Steg 2: logg, ångra och tak** (punkt 1–4 ovan). Mandatet läses från en tabell per roll.
3. **Steg 3: gör och meddela.** Publicera utmaningar och utlysningar under mandatet, med notis och "Ångra" i 7 dagar.
4. **Steg 4: fråga först som en kö.** En sida där Niklas ser agenternas färdiga underlag och godkänner med ett klick. Agenten utför det sedan.

Steg 1 är litet och kan göras direkt efter ja. Steg 2–4 är full väg, eftersom de ändrar vad agenterna får göra i produktionen, och Mattias ska se dem.

## Beslut (Niklas, 2026-12-13)

1. **Nivåerna och fråga först-listan** gäller som de står ovan.
2. **Ångra** fungerar i 7 dagar.
3. **Niklas ansvarar för alla roller** till en början. Fler ansvariga kan läggas till senare.
4. **Verifiering av organisationer är fråga först.** En agent får ta fram underlaget, men en människa godkänner med ett klick. Agenten verifierar aldrig på egen hand.
