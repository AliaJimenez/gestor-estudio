// Generates the narration of the animated stories with ElevenLabs, once, on this computer.
// The MP3 files are published with the app, so the API key never ships to the browser
// and watching a story costs no credits.
//
// Key: put ELEVENLABS_API_KEY=... in .elevenlabs.env at the repo root (git-ignored),
// or set the ELEVENLABS_API_KEY environment variable. This script never prints it.
//
// Usage (from the repo root):
//   node scripts/generate-voices.mjs --estimate           characters and credits, no API calls
//   node scripts/generate-voices.mjs --credits            credits left on the account
//   node scripts/generate-voices.mjs --list-voices        voices available to the account
//   node scripts/generate-voices.mjs --samples es         one short sample per candidate voice
//   node scripts/generate-voices.mjs                      generate every missing or changed scene
//   node scripts/generate-voices.mjs --story ts-01-tipos  only one story
//   node scripts/generate-voices.mjs --unit 01            only one unit file (01-ts-base.json)
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = process.cwd();
const STORIES_DIR = join(ROOT, 'src/content/stories');
const SERIES_DIR = join(ROOT, 'src/content/series');
const OUT_DIR = join(ROOT, 'public/voices');
const CONFIG = JSON.parse(readFileSync(join(ROOT, 'scripts/voices.config.json'), 'utf8'));
const MANIFEST_PATH = join(OUT_DIR, 'manifest.json');
const API = 'https://api.elevenlabs.io/v1';

const args = process.argv.slice(2);
const flag = (name) => args.includes(name);
const option = (name) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};

function apiKey() {
  if (process.env.ELEVENLABS_API_KEY) return process.env.ELEVENLABS_API_KEY.trim();
  const file = join(ROOT, '.elevenlabs.env');
  if (existsSync(file)) {
    const match = /^ELEVENLABS_API_KEY\s*=\s*(.+)$/m.exec(readFileSync(file, 'utf8'));
    if (match) return match[1].trim().replace(/^["']|["']$/g, '');
  }
  console.error('Missing API key: create .elevenlabs.env with ELEVENLABS_API_KEY=... (it is git-ignored).');
  process.exit(1);
}

async function api(path, init = {}) {
  const response = await fetch(`${API}${path}`, { ...init, headers: { 'xi-api-key': apiKey(), ...(init.headers ?? {}) } });
  if (!response.ok) {
    const body = await response.text();
    throw new Error(`ElevenLabs ${response.status}: ${body.slice(0, 300)}`);
  }
  return response;
}

/** Every story of every unit file, plus the episodes of the series (each file holds an array). */
function stories() {
  const only = option('--story');
  const unit = option('--unit');
  const read = (dir) =>
    existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => [f, join(dir, f)]) : [];
  const files = unit ? read(STORIES_DIR).filter(([f]) => f.startsWith(unit)) : [...read(STORIES_DIR), ...read(SERIES_DIR)];
  return files
    .flatMap(([, path]) => JSON.parse(readFileSync(path, 'utf8')))
    .filter((s) => !only || s.id === only);
}

/** Narration text of a scene: Spanish lives in "say"; other languages, if ever voiced, in their own field. */
const narration = (scene, lang) => (lang === 'es' ? scene.say : scene[lang]);

const hash = (text, voice, model) => createHash('sha256').update(`${model}|${voice}|${text}`).digest('hex').slice(0, 16);

/** True when the scene already has this exact text recorded, with ElevenLabs or with the local Kokoro script. */
const isDone = (manifest, j) => {
  const v = manifest[`${j.story}/${j.lang}/${j.i + 1}`];
  const local = 'kokoro:' + createHash('sha256').update(j.text).digest('hex').slice(0, 16);
  return (v === j.hash || v === local) && existsSync(j.file);
};

/** Every narration line: one MP3 per story, language and scene. */
function jobs() {
  const list = [];
  for (const story of stories()) {
    for (const lang of CONFIG.languages) {
      story.scenes.forEach((scene, i) => {
        const text = narration(scene, lang);
        if (!text) return;
        const voice = CONFIG.voices[lang];
        list.push({ story: story.id, lang, i, text, voice, file: join(OUT_DIR, story.id, lang, `${i + 1}.mp3`), hash: hash(text, voice, CONFIG.model) });
      });
    }
  }
  return list;
}

function loadManifest() {
  return existsSync(MANIFEST_PATH) ? JSON.parse(readFileSync(MANIFEST_PATH, 'utf8')) : {};
}

async function tts(text, voice) {
  const response = await api(`/text-to-speech/${voice}?output_format=${CONFIG.outputFormat}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'audio/mpeg' },
    body: JSON.stringify({ text, model_id: CONFIG.model, voice_settings: CONFIG.voiceSettings }),
  });
  return Buffer.from(await response.arrayBuffer());
}

/**
 * Same narration plus the time of every character (same credits). Returned as words with
 * start/end seconds, so the player can show karaoke subtitles in sync with the voice.
 */
async function ttsWithTimes(text, voice) {
  const response = await api(`/text-to-speech/${voice}/with-timestamps?output_format=${CONFIG.outputFormat}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text, model_id: CONFIG.model, voice_settings: CONFIG.voiceSettings }),
  });
  const data = await response.json();
  const a = data.alignment;
  const words = [];
  let current = null;
  a.characters.forEach((ch, i) => {
    if (/\s/.test(ch)) { if (current) words.push(current); current = null; return; }
    if (!current) current = [ch, a.character_start_times_seconds[i], a.character_end_times_seconds[i]];
    else { current[0] += ch; current[2] = a.character_end_times_seconds[i]; }
  });
  if (current) words.push(current);
  const round = (n) => Math.round(n * 100) / 100;
  return { audio: Buffer.from(data.audio_base64, 'base64'), words: words.map(([w, s, e]) => [w, round(s), round(e)]) };
}

