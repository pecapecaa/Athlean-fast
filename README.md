# AthLean Fast

Sajt za AthLean Fast: „Atletski izvajano tijelo. Brzo do rezultata."
Sistem treninga sa vlastitim tijelom i kettlebellom, uz online mentorstvo.
Statičan sajt (HTML, CSS, JavaScript), bez build koraka.

Uživo: https://athleanfast.com/

## Stranice

| Adresa | Fajlovi | Sadržaj |
|---|---|---|
| `/` | `index.html`, `script.js` | Šta je AthLean Fast, rezultati, nivoi, online mentorstvo, transformacije, pridruži se (upitnik), lokacije, kontakt |
| `/nivo?n=<id>` | `nivo.html`, `nivo.js` | Nivo (početni, srednji, napredni): prvo video, ispod primer treninga, za koga je, fokus |

Početna je jedna stranica koja se samo skroluje: nema menija ni posebnih
stranica za „O nama" i kontakt, gore je samo logo i „Pridruži se".

Zajedničko: `data.js` (sav sadržaj), `components.js` (kartice i kontakt),
`detail.js` + `detail.css` (stranica nivoa), `styles.css` (ceo izgled).

## Gde se šta menja

- **Sadržaj:** rezultati, nivoi, primeri treninga, mentorstvo, transformacije,
  lokacije i pitanja u upitniku su u `data.js`.
- **Telefon, mail, Viber/WhatsApp i Instagram:** `CONTACT` u `data.js`.
  Upisuju se na sve stranice odatle.
- **Mail na koji stižu prijave:** `RECIPIENT_EMAIL` u `script.js`. FormSubmit
  pri prvoj prijavi šalje jednokratni link za potvrdu na tu adresu.
