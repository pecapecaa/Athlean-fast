// ===== Level page =====
// One page for every level: the id arrives as ?n=<id> and every section is
// written from data.js, so a level is described in exactly one place.

const FOCUS_LABELS = {
  snaga: 'Snaga',
  kondicija: 'Kondicija',
  tehnika: 'Tehnika',
  mobilnost: 'Mobilnost',
  intenzitet: 'Intenzitet'
};

// A word beside each bar, because "4 / 5" says little on its own.
const FOCUS_WORDS = ['', 'Osnovno', 'Umjereno', 'Srednje', 'Visoko', 'Maksimalno'];

function focusBar(key, value) {
  if (!value) return '';
  const dots = Array.from({ length: 5 }, (_, i) =>
    '<span class="wp-dot' + (i < value ? ' wp-dot--on' : '') + '"></span>').join('');
  return '<div class="wp-bar" role="img" aria-label="' + FOCUS_LABELS[key] + ': ' + value + ' od 5">'
    + '<div class="wp-bar-head">'
    + '<span class="wp-bar-label">' + FOCUS_LABELS[key] + '</span>'
    + '<span class="wp-bar-word">' + FOCUS_WORDS[value] + '</span>'
    + '</div>'
    + '<div class="wp-dots" aria-hidden="true">' + dots + '</div>'
    + '</div>';
}

// The clip when there is one, otherwise its poster.
// The clip waits on its first frame under one large play button (the whole
// picture is the button); the player's own controls come once it plays.
function stageMedia(level) {
  const name = esc(level.name.sr);
  if (level.video) {
    return '<video id="wpVideo" src="' + esc(level.video) + '" poster="' + esc(level.poster) + '"'
      + ' playsinline preload="metadata" aria-label="Primjer treninga: ' + name + '"></video>'
      + '<button type="button" class="wp-play" id="wpPlay" aria-label="Pusti primjer treninga: ' + name + '">'
      + ICONS.play + '</button>';
  }
  return '<img src="' + esc(level.poster) + '" alt="Primjer treninga: ' + name + '">';
}

function render(level, detail) {
  const name = level.name.sr;
  document.title = name + ': primjer treninga | ' + BRAND;
  const description = level.desc.sr;
  setMeta('meta[name="description"]', description);
  setMeta('meta[property="og:title"]', name + ': primjer treninga | ' + BRAND);
  setMeta('meta[property="og:description"]', description);
  setCanonical(levelHref(level.id));

  // For search engines: the page is a sample exercise plan for one level,
  // with its video (Google can show it as a video result) and the way back
  // to the home page. Only facts the data actually holds are emitted.
  const url = absUrl(levelHref(level.id));
  const moves = detail.workout.filter(m => m.dose).map(m => m.name);
  const reps = detail.workout.map(m => parseInt(m.dose, 10)).filter(n => n > 0);
  const clipLd = level.video && level.videoSeconds && level.videoDate ? {
    '@type': 'VideoObject',
    '@id': url + '#video',
    name: BRAND + ': ' + name + ', primjer treninga',
    description: description + ' Vježbe redom: ' + moves.join(', ') + '.',
    thumbnailUrl: [absUrl(level.poster), absUrl(level.thumb || level.poster)],
    contentUrl: absUrl(level.video),
    uploadDate: level.videoDate + 'T12:00:00+01:00',
    duration: isoSeconds(level.videoSeconds),
    inLanguage: 'sr',
    publisher: PROVIDER
  } : null;
  setPageJsonLd({
    '@context': 'https://schema.org',
    '@graph': [
      Object.assign({
        '@type': 'ExercisePlan',
        '@id': url + '#plan',
        name: BRAND + ': ' + name,
        description: description,
        url: url,
        image: absUrl(level.poster),
        inLanguage: 'sr',
        activityDuration: isoMinutes(level.duration),
        exerciseType: 'Kettlebell: ' + moves.join(', '),
        provider: PROVIDER
      }, reps.length ? { repetitions: reps[0] } : {}, clipLd ? { video: { '@id': clipLd['@id'] } } : {}),
      clipLd,
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: BRAND, item: SITE_ORIGIN },
          { '@type': 'ListItem', position: 2, name: name, item: url }
        ]
      }
    ].filter(Boolean)
  });

  document.getElementById('wpStage').innerHTML = stageMedia(level);
  document.getElementById('wpStep').textContent = 'Nivo ' + level.step;
  document.getElementById('wpName').textContent = name;
  document.getElementById('wpSubtitle').textContent = level.subtitle.sr;
  document.getElementById('wpLead').textContent = detail.lead;

  document.getElementById('wpFacts').innerHTML = [
    ['Trajanje', level.duration],
    ['Oprema', level.equipment.sr]
  ].map(([k, v]) => '<div class="wp-fact"><dt>' + k + '</dt><dd>' + esc(v) + '</dd></div>').join('');

  // "4 ponavljanja" reads as a figure at the end of the row: "4×" large,
  // the word small beneath (the "×" is only drawn, a screen reader says
  // "4 ponavljanja"). Anything else ("10 min", "3 × 12") stays one line.
  const doseHtml = dose => {
    if (!dose) return '';
    const m = /^(\d+(?:[–-]\d+)?)\s+([^\d×]+)$/.exec(dose);
    return m
      ? '<span class="wp-step-dose wp-step-dose--figure"><b>' + esc(m[1])
        + '<span aria-hidden="true">×</span></b><small>' + esc(m[2]) + '</small></span>'
      : '<span class="wp-step-dose">' + esc(dose) + '</span>';
  };

  document.getElementById('wpWorkout').innerHTML = detail.workout.map((move, i) =>
    '<li class="wp-step">'
    + '<span class="wp-step-no">' + String(i + 1).padStart(2, '0') + '</span>'
    + '<span><span class="wp-step-name">' + esc(move.name) + '</span>'
    + (move.note ? '<span class="wp-step-note">' + esc(move.note) + '</span>' : '') + '</span>'
    + doseHtml(move.dose)
    + '</li>').join('');

  // How the sample is done (AMRAP 20), right under the moves.
  const format = document.getElementById('wpFormat');
  if (detail.format) {
    format.innerHTML = '<p class="wp-format-name">' + esc(detail.format.name) + '</p>'
      + (detail.format.full ? '<p class="wp-format-full">' + esc(detail.format.full) + '</p>' : '')
      + '<p class="wp-format-text">' + esc(detail.format.text) + '</p>';
    format.hidden = false;
  }

  document.getElementById('wpForYou').innerHTML = detail.forYou
    .map(line => '<li>' + ICONS.check + '<span>' + esc(line) + '</span></li>').join('');
  document.getElementById('wpNotForYou').innerHTML =
    '<span class="wp-honest-label">Nije za tebe ako</span><p>' + esc(detail.notForYou) + '</p>';

  document.getElementById('wpFocusTitle').textContent = name;
  document.getElementById('wpFocus').innerHTML = Object.keys(FOCUS_LABELS)
    .map(key => focusBar(key, detail.focus[key])).join('');

  document.getElementById('wpRelated').innerHTML = LEVELS
    .filter(l => l.id !== level.id)
    .map(l => levelCardHtml(l, 'sr')).join('');
  watchPhotos(document.getElementById('wpRelated'));

  document.getElementById('wpStickyName').textContent = name;
  setJoinLinks({ level: level.id });

  const video = document.getElementById('wpVideo');
  if (video) {
    video.addEventListener('play', () => clEvent('video_pusten'), { once: true });
    wirePlay(video, document.getElementById('wpPlay'));
  }

  document.getElementById('levelArticle').hidden = false;
}

