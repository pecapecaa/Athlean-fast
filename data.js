// ===== Sadržaj sajta =====
// Jedino mesto gde se menja ono što sajt prikazuje: kontakt, rezultati,
// nivoi, mentorstvo, transformacije, lokacije i pitanja u upitniku. Početna
// stranica, stranica nivoa i sitemap čitaju sve odavde.

// ===== Adresa sajta =====
// Menja se na jednom mestu kad se poveže pravi domen. Ista vrednost mora
// biti i u canonical/og linkovima u index.html (test to proverava).
const SITE_ORIGIN = 'https://athleanfast.com/';
const BRAND = 'AthLean Fast';

// ===== Kontakt =====
// Upisuje se na sve stranice odavde. chat: 'viber' ili 'whatsapp', aplikacija
// na koju vodi zeleno/ljubičasto dugme za poruku (broj je chatNumber).
const CONTACT = {
  phone: '+387 65 263 009',
  phoneHref: '+38765263009',
  chat: 'viber',
  chatNumber: '38765263009',
  // Poruka koja je već upisana kad se otvori Viber/WhatsApp; posetilac može
  // da je izmeni pre slanja.
  chatText: {
    sr: 'Zdravo Marko! Pišem sa sajta, zanima me AthLean Fast trening.',
    en: "Hi Marko! I'm writing from the website, I'm interested in AthLean Fast training."
  },
  email: 'markosima14@gmail.com',
  instagram: { handle: '@sima.markoo', url: 'https://www.instagram.com/sima.markoo/' }
};

// ===== Kakve rezultate donosi =====
// icon: ikonica iznad naslova; big: veliki broj umesto ikonice.
const RESULTS = [
  {
    icon: 'timer',
    title: { sr: 'Treniraj pametno', en: 'Train smart' },
    text: {
      sr: 'Ne rasipaj slobodno vrijeme. 30, 45 ili 60 minuta treninga, kod kuće, u teretani ili na putovanju.',
      en: 'Don\'t waste your free time. 30, 45 or 60 minutes of training, at home, in the gym or on the road.'
    }
  },
  {
    icon: 'trophy',
    title: { sr: 'Mentalna snaga', en: 'Mental strength' },
    text: {
      sr: 'Budi pobjednik i okruži se pobjednicima.',
      en: 'Be a winner and surround yourself with winners.'
    }
  },
  {
    icon: 'bolt',
    title: { sr: 'Energija', en: 'Energy' },
    text: {
      sr: 'Više energije, bolji fokus.',
      en: 'More energy, sharper focus.'
    }
  },
  {
    icon: 'calendar',
    title: { sr: '365 fit', en: '365 fit' },
    text: {
      sr: 'Izgradi mišić, istopi salo, izdefiniši tijelo i budi fit tokom cijele godine.',
      en: 'Build muscle, melt fat, define your body and stay fit all year round.'
    }
  }
];

