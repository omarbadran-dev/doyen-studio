# Synthesizes the film's own sound effects (no samples, nothing to license) into assets/sfx/:
#   heartbeat.wav  lub-dub, for the eye taking in every AI (gather, 11.55)
#   thump.wav      one soft beat, for the button's press (8.0) and the eye opening at the end (25.9)
#   sparkle.wav    star dust converging, for the stars that become "Meet Doyen Studio." (8.81)
# Seeded, so every run writes the same files.
# Run: <python with numpy> -I tools/gen_sfx.py   (from the film folder)
import os, wave
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(os.path.dirname(HERE), "assets", "sfx")
SR = 48000
rng = np.random.default_rng(0xD0E1E5)

def write(name, x, peak):
    x = x / (np.abs(x).max() + 1e-9) * peak
    pcm = (np.clip(x, -1, 1) * 32767).astype(np.int16)
    with wave.open(os.path.join(OUT, name), "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm.tobytes())
    print("wrote", name, f"{len(x) / SR:.2f}s")

def beat(f0, f1, decay, glide=0.15, length=0.4):
    """One heart sound: a low sine gliding down, a soft knock on top, warmed so small speakers still hear it."""
    t = np.arange(int(length * SR)) / SR
    f = f1 + (f0 - f1) * np.exp(-t / glide)
    ph = 2 * np.pi * np.cumsum(f) / SR
    env = np.minimum(1, t / 0.006) * np.exp(-t / decay)
    body = (np.sin(ph) + 0.35 * np.sin(2 * ph) + 0.12 * np.sin(3 * ph)) * env
    knock = rng.standard_normal(len(t)) * np.exp(-t / 0.008)
    k = np.exp(-np.arange(64) / 10.0); knock = np.convolve(knock, k / k.sum(), mode="same")   # a dull, low-passed tap
    return np.tanh(1.8 * (body + 0.5 * knock))

def place(total, parts):
    y = np.zeros(int(total * SR))
    for at, x, gain in parts:
        i = int(at * SR); y[i:i + len(x)] += gain * x[: len(y) - i]
    return y

# lub (0) dub (0.19)
lub, dub = beat(64, 42, 0.075), beat(78, 50, 0.055, length=0.32)
write("heartbeat.wav", place(0.62, [(0, lub, 1.0), (0.19, dub, 0.78)]), 0.92)
write("thump.wav", place(0.42, [(0, beat(60, 40, 0.085), 1.0)]), 0.9)

# star dust: tiny bright pings, thickest in the middle, drifting up in pitch as they gather
L = 0.9
y = np.zeros(int(L * SR))
n = 46
starts = np.sort(rng.beta(2.2, 2.6, n) * (L - 0.12))
for k, s in enumerate(starts):
    f = rng.uniform(2600, 6200) * (1 + 0.35 * s / L)
    d = rng.uniform(0.04, 0.09)
    t = np.arange(int(d * SR)) / SR
    ping = np.sin(2 * np.pi * f * t) * np.minimum(1, t / 0.002) * np.exp(-t / (d / 3.5))
    i = int(s * SR); y[i:i + len(ping)] += rng.uniform(0.25, 0.65) * ping
t = np.arange(len(y)) / SR
hiss = rng.standard_normal(len(y))
hiss = hiss - np.convolve(hiss, np.ones(6) / 6, mode="same")          # keep only the top end
bed = hiss * 0.06 * np.sin(np.pi * np.clip(t / L, 0, 1)) ** 2
write("sparkle.wav", y + bed, 0.7)