- **Tekst „Šta je AthLean Fast":** `index.html`.
- **Boje i fontovi:** promenljive na vrhu `styles.css` (`:root`), po uzoru
  na ShredFast:
  - crna osnova
  - kraljevsko plava (`--blue`, `--blue-bright`) je prepoznatljiva boja:
    dugmad, veliki brojevi, najvažnije
  - tamnoplava (`--velvet`, #00072d) je najtamnija plava sa fotografije
    logoa i jedina plava pozadina: ulaz, početna dok nema videa, nivoi i
    stranica nivoa
  - bela je za kontrast, zlatna (`--gold`) samo za sitne detalje
  - font je Figtree, besplatna zamena za Proxima Nova koji koristi ShredFast;
    veličine i debljine su prepisane sa njihovog sajta. Fajlovi su na samom
    sajtu (`fonts/`, pravila na vrhu `styles.css`), ne na Google Fonts: brže, i ništa o
    posetiocu ne odlazi Google-u
- **Logo:** originalni zlatni 3D logo, isečen sa Markove fotografije (bez
  plave pozadine), u `images/` kao WebP i PNG (za starije pregledače):
  - `logo-stacked` je uspravni, kao original (ulaz, stranica 404, pretraga)
  - `logo` su ista krila i natpis jedno pored drugog (gornja traka, futer)
  - `logo-mark` su samo krila (početna, pokretna traka)
  - `favicon-32.png`, `favicon-180.png`, `icon-192.png` su ikonice sajta
  - `logo-600.webp` i `logo-stacked-600.webp` su manje verzije za ekrane
    kojima je to dovoljno; telefon sa oštrim ekranom (iPhone) uzima veću
  Ako stigne originalni fajl od dizajnera, menja se samo ovaj skup slika.

## Snimci i slike

- Logo na ulasku: pri prvom ulasku u posetu početna se otvara samo zlatnim
  logom (`images/logo-stacked.webp`) na plavoj, pa posle oko 2 sekunde prelazi
  u uvodni deo. Trajanje je `--intro` u `styles.css`.

- Slika uz link (WhatsApp, Viber, Instagram...): `images/og-share.jpg`,
  1200×630, do 300 KB (WhatsApp veće ne prikaže). Aplikacije pamte pregled
  za isti link: posle izmene prvi put poslati link sa `?v=2` na kraju.
- Fotografija trenera: `images/trener.jpg` (uspravna, 4:5, 900 px; za
  telefone i Instagram sličicu `images/trener-600.jpg`), u delu „Šta je
  AthLean Fast".

- Uvodni video: `videos/hero.mp4` je uspravan (720×1280) za telefon,
  `videos/hero-wide.mp4` isti snimak u sredini sa zamućenim stranama
  (1280×720) za šire ekrane. Prvi kadar svakog (`images/hero-poster.webp`,
  `images/hero-wide-poster.webp`) stoji dok se video učitava, i umesto njega
  kad ne može da se pusti (štednja baterije, manje pokreta, štednja
  podataka, ili veza sporija od oko 0,7 Mbit/s po proceni pregledača,
  jer snimku treba oko 1,4). Isečeno je 23 s iz Markovog snimka
  (1,9–25,1 s), bez zvuka, 25 sličica u sekundi, oko 4 i 3 MB. Novi snimak
  se priprema isto:

      ffmpeg -ss POČETAK -to KRAJ -i snimak.mp4 -an -vf "fps=25,scale=720:1280" \
        -c:v libx264 -preset slower -crf 29 -movflags +faststart videos/hero.mp4
- Video po nivou: `videos/pocetni.mp4`, `srednji.mp4`, `napredni.mp4`
  (uspravni, 1080×1920, 30 fps, oko 2 Mbit/s, sa zvukom ujednačene
  jačine). Na telefonu je 1080 primetno oštrije od 720, a još bolji kvalitet
  se ne vidi, samo fajl duplo raste; snimak se skida tek kad se pusti. Svaki
  prikazuje ceo primer treninga sa stranice nivoa, sve vežbe redom, pa se
  ne seče na kraće; trajanje sva tri se ujednačava kad stignu svi.
  Snimljeni su na iPhone-u u HDR-u, pa su prebačeni u obične boje (bez toga
  na sajtu izgledaju isprano). Naslovna slika svakog je `images/nivoi/*.webp`
  (1080×1920): najoštriji kadar iz originala, ne iz smanjenog snimka, uz
  malo kontrasta i boje. Stoji na stranici nivoa, ispod dugmeta za
  puštanje; na kartici je ista, manja (`*-720.webp`). Putanje su kod nivoa
  u `data.js` (`poster`, `thumb`).
- Transformacije: prikazuju se u traci koja polako klizi sama. Slike
  pre/posle (uspravne, 3:5, WebP širine 600 px, oko 25 KB) su u
  `images/transformacije/`. Sve se učitavaju čim je traka par ekrana
  daleko, da kartica nikad ne bude prazna. Putanje su u
  `TRANSFORMATIONS` u `data.js` (samo uz dozvolu klijenata). Uz istu
  transformaciju se dopisuju trajanje (`period`), rezultat (`result`, npr.
  „−8 kg"), utisak klijenta (`quote`), ime i napomena (`detail`), i
  pojavljuju se ispod slika.

## Analitika

Sajt već šalje događaje (prijava otvorena, poslata, napuštena, video
pušten, viđene sekcije...) za Microsoft Clarity, ali tag se ne učitava dok
se ne upiše `CLARITY_ID` (ID projekta sa clarity.microsoft.com) u
`analytics.js`, pa `node tools-version.js`. Testovi u
`tests/analytics.spec.js` čuvaju nazive događaja.

## Domen

https://athleanfast.com, kupljen na Cloudflare-u (Markov nalog; održavalac
je član naloga kao Administrator). Sajt služi Cloudflare Worker
`athlean-fast`. Izmena ide preko grane i pull request-a: testovi
(`.github/workflows/testovi.yml`) moraju da prođu, pa održavalac pritisne
Merge. Sve što uđe u `main` se samo objavi: GitHub akcija
`.github/workflows/objava.yml` pozove Cloudflare-ov Deploy Hook (tajna
`CLOUDFLARE_DEPLOY_HOOK`), a Cloudflare preuzme `main`, sklopi i objavi
sajt. Sam Cloudflare ne prima vesti o push-u, jer je ovaj GitHub nalog već
povezan sa drugim Cloudflare nalogom (vidi komentar u `objava.yml`); vezu
sa GitHub-om u Worker → Settings → Builds ne dirati. Ručno: Worker →
Deployments → ⋯ → Retry build, ili Actions → Objava → Run workflow.

Objava ide u tri koraka, i svaki koji ne uspe pošalje mejl održavaocu:
1) svi testovi (`tests/run.sh`) na GitHub-u; ako ijedan padne, ništa se ne
objavljuje i sajt ostaje kakav je bio; 2) Deploy Hook; 3) do 10 minuta
čekanja da sajt služi baš nove stranice, pa provera stranica, fajlova,
videa i preusmeravanja (`node .github/zdravlje.js --objava`). Ako 3) ne
prođe, build na Cloudflare-u je verovatno pao (log: Worker → Deployments),
a sajt i dalje radi sa prethodnom verzijom. Hitno, kad pada sam test a
ispravka mora odmah: Actions → Objava → Run workflow → „Bez testova“.

