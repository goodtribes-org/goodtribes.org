# Omvärldsbevakningens webbsökning (2026-12-14, #729 och #730)

Mätt med `frontend/scripts/market-scan-variants.mjs` på påhittade projekt ur `projects-25.json`, Sonnet 5.5. Anropet är appens eget (`researchMarket` i `lib/ideaFill.ts`), bara verktyget och `max_tokens` skiljer sig åt.

## Felet (#730)

Med `max_tokens: 4000` kapades svaret efter tre sökningar innan rapportverktyget var klart, och verktygsanropet kom tillbaka tomt (`{}`). Appen sparade då inga fynd, men anropet var betalt.

| Tak | Slutade på | Godkända fynd | Krediter |
|---|---|---|---|
| 4 000 | `max_tokens` i alla 3 | 7, 0, 0 | 14,3 |
| 16 000 | `tool_use` i alla 3 | 8, 7, 8 | 15,2 |

Rättat i #730: taket är nu 16 000.

## Varianterna (#729), alla med taket 4 000

Se `tre-varianter-4000.md` (6 projekt). Kostnaden per körning:

- Tre vanliga sökningar (i dag): 13,9 krediter.
- Två sökningar: 11,0 krediter.
- Dynamisk filtrering (`web_search_20260318`): 19,4 krediter, med 58 000 tokens in mot 34 000. **Den var dyrare, inte billigare**, eftersom filtreringen kör kod i flera omgångar och varje omgång läser om samtalet.

Antalet fynd går inte att jämföra här, eftersom alla varianter kapades vid samma tak. En ny mätning med taket 16 000 behövs innan antalet sökningar ändras.
