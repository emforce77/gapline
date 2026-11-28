"""Voices the demo-day talk in the presenter's own voice, sentence by sentence, on this machine.

Why: the owner asked (2026-11-28) for the Demo Day film narrated in their own voice, cloned from a
sample they recorded. Google's instant custom voice is allowlist-only (404 for this project), so
this runs Chatterbox (Resemble AI, MIT) locally on CPU; the sample never leaves the machine. Every
clip carries Chatterbox's Perth watermark, which marks it as generated.

In:  lines.json from `npm run demo-day -- voice` (film-voice.ts): the reference WAV, its hash, and
     each beat's sentences.
Out, in <out>/:
- sentences/<key>.<i>.wav and .json: one sentence, its seed, what speech recognition heard and the
  word error rate against the script (the check that it said the words, once, and nothing else);
- <key>.wav per beat (its sentences joined by a short pause) and manifest.json (text, file and
  seconds per beat, with its sentences), written by the `assemble` step.

Run (film-voice.ts does this): `voice_lines.py generate <lines.json> <out> <shard>/<shards> [redo]`
in parallel processes, then `voice_lines.py assemble <lines.json> <out>`. A sentence is generated
again only when its text, the sample or its seed changed; `redo` ("key.i,…") moves the named
sentences to the next seed.
"""

from __future__ import annotations

import json
import re
import sys
import time
from dataclasses import asdict, dataclass
from pathlib import Path

import librosa
import numpy as np
import soundfile as sf

# Pause between two sentences of one beat, like a presenter's breath.
SENTENCE_PAUSE_SECONDS = 0.3
# Leading and trailing silence quieter than this (dB below the clip's peak) is trimmed, so a beat's
# speech starts when the beat does.
TRIM_TOP_DB = 40
# Keep this much of the trimmed edges, so soft word endings are not clipped.
TRIM_MARGIN_SECONDS = 0.05
# Speech recognition for the check only (English, CPU).
ASR_MODEL = "openai/whisper-small.en"
ASR_RATE = 16_000


@dataclass
class SentenceTake:
    text: str
    seed: int
    sample_sha256: str
    seconds: float
    heard: str
    wer: float
    # Takes before this field existed were all voiced at Chatterbox's default, 0.5.
    cfg_weight: float = 0.5


def _words(text: str) -> list[str]:
    # Apostrophes stay inside words ("we'll") and go at their edges ('locked' is a quote).
    words = re.sub(r"[^a-z0-9' ]+", " ", text.lower().replace("-", " ")).split()
    return [w.strip("'") for w in words if w.strip("'")]


def word_error_rate(said: str, heard: str) -> float:
    """Levenshtein distance over words, divided by the script's word count."""
    a, b = _words(said), _words(heard)
    row = list(range(len(b) + 1))
    for i, wa in enumerate(a, start=1):
        prev, row[0] = row[0], i
        for j, wb in enumerate(b, start=1):
            prev, row[j] = row[j], min(row[j] + 1, row[j - 1] + 1, prev + (wa != wb))
    return row[len(b)] / max(1, len(a))


def _trim(wav: np.ndarray, sr: int) -> np.ndarray:
    _, (start, end) = librosa.effects.trim(wav, top_db=TRIM_TOP_DB)
    margin = int(TRIM_MARGIN_SECONDS * sr)
    return wav[max(0, start - margin) : min(len(wav), end + margin)]


def _sentences(spec: dict) -> list[tuple[str, str]]:
    return [
        (f"{line['key']}.{i}", text)
        for line in spec["lines"]
        for i, text in enumerate(line["sentences"])
    ]


def _prior(out: Path, name: str, text: str, spec: dict) -> SentenceTake | None:
    """The sentence's earlier take, if it was voiced from the same text, sample and settings."""
    sidecar = out / "sentences" / f"{name}.json"
    if not sidecar.exists():
        return None
    take = SentenceTake(**json.loads(sidecar.read_text(encoding="utf8")))
    same = (take.text, take.sample_sha256, take.cfg_weight)
    return take if same == (text, spec["sample_sha256"], spec["cfg_weight"]) else None