- `wrangler.jsonc`: Cloudflare pokreće `npx wrangler deploy`, koji prvo
  sklopi sajt (`node tools-build.js`, bez testova, alatki i README-a, po
  istom spisku kao `_config.yml`), pa objavi `_site`. Nepostojeća stranica
  dobija `404.html` sa statusom 404; `nivo.html` se otvara i kao `/nivo`
  (adrese u sitemap-u i canonical su bez `.html`).
- `worker.js`: jedini kod na Cloudflare-u, samo za `/videos/*`. Cloudflare
  statički fajlovi uvek šalju ceo fajl, a Safari (iPhone) video pušta samo
  kad dobije traženi deo (206). Deo iseče Cloudflare-ov keš (`cache.match`
  zna za Range): Worker prvi put stavi ceo video u keš, a posle ga Cloudflare
  sam seče, bez našeg koda. Sečenje u samom Workeru je samo rezerva: ono za
  svaki komad fajla pokreće JavaScript, i ceo video je trošio više od 10 ms
  procesora koliko besplatni plan daje po zahtevu (decembar 2026, Cloudflare
  mejl „hit the free tier CPU time limit“). Veličine videa zapisuje
  `tools-build.js` u `video-sizes.json` pri svakom buildu (Cloudflare ih
  Workeru ne kaže). Test: `tests/videos.spec.js`. Potrošnja: Worker →
  Metrics (CPU time, „Exceeded CPU limit“). Drugi posao: svako jutro
  pokrene dnevnu proveru na GitHub-u (vidi „Dnevna provera“; test
  `tests/jutro.spec.js`). `worker.js` sme da izvozi samo funkcije: Cloudflare
  svaki izvoz uzima za handler i ne pokrene Worker kad jedan nije funkcija.
- Statistika posjeta: Cloudflare Web Analytics (Markov Cloudflare nalog →
  Web Analytics), bez kolačića, opisana u politici privatnosti. Skriptu
  ubacuje sam Cloudflare (sa proverom integriteta), a CSP je dozvoljava
  (`static.cloudflareinsights.com`) na svim stranicama osim `provjera.html`,
  da se Markova jutarnja provera ne broji kao posjeta.
- `_headers`: bezbednosna zaglavlja i keš (vidi komentar u fajlu; test u
  `tests/seo.spec.js` pazi da je sve što se čuva zauvek označeno sa ?v=).
- `www` se preusmerava na adresu bez `www` (Cloudflare Redirect Rule), i
  uvek HTTPS (Always Use HTTPS).
- Stara adresa `pecapecaa.github.io/Athlean-fast/...` vodi na isti put na
  novom domenu: GitHub Pages servira granu `gh-pages`, koja ima samo
  stranicu za preusmeravanje.
- Promena domena ubuduće: `SITE_ORIGIN` u `data.js`; canonical, og i JSON-LD
  u `index.html`, `og:image` u `nivo.html`, canonical u `privatnost.html`,
  `Canonical` u `.well-known/security.txt`, `SITE` u
  `.github/workflows/provera-forme.yml`, `objava.yml` i `.github/zdravlje.js`; pa `node tools-sitemap.js` i
  `node tools-version.js`. Prijaviti u Google Search Console.