// ===== Nivoi =====
// video: snimak primera treninga, uspravan, sve vežbe redom (videos/).
// videoSeconds, videoDate: trajanje i datum snimka, za Google (video u
// rezultatima pretrage i sitemap.xml); menjaju se zajedno sa snimkom.
// poster: kadar iz njega; stoji dok se snimak ne pusti. thumb: isti kadar,
// manji, za karticu na početnoj. thumbPos (nije obavezno): koji deo kadra
// kartica pokazuje kad ga seče, npr. '50% 10%' drži gornji deo (lice,
// kettlebell); bez njega je '50% 28%'.
const LEVELS = [
  {
    id: 'pocetni',
    step: 1,
    name: { sr: 'Početni nivo', en: 'Beginner level' },
    subtitle: { sr: 'Za one koji tek kreću', en: 'For those just starting out' },
    desc: {
      sr: 'Učiš osnovne pokrete sa kettlebellom i vlastitim tijelom. Gradiš tehniku, naviku i kondiciju bez preopterećenja.',
      en: 'Learn the basic movements with a kettlebell and your own body. Build technique, habit and conditioning without overload.'
    },
    duration: '30 min',
    equipment: { sr: '1 kettlebell', en: '1 kettlebell' },
    poster: 'images/nivoi/pocetni.webp',
    thumb: 'images/nivoi/pocetni-720.webp',
    thumbPos: '50% 20%',
    video: 'videos/pocetni.mp4',
    videoSeconds: 56,
    videoDate: '2026-11-29'
  },
  {
    id: 'srednji',
    step: 2,
    name: { sr: 'Srednji nivo', en: 'Intermediate level' },
    subtitle: { sr: 'Za one koji već treniraju', en: 'For those already training' },
    desc: {
      sr: 'Veći tempo i složeniji pokreti. Gradiš mišić, topiš salo i podižeš kondiciju.',
      en: 'A faster pace and more complex movements. Build muscle, melt fat and raise your conditioning.'
    },
    duration: '45 min',
    equipment: { sr: '2 kettlebella', en: '2 kettlebells' },
    poster: 'images/nivoi/srednji.webp',
    thumb: 'images/nivoi/srednji-720.webp',
    thumbPos: '50% 4%',
    video: 'videos/srednji.mp4',
    videoSeconds: 46,
    videoDate: '2026-11-29'
  },
  {
    id: 'napredni',
    step: 3,
    name: { sr: 'Napredni nivo', en: 'Advanced level' },
    subtitle: { sr: 'Za iskusne koji traže maksimum', en: 'For the experienced, chasing the maximum' },
    desc: {
      sr: 'Teški kompleksi sa 2 kettlebella i eksplozivni pokreti. Atletski izvajano tijelo na najvišem nivou.',
      en: 'Heavy double-kettlebell complexes and explosive movements. An athletic, sculpted body at the highest level.'
    },
    duration: '60 min',
    equipment: { sr: '2 kettlebella', en: '2 kettlebells' },
    poster: 'images/nivoi/napredni.webp',
    thumb: 'images/nivoi/napredni-720.webp',
    thumbPos: '50% 58%',
    video: 'videos/napredni.mp4',
    videoSeconds: 47,
    videoDate: '2026-11-29'
  }
];

// Sadržaj stranice nivoa (samo srpski). U fokusu su tehnika i mobilnost
// uvek 5, na svakom nivou: to je osnova.
// Primer treninga je Markov: zagrevanje, pa pet vežbi redom. Broj je broj
// ponavljanja; svih pet zaredom je jedna serija, a serije se ne navode
// (ovo je uzorak da se vidi šta se radi, ne ceo trening).
// Kako se primer radi; stoji ispod liste vežbi. Za sada isti na sva tri
// nivoa; nivo može da dobije svoj (npr. AMRAP 30).
const AMRAP_20 = {
  name: 'AMRAP 20',
  full: 'As Many Rounds As Possible',
  text: 'Uraditi što više serija za 20 min'
};