// ---------------------------------------------------------------------------

if (flag('--estimate')) {
  const manifest = loadManifest();
  const all = jobs();
  const pending = all.filter((j) => !isDone(manifest, j));
  const chars = pending.reduce((n, j) => n + j.text.length, 0);
  console.log(`${all.length} scenes in total, ${pending.length} to generate.`);
  console.log(`${chars} characters ≈ ${Math.ceil(chars * CONFIG.creditsPerChar)} credits with ${CONFIG.model}.`);
} else if (flag('--credits')) {
  const sub = await (await api('/user/subscription')).json();
  console.log(`Plan: ${sub.tier}. Credits used: ${sub.character_count} of ${sub.character_limit}. Left: ${sub.character_limit - sub.character_count}.`);
} else if (flag('--list-voices')) {
  const { voices } = await (await api('/voices')).json();
  for (const v of voices) {
    const labels = Object.values(v.labels ?? {}).join(', ');
    console.log(`${v.voice_id}  ${v.name}  (${labels})`);
  }
} else if (flag('--samples')) {
  const lang = option('--samples') ?? 'es';
  const text = narration(stories()[0].scenes[0], lang);
  const dir = join(ROOT, 'voice-samples');
  mkdirSync(dir, { recursive: true });
  for (const [name, id] of Object.entries(CONFIG.candidates[lang] ?? {})) {
    writeFileSync(join(dir, `${lang}-${name}.mp3`), await tts(text, id));
    console.log(`voice-samples/${lang}-${name}.mp3`);
  }
} else {
  const manifest = loadManifest();
  let made = 0;
  for (const j of jobs()) {
    const key = `${j.story}/${j.lang}/${j.i + 1}`;
    if (isDone(manifest, j)) continue;
    mkdirSync(join(OUT_DIR, j.story, j.lang), { recursive: true });
    const { audio, words } = await ttsWithTimes(j.text, j.voice);
    writeFileSync(j.file, audio);
    writeFileSync(j.file.replace(/\.mp3$/, '.json'), JSON.stringify({ words }));
    manifest[key] = j.hash;
    writeFileSync(MANIFEST_PATH, JSON.stringify(manifest, null, 2) + '\n'); // saved as we go
    made++;
    console.log(`✓ ${key}`);
  }
  console.log(made === 0 ? 'Everything was already up to date.' : `${made} audio files generated.`);
}
