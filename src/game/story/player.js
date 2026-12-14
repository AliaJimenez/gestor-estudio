/*
 * Animated vertical story player (reel-like), ported from the "Estudio jugando" prototype,
 * where it was checked on all 63 stories. Plain DOM on purpose: it runs full screen, outside React.
 * Narration: voices/<story>/es/<n>.mp3 recorded in advance, with word timings in <n>.json for
 * karaoke subtitles; the device voice reads the text when a recording is missing.
 */
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export const UI = { yes: 'APROBADO', no: 'DETENIDO', skip: 'Saltar historia', start: 'Empezar el nivel', done: 'Terminar', mute: 'Silenciar', unmute: 'Activar voz', paused: 'En pausa' };

/** Story ready to play: Spanish narration, subtitles in Spanish or English. */
export function prepare(unit, story, capLang, last) {
  return {
    id: story.id, title: story.title, badge: unit.badge, lang: 'es', capLang, endLabel: last,
    scenes: story.scenes.map((sc, n) => ({ ...sc, n: n + 1, caption: capLang === 'en' ? sc.en : sc.say })),
  };
}

/** Bit, the TypeScript inspector robot. Moods change the eyes and the mouth. */
const BOT = (badge, mood = 'feliz', cls = 'bot') => {
  const eyes = {
    feliz: '<path d="M44 66 q6 -8 12 0 M64 66 q6 -8 12 0" stroke="#ffd978" stroke-width="4" fill="none" stroke-linecap="round"/>',
    sorprendida: '<circle cx="50" cy="65" r="7" fill="#ffd978"/><circle cx="70" cy="65" r="7" fill="#ffd978"/>',
    triste: '<circle cx="50" cy="67" r="4.5" fill="#ffd978"/><circle cx="70" cy="67" r="4.5" fill="#ffd978"/>',
    pensando: '<circle cx="50" cy="65" r="5" fill="#ffd978"/><path d="M64 65 h12" stroke="#ffd978" stroke-width="4" stroke-linecap="round"/>',
  }[mood] || '';
  const mouth = mood === 'triste' ? 'M50 92 Q60 85 70 92' : mood === 'sorprendida' ? 'M56 89 a4 4 0 1 0 8 0 a4 4 0 1 0 -8 0' : 'M50 88 Q60 95 70 88';
  return `<svg class="${cls}" viewBox="0 0 120 120" aria-hidden="true">
  <ellipse cx="60" cy="113" rx="34" ry="6" fill="rgba(0,0,0,.35)"/>
  <rect x="28" y="42" width="64" height="62" rx="20" fill="#4fd1c9"/>
  <rect x="36" y="54" width="48" height="22" rx="11" fill="#0b1a1c"/>${eyes}
  <path d="${mouth}" stroke="#0b1a1c" stroke-width="3.5" fill="none" stroke-linecap="round"/>
  <path d="M22 44 Q60 12 98 44 Z" fill="#1561b8"/>
  <rect x="44" y="25" width="32" height="13" rx="3" fill="#fff"/>
  <text x="60" y="35.5" text-anchor="middle" font-size="10" font-weight="700" fill="#1561b8" font-family="Arial,sans-serif">${esc(badge)}</text>
  <circle cx="99" cy="80" r="11" fill="none" stroke="#ffd978" stroke-width="4"/><path d="M106 88 L114 97" stroke="#ffd978" stroke-width="5" stroke-linecap="round"/>
</svg>`;
};