const LEVEL_DETAILS = {
  pocetni: {
    lead: 'Prvi korak je najvažniji. Učiš pravilnu tehniku osnovnih pokreta sa kettlebellom i vlastitim tijelom, postepeno, bez preopterećenja i bez povreda.',
    workout: [
      { name: 'Dinamičko zagrijavanje + mobilnost' },
      { name: 'Mrtvo dizanje', dose: '4 ponavljanja' },
      { name: 'Zamah', dose: '4 ponavljanja' },
      { name: 'Čučanj', dose: '4 ponavljanja' },
      { name: 'Potisak', dose: '4 ponavljanja' },
      { name: 'Veslanje', dose: '4 ponavljanja' }
    ],
    format: AMRAP_20,
    forYou: [
      'Tek počinješ da treniraš ili se vraćaš poslije duže pauze',
      'Želiš da naučiš pravilnu tehniku prije nego što podigneš tempo',
      'Imaš malo vremena i treba ti jasan, kratak trening'
    ],
    notForYou: 'Ako redovno treniraš i osnovne pokrete sa kettlebellom radiš bez problema, srednji nivo će ti dati više.',
    focus: { snaga: 2, kondicija: 2, tehnika: 5, mobilnost: 5, intenzitet: 2 }
  },
  srednji: {
    lead: 'Osnova je tu, sada gradimo mišić i podižemo tempo. Pokreti postaju složeniji, a trening zahtjevniji iz sedmice u sedmicu.',
    workout: [
      { name: 'Dinamičko zagrijavanje + mobilnost' },
      { name: 'Zamah', dose: '5 ponavljanja' },
      { name: 'Nabačaj', dose: '5 ponavljanja' },
      { name: 'Potisak', dose: '5 ponavljanja' },
      { name: 'Čučanj', dose: '5 ponavljanja' },
      { name: 'Veslanje', dose: '5 ponavljanja' }
    ],
    format: AMRAP_20,
    forYou: [
      'Treniraš redovno, ali je napredak stao',
      'Osnovne pokrete radiš pravilno i vrijeme je za veći tempo',
      'Želiš vidljivije rezultate u snazi i izgledu'
    ],
    notForYou: 'Ako tek počinješ, kreni od početnog nivoa: najbrži napredak dolazi iz dobre osnove.',
    focus: { snaga: 4, kondicija: 4, tehnika: 5, mobilnost: 5, intenzitet: 3 }
  },
  napredni: {
    lead: 'Trening kao kod sportista. Teški kompleksi sa 2 kettlebella i eksplozivni pokreti za atletski izvajano tijelo.',
    workout: [
      { name: 'Dinamičko zagrijavanje + mobilnost' },
      { name: 'Trzaj', dose: '4 ponavljanja' },
      { name: 'Cluster', dose: '4 ponavljanja' },
      { name: 'Letenje', dose: '4 ponavljanja' },
      { name: 'Povlačenje sa tla', dose: '4 ponavljanja' },
      { name: 'Marinci', dose: '4 ponavljanja' }
    ],
    format: AMRAP_20,
    forYou: [
      'Imaš bar godinu ili dvije ozbiljnog treninga iza sebe',
      'Želiš atletske performanse, a ne samo izgled',
      'Zahtjevni treninzi i disciplina te ne plaše'
    ],
    notForYou: 'Ako nemaš ozbiljnu osnovu, ovaj intenzitet nosi rizik od povrede. Kreni nivo niže, stići ćeš brže nego što misliš.',
    focus: { snaga: 5, kondicija: 5, tehnika: 5, mobilnost: 5, intenzitet: 5 }
  }
};

// ===== Online mentorstvo =====
const MENTORSHIP = [
  {
    icon: 'nutrition',
    title: { sr: 'Plan ishrane', en: 'Nutrition plan' },
    text: { sr: 'Ishrana prilagođena tvom cilju, bez gladovanja.', en: 'Nutrition built around your goal, without starving.' }
  },
  {
    icon: 'plan',
    title: { sr: 'Plan treninga', en: 'Training plan' },
    text: { sr: 'Treninzi sa kettlebellom i vlastitim tijelom, napravljeni baš za tebe.', en: 'Kettlebell and bodyweight sessions, made just for you.' }
  },
  {
    icon: 'library',
    title: { sr: 'Baza vježbi', en: 'Exercise library' },
    text: { sr: 'Svaka vježba objašnjena kroz video, da tehnika bude ispravna.', en: 'Every exercise explained on video, so your technique is right.' }
  },
  {
    big: '24/7',
    title: { sr: 'Podrška trenera', en: 'Coach support' },
    text: { sr: 'Trener je tu za svako pitanje, kad god ti zatreba.', en: 'Your coach is there for every question, whenever you need it.' }
  }
];

