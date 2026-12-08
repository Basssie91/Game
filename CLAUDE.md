# Afspraken voor Claude

Praat Nederlands met de gebruiker, kort en simpel.

## Werkwijze
- Grote dingen (nieuwe functie, iets weghalen, veel bestanden): eerst kort uitleggen wat je gaat doen en welke bestanden, dan één keer vragen: "Weet je het zeker?". Bij "ja" meteen bouwen en pushen.
- Kleine dingen, of iets waar de gebruiker al uit opties koos: meteen doen, niet nog eens vragen.
- Zegt de gebruiker "niet vragen": meteen doen.
- Pushen direct naar `main` (toestemming is gegeven), geen pull request.
- Wordt een gesprek lang en is een onderwerp klaar: voorstellen een nieuw gesprek te starten.
- Maakt de gebruiker een nieuwe afspraak: meteen in CLAUDE.md zetten en pushen.

## Nieuwe games
- Een nieuwe game staat altijd standaard **op slot** (tot de admin hem opent). Zet het id van een nieuwe game dus NIET in `OPEN_FROM_START` (in `auth.js` en `admin/index.html`), maar wel in de `GAMES`-lijst van `admin/index.html`.

## Verversmelding (belangrijk!)
- Bij **elke** push met een wijziging in het spel: eerst een nieuwe build-code zetten, anders krijgen spelers de melding "ververs de site" niet. De code staat in `version.json` (`build`), in `<meta name="site-build">` en in `auth.js?v=...` van alle pagina's. Vervang de oude code overal door een nieuwe van 10 hex-tekens (bijv. met `grep -rl OUDE . --include=*.html --include=*.json --include=*.js` en dan vervangen).