/** Lía, the protagonist of the series (a junior developer). */
const LIA = (mood = 'feliz') => {
  const eyes = mood === 'sorprendida'
    ? '<circle cx="50" cy="58" r="4" fill="#1a1410"/><circle cx="70" cy="58" r="4" fill="#1a1410"/>'
    : mood === 'pensando'
      ? '<circle cx="50" cy="58" r="3" fill="#1a1410"/><path d="M66 58 h8" stroke="#1a1410" stroke-width="3" stroke-linecap="round"/>'
      : '<path d="M46 58 q4 -5 8 0 M66 58 q4 -5 8 0" stroke="#1a1410" stroke-width="3" fill="none" stroke-linecap="round"/>';
  const mouth = mood === 'sorprendida' ? '<ellipse cx="60" cy="74" rx="4" ry="5" fill="#6b2a1c"/>'
    : mood === 'pensando' ? '<path d="M54 74 h12" stroke="#6b2a1c" stroke-width="3" stroke-linecap="round"/>'
    : '<path d="M52 71 Q60 79 68 71" stroke="#6b2a1c" stroke-width="3" fill="none" stroke-linecap="round"/>';
  return `<svg class="char" viewBox="0 0 120 150" aria-hidden="true">
  <circle cx="60" cy="16" r="13" fill="#2b1d16"/>
  <path d="M22 150 Q22 100 60 98 Q98 100 98 150 Z" fill="#0b8a8f"/>
  <path d="M48 98 L60 116 L72 98" fill="#e9f1f4"/>
  <circle cx="60" cy="60" r="32" fill="#c68a5e"/>
  <path d="M28 60 Q28 24 60 24 Q92 24 92 60 Q86 40 60 38 Q34 40 28 60 Z" fill="#2b1d16"/>${eyes}${mouth}
  <circle cx="44" cy="68" r="4" fill="#e8907a" opacity=".55"/><circle cx="76" cy="68" r="4" fill="#e8907a" opacity=".55"/>
</svg>`;
};

const PROPS = {
  telefono: (s) => `<div class="phone ring"><b>${esc((s.bubble || ['Llamada'])[0])}</b><span>llamando…</span></div>`,
  laptop: () => '<div class="laptop"><span>crawler.ts</span></div>',
  reloj: (s) => `<div class="clock">${esc(s.label || '')}</div>`,
  mensaje: (s) => `<div class="phone"><span>${esc(s.label || '')}</span></div>`,
};

/** The mascot's mood for a scene, so Bit reacts to what is happening. */
const moodFor = (s) => s.k === 'hook' || s.k === 'cliff' ? 'sorprendida'
  : s.k === 'code' && s.ok === false ? 'triste'
  : s.k === 'table' || s.k === 'steps' || s.k === 'flow' || s.k === 'vs' ? 'pensando' : 'feliz';

const SCENE_BG = ['#40221d', '#0f2a3a', '#0f3a33', '#16304d', '#3a3015', '#2b2238'];
const d = (sec) => `style="animation-delay:${sec}s"`;