// ===== Transformacije =====
// Prikazuju se u traci koja polako klizi sama, redom kao u nizu. Slike
// pre/posle su uspravne (3:5). Nova transformacija je još jedan objekat u
// nizu.
//
// Ispod slika, ako postoje (nisu obavezni):
//   period: za koliko je postignuto, npr. { sr: '3 mjeseca', en: '3 months' }
//   result: šta je postignuto, npr. { sr: '−8 kg', en: '−8 kg' }
//   quote:  utisak klijenta, npr. { sr: 'Za 4 mjeseca...', en: 'In 4 months...' }
//   name:   ime, npr. { sr: 'Ana', en: 'Ana' }
//   detail: npr. { sr: 'Trener', en: 'Coach' }
const TRANSFORMATIONS = [
  {
    before: 'images/transformacije/marko-prije.webp',
    after: 'images/transformacije/marko-poslije.webp',
    period: { sr: '6 mjeseci', en: '6 months' }
  },
  {
    before: 'images/transformacije/transformacija-1-prije.webp',
    after: 'images/transformacije/transformacija-1-poslije.webp',
    period: { sr: '12 mjeseci', en: '12 months' },
    result: { sr: '−20 kg', en: '−20 kg' }
  },
  {
    before: 'images/transformacije/transformacija-2-prije.webp',
    after: 'images/transformacije/transformacija-2-poslije.webp',
    period: { sr: '6 mjeseci', en: '6 months' },
    result: { sr: '−9 kg', en: '−9 kg' },
    detail: { sr: 'Trening nakon trudnoće', en: 'Training after pregnancy' }
  },
  {
    before: 'images/transformacije/transformacija-3-prije.webp',
    after: 'images/transformacije/transformacija-3-poslije.webp',
    period: { sr: '4 mjeseca', en: '4 months' },
    result: { sr: '−8 kg', en: '−8 kg' }
  },
  {
    // Ista klijentkinja i ista slika pre, posle 7 meseci
    before: 'images/transformacije/transformacija-3-prije.webp',
    after: 'images/transformacije/transformacija-3b-poslije.webp',
    period: { sr: '7 mjeseci', en: '7 months' },
    result: { sr: '−10 kg', en: '−10 kg' }
  },
  {
    before: 'images/transformacije/transformacija-4-prije.webp',
    after: 'images/transformacije/transformacija-4-poslije.webp',
    period: { sr: '3 mjeseca', en: '3 months' },
    result: { sr: '+10 kg', en: '+10 kg' }
  },
  {
    before: 'images/transformacije/transformacija-5-prije.webp',
    after: 'images/transformacije/transformacija-5-poslije.webp',
    period: { sr: '6 mjeseci', en: '6 months' },
    result: { sr: '−11 kg', en: '−11 kg' }
  },
  {
    before: 'images/transformacije/transformacija-6-prije.webp',
    after: 'images/transformacije/transformacija-6-poslije.webp',
    period: { sr: '3 mjeseca', en: '3 months' },
    result: { sr: '+1 kg', en: '+1 kg' },
    detail: { sr: 'Zategnuto tijelo', en: 'A toned body' }
  },
  {
    before: 'images/transformacije/transformacija-7-prije.webp',
    after: 'images/transformacije/transformacija-7-poslije.webp',
    period: { sr: '2 mjeseca', en: '2 months' },
    result: { sr: '−5 kg', en: '−5 kg' },
    detail: { sr: '60+ godina', en: 'Age 60+' }
  },
  {
    before: 'images/transformacije/transformacija-8-prije.webp',
    after: 'images/transformacije/transformacija-8-poslije.webp',
    period: { sr: '3 mjeseca', en: '3 months' },
    detail: { sr: '39 godina · troje djece · dva posla', en: 'Age 39 · 3 kids · 2 jobs' }
  }
];

// ===== Lokacije =====
// map: link na Google Maps; kartica tada otvara mapu u novom tabu.
const LOCATIONS = [
  {
    name: { sr: 'Bregovački bazen', en: 'Bregovački bazen' },
    place: { sr: 'Trebinje', en: 'Trebinje' },
    note: { sr: 'Treninzi uživo', en: 'In-person training' },
    map: 'https://maps.app.goo.gl/M5jqAGuiTdX4imGPA'
  },
  {
    name: { sr: 'Dom mladih', en: 'Dom mladih' },
    place: { sr: 'Trebinje', en: 'Trebinje' },
    note: { sr: 'Treninzi uživo', en: 'In-person training' },
    map: 'https://maps.app.goo.gl/Pm7R3fqBqetHPowz8'
  },
  {
    name: { sr: 'Srbija', en: 'Serbia' },
    place: { sr: 'Uskoro', en: 'Coming soon' },
    note: { sr: 'Treninzi uživo', en: 'In-person training' }
  },
  {
    name: { sr: 'Online', en: 'Online' },
    place: { sr: 'Bilo gdje', en: 'Anywhere' },
    note: { sr: 'Treniraš gdje ti odgovara', en: 'Train wherever suits you' }
  }
];

