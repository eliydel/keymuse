"""Cut the licensed original key sounds into one single-channel Web Audio sprite.

Optional sound design step. The app builds from the checked-in WAV and JSON.
Run with Python 3, numpy, scipy and soundfile (libsndfile with MP3 support).
Supply the unpacked source directory listed in public/switches/CREDITS.txt.
"""
from pathlib import Path
import json
import sys

import numpy as np
import soundfile as sf
from scipy import signal

ROOT = Path(__file__).resolve().parents[1]
SOURCES = Path(sys.argv[1])
RATE = 44100
PACKS = {"red": "cherrymx-red-abs", "brown": "cherrymx-brown-pbt", "blue": "cherrymx-blue-pbt",
         "magnet": "yaman-attack-shark-x68-he-68"}

# Gaps between bottom-out and return, in ms from each X68 HE key's start.
# These were picked from the waveform of the original unsplit recording.
X68_SPLITS = [79, 102, 90, 93, 85, 88, 102, 100, 79, 106, 92, 88, 93, 92, 90,
              80, 85, 94, 71, 87, 104, 104, 98, 94, 96, 94, 82, 104, 89, 99,
              76, 86, 91, 86, 73, 100, 77, 87, 90, 117]


def read(path):
    x, rate = sf.read(SOURCES / path, always_2d=True)
    return x.mean(axis=1), rate


def segment(x, rate, start, end):
    return x[round(rate * start / 1000):round(rate * end / 1000)]


def original_pairs():
    # Keep a named key when the source has a recording of that key.
    for voice, folder in PACKS.items():
        pack = json.loads((SOURCES / folder / "config.json").read_text("utf8"))
        x, rate = read(folder + "/" + pack["audio_file"])
        used = set()
        for index, key in enumerate(["Key" + k for k in "ABCDEFGHIJKLMNOPQRSTUVWXYZ"]
                    + ["Digit1", "Digit4", "Digit6", "Digit9", "Comma", "Period", "Minus",
                       "Enter", "Backspace", "ShiftLeft", "ShiftRight", "Tab", "CapsLock", "Space"]):
            bounds = pack["definitions"][key]["timing"]
            if voice == "magnet":
                (a, b), = bounds
                split = a + X68_SPLITS[index]
                bounds = [(a, split), (split, b)]
            if bounds[0][0] in used or (key == "KeyZ" and voice == "brown"):
                continue
            used.add(bounds[0][0])
            yield voice, key, rate, [segment(x, rate, *b) for b in bounds]

    # Each second in these original sprites has a press, then a release 200 ms later.
    for voice, family, groups in [
        ("cream", "hi75", [("soft", 7), ("medium", 8), ("space", 5)]),
        ("silent", "uhk", [("soft", 6), ("medium", 7), ("space", 4)]),
    ]:
        for strength, count in groups:
            x, rate = read("buttons/" + family + "-" + strength + ".mp3")
            for i in range(1, count + 1):
                group = "Space" if strength == "space" else "wide" if strength == "medium" and i % 2 else "normal"
                yield voice, group, rate, [segment(x, rate, t - 1, t + 85) for t in (i*1000, i*1000 + 200)]


def prepare(x, rate, voice, key, release):
    # Remove stand rumble. Relax the sharpest click transients without
    # suppressing the blue's two impacts or the tactile travel on the brown.
    lo, hi = {
        "cream": (78, 12800), "red": (110, 12600), "brown": (125, 12800),
        "blue": (135, 11100), "silent": (100, 8400), "magnet": (110, 14200),
    }[voice]
    x = signal.sosfiltfilt(signal.butter(2, [lo, hi], "bandpass", fs=rate, output="sos"), x)
    if rate != RATE:
        x = signal.resample_poly(x, RATE, rate)
    if voice == "blue":
        x = 0.65*x + 0.35*signal.sosfiltfilt(signal.butter(2, 4600, fs=RATE, output="sos"), x)
    if voice == "cream":
        x = 0.46*x + 0.54*signal.sosfiltfilt(signal.butter(2, 1450, fs=RATE, output="sos"), x)
        # Bring up case resonance under the close-miked, very short attack.
        case = signal.sosfiltfilt(signal.butter(2, [310, 1010], "bandpass", fs=RATE, output="sos"), x)
        low = signal.sosfiltfilt(signal.butter(2, 1350, fs=RATE, output="sos"), x)
        x = signal.resample_poly(0.41*x + 0.60*low + 1.8*case, 20, 19)

    # Align the audible onset, keeping initial stem movement and the clicks.
    ms = RATE / 1000
    envelope = np.sqrt(np.maximum(0, np.convolve(x*x, np.ones(32)/32, mode="same")))
    peak = np.argmax(envelope)
    lead_ms = {"red": 8, "brown": 16, "blue": 24, "cream": 20, "silent": 16, "magnet": 9}[voice]
    if release:
        lead_ms = 18 if voice == "blue" else 9
    onset = np.flatnonzero(envelope > envelope[peak] * (0.038))[0]
    start = max(0, int(peak - lead_ms*ms), int(onset - 1.0*ms))
    tail = np.flatnonzero(envelope > envelope[peak] * (0.012))[-1]
    x = x[start:min(len(x), int(tail + 14*ms))]
    n = round(0.4*ms)
    x[:n] *= np.sin(np.linspace(0, np.pi/2, n))**2
    n = min(len(x)//3, round(10*ms))
    x[-n:] *= np.cos(np.linspace(0, np.pi/2, n))**2

    # Match short-impact energy across microphones, keeping soft switches
    # appreciably quieter and the release below the bottom-out.
    level = {"cream": -24.5, "red": -25.0, "brown": -24.5,
             "blue": -24.0, "silent": -34.0, "magnet": -24.5}[voice]
    if key == "Space":
        level += 1.45
    elif key in ("Enter", "ShiftLeft", "ShiftRight", "Backspace", "wide"):
        level += 0.65
    if release:
        level -= {"cream": 7.0, "red": 4.7, "brown": 6.5, "blue": 8.0, "silent": 6, "magnet": 6.6}[voice]
    rms = np.sqrt(np.sum(x*x) / (0.05 * RATE))
    x = x * min(10**(level/20) / rms, 0.75 / max(abs(x)))
    return np.pad(x, (0, 132))


def main():
    parts, bank, offset = [], {}, 0
    for voice, key, rate, pair in original_pairs():
        bounds = [offset]
        for i, wave in enumerate(pair):
            audio = prepare(wave, rate, voice, key, i == 1)
            parts.append(audio)
            offset += len(audio)
            bounds.append(offset)
        bank.setdefault(voice, {}).setdefault(key, []).append(bounds)
    out = ROOT / "public" / "switches"
    out.mkdir(exist_ok=True)
    sf.write(out / "keys.wav", np.concatenate(parts), RATE, subtype="PCM_16")
    atlas = {"sampleRate": RATE, "voices": bank}
    (ROOT / "src" / "keyboard" / "samples.json").write_text(json.dumps(atlas, separators=(",", ":")) + "\n", encoding="utf8")
    print(f"{len(parts)//2} pairs at {RATE} Hz, {offset/RATE:.2f} seconds")


if __name__ == "__main__":
    main()
