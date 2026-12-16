# Testovi

    ./tests/run.sh

Podiže lokalni server, pokrene sve provere i ugasi server. Izlazni kod 0
znači da je sve prošlo. Isto pokreće GitHub pre svake objave
(`.github/workflows/objava.yml`): ako ijedan test padne, sajt se ne objavljuje.

Pregledač koji testovi pokreću ne može nikud osim na localhost
(`tests/no-outside.js`): na GitHub-u je mreža otvorena, pa bi prijava koja
promakne lažnom Web3Forms-u ili FormSubmit-u u testu stigla Marku kao prava.

Server je `tests/server.js`, a ne običan fajl-server: GitHub Pages poslužuje
`nivo.html` na adresi `/nivo`, kako sajt i linkuje. Sa običnim serverom
testirali bismo drugačiji sajt od onog koji posetioci dobijaju. Server pri tom
`.html` oblik adrese preusmerava na kratki (kao Cloudflare Pages), da nijedan
link na sajtu ne bi slučajno vodio na duži oblik.

## Šta se proverava

`join.spec.js` — prijava (upitnik), jedino što na sajtu dovodi klijente.

1. Svako dugme „Pridruži se" otvara formu na prvom koraku, fokus je na imenu,
   Escape je zatvara.
2. Prvi korak ne pušta dalje prazna polja, pogrešan email, prekratak telefon
   ni nemoguće godine; „Nazad" čuva upisano.
3. Bez obaveznih odgovora ništa se ne šalje. Poslata prijava nosi kontakt,
   odgovore kao čitljiv tekst (ne kodove), napomenu, `_replyto` i naslov sa
   imenom i nivoom. Ponovo otvorena forma posle slanja je prazna.
4. Dugme sa stranice nivoa otvara formu na početnoj sa izabranim nivoom i
   čisti adresu; nepoznat nivo ne izabere ništa.
5. Kad slanje ne uspe, odgovori ostaju i dugme ponovo radi.
6. Promena jezika usred forme ne briše odgovore.

`analytics.spec.js` — imena događaja i tagova za Clarity. Ako se ime promeni,
sajt i dalje radi, samo levak tiho prijavljuje pogrešan broj.

Proverava se:
- `prijava_otvorena` sa izvorom (`hero`, `meni`, `mentorstvo`,
  `stranica_nivoa`…)
- `prijava_napustena` sa korakom (`podaci` / `upitnik`)
- `forma_greska` sa poljem
- `prijava_poslata` tačno jednom i bez lažnog napuštanja
- `prijava_neuspjesna` bez lažnog uspeha
- `nivo_otvoren`
- dosegnute sekcije
- da sajt radi normalno kad je Clarity blokiran

`seo.spec.js` — canonical i strukturirani podaci (`Organization` na početnoj,
`ExercisePlan` za nivoe), potpunost `sitemap.xml` i `robots.txt`, da
nepostojeći nivo ne objavi lažnu stranicu i da stari `.html` link završi na
pravoj adresi.

`navigation.spec.js` — proverava:
- da početna nema meni (samo logo), jer se cela stranica samo skroluje, i
  da Instagram ima svoj deo na stranici
- da adresa ostaje čista (bez `#sekcija`) pri kretanju po početnoj i pri
  povratku sa stranice nivoa
- da deljeni link `/#mentorship` stiže gde treba
- da kartice otvaraju svoje stranice i da „Nazad" vraća na početnu
- da traka sa transformacijama nosi sve iz `data.js` (obe slike, trajanje,
  kilažu, napomenu), da sama klizi s leva na desno, da može da se povuče i
  da se pomera strelicama na tastaturi
- da se slike kettlebella učitaju i da padnu kad dođu na ekran, i ponovo
  pri povratku
- da su kontakt podaci iz `data.js` upisani na svakoj stranici
- da telefon dobija uspravni uvodni video, a širi ekran široki, i da do
  puštanja stoji prvi kadar baš tog snimka
- da svaka stranica nivoa počinje svojim snimkom i njegovim kadrom, i da na
  telefonu WhatsApp i poziv ne stoje preko kontrola snimka
- da prvi ulazak počinje zlatnim logom koji sam nestane posle par sekundi
  (ili odmah na dodir), samo jednom po poseti, i ne kad link vodi pravo na
  deo stranice ili kad posetilac traži manje pokreta

`tools-version.js --check` (prvi korak u `run.sh`): oznaka `?v=` uz svaki
stil i skriptu na stranicama mora da odgovara sadržaju fajla. Kad se fajl
promeni a oznaka ne, telefoni i pregledači uzmu staru kopiju iz keša, pa
dobiju novu stranicu sa starim stilom ili skriptom.

## Kad menjaš sadržaj

Posle dodavanja ili brisanja nivoa u `data.js` pokreni:

    node tools-sitemap.js

Sitemap i robots.txt se generišu iz `data.js` da ne bi mogli da se razmimoiđu.

## Pre svakog pusha

Posle izmene bilo kog `.css` ili `.js` fajla pokreni:

    node tools-version.js

Pa `./tests/run.sh`. I proveri da test stvarno hvata grešku: privremeno
pokvari kod, vidi da test pukne, pa vrati.
