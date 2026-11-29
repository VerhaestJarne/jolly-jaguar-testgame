# Tikrace (testgame)

Een kleine voorbeeldgame voor het platform: tik zo snel je kan, wie na 10 seconden de meeste tikken
heeft, wint. Ze gebruikt elk bericht van de game-SDK (versie 1) minstens één keer en dient als
voorbeeld voor wie zelf een game maakt.

| Bericht | Waar |
| --- | --- |
| `ready` | `screen.js` en `controller.js`, na het laden |
| `init` | het scherm krijgt de spelers, de taal, de klok en de kleuren; de gsm de speler |
| `input` | elke tik van een gsm (`TAP`) |
| `clock` | het scherm houdt de klok van de server bij |
| `playerView` | de fase voor iedereen, het aantal tikken per speler |
| `ranking` | de eindstand voor de host |
| `result` | de uitslag, één keer op het einde |
| `vibrate` | de gsm trilt bij elke tik en op het einde |
| `end` | de sessie stopt |

## De repository

```
game.json            het manifest
README.md            dit bestand
src/                 screen.html, controller.html en assets/ (plain JS, geen build)
sdk/game-sdk.js      de SDK (versie = sdkVersion in game.json)
scripts/build.ps1    bouwt game.zip
```

## Een release maken

1. Zet `version` in `game.json` (bv. `1.0.0`).
2. Bouw de zip:

   ```powershell
   powershell -ExecutionPolicy Bypass -File scripts/build.ps1
   ```

   Op macOS of Linux: `mkdir -p dist/assets && cp game.json dist && cp -r src/* dist && cp sdk/game-sdk.js dist/assets && (cd dist && zip -r ../game.zip game.json screen.html controller.html assets)`.

3. Maak op GitHub een release met tag `v<version>` (bv. `v1.0.0`) en hang **`game.zip`** eraan.

## De hele flow testen

1. Op `/play` een game aanvragen met de link naar deze repository.
2. In `/admin` → Inzendingen: de aanvraag goedkeuren, `game.zip` van de release opladen (Installeren).
3. Een testscherm kiezen: enkel daar staat Tikrace in de lijst van de host, met de badge "Test".
   Spelen; de uitslag telt niet voor de ranking.
4. Uitrollen: de game staat op Content (badge "Eigen game"); aanzetten.
5. Als hoofdbeheer: in de Game-catalogus "Toevoegen aan de catalogus".