/** Scene templates. Each returns HTML from the scene's own fields. */
const SCENES = {
  hook: (s) => `${s.sub ? `<p class="eyebrow rise">${esc(s.sub)}</p>` : ''}<h2 class="hooktitle rise">${esc(s.t)}</h2>
    <div class="sticker rise" ${d(0.3)}>${esc(s.big)}</div>
    ${s.result ? `<div class="res shakey" ${d(1.2)}>${esc(s.result)}</div>` : ''}`,
  chaos: (s) => `<h2 class="rise">${esc(s.t)}</h2>
    <div class="boxes">${[0, 1].map((b) => `<div class="box">${s.items.filter((_, i) => i % 2 === b).map((it, i) => `<span class="item fly" ${d(0.5 + i * 0.6 + b * 0.3)}>${esc(it)}</span>`).join('')}</div>`).join('')}</div>
    <p class="rise" ${d(2.4)}>${esc(s.sub)}</p>`,
  boxes: (s) => `<h2 class="rise">${esc(s.t)}</h2>
    <div class="boxes">${s.boxes.map(([tag, it], i) => `<div class="box"><span class="tag">${esc(tag)}</span><span class="item ${s.stamp === 'no' && i > 0 ? 'bounce' : 'fly'}" ${d(0.8 + i * 0.6)}>${esc(it)}</span></div>`).join('')}</div>
    ${s.stamp ? `<span class="stamp ${s.stamp}" ${d(2.6)}>${s.stamp === 'yes' ? UI.yes : UI.no}</span>` : ''}`,
  code: (s) => `<h2 class="rise">${esc(s.t)}</h2>
    ${s.box ? `<div class="boxes"><div class="box"><span class="tag">${esc(s.box[0])}</span><span class="item bounce" ${d(2.2)}>${esc(s.box[1])}</span></div></div>` : ''}
    <div class="term" data-type="${esc(JSON.stringify(s.lines))}"></div>
    ${s.ok === true || s.ok === false ? `<span class="stamp ${s.ok ? 'yes' : 'no'}" data-later hidden>${s.ok ? UI.yes : UI.no}</span>` : ''}
    ${s.sub ? `<p data-later hidden style="margin:0">${esc(s.sub)}</p>` : ''}`,
  vs: (s) => `<h2 class="rise">${esc(s.t)}</h2><div class="vs">
    ${[['bad', s.a], ['good', s.b]].map(([cls, side], i) => `<div class="${cls} rise" ${d(0.4 + i * 0.9)}>
      <h3>${esc(side.name)}</h3>${side.lines.map((l) => `<p>${esc(l)}</p>`).join('')}</div>`).join('')}</div>`,
  carton: (s) => `<h2 class="rise">${esc(s.t)}</h2><span class="tagline">${esc(s.tag)}</span>
    <div class="carton">${[0, 1, 2, 3].map((i) => `<span>${s.items[i] ? `<span class="item fly" ${d(0.6 + i * 0.5)}>${esc(s.items[i])}</span>` : ''}</span>`).join('')}</div>
    <span class="item bounce" ${d(2.4)} style="background:#ffab9e">${esc(s.intruder)}</span>`,
  flow: (s) => `<h2 class="rise">${esc(s.t)}</h2><div class="flow">${s.nodes.map((nd, i) => `${i ? `<span class="arrow rise" ${d(0.4 + i * 0.8)} aria-hidden="true"></span>` : ''}<div class="fnode rise" ${d(0.3 + i * 0.8)}>${esc(nd)}</div>`).join('')}
    <span class="packet" style="--steps:${s.nodes.length - 1};animation-delay:${0.6 + s.nodes.length * 0.8}s" aria-hidden="true"></span></div>`,
  steps: (s) => `<h2 class="rise">${esc(s.t)}</h2><div class="steps">${s.steps.map((st, i) => `<div class="rise" ${d(0.5 + i * 0.9)}><b>${i + 1}</b>${esc(st)}</div>`).join('')}</div>`,
  chat: (s) => {
    const who = [...new Set(s.msgs.map(([w]) => w))];
    return `<h2 class="rise">${esc(s.t)}</h2><div class="chat">${s.msgs.map(([w, txt], i) => `<div class="msg ${who.indexOf(w) % 2 ? 'r' : 'l'} rise" ${d(0.5 + i * 1.1)}><b>${esc(w)}</b>${esc(txt)}</div>`).join('')}</div>`;
  },
  table: (s) => `<h2 class="rise">${esc(s.t)}</h2><div class="stable"><table><thead><tr>${s.cols.map((c) => `<th>${esc(c)}</th>`).join('')}</tr></thead>
    <tbody>${s.rows.map((r, i) => `<tr class="rise ${(s.hl || []).includes(i) ? 'hl' : ''}" ${d(0.5 + i * 0.6)}>${r.map((c) => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`,
  set: (s, badge) => `<div class="room ${s.place === 'dia' ? 'day' : 'night'}">
      <div class="window"><i></i></div><div class="lamp"></div>
      ${s.bubble ? `<div class="bubble rise" ${d(0.6)}><b>${esc(s.bubble[0])}</b>${esc(s.bubble[1])}</div>` : ''}
      <div class="cast">${s.cast.map(([who, mood], i) => `<div class="actor ${i ? 'pop' : 'rise'}" ${d(0.2 + i * 1.2)}>${who === 'bit' ? BOT(badge, mood, 'char') : LIA(mood)}<small>${who === 'bit' ? 'Bit' : who === 'lia' ? 'Lía' : esc(who)}</small></div>`).join('')}</div>
      ${s.prop ? `<div class="prop rise" ${d(0.9)}>${PROPS[s.prop](s)}</div>` : ''}
      <div class="desk"></div>
    </div><h2 class="settitle">${esc(s.t)}</h2>`,
  cliff: (s) => `<p class="eyebrow rise">${esc(s.t)}</p><div class="glitch" data-text="${esc(s.big)}">${esc(s.big)}</div><p class="rise" ${d(1.4)}>${esc(s.sub)}</p>`,
  recap: (s) => `<h2 class="rise">${esc(s.t)}</h2><div class="recap">${s.bullets.map((b, i) => `<div class="rise" ${d(0.5 + i * 0.7)}>${esc(b)}</div>`).join('')}</div>`,
};

const reducedMotion = () => window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function pickVoiceFor(lang) {
  try {
    const voices = speechSynthesis.getVoices();
    const prefs = lang === 'en' ? ['en-US', 'en-GB'] : ['es-US', 'es-MX', 'es-419', 'es-ES'];
    return prefs.map((l) => voices.find((v) => v.lang.replace('_', '-') === l)).find(Boolean) ||
      voices.find((v) => v.lang.toLowerCase().startsWith(lang)) || null;
  } catch { return null; }
}

export function playStory(story, opts) {
  const { onDone, base = './', onMute = () => {} } = opts;
  const stage = document.createElement('div');
  stage.className = 'stage';
  document.body.appendChild(stage);
  const n = story.scenes.length;
  let i = 0, token = 0, timers = [], paused = false, holdTimer = null, held = false;
  let muted = !!opts.muted;
  const canSpeak = 'speechSynthesis' in window;
  const ui = UI;
  let audio = null;

  stage.innerHTML = `<div class="reel" id="reel" role="region" aria-label="Historia: ${esc(story.title)}">
    <div class="segs">${story.scenes.map(() => '<span><i></i></span>').join('')}</div>
    <div class="rtop"><div class="who"><span class="av">${esc(story.badge)}</span><span>${esc(story.title)}</span></div>
      <button class="rbtn" id="mute" aria-pressed="${muted}" style="width:auto;padding:0 8px">${muted ? ui.unmute : ui.mute}</button>
      <button class="rbtn" id="close" aria-label="Cerrar historia">✕</button></div>
    <div class="scene" id="scene"></div>
    <button class="tapzone l" id="tl" aria-label="Escena anterior"></button>
    <button class="tapzone r" id="tr" aria-label="Escena siguiente"></button>
    <div class="mascot" id="mascot" aria-hidden="true"></div>
    <p class="cap kara" id="cap" aria-live="off"></p>
    <p class="sr-only" id="capfull" aria-live="polite"></p>
    <div class="rfoot" id="rfoot"></div>
  </div>`;
  const reel = stage.querySelector('#reel'), scene = stage.querySelector('#scene'), cap = stage.querySelector('#cap'), rfoot = stage.querySelector('#rfoot');
  const mascot = stage.querySelector('#mascot'), capFull = stage.querySelector('#capfull');
  let raf = 0;
  const bars = [...stage.querySelectorAll('.segs i')];

  const clear = () => {
    timers.forEach((t) => clearTimeout(t)); timers = [];
    try { speechSynthesis.cancel(); } catch {}
    if (audio) { audio.onended = audio.onerror = audio.onloadedmetadata = null; audio.pause(); audio = null; }
    cancelAnimationFrame(raf);
  };

  /** Words of the subtitles with their times (seconds): exact from ElevenLabs when available, else spread by length. */
  function timeline(text, durSec, exact) {
    if (exact) return exact.map(([w, st, en]) => ({ w, s: st, e: en }));
    const tokens = text.split(/\s+/).filter(Boolean);
    const total = tokens.reduce((n, t) => n + t.length + 1, 0);
    let t = 0;
    return tokens.map((w) => { const len = (durSec * (w.length + 1)) / total; const o = { w, s: t, e: t + len }; t += len; return o; });
  }
  /** 2-4 words per subtitle, cut after punctuation, like reels. */
  function chunks(words) {
    const out = [];
    let cur = [];
    for (const w of words) {
      cur.push(w);
      if (cur.length >= 3 || /[.,;:?!…»]$/.test(w.w)) { out.push(cur); cur = []; }
    }
    if (cur.length) out.push(cur);
    return out.map((ws) => ({ s: ws[0].s, words: ws }));
  }
  /** Words worth highlighting: terms shown on screen and numbers. */
  function keywords(s) {
    const visible = [s.t, s.big, s.result, s.sub, ...(s.lines || []), ...(s.steps || []), ...(s.bullets || []), ...(s.nodes || []),
      ...(s.boxes || []).flat(), ...(s.cols || []), s.a && s.a.name, s.b && s.b.name].filter(Boolean).join(' ');
    return new Set(visible.toLowerCase().split(/[^a-záéíóúñü0-9_$]+/i).filter((w) => w.length >= 4));
  }
  const norm = (w) => w.toLowerCase().replace(/[^a-záéíóúñü0-9_$]/gi, '');

  /** Shows the subtitle chunk for the current time of the voice. */
  function runCaptions(s, getTime, durSec, exact) {
    const text = story.capLang === 'en' ? s.en : s.say;
    const list = chunks(timeline(text, durSec, story.capLang === 'en' ? null : exact));
    const kw = keywords(s);
    let shown = -1;
    cancelAnimationFrame(raf);
    const tick = () => {
      const t = getTime();
      let idx = 0;
      while (idx + 1 < list.length && list[idx + 1].s <= t) idx++;
      if (idx !== shown) {
        shown = idx;
        cap.innerHTML = list[idx].words.map((w) => {
          const k = norm(w.w);
          return `<span class="${kw.has(k) || /\d/.test(k) ? 'hl' : ''}">${esc(w.w)}</span>`;
        }).join(' ');
        cap.classList.remove('pop'); void cap.offsetWidth; cap.classList.add('pop');
      }
      raf = requestAnimationFrame(tick);
    };
    tick();
  }

  /** Spreads the entrance of each element across the narration, so the image keeps changing. */
  function pace(durSec) {
    const els = [...scene.querySelectorAll('.rise, .fly, .bounce, .shakey, .stamp, .pop')];
    if (!els.length || reducedMotion()) return;
    const span = Math.max(0.35, (durSec * 0.8) / els.length);
    els.forEach((el, j) => { el.style.animationDelay = `${0.15 + j * span}s`; });
  }
  const later = (fn, ms) => timers.push(setTimeout(fn, ms));
  const close = (finished) => { clear(); document.removeEventListener('keydown', onKey); stage.remove(); onDone(finished); };

  /** Device voice (fallback when the recorded narration is missing). */
  function speakDevice(text, onEnd) {
    if (!canSpeak) return false;
    try {
      const u = new SpeechSynthesisUtterance(text);
      const v = pickVoiceFor(story.lang);
      u.lang = v ? v.lang : story.lang === 'en' ? 'en-US' : 'es-US'; if (v) u.voice = v; u.rate = 1.05;
      u.onend = onEnd;
      speechSynthesis.speak(u);
      return true;
    } catch { return false; }
  }

  /** Plays the scene narration recorded with ElevenLabs; falls back to the device voice. */
  function narrate(s, onEnd, onDuration) {
    if (muted) return false;
    const my = token;
    audio = new Audio(`${base}voices/${story.id}/${story.lang}/${s.n}.mp3`);
    audio.preload = 'auto';
    audio.onloadedmetadata = () => { if (my === token && isFinite(audio.duration)) onDuration(audio.duration * 1000); };
    audio.onended = onEnd;
    audio.onerror = () => { if (my === token) { audio = null; speakDevice(s.say, onEnd); } };
    audio.play().catch(() => { if (my === token && audio) audio.onerror(); });
    return true;
  }

  function show(k) {
    clear(); token++;
    const my = token;
    i = Math.max(0, Math.min(n - 1, k));
    const s = story.scenes[i];
    reel.style.setProperty('--sbg', s.bg || SCENE_BG[i % SCENE_BG.length]);
    scene.innerHTML = `<div class="fit">${SCENES[s.k](s, story.badge)}</div>`;
    cap.textContent = '';
    cap.lang = story.capLang;
    capFull.textContent = s.caption;
    mascot.innerHTML = s.k === 'set' ? '' : BOT(story.badge, moodFor(s), 'bot');
    mascot.classList.remove('hop'); void mascot.offsetWidth; mascot.classList.add('hop');
    fitScene();
    // Progress bars: past full, future empty, current fills over the estimated duration.
    const dur = Math.max(3800, s.say.length * 62);
    const fill = (ms) => {
      bars.forEach((b, j) => { b.style.transition = 'none'; b.style.width = j < i ? '100%' : '0'; });
      void bars[i].offsetWidth;
      bars[i].style.transition = `width ${ms}ms linear`;
      bars[i].style.width = '100%';
    };
    fill(dur);
    pace(dur / 1000);
    const started = performance.now();
    let exact = null;
    fetch(`${base}voices/${story.id}/es/${s.n}.json`).then((r) => (r.ok ? r.json() : null)).then((j) => {
      const words = j && j.words;
      if (my !== token || !words) return;
      exact = words;
      runCaptions(s, () => (audio ? audio.currentTime : (performance.now() - started) / 1000), dur / 1000, exact);
    }).catch(() => {});
    runCaptions(s, () => (audio ? audio.currentTime : (performance.now() - started) / 1000), dur / 1000, null);
    // Typing animation for code scenes, then the stamp.
    const term = scene.querySelector('[data-type]');
    if (term) {
      const text = JSON.parse(term.dataset.type).join('\n');
      const reveal = () => scene.querySelectorAll('[data-later]').forEach((el) => (el.hidden = false));
      const paint = (upTo) => {
        const shown = text.slice(0, upTo);
        term.innerHTML = shown.split('\n').map((l) => (l.trim().startsWith('//') ? `<span class="cm">${esc(l)}</span>` : esc(l))).join('\n') + (upTo < text.length ? '<span class="cursor"></span>' : '');
      };
      if (reducedMotion()) { paint(text.length); reveal(); }
      else {
        // Type the code during the first ~40% of the narration, then show the verdict.
        const step = Math.min(45, (dur * 0.4) / Math.max(1, text.length));
        for (let c = 0; c <= text.length; c++) later(() => paint(c), 400 + c * step);
        later(reveal, 600 + text.length * step);
      }
    }
    // Last scene waits for a tap; the others move on when the voice ends (or after the estimate).
    rfoot.innerHTML = i === n - 1
      ? `<button class="btn" id="go">${esc(story.endLabel || ui.start)}</button>`
      : `<button class="ghost" id="skip" style="background:rgba(255,255,255,.14);color:#fff;border-color:transparent">${ui.skip}</button>`;
    rfoot.firstElementChild.addEventListener('click', () => close(i === n - 1));
    const next = () => { if (my === token && !paused && i < n - 1) show(i + 1); };
    let safety = null;
    const voiced = narrate(s, () => later(next, 700), (ms) => {
      // Real audio length known: resync the bar and the safety net.
      fill(ms); pace(ms / 1000); clearTimeout(safety); safety = setTimeout(next, ms + 2500); timers.push(safety);
      runCaptions(s, () => (audio ? audio.currentTime : 0), ms / 1000, exact);
    });
    safety = setTimeout(next, voiced ? dur + 6000 : dur + 400); timers.push(safety);
  }

  /**
   * Shrinks the scene if its content would run into the subtitles (long captions or many items).
   * Measured with the delayed parts visible, so nothing jumps when they appear.
   */
  function fitScene() {
    const box = scene.querySelector('.fit');
    if (!box) return;
    box.style.zoom = '';
    const later = [...box.querySelectorAll('[data-later]')];
    later.forEach((el) => (el.hidden = false));
    // The scene area ends just above the subtitles, and its content is centered in it.
    const reelBox = reel.getBoundingClientRect(), capBox = cap.getBoundingClientRect();
    scene.style.bottom = `${Math.max(0, reelBox.bottom - capBox.top + 12)}px`;
    const available = capBox.top - 12 - reelBox.top - 78;
    const needed = box.scrollHeight;
    later.forEach((el) => (el.hidden = true));
    if (needed > available) box.style.zoom = String(Math.max(0.55, available / needed));
  }

  function pause() {
    paused = true; clear();
    const b = bars[i]; const w = getComputedStyle(b).width; b.style.transition = 'none'; b.style.width = w;
    if (audio) audio.pause();
    reel.classList.add('paused');
  }
  function resume() { paused = false; reel.classList.remove('paused'); show(i); }

  // Tap left/right to move, hold to pause (like stories).
  const zones = [['tl', -1], ['tr', 1]];
  zones.forEach(([id, dir]) => {
    const z = stage.querySelector('#' + id);
    z.addEventListener('pointerdown', () => { held = false; holdTimer = setTimeout(() => { held = true; pause(); }, 320); });
    z.addEventListener('pointerup', () => { clearTimeout(holdTimer); if (held) { resume(); return; } if (paused) { resume(); return; } if (dir > 0 && i === n - 1) return; show(i + dir); });
    z.addEventListener('pointerleave', () => { clearTimeout(holdTimer); if (held) resume(); held = false; });
    z.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); show(i + dir); } });
  });
  const mute = stage.querySelector('#mute');
  reel.dataset.paused = ui.paused;
  mute.addEventListener('click', () => {
    muted = !muted; onMute(muted);
    mute.textContent = muted ? ui.unmute : ui.mute; mute.setAttribute('aria-pressed', String(muted));
    show(i);
  });
  stage.querySelector('#close').addEventListener('click', () => close(false));
  const onKey = (e) => {
    if (e.key === 'ArrowRight') show(i + 1);
    else if (e.key === 'ArrowLeft') show(i - 1);
    else if (e.key === 'Escape') close(false);
  };
  document.addEventListener('keydown', onKey);
  show(0);
}
