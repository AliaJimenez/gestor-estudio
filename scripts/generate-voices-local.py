"""
Free, offline narration for the stories with Kokoro (voice em_alex), plus word timings for karaoke subtitles.

Writes the same files as generate-voices.mjs (ElevenLabs): public/voices/<story>/es/<n>.mp3 and <n>.json
({"words": [[word, start, end], ...]}). Scenes that already have audio (for example the Liam recordings)
are kept. The manifest records these files as "kokoro:<hash>" so the ElevenLabs script does not redo them.

Setup (once, outside the repo):
  python -m pip install uv
  uv python install 3.12            # Kokoro needs Python 3.12 or older
  <python3.12> -m venv --copies C:/Users/<you>/tts-kokoro/venv
  uv pip install --python <venv python> torch --index-url https://download.pytorch.org/whl/cpu
  uv pip install --python <venv python> "kokoro>=0.9" soundfile faster-whisper

Usage (from the repo root):
  <venv python> -I scripts/generate-voices-local.py --ffmpeg <path to ffmpeg.exe> [--story <id>] [--dry-run]
"""
import argparse
import re
import hashlib
import json
import os
import subprocess
import sys
import tempfile
import time

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_DIR = os.path.join(ROOT, "public", "voices")
MANIFEST = os.path.join(OUT_DIR, "manifest.json")
VOICE, SPEED, RATE = "em_alex", 1.05, 24000
# Bump when the way of speaking changes, so old files are redone.
ENGINE = "kokoro2"


class Speaker:
    """
    Reads Spanish with a Latin American accent and technical terms with English pronunciation, in one voice.
    Each run of text goes through its own phonemizer; the phonemes are joined and spoken by Kokoro.
    """

    WORD = re.compile(r"[\w][\w.]*[\w]|[\w]", re.UNICODE)

    def __init__(self):
        from kokoro import KPipeline
        from misaki import espeak

        with open(os.path.join(ROOT, "scripts", "pronunciation.json"), encoding="utf-8") as f:
            cfg = json.load(f)
        self.say = cfg["say"]
        self.exact = set(cfg["caseSensitive"])
        self.english = {w.lower() for w in cfg["english"] if w not in self.exact} | {w.lower() for w in self.say if w not in self.exact}
        self.tts = KPipeline(lang_code="e")
        self.en = KPipeline(lang_code="a", model=False)
        self.es = espeak.EspeakG2P(language="es-419")

    def is_english(self, word):
        return word in self.exact or (word not in self.exact and word.lower() in self.english and word.lower() not in {w.lower() for w in self.exact})

    def english_text(self, word):
        if word in self.say:
            return self.say[word]
        spaced = re.sub(r"([a-z])([A-Z])", r"\1 \2", word).replace("_", " ")
        return " ".join(self.say.get(p, p) for p in spaced.split()).lower()

    def phonemes(self, text):
        """Splits the text into Spanish and English runs and phonemizes each with its own rules."""
        parts, pos = [], 0  # (lang, text); English runs only hold words separated by spaces
        for m in self.WORD.finditer(text):
            word = m.group(0).rstrip(".")
            if not self.is_english(word):
                continue
            gap = text[pos:m.start()]
            if parts and parts[-1][0] == "en" and not gap.strip():
                parts[-1] = ("en", parts[-1][1] + " " + self.english_text(word))
            else:
                parts.append(("es", gap))
                parts.append(("en", self.english_text(word)))
            pos = m.start() + len(word)
        parts.append(("es", text[pos:]))
        out = ""
        for lang, chunk in parts:
            if not chunk:
                continue
            if not chunk.strip():
                out += " "
                continue
            ps = self.en.g2p(chunk)[0] if lang == "en" else self.es(chunk.strip())[0]
            lead = " " if lang == "en" or chunk[0].isspace() else ""
            tail = " " if lang == "en" or chunk[-1].isspace() else ""
            out += lead + ps.strip() + tail
        # No space before punctuation, single spaces elsewhere.
        return re.sub(r"\s+([,.;:!?…])", r"\1", re.sub(r"\s+", " ", out)).strip()

    def speak(self, text):
        import numpy as np

        ps = self.phonemes(text)
        # Kokoro reads at most ~510 phonemes at once: speak sentence by sentence.
        pieces, cur = [], ""
        for sent in re.split(r"(?<=[.!?…])\s+", ps):
            if cur and len(cur) + len(sent) > 400:
                pieces.append(cur)
                cur = ""
            cur = (cur + " " + sent).strip()
        if cur:
            pieces.append(cur)
        chunks = [r.audio.numpy() for p in pieces for r in self.tts.generate_from_tokens(p, voice=VOICE, speed=SPEED)]
        return np.concatenate(chunks)


def text_hash(text: str) -> str:
    """Same value generate-voices.mjs computes, so it knows these files are done."""
    return "kokoro:" + hashlib.sha256(text.encode("utf-8")).hexdigest()[:16]