// ===== Upitnik za prijavu =====
// Drugi korak prijave se crta iz ove liste, pa se pitanja menjaju samo
// ovde. type: 'choice' (jedan odgovor), 'multi' (jedan ili više), 'line'
// (kratak odgovor u jednom redu) ili 'text' (slobodan unos, više redova).
// Pitanje 'nivo' dobija odgovore iz LEVELS.
const JOIN_QUESTIONS = [
  {
    id: 'cilj',
    type: 'multi',
    required: true,
    label: { sr: 'Koji su ti ciljevi?', en: 'What are your goals?' },
    options: [
      { value: 'misic', label: { sr: 'Izgraditi mišić', en: 'Build muscle' } },
      { value: 'salo', label: { sr: 'Istopiti salo', en: 'Melt fat' } },
      { value: 'definicija', label: { sr: 'Izdefinisati tijelo', en: 'Define my body' } },
      { value: 'energija', label: { sr: 'Više energije i kondicije', en: 'More energy and conditioning' } },
      { value: 'zdravlje', label: { sr: 'Očuvati zdravlje', en: 'Stay healthy' } },
      { value: 'funkcionalnost', label: { sr: 'Funkcionalnost u realnom životu', en: 'Strength for everyday life' } }
    ]
  },
  {
    id: 'nivo',
    type: 'choice',
    required: true,
    label: { sr: 'Koji nivo ti odgovara?', en: 'Which level suits you?' },
    options: 'levels'
  },
  {
    id: 'vrijeme',
    type: 'choice',
    required: true,
    label: { sr: 'Koliko vremena imaš za trening?', en: 'How much time do you have per session?' },
    options: [
      { value: '30', label: { sr: '30 minuta', en: '30 minutes' } },
      { value: '45', label: { sr: '45 minuta', en: '45 minutes' } },
      { value: '60', label: { sr: '60 minuta', en: '60 minutes' } }
    ]
  },
  {
    id: 'kettlebell',
    type: 'choice',
    required: true,
    label: { sr: 'Imaš li kettlebell?', en: 'Do you have kettlebells?' },
    options: [
      { value: 'dva', label: { sr: 'Da, dva', en: 'Yes, two' } },
      { value: 'jedan', label: { sr: 'Da, jedan', en: 'Yes, one' } },
      { value: 'nema', label: { sr: 'Nemam još', en: 'Not yet' } }
    ]
  },
  {
    id: 'grad',
    type: 'line',
    required: true,
    label: { sr: 'Gdje živiš?', en: 'Where do you live?' },
    placeholder: { sr: 'Grad, npr. Trebinje', en: 'City, e.g. Trebinje' }
  },
  {
    id: 'mjesto',
    type: 'choice',
    required: true,
    label: { sr: 'Gdje ti odgovara da treniraš?', en: 'Where would you like to train?' },
    options: [
      { value: 'kuca', label: { sr: 'Kod kuće', en: 'At home' } },
      { value: 'napolju', label: { sr: 'Napolju', en: 'Outdoors' } },
      { value: 'teretana', label: { sr: 'Teretana', en: 'Gym' } },
      { value: 'kombinovano', label: { sr: 'Kombinovano', en: 'A mix' } }
    ]
  },
  {
    id: 'napomena',
    type: 'text',
    required: false,
    label: { sr: 'Povrede, zdravstvena ograničenja ili napomene', en: 'Injuries, health limitations or notes' },
    placeholder: { sr: 'Npr. bol u leđima, insulinska rezistencija, anemija…', en: 'E.g. back pain, insulin resistance, anaemia…' },
    // Podaci o zdravlju: upisivanjem posetilac daje saglasnost (vidi privatnost.html).
    hint: {
      sr: 'Ako upišeš, pristaješ da trener ove podatke koristi samo za tvoj plan.',
      en: 'If you fill this in, you agree that the coach uses it only for your plan.'
    }
  }
];

// Odgovor "još ne znam" za pitanja čiji odgovori dolaze iz podataka.
const UNSURE_OPTION = { value: 'ne-znam', label: { sr: 'Ne znam', en: 'Not sure' } };

// Odgovori za pitanje, sa rešenim izvorima iz podataka.
function questionOptions(q) {
  if (q.options === 'levels') {
    return LEVELS.map(l => ({ value: l.id, label: l.name })).concat(UNSURE_OPTION);
  }
  return q.options || [];
}

// ===== Linkovi =====
// Jedan oblik adrese za svaku stranicu, da se linkovi nikad ne razilaze.
// Relativni su, pa sajt radi i na domenu i u podfolderu.
const LEVEL_URL_PARAM = 'n';

function levelHref(id) {
  return 'nivo?' + LEVEL_URL_PARAM + '=' + encodeURIComponent(id);
}