## Bezbednost

- **Content-Security-Policy** (meta u svakoj stranici): pregledač izvršava
  samo skripte sa sajta, Cloudflare-ovu statistiku (vidi Domen) i Clarity
  kad se uključi, podatke šalje samo sajtu, FormSubmit-u i Clarity-ju, a
  tuđi sadržaj ne može da se ugradi.
  Ugrađena je samo kratka skripta za ulaz sa logom (mora pre crtanja), i
  dozvoljena je po otisku (hash) koji `node tools-version.js` upisuje; sve
  ostalo je u `.js` fajlovima. Novi spoljni servis mora prvo da se doda u
  tu politiku.
- Sve što se upisuje u stranicu prolazi kroz `esc()`; ništa što posetilac
  otkuca ne prikazuje se nazad na stranici.
- Formulari: polje-zamka za botove (`_honey`) i ograničenja dužine polja.
- Iz adrese stranice u mejl i analitiku ulazi samo kratka oznaka izvora
  (slova, brojevi, `-`, `_`) i nivo koji postoji; sve ostalo se odbacuje.
- `_config.yml` (GitHub Pages) i `tools-build.js` (Cloudflare) sklanjaju
  testove, alatke i README sa javnog sajta.
- `.well-known/security.txt`: kontakt za prijavu bezbednosnog problema
  (važi do datuma u `Expires`, obnoviti pre toga).
- HTTP zaglavlja (HSTS, zabrana ugrađivanja u tuđe stranice, nosniff,
  odvajanje od tuđih prozora (COOP), keš) su u `_headers`; Cloudflare ih
  dodaje svakom odgovoru.

## Samostalnost (kad nešto spolja ne radi)

- Fontovi, slike i videi su na samom sajtu; jedina spoljna usluga od koje
  nešto zavisi je FormSubmit (slanje formulara).
- **FormSubmit dobija formu kao običnu formu, ne preko fetch-a**: pregledač
  ode na formsubmit.co, čeka koliko god FormSubmit treba, a FormSubmit ga,
  kad pošalje mejl, vrati na sajt (`_next`, `?poslato=prijava` ili
  `?poslato=poruka`), gde se vidi da je poslato. Ranije je išlo preko
  fetch-a sa granicom od 20 s: 15. 12. 2026. je izmereno da FormSubmit i na
  CORS pre-proveru (koju fetch šalje prvo) odgovara tek posle 14–23 s, pa
  je slanje odustajalo pre nego što mejl ode („Nije stigla potvrda“, a mejl
  nije stizao). Obična forma nema ni pre-proveru ni CORS. Prava probna
  prijava tog dana: FormSubmit je odgovorio posle 65 s, mejl poslat i
  posetilac vraćen na sajt sa „Prijava je poslata“.
- Dok čeka, posetilac vidi „Šaljem… do minut, ne zatvaraj stranicu“, a
  dugme broji sekunde. Ako se vrati bez potvrde (greška kod FormSubmit-a,
  dugme Nazad) ili posle 120 s (`LEAVE_TIMEOUT`) i dalje nema odgovora, forma je
  opet popunjena, piše da je možda ipak stiglo i nudi isto mejlom, Viberom
  ili pozivom. Bez interneta odustaje odmah.
- Posetilac ne dobija automatski mejl zahvalnosti (`_autoresponse`). Sa
  njim je prijava sa iPhone-a stizala Marku, ali FormSubmit nije odgovorio
  ni za 20 s (jutarnja provera, bez tog mejla, dobija odgovor). Uz to je
  dozvoljavao da bilo ko natera FormSubmit da pošalje mejl potpisan
  Markovim imenom na bilo koju adresu. Zahvalnost je na ekranu posle slanja.
- Svaki neuspeh slanja se beleži u Clarity (oznaka `greska`, npr.
  „slanje: Load failed @ 1.2 s“): razlog i koliko je trajalo, bez onoga što
  je upisano.