// If the clip cannot be loaded (no connection, the server down), the cover
// stays with a short note and the button tries again: never a dead player.
function wirePlay(video, button) {
  if (!button) return;
  const note = document.createElement('p');
  note.className = 'wp-clip-note';
  note.setAttribute('role', 'status');
  note.hidden = true;
  note.textContent = 'Video trenutno ne može da se učita. Pritisni da pokušaš ponovo.';
  video.parentElement.appendChild(note);
  const failed = () => {
    video.controls = false;
    button.hidden = false;
    note.hidden = false;
  };

  button.addEventListener('click', () => {
    note.hidden = true;
    if (video.error) video.load();
    video.controls = true;
    const attempt = video.play();
    // Refused for autoplay rules or interrupted is not a failure; the rest is.
    if (attempt && attempt.catch) {
      attempt.catch(err => {
        if (!err || (err.name !== 'NotAllowedError' && err.name !== 'AbortError')) failed();
      });
    }
    button.hidden = true;
  });
  video.addEventListener('error', failed);
  video.addEventListener('play', () => { video.controls = true; button.hidden = true; note.hidden = true; });
  video.addEventListener('ended', () => { button.hidden = false; });
}

// On a phone the quick-contact buttons sit over the clip's own controls
// (full screen, sound), so they step aside while the clip is on screen.
function fabsAsideOfClip() {
  const stage = document.getElementById('wpStage');
  if (!stage || !('IntersectionObserver' in window)) return;
  new IntersectionObserver(([e]) => {
    document.body.classList.toggle('clip-in-view', e.isIntersecting);
  }, { threshold: 0.25 }).observe(stage);
}

// The focus bars fill in when the section is reached.
function measureOnScroll() {
  const el = document.getElementById('wpFocus');
  if (!el) return;
  if (REDUCED_MOTION || !('IntersectionObserver' in window)) {
    el.classList.add('is-measured');
    return;
  }
  new IntersectionObserver((entries, obs) => {
    if (entries[0].isIntersecting) {
      el.classList.add('is-measured');
      obs.disconnect();
    }
  }, { threshold: 0.3 }).observe(el);
}

document.addEventListener('DOMContentLoaded', () => {
  safely('meni', wireNav);
  const id = new URLSearchParams(location.search).get(LEVEL_URL_PARAM);
  const level = LEVELS.find(l => l.id === id);
  const detail = level ? LEVEL_DETAILS[level.id] : null;

  if (!level || !detail) {
    showNotFound('levelNotFound', 'Nivo nije pronađen');
    return;
  }

  clTag('stranica_nivoa', level.id);
  clEvent('nivo_otvoren');
  // Every step on its own (safely, components.js). The "Pridruži se" links
  // work even if all of them fail: they are plain links in the HTML.
  safely('sadrzaj', () => render(level, detail));
  safely('traka-prijave', stickyJoinBar);
  safely('putokaz', wireRail);
  safely('uvod', heroReveal);
  safely('napredak', scrollChrome);
  safely('fokus', measureOnScroll);
  safely('dugmad', fabsAsideOfClip);
  safely('animacije', () => arrivals(['.wp-format', '.wp-honest', '.wp-note', '.wp-related-more'], ['#wpWorkout', '#wpForYou', '#wpRelated']));

  safely('skrol', () => document.querySelectorAll('[data-scroll]').forEach(a => {
    a.addEventListener('click', e => {
      const target = document.getElementById(a.dataset.scroll);
      if (!target) return;
      e.preventDefault();
      target.scrollIntoView({ behavior: REDUCED_MOTION ? 'auto' : 'smooth' });
    });
  }));
});
