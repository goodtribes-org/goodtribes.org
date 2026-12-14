# Modelltest, senare faser 2026-12-14

5 projekt, 3 modeller, 3 körningar per modell och uppgift, material från claude-sonnet-5-5.
Krediter per anrop (100 krediter = $1), sekunder per anrop, och hur många anrop som klarade kontrollerna.

| Uppgift | Modell | Krediter | Sekunder | Verktyg | Hela | Obligatoriska fält | Fel |
|---|---|---|---|---|---|---|---|
| uppstart: Hypotesen | haiku-5-5 | 0.04 | 3.6 | 15/15 | 15/15 | 7/15 | 0 |
| uppstart: Hypotesen | sonnet-5-5 | 0.84 | 4.7 | 15/15 | 15/15 | 15/15 | 0 |
| uppstart: Hypotesen | opus-5-5 | 2.18 | 8.0 | 15/15 | 15/15 | 15/15 | 0 |
| uppstart: MVP | haiku-5-5 | 0.06 | 3.3 | 15/15 | 15/15 | 15/15 | 0 |
| uppstart: MVP | sonnet-5-5 | 1.09 | 5.0 | 15/15 | 15/15 | 15/15 | 0 |
| uppstart: MVP | opus-5-5 | 2.50 | 7.8 | 15/15 | 15/15 | 15/15 | 0 |
| uppstart: MVP-alternativ | haiku-5-5 | 0.06 | 4.7 | 15/15 | 15/15 | 15/15 | 0 |
| uppstart: MVP-alternativ | sonnet-5-5 | 1.29 | 6.2 | 15/15 | 15/15 | 15/15 | 0 |
| uppstart: MVP-alternativ | opus-5-5 | 3.16 | 10.4 | 15/15 | 15/15 | 15/15 | 0 |
| uppstart: Testmanus | haiku-5-5 | 0.07 | 5.1 | 14/15 | 14/15 | 14/15 | 1 |
| uppstart: Testmanus | sonnet-5-5 | 1.25 | 6.6 | 14/15 | 14/15 | 13/15 | 1 |
| uppstart: Testmanus | opus-5-5 | 2.72 | 8.8 | 14/15 | 14/15 | 14/15 | 1 |
| uppstart: Pilotplan | haiku-5-5 | 0.08 | 5.6 | 15/15 | 15/15 | 15/15 | 0 |
| uppstart: Pilotplan | sonnet-5-5 | 1.39 | 7.8 | 12/15 | 12/15 | 12/15 | 3 |
| uppstart: Pilotplan | opus-5-5 | 2.60 | 10.3 | 9/15 | 9/15 | 9/15 | 6 |
| lansering: Mätetal | haiku-5-5 | 0.07 | 3.3 | 14/15 | 14/15 | 14/15 | 1 |
| lansering: Mätetal | sonnet-5-5 | 1.29 | 4.1 | 14/15 | 14/15 | 14/15 | 1 |
| lansering: Mätetal | opus-5-5 | 3.16 | 6.5 | 15/15 | 15/15 | 15/15 | 0 |
| lansering: Lanseringsplan | haiku-5-5 | 0.11 | 6.6 | 15/15 | 15/15 | 8/15 | 0 |
| lansering: Lanseringsplan | sonnet-5-5 | 1.58 | 8.8 | 11/15 | 11/15 | 11/15 | 4 |
| lansering: Lanseringsplan | opus-5-5 | 4.43 | 14.2 | 13/15 | 13/15 | 13/15 | 2 |
| lansering: Arbetssätt | haiku-5-5 | 0.11 | 6.9 | 13/15 | 13/15 | 12/15 | 2 |
| lansering: Arbetssätt | sonnet-5-5 | 1.76 | 9.4 | 10/15 | 10/15 | 10/15 | 5 |
| lansering: Arbetssätt | opus-5-5 | 5.05 | 16.9 | 12/15 | 12/15 | 12/15 | 3 |
| lansering: Kriterier | haiku-5-5 | 0.10 | 2.3 | 15/15 | 15/15 | 15/15 | 0 |
| lansering: Kriterier | sonnet-5-5 | 2.14 | 4.6 | 15/15 | 15/15 | 15/15 | 0 |
| lansering: Kriterier | opus-5-5 | 4.49 | 7.7 | 15/15 | 15/15 | 15/15 | 0 |
| lansering: Planen framåt | haiku-5-5 | 0.11 | 3.2 | 15/15 | 15/15 | 0/15 | 0 |
| lansering: Planen framåt | sonnet-5-5 | 2.12 | 6.1 | 14/15 | 14/15 | 14/15 | 1 |
| lansering: Planen framåt | opus-5-5 | 4.75 | 9.9 | 14/15 | 14/15 | 14/15 | 1 |
| etablera: Stödjare | haiku-5-5 | 0.10 | 3.5 | 13/15 | 13/15 | 13/15 | 2 |
| etablera: Stödjare | sonnet-5-5 | 2.22 | 6.1 | 14/15 | 14/15 | 14/15 | 1 |
| etablera: Stödjare | opus-5-5 | 5.10 | 11.1 | 14/15 | 14/15 | 14/15 | 1 |
| etablera: Finansieringsplan | haiku-5-5 | 0.14 | 6.6 | 14/15 | 14/15 | 13/15 | 1 |
| etablera: Finansieringsplan | sonnet-5-5 | 3.07 | 10.5 | 15/15 | 15/15 | 15/15 | 0 |
| etablera: Finansieringsplan | opus-5-5 | 7.45 | 20.0 | 15/15 | 15/15 | 15/15 | 0 |
| etablera: Partnerskap | haiku-5-5 | 0.13 | 5.5 | 12/15 | 12/15 | 12/15 | 3 |
| etablera: Partnerskap | sonnet-5-5 | 2.43 | 8.7 | 11/15 | 11/15 | 9/15 | 4 |
| etablera: Partnerskap | opus-5-5 | 5.52 | 12.0 | 12/15 | 12/15 | 12/15 | 3 |
| etablera: Playbook | haiku-5-5 | 0.18 | 9.1 | 12/15 | 12/15 | 12/15 | 3 |
| etablera: Playbook | sonnet-5-5 | 3.83 | 14.7 | 12/15 | 12/15 | 12/15 | 3 |
| etablera: Playbook | opus-5-5 | 8.21 | 21.4 | 12/15 | 12/15 | 12/15 | 3 |
| skala: Kärnan | haiku-5-5 | 0.15 | 3.5 | 15/15 | 15/15 | 15/15 | 0 |
| skala: Kärnan | sonnet-5-5 | 3.07 | 5.7 | 15/15 | 15/15 | 15/15 | 0 |
| skala: Kärnan | opus-5-5 | 6.23 | 8.0 | 15/15 | 15/15 | 15/15 | 0 |
| skala: Skalningsval | haiku-5-5 | 0.17 | 5.5 | 15/15 | 15/15 | 15/15 | 0 |
| skala: Skalningsval | sonnet-5-5 | 3.48 | 9.7 | 15/15 | 15/15 | 15/15 | 0 |
| skala: Skalningsval | opus-5-5 | 6.64 | 13.9 | 13/15 | 13/15 | 13/15 | 2 |
| skala: Skalningsplan | haiku-5-5 | 0.16 | 6.9 | 14/15 | 14/15 | 13/15 | 1 |
| skala: Skalningsplan | sonnet-5-5 | 3.45 | 10.6 | 14/15 | 14/15 | 14/15 | 1 |
| skala: Skalningsplan | opus-5-5 | 7.26 | 16.7 | 13/15 | 13/15 | 13/15 | 2 |
| impact: Impactsammanfattning | haiku-5-5 | 0.16 | 3.8 | 15/15 | 15/15 | 15/15 | 0 |
| impact: Impactsammanfattning | sonnet-5-5 | 3.00 | 5.8 | 14/15 | 14/15 | 14/15 | 1 |
| impact: Impactsammanfattning | opus-5-5 | 6.92 | 9.5 | 15/15 | 15/15 | 15/15 | 0 |
| impact: Berättelsen | haiku-5-5 | 0.15 | 3.8 | 15/15 | 15/15 | 15/15 | 0 |
| impact: Berättelsen | sonnet-5-5 | 2.50 | 6.1 | 12/15 | 12/15 | 12/15 | 3 |
| impact: Berättelsen | opus-5-5 | 5.80 | 9.4 | 13/15 | 13/15 | 13/15 | 2 |
| impact: Lärdomar | haiku-5-5 | 0.10 | 4.0 | 10/15 | 10/15 | 10/15 | 5 |
| impact: Lärdomar | sonnet-5-5 | 2.40 | 5.9 | 12/15 | 12/15 | 12/15 | 3 |
| impact: Lärdomar | opus-5-5 | 5.28 | 8.2 | 13/15 | 13/15 | 13/15 | 2 |
| impact: Nästa steg | haiku-5-5 | 0.18 | 5.5 | 15/15 | 15/15 | 15/15 | 0 |
| impact: Nästa steg | sonnet-5-5 | 3.36 | 8.2 | 14/15 | 14/15 | 14/15 | 1 |
| impact: Nästa steg | opus-5-5 | 6.83 | 12.3 | 13/15 | 13/15 | 13/15 | 2 |

**Totalt:** $23.499 för 945 anrop (plus kedjans grund $0.060).

| Modell | $ |
|---|---|
| haiku-5-5 | 0.365 |
| sonnet-5-5 | 7.132 |
| opus-5-5 | 15.942 |