// Prijava se uvek otvara na početnoj stranici; stranica nivoa šalje ovamo
// sa izabranim nivoom.
function joinHref(opts) {
  const params = new URLSearchParams();
  params.set('prijava', '1');
  if (opts && opts.level) params.set('nivo', opts.level);
  if (opts && opts.source) params.set('izvor', opts.source);
  return './?' + params.toString();
}

// ===== Metapodaci za pretragu =====
const absUrl = href => SITE_ORIGIN + String(href).replace(/^\.?\//, '');

function setCanonical(href) {
  let el = document.querySelector('link[rel="canonical"]');
  if (!el) {
    el = document.createElement('link');
    el.rel = 'canonical';
    document.head.appendChild(el);
  }
  el.href = absUrl(href);
}

function setMeta(selector, value) {
  const el = document.querySelector(selector);
  if (el) el.setAttribute('content', value);
}

// Zamenjuje blok koji je stranica ranije upisala, da ih nikad ne bude dva.
function setPageJsonLd(data) {
  const previous = document.getElementById('pageJsonLd');
  if (previous) previous.remove();
  const el = document.createElement('script');
  el.type = 'application/ld+json';
  el.id = 'pageJsonLd';
  el.textContent = JSON.stringify(data);
  document.head.appendChild(el);
}

const ORG_ID = SITE_ORIGIN + '#organization';
const PROVIDER = { '@type': 'Organization', '@id': ORG_ID, name: BRAND, url: SITE_ORIGIN };

// "30 min" -> "PT30M", 56 -> "PT56S": trajanja kako ih schema.org traži.
const isoMinutes = text => 'PT' + parseInt(text, 10) + 'M';
const isoSeconds = secs => 'PT' + Math.round(secs) + 'S';

// Ko stoji iza sajta, za pretraživače: organizacija, osnivač, sajt, usluga
// i lokacije. Sve iz podataka u ovom fajlu, da se ne razilazi sa stranicom.
function siteJsonLd() {
  const founder = {
    '@type': 'Person',
    '@id': SITE_ORIGIN + '#marko',
    name: 'Marko Simović',
    jobTitle: 'Osnivač AthLean Fast',
    image: absUrl('images/trener.jpg'),
    sameAs: [CONTACT.instagram.url],
    worksFor: { '@id': ORG_ID }
  };
  const places = LOCATIONS.filter(l => l.map).map(l => ({
    '@type': 'Place',
    name: l.name.sr + ', ' + l.place.sr,
    hasMap: l.map,
    address: { '@type': 'PostalAddress', addressLocality: l.place.sr, addressCountry: 'BA' }
  }));
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Organization',
        '@id': ORG_ID,
        name: BRAND,
        url: SITE_ORIGIN,
        logo: { '@type': 'ImageObject', url: absUrl('images/logo-stacked.png'), width: 900, height: 682 },
        image: absUrl('images/og-share.jpg'),
        description: 'Sistem treninga sa vlastitim tijelom i kettlebellom. Online mentorstvo: plan ishrane, plan treninga, baza vježbi i podrška trenera 24/7.',
        email: CONTACT.email,
        telephone: CONTACT.phoneHref,
        sameAs: [CONTACT.instagram.url],
        founder: { '@id': founder['@id'] },
        location: places,
        areaServed: [{ '@type': 'Country', name: 'Bosna i Hercegovina' }, { '@type': 'Country', name: 'Srbija' }],
        contactPoint: {
          '@type': 'ContactPoint',
          contactType: 'customer service',
          telephone: CONTACT.phoneHref,
          email: CONTACT.email,
          availableLanguage: ['sr', 'en']
        }
      },
      founder,
      {
        '@type': 'WebSite',
        '@id': SITE_ORIGIN + '#website',
        url: SITE_ORIGIN,
        name: BRAND,
        inLanguage: 'sr',
        publisher: { '@id': ORG_ID }
      },
      {
        '@type': 'Service',
        name: 'Online mentorstvo AthLean Fast',
        serviceType: 'Online fitnes mentorstvo',
        description: 'Plan treninga sa kettlebellom i vlastitim tijelom, plan ishrane, baza vježbi i podrška trenera 24/7, za početni, srednji i napredni nivo.',
        provider: { '@id': ORG_ID },
        areaServed: ['Bosna i Hercegovina', 'Srbija'],
        availableChannel: { '@type': 'ServiceChannel', serviceUrl: SITE_ORIGIN }
      }
    ]
  };
}