def engine_of(manifest, key):
    return manifest.get(key + "#engine")


def load_stories():
    out = []
    for sub in ("stories", "series"):
        folder = os.path.join(ROOT, "src", "content", sub)
        for name in sorted(os.listdir(folder)):
            if name.endswith(".json"):
                with open(os.path.join(folder, name), encoding="utf-8") as f:
                    out.extend(json.load(f))
    return out


def align(text: str, heard, duration: float):
    """Gives each word of the original text a time, following the words Whisper heard (which may write numbers as digits)."""
    words = text.split()
    if not heard:
        heard = [(0.0, duration)]
    # Map positions in the text (0..1 by characters) onto the heard timeline, piece by piece.
    total = sum(len(w) + 1 for w in words)
    heard_total = sum(h[2] for h in heard) if len(heard[0]) == 3 else None
    points = [(0.0, heard[0][0])]
    if heard_total:
        acc = 0
        for start, end, size in heard:
            acc += size
            points.append((acc / heard_total, end))
    else:
        points.append((1.0, duration))

    def at(frac):
        for (f0, t0), (f1, t1) in zip(points, points[1:]):
            if frac <= f1:
                return t0 + (t1 - t0) * ((frac - f0) / (f1 - f0) if f1 > f0 else 0)
        return points[-1][1]

    out, pos = [], 0
    for w in words:
        start = at(pos / total)
        pos += len(w) + 1
        out.append([w, round(start, 2), round(at((pos - 1) / total), 2)])
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--ffmpeg", required=True)
    ap.add_argument("--story")
    ap.add_argument("--dry-run", action="store_true")
    ap.add_argument("--redo", action="store_true", help="redo the Kokoro files (never the ElevenLabs ones)")
    ap.add_argument("--phonemes", help="print the phonemes of a text and exit")
    args = ap.parse_args()

    if args.phonemes:
        print(Speaker().phonemes(args.phonemes))
        return
    manifest = json.load(open(MANIFEST, encoding="utf-8")) if os.path.exists(MANIFEST) else {}
    jobs = []
    for story in load_stories():
        if args.story and story["id"] != args.story:
            continue
        for i, scene in enumerate(story["scenes"]):
            mp3 = os.path.join(OUT_DIR, story["id"], "es", f"{i + 1}.mp3")
            key = f"{story['id']}/es/{i + 1}"
            kokoro_old = str(manifest.get(key, "")).startswith("kokoro:") and engine_of(manifest, key) != ENGINE
            if not os.path.exists(mp3) or kokoro_old or (args.redo and str(manifest.get(key, "")).startswith("kokoro:")):
                jobs.append((story["id"], i + 1, scene["say"], mp3))
    print(f"{len(jobs)} scenes to generate, {sum(len(j[2]) for j in jobs)} characters.")
    if args.dry_run or not jobs:
        return

    import numpy as np
    import soundfile as sf
    from faster_whisper import WhisperModel

    speaker = Speaker()
    stt = WhisperModel("small", device="cpu", compute_type="int8")
    t0 = time.time()
    for n, (sid, num, text, mp3) in enumerate(jobs, 1):
        os.makedirs(os.path.dirname(mp3), exist_ok=True)
        audio = speaker.speak(text)
        duration = len(audio) / RATE
        with tempfile.TemporaryDirectory() as tmp:
            wav = os.path.join(tmp, "a.wav")
            sf.write(wav, audio, RATE)
            subprocess.run([args.ffmpeg, "-loglevel", "error", "-y", "-i", wav, "-b:a", "64k", mp3], check=True)
        # Whisper wants 16 kHz; plain decimation of a 24 kHz signal is close enough for timings.
        a16 = np.interp(np.arange(0, len(audio), RATE / 16000), np.arange(len(audio)), audio).astype("float32")
        segs, _ = stt.transcribe(a16, language="es", word_timestamps=True)
        heard = [(w.start, w.end, len(w.word.strip()) + 1) for s in segs for w in (s.words or [])]
        words = align(text, heard, duration)
        with open(mp3[:-4] + ".json", "w", encoding="utf-8") as f:
            json.dump({"words": words}, f, ensure_ascii=False)
        manifest[f"{sid}/es/{num}"] = text_hash(text)
        manifest[f"{sid}/es/{num}#engine"] = ENGINE
        with open(MANIFEST, "w", encoding="utf-8") as f:
            json.dump(manifest, f, indent=2, ensure_ascii=False)
            f.write("\n")
        print(f"[{n}/{len(jobs)}] {sid}/es/{num}  {duration:.1f}s  ({time.time() - t0:.0f}s elapsed)", flush=True)
    print(f"{len(jobs)} audio files generated with Kokoro ({VOICE}).")


if __name__ == "__main__":
    sys.exit(main())