- **Glavni put: Web3Forms.** Prijave i poruke idu preko Web3Forms-a
  (web3forms.com, besplatno, odgovara odmah) na Markov mejl. Ključ je u
  `WEB3FORMS_KEY` (`script.js`) i isti u `CHECK_KEY` (`provjera.js`; test
  pazi da su isti). Ključ se pravi na web3forms.com za Markov mejl i stiže
  na taj mejl; javni je po prirodi, pa sme da stoji u kodu. Bez ključa sve
  ide preko FormSubmit-a.
- **Rezerva i alarm:** kad Web3Forms ne primi prijavu, ista prijava ide
  preko FormSubmit-a na isti mejl, sa naslovom „⚠ Web3Forms ne radi“:
  posetilac vidi da je prijava poslata, a odmah se vidi da glavni put ne
  radi. Bot uhvaćen u zamku (`_honey`) ide samo na FormSubmit, koji ga
  odbacuje. Ako ne uspe ni rezerva, ništa upisano se ne gubi, a ispod
  dugmeta se nudi isto mejlom (već napisan), Viberom ili pozivom.
- **Dnevna provera** (`.github/workflows/provera-forme.yml`, skripta
  `.github/zdravlje.js`): GitHub svaki dan proveri sve što može da
  obori sajt, a da se ne vidi odmah: stranice i obe forme, svaki CSS i JS
  (i da sadržaj odgovara `?v=` otisku), slike i fontove, videe (206 preko
  `worker.js`; 429 znači potrošen besplatni dnevni limit Workera),
  preusmeravanja sa http i www, bezbednosna zaglavlja, sertifikat (javi ako
  ga Cloudflare ne obnovi), domen (javi 25 dana pre isteka ako ga Cloudflare
  nije sam produžio, ili ako je domen blokiran), DNS i DNSSEC preko
  Cloudflare i Google DNS-a, i rok u `security.txt`. Ako nešto ne valja,
  provera padne i GitHub pošalje mejl održavaocu, sa uputstvom šta uraditi.
  Kad spoljni servis (registar, DNS servis) ne odgovori, to je ⚠️, ne
  greška. **Marku jednom dnevno** (prvo pokretanje posle 6h, oznaka u
  GitHub kešu) stiže mejl: zelen „Sajt radi“ ili crven sa spiskom šta ne
  radi (`.github/mejl.js`, šalje `.github/posalji-mejl.py` preko Gmail-a).
  **Jutarnju proveru u 6:07 pokreće Cloudflare** (`wrangler.jsonc`
  „triggers“, `worker.js` scheduled, Run workflow sa ulazom „jutro“), jer
  GitHub zakazana pokretanja kasne i po nekoliko sati (decembra 2026.
  jutarnje, zakazano za 5:17 UTC, krenulo je i u 13:18). GitHub-ovi
  termini u workflow-u su rezerva. Za to Cloudflare treba tajnu `GITHUB_TOKEN` (Worker
  athlean-fast → Settings → Variables and Secrets, tip Secret): GitHub
  fine-grained token (github.com/settings/personal-access-tokens/new), samo
  za ovaj repozitorijum, dozvola Actions: Read and write. Kad token istekne,
  GitHub nedelju dana ranije pošalje mejl; dotle mejl Marku stiže, samo
  kasnije, sa GitHub-ovih termina. Da li je jutros krenulo: Worker →
  Settings → Trigger Events → View events, ili u Actions pokretanje
  „workflow_dispatch“ oko 6:07.
  Za to su potrebne GitHub tajne `MAIL_USER` (Gmail adresa pošiljaoca) i
  `MAIL_PASS` (Google „lozinka za aplikaciju“, myaccount.google.com/apppasswords,
  traži uključenu verifikaciju u 2 koraka); bez njih se mejl ne šalje.
  Primalac: `MAIL_TO` u workflow-u. Probni mejl odmah: Run workflow →
  „Pošalji i mejl Marku“. Tabela: Actions → Provera sajta →
  poslednje pokretanje. Ručno: Run workflow, ili lokalno
  `node .github/zdravlje.js` (domen i DNS iz Claude okruženja ne rade).
  GitHub gasi zakazane provere posle 60 dana bez izmena u repozitorijumu;
  provera se zato svaki put sama ponovo uključi (korak "Da GitHub ne ugasi
  ovu proveru"). Ako ipak stigne GitHub mejl da je ugašena: Actions →
  Provera sajta → Enable workflow.
- **FormSubmit se ne može proveravati sa GitHub-a**: njegova zaštita od
  botova (Cloudflare) ne pušta GitHub servere, ni curl ni pravi pregledač
  (provereno 5. 12. 2026). Posetiocima to ne smeta. Provera sa kućnog
  računara (Node + Playwright), šalje Marku probnu poruku sa naslovom da
  nije prijava, a u slučaju greške kaže tačan razlog. Proverava rezervni
  put (FormSubmit): Web3Forms tu namerno blokira, pa naslov tada počinje
  sa „⚠ Web3Forms ne radi“:

  ```
  SITE=https://athleanfast.com/ FORM_EMAIL=markosima14@gmail.com node .github/provera-forme.js
  ```

  Test skripte: `tests/provera.spec.js`. Ili jednostavno: poruka sa sajta
  sa telefona.
- **Jutarnja provera sa Markovog telefona** (`provjera.html`,
  `provjera.js`): iPhone automatizacija (Shortcuts → Automation → Time of
  Day, Daily, Run Immediately, akcija Open URLs) svako jutro otvori
  `https://athleanfast.com/provjera#jutro`. Stranica iz
  Safarija, kao posetilac, pošalje probnu poruku "Jutarnja provjera forme
  (automatski, nije prijava)" na adresu za prijave, istim putem kao
  prijave (Web3Forms; bez ključa FormSubmit, ali preko fetch-a, pa kad je
  FormSubmit spor može da javi grešku iako forma na sajtu radi). Bez `#jutro` ne šalje
  ništa; isti dan šalje samo jednom (dugme "Pošalji ipak" za ručno); bez
  interneta čeka vezu pa šalje; kad ne uspe, kaže razlog i nudi ponovni
  pokušaj. Van pretrage (robots.txt, noindex). Ako Marku jednog jutra mejl
  ne stigne ili vidi "Nije poslato", javlja održavaocu.
- Clarity je opcion: kad ga blokira adblocker ili ne radi, sajt radi isto.
- Video nivoa koji ne može da se učita ostavlja naslovnu sliku sa
  porukom, a dugme pokušava ponovo. Fotografije transformacija se traže još
  jednom, a dok ne stignu stoji okvir sa krilima.
- Greške kod posetilaca idu u analitiku (`js_greska`) kad se uključi Clarity.

## Privatnost

- `privatnost.html`: politika privatnosti (ko obrađuje podatke, koji
  podatci, zašto, ko ih još vidi, koliko dugo, prava). Link je u futeru i
  ispod oba formulara. Tekst je nacrt: rok čuvanja (godinu dana posle
  poslednjeg kontakta) i ostalo treba da potvrdi Marko. Ako se uključi
  Clarity, stranicu dopuniti (kolačići, snimanje sesija).
- Uz polje za povrede i zdravlje stoji rečenica o saglasnosti (`hint` u
  `JOIN_QUESTIONS`, `data.js`).

## Pretraga i deljenje

- Strukturirani podaci (schema.org, JSON-LD): na početnoj organizacija,
  osnivač, sajt, usluga i lokacije (`siteJsonLd` u `data.js`); na stranici
  nivoa plan treninga, video i putanja (`nivo.js`). Proverava se na
  search.google.com/test/rich-results.
- `sitemap.xml` sadrži i videe nivoa (trajanje i datum su u `LEVELS`).
- `site.webmanifest` i ikonice: sajt može da se doda na početni ekran
  telefona kao aplikacija.

## Posle svake izmene stila ili skripte

    node tools-version.js

Upisuje novu oznaku (`?v=`) uz stilove i skripte na stranicama, da posetioci
ne dobiju staru kopiju iz keša. Testovi padaju ako se ovo zaboravi.

## Testovi

    ./tests/run.sh

Detalji u `tests/README.md`.