def generate_talk_sentences(spec_path: Path, out: Path, shard: str, redo: set[str]) -> None:
    """Generates this shard's sentences that are missing, stale or asked to be redone.

    Args:
        spec_path: lines.json written by film-voice.ts.
        out: the voice directory.
        shard: "i/n": this process takes every n-th sentence, starting at i.
        redo: "key.i" of sentences to generate again with the next seed.
    """
    import torch
    from chatterbox.tts import ChatterboxTTS
    from transformers import pipeline

    spec = json.loads(spec_path.read_text(encoding="utf8"))
    index, count = (int(n) for n in shard.split("/"))
    sha = spec["sample_sha256"]
    todo = []
    for name, text in _sentences(spec)[index::count]:
        prior = _prior(out, name, text, spec)
        if prior and name not in redo and (out / "sentences" / f"{name}.wav").exists():
            continue
        seed = prior.seed + 1 if prior and name in redo else prior.seed if prior else 0
        todo.append((name, text, seed))
    print(f"shard {shard}: {len(todo)} sentences to voice", flush=True)
    if not todo:
        return
    torch.set_num_threads(spec["threads_per_shard"])
    tts = ChatterboxTTS.from_pretrained(device="cpu")
    tts.prepare_conditionals(spec["sample"])
    asr = pipeline("automatic-speech-recognition", model=ASR_MODEL, device="cpu")
    (out / "sentences").mkdir(parents=True, exist_ok=True)
    for name, text, seed in todo:
        started = time.time()
        torch.manual_seed(seed)
        wav = tts.generate(text, cfg_weight=spec["cfg_weight"]).squeeze(0).numpy()
        wav = _trim(wav, tts.sr)
        sf.write(out / "sentences" / f"{name}.wav", wav, tts.sr)
        heard = asr(librosa.resample(wav, orig_sr=tts.sr, target_sr=ASR_RATE))["text"].strip()
        take = SentenceTake(
            text=text,
            seed=seed,
            sample_sha256=sha,
            seconds=round(len(wav) / tts.sr, 3),
            heard=heard,
            wer=round(word_error_rate(text, heard), 3),
            cfg_weight=spec["cfg_weight"],
        )
        (out / "sentences" / f"{name}.json").write_text(json.dumps(asdict(take)) + "\n")
        took = time.time() - started
        print(
            f"{name} seed {seed}: {take.seconds:.1f} s in {took:.0f} s, WER {take.wer}", flush=True
        )


def assemble_talk_lines(spec_path: Path, out: Path) -> None:
    """Joins each beat's sentences into one clip and writes manifest.json.

    Raises:
        RuntimeError: a sentence is missing or was voiced from another sample or text.
    """
    spec = json.loads(spec_path.read_text(encoding="utf8"))
    lines: dict[str, dict] = {}
    for line in spec["lines"]:
        takes: list[SentenceTake] = []
        parts: list[np.ndarray] = []
        rate = 0
        for i, (text, written) in enumerate(zip(line["sentences"], line["written"], strict=True)):
            name = f"{line['key']}.{i}"
            take = _prior(out, name, text, spec)
            if take is None:
                raise RuntimeError(f"{name} is not voiced for this text, sample and settings")
            # Scored again here, so a change to the measure needs no new voice. Recognition
            # writes numbers and names as printed ("$15", "WebVTT"), so the closer form counts.
            take.wer = round(
                min(word_error_rate(text, take.heard), word_error_rate(written, take.heard)), 3
            )
            wav, rate = sf.read(out / "sentences" / f"{name}.wav", dtype="float32")
            if parts:
                parts.append(np.zeros(int(SENTENCE_PAUSE_SECONDS * rate), dtype=np.float32))
            parts.append(wav)
            takes.append(take)
        joined = np.concatenate(parts)
        beat_file = out / f"{line['key']}.wav"
        sf.write(beat_file, joined, rate)
        lines[line["key"]] = {
            "text": " ".join(line["sentences"]),
            "file": str(beat_file),
            "seconds": round(len(joined) / rate, 3),
            "sentences": [asdict(t) for t in takes],
        }
    manifest = {"sample": spec["sample"], "sample_sha256": spec["sample_sha256"], "lines": lines}
    (out / "manifest.json").write_text(json.dumps(manifest, indent=2, ensure_ascii=False) + "\n")


def main() -> None:
    step, args = sys.argv[1], sys.argv[2:]
    if step == "generate" and len(args) in (3, 4):
        redo = set(args[3].split(",")) if len(args) == 4 and args[3] else set()
        generate_talk_sentences(Path(args[0]), Path(args[1]), args[2], redo)
    elif step == "assemble" and len(args) == 2:
        assemble_talk_lines(Path(args[0]), Path(args[1]))
    else:
        raise SystemExit(
            "usage: voice_lines.py generate <lines.json> <out> <i>/<n> [redo] | "
            "assemble <lines.json> <out>"
        )


if __name__ == "__main__":
    main()
