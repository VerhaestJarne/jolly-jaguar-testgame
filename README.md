# Tikrace (testgame)

Een kleine voorbeeldgame voor het platform: tik zo snel je kan, wie na de speeltijd (10, 20 of 30
seconden) de meeste tikken heeft, wint. Ze gebruikt elk bericht van de game-SDK (versie 1) minstens één keer, en ze ziet eruit als
een game van het platform: dezelfde lettertypes, kleuren, afronding en beweging als Reactiestrijd. Ze
dient als voorbeeld voor wie zelf een game maakt.

![Tv tijdens het spelen: de klok, de balk en per speler een rij die live sorteert](docs/tv-spelen.png)

![Tv op het einde: de winnaar, het podium en de rest](docs/tv-eindstand.png)

| Aftellen | Tikken | Eindstand |
| --- | --- | --- |
| ![Gsm tijdens het aftellen: het vlak op slot met het cijfer](docs/gsm-aftellen.png) | ![Gsm tijdens het spelen: het TAP-vlak met tikken, plaats en tempo](docs/gsm-spelen.png) | ![Gsm op het einde: je plaats, je tikken en je tempo](docs/gsm-eindstand.png) |

| Bericht      | Waar                                                                                              |
| ------------ | ------------------------------------------------------------------------------------------------- |
| `ready`      | `screen.js` en `controller.js`, na het laden                                                      |
| `init`       | het scherm krijgt de spelers, de taal, de klok en de kleuren; de gsm de speler, taal en kleuren; allebei `settings` en `practice` |
| `input`      | elke tik van een gsm (`TAP`)                                                                      |
| `clock`      | het scherm houdt de klok van de server bij                                                        |
| `playerView` | alles wat de gsm toont, in één view voor iedereen (zie hieronder)                                 |
| `ranking`    | de eindstand voor de host                                                                         |
| `result`     | de uitslag, één keer op het einde (niet in de oefenronde)                                         |
| `practiceDone` | `screen.js`, op het einde van de oefenronde                                                     |
| `vibrate`    | de gsm trilt bij elke tik, bij de start en op het einde (de winnaar anders)                       |
| `end`        | de sessie stopt                                                                                   |

## Hoe het werkt

- **Tv** (`screen.html`): 3-2-1 over het hele scherm, "Tik!", dan de speeltijd met een klok en een balk
  die leegloopt (de laatste 3 s in het rood). Per speler een rij met een kleurbolletje, de naam, een balk
  (ten opzichte van de leider) en het getal. De rijen sorteren live en schuiven naar hun plaats; de
  leider krijgt de merkkleur. Op het einde "Gedaan!", dan een podium (2-1-3) en de rest, met confetti.
- **Gsm** (`controller.html`): een statusregel (naam, fase, tijd), het TAP-vlak en eronder live het
  aantal tikken, de plaats en het tempo. Tijdens het aftellen staat het vlak op slot: een tik doet het
  schudden met een uitleg. Elke tik geeft meteen een reactie (indrukken, rimpel, +1, trillen), ook bij
  een traag netwerk: de gsm telt zijn eigen tikken. Op het einde een kaart met je plaats.
- **De gsm heeft geen klok.** Het aftellen, de tijd en de plaats komen uit de `playerView` van het
  scherm. Dat is één view voor iedereen, hooguit 10 per seconde en enkel als er iets veranderde:

  ```js
  { phase: 'countdown' | 'playing' | 'finished', count: 3, left: 7, dur: 10, of: 6,
    s: { [uid]: [tikken, plaats] }, final: [{ uid, name, score, rank }] }
  ```

  Eén view voor iedereen in plaats van één per speler: zo blijft het bij 10 per seconde, ook met 8
  spelers (± 250 bytes, de eindstand ± 700 bytes; max. 16 kB), en een gsm die herlaadt, krijgt meteen
  alles terug.
- **Kleuren:** `common.js` zet `--color-brand` en `--color-on-brand` uit `init.branding` (leeg:
  `#2447d8` en wit); `style.css` rekent er strong en tint uit met `color-mix()`, zoals `main.css`. Bij
  een lichte merkkleur wordt de tekst erop inkt en de merkkleur als tekst donkerder.
