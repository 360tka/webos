# 360tka Player pre LG webOS

Open-source prehrávač [360tka.sk](https://360tka.sk) pre televízory LG s webOS.

> Obsah je za paywallom, appka sa prihlasuje **tvojím predplateným účtom** na 360tka.sk.

## Funkcie
- Prihlásenie vlastným účtom, appka si pamätá prihlásenie
- Domovská obrazovka s odporúčaným videom a kategóriami, vyhľadávanie
- Pokračovanie v pozeraní od miesta, kde si skončil
- Prehrávač s časovou osou, pretáčaním, ďalším/predchádzajúcim videom a voľbou kvality
- Ovládanie diaľkovým aj Magic Remote

## Inštalácia
Potrebuješ LG TV s nainštalovaným [Homebrew Channel](https://www.webosbrew.org/) (rootnutá TV).

1. Na TV otvor **Homebrew Channel** a prejdi do **Settings**.
2. Stlač **Add repository** a zadaj adresu:
   ```
   https://raw.githubusercontent.com/360tka/webos/main/repo.json
   ```
3. V zozname aplikácií nájdi **360tka Player** a stlač **Install**.
4. Spusti aplikáciu a prihlás sa svojím účtom na 360tka.sk.

Aktualizácie sa ukážu v Homebrew Channel. Verzia appky je v hlavnom menu vpravo dole.

## Licencia
GPL-3.0, viď [LICENSE](LICENSE). Logo 360tka patrí jeho majiteľom a nie je súčasťou licencie, používa sa len ako
ikona appky.

## Prihlásenie mobilom (worker/)
Prihlasovacia obrazovka na TV ukáže QR kód. Mobil otvorí stránku z workera, prihlási sa priamo cez Google Identity
Toolkit a do TV pošle refresh token zašifrovaný kľúčom, ktorý je len za `#` v QR odkaze (worker ho nevidí).
Keď TV prevzatie potvrdí, záznam v KV sa nahradí značkou „použité" (ten istý QR už neprijme ďalší token), všetko vyprší po 5 minútach. Funguje len prihlásenie e-mailom a heslom.

Nasadenie na Cloudflare:
```
cd worker
npx wrangler kv namespace create PAIR     # vypísané id vlož do wrangler.toml
npx wrangler deploy                       # vypíše adresu workera
```
Adresu workera (bez lomky na konci) vlož do `URL` v `app/js/pair.js`. Pri prázdnej `URL` sa QR kód neukáže.

## Vydanie novej verzie
1. Zvýš `version` v `app/appinfo.json` a commitni do `main`.
2. `git tag v<verzia> && git push origin v<verzia>`

GitHub Actions (`.github/workflows/release.yml`) zostaví .ipk, overí `repo.json` na `main` a vytvorí release.

Lokálne `python3 tools/release.py --repo 360tka/webos` len zostaví balík: zapíše .ipk a manifest do `dist/`
a `repo.json`, závislosti si doinštaluje cez `npm ci`. Nič nezverejní: na konci vypíše príkaz
`gh release create …`, ktorý treba spustiť, ak chceš lokálny build zverejniť.