- **Talen:** nl, en, fr en es. Een andere taal valt terug op nl.
- **Instelling speeltijd** (#279): in `game.json` staat `settings` met één instelling, `duration`
  (10, 20 of 30 s, standaard 10). De host kiest ze in de lobby; de game krijgt ze in `init`, op tv en
  gsm: `settings: { duration: '20' }` (altijd tekst). Een andere waarde of geen `settings` = 10 s.
- **Oefenronde** (#279): `"practice": true` in `game.json`. Het platform toont eerst de uitleg (de
  beschrijving uit `game.json`), dan krijgt de game `init` met `practice: true`:

  1. Tikrace speelt een oefenronde van 5 s, met een eigen 3-2-1 en "Oefenronde · telt niet".
  2. Op het einde "Klaar met oefenen" en `JollyJaguar.practiceDone()`. Geen `ranking` of `result`.
  3. Het platform telt af (3-2-1) en laadt `screen.html` opnieuw met `practice: false`: de echte game
     begint dan meteen, zonder tweede 3-2-1. De gsm laadt ook opnieuw, zonder `practice`.

  Zonder het veld `practice` in `init` (een platform zonder #279, of een schermduel) telt Tikrace zelf
  af, zoals vroeger. Een platform zonder #279 laat `settings` en `practice` in `game.json` weg.
- **Geluid:** op de tv een piep bij 3-2-1, de start, een tik-tak in de laatste 3 s en een fanfare. Op de
  gsm een zacht klikje per tik, met de luidsprekerknop (standaard uit). Gemaakt met Web Audio in
  `common.js`: geen geluidsbestanden, dus geen bron of licentie nodig. Lukt afspelen niet (een laptop
  zonder tik), dan blijft het stil, zonder fout. De Pi speelt af dankzij `--autoplay-policy`.
- **Minder beweging** (`prefers-reduced-motion`): geen schud, rimpel, confetti of animaties; enkel de
  getallen (en de balk van de klok).
- **Grootte:** de tv-iframe is 1920×1080 tijdens het spelen, maar lager bij de uitslag (de topbalk van
  het platform staat erboven). Daarom flex en `vh`, nergens een vaste 1080.

## De repository

```
game.json             het manifest
README.md             dit bestand
src/                  screen.html, controller.html en assets/ (plain JS, geen build)
  assets/common.js    taal, kleuren, plaatsen, geluid en confetti (scherm en gsm)
  assets/style.css    de tokens van het platform en alle stijl
  assets/fonts/       Bricolage Grotesque en Figtree (.woff2, enkel Latin)
  assets/thumbnail.png
sdk/game-sdk.js       de SDK (versie = sdkVersion in game.json)
scripts/build.ps1     bouwt game.zip
dev/                  lokaal testen zonder platform (niet in de zip)
docs/                 de schermafbeeldingen van deze README
licenses/             de licenties van de lettertypes (SIL Open Font License 1.1)
```

Alles staat in de zip: de CSP van het platform laat niets van een ander domein toe (geen Google Fonts,
geen CDN). De lettertypes zijn de `.woff2` van `@fontsource-variable/bricolage-grotesque` en
`@fontsource-variable/figtree` (OFL, zie `licenses/`), dezelfde als in de app.

## Lokaal testen

1. Bouw de zip (zie hieronder): `dist/` moet bestaan.
2. Start de testserver: `node dev/serve.mjs` en open `http://localhost:5180/dev/harness.html`.

De harness speelt het platform na: de tv en een gsm per speler in afgeschermde iframes
(`sandbox="allow-scripts"`), met dezelfde CSP als het platform. De eerste gsm bedien je zelf, de andere
tikken als bot. Kies het aantal spelers, de taal, de merkkleur, de speeltijd, de oefenronde en een
vertraging; bovenaan staat hoeveel playerViews per seconde er gaan en hoe groot de grootste was. Met de
oefenronde doet de harness wat het platform doet: na `practiceDone` een 3-2-1 en dan tv en gsm's
opnieuw laden. Een `ranking` of `result` tijdens de oefenronde staat als fout in het logboek. Ook via de
URL, bv. `harness.html?players=8&locale=fr&brand=%23f4c542&duration=20&practice=0`.

Daarna altijd ook op het platform: laad de zip op via `/admin` → Inzendingen, en test de gsm via het
IP van je laptop (bv. `http://192.168.0.171:5173`), niet via `localhost`. Kijk in de console of er geen
CSP-fouten zijn.

## Een release maken

1. Zet `version` in `game.json` (bv. `1.2.0`).
2. Bouw de zip (in PowerShell, niet in Git Bash: daar is `tar` een andere versie):

   ```powershell
   powershell -ExecutionPolicy Bypass -File scripts/build.ps1
   ```

   Op macOS of Linux: `mkdir -p dist/assets && cp game.json dist && cp -r src/* dist && cp sdk/game-sdk.js dist/assets && (cd dist && zip -r ../game.zip game.json screen.html controller.html assets)`.

3. Maak op GitHub een release met tag `v<version>` (bv. `v1.2.0`) en hang **`game.zip`** eraan.

## Schermafbeeldingen

De beelden in `docs/` komen uit de harness, met Chrome zonder venster. Met de testserver aan:

```powershell
node dev/screenshots.mjs
```

Elke opname speelt een echte game (de bots tikken) en neemt een foto op een vast moment.

## Thumbnail

`src/assets/thumbnail.png` (640×480, 4:3, ± 25 kB) komt uit `dev/thumbnail.html`. Opnieuw maken, met
de testserver aan:

```powershell
& "C:\Program Files\Google\Chrome\Application\chrome.exe" --headless=new --hide-scrollbars --force-device-scale-factor=1 --window-size=640,480 --screenshot="$PWD\src\assets\thumbnail.png" http://localhost:5180/dev/thumbnail.html
```

## De hele flow testen

1. Op `/play` een game aanvragen met de link naar deze repository.
2. In `/admin` → Inzendingen: de aanvraag goedkeuren, `game.zip` van de release opladen (Installeren).
3. Een testscherm kiezen: enkel daar staat Tikrace in de lijst van de host, met de badge "Test".
   Spelen; de uitslag telt niet voor de ranking.
4. Uitrollen: de game staat op Content (badge "Eigen game"); aanzetten.
5. Als hoofdbeheer: in de Game-catalogus "Toevoegen aan de catalogus".
