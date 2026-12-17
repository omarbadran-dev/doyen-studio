# Draft 7: the same film, calmer and a little longer. The picture slows in a few places (the transitions and
# the moments where things gather). The music is not cut or looped there: it is the overture as recorded,
# played straight for four bars longer than before, with the one splice into the final cadence it always had
# (assets/audio/music-long.wav, made by cutting the full recording at 26.04 s and resuming at 233.09 s).
# The picture's slow spots each last a whole number of beats, so the cuts stay on the beat.
# The sound effects are placed at their new times, and the little ones are quieter.
#
# Needs: ffmpeg, and a 60 fps render of the film as the source:
#   npx hyperframes render . -f 60 -q looks -o renders/src60.mp4
# Run:  python -I tools/retime.py            (from the film folder; writes renders/doyen-launch-draft7.mp4)
import os, re, subprocess, sys

HERE = os.path.dirname(os.path.abspath(__file__))
FILM = os.path.dirname(HERE)
SRC = os.environ.get("SRC") or os.path.join(FILM, "renders", "src60.mp4")
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(FILM, "renders", "doyen-launch-draft7.mp4")

# Each slot: picture from p to q (the original film's seconds) is stretched by r1 - r0 seconds,
# a whole number of the music's beats. Everything outside the slots runs at the original speed.
SLOTS = [
    # p      q       r0      r1
    (5.671, 8.046, 6.072, 6.861),    # "There's a calmer way", the button
    (10.780, 11.569, 10.780, 11.175),  # the AIs orbit, before they spiral into the eye
    (14.309, 15.859, 14.710, 15.470),  # the brief types in, the page starts to draw
    (15.859, 17.038, 16.248, 16.649),  # the glass layers stack and close into the page
    (17.432, 19.017, 17.432, 17.839),  # the page scrolls
    (21.391, 22.175, 21.391, 21.780),  # the camera pulls back and rushes in
]
TAIL = 0.6                # a held last frame after the film's own end
LUFS = -15
MUSIC = os.path.join(FILM, "assets", "audio", "music-long.wav")
MUSIC_LEAD = 0.067        # seconds of quiet before the music, so its cadence lands where the picture's does
# softer effects: the little ones that mark something appearing, then the swooshes, then the hits
GAIN = {"pop": 0.45, "click-tone": 0.45, "click": 0.5, "tok": 0.5, "sparkle": 0.5, "typing": 0.55, "confirm": 0.6,
        "whoosh-a": 0.7, "whoosh-b": 0.7, "whoosh-c": 0.7, "sweep-a": 0.7, "sweep-b": 0.7, "riser": 0.75}
DEFAULT_GAIN = 0.85
END = 29.79


def new_time(t):
    """Where a moment of the original film lands in the new one."""
    extra = 0.0
    for p, q, r0, r1 in SLOTS:
        e = r1 - r0
        if t <= p:
            break
        if t < q:
            return t + extra + (t - p) * e / (q - p)
        extra += e
    return t + extra


total = new_time(END) + TAIL

# --- picture ---
edges = [0.0]
for p, q, _, _ in SLOTS:
    edges += [p, q]
edges.append(END)
v = []
n_seg = 0
for i in range(len(edges) - 1):
    a, b = edges[i], edges[i + 1]
    inside = i % 2 == 1
    f = 1.0
    if inside:
        p, q, r0, r1 = SLOTS[i // 2]
        f = (q - p + r1 - r0) / (q - p)
    v.append(f"[0:v]trim=start={a}:end={b},setpts=(PTS-STARTPTS)*{f:.5f},fps=30[v{n_seg}]")
    n_seg += 1
v.append("".join(f"[v{i}]" for i in range(n_seg)) + f"concat=n={n_seg}:v=1:a=0,tpad=stop_mode=clone:stop_duration={TAIL},format=yuv420p[vout]")

# --- sound ---
html = open(os.path.join(FILM, "index.html"), encoding="utf8").read()
clips = []
for m in re.finditer(r"<audio\b([^>]*)>", html):
    tag = m.group(1)
    attr = lambda k, d=None: (re.search(rf'{k}="([^"]*)"', tag) or [None, d])[1]
    clips.append(dict(id=attr("id"), src=attr("src"), start=float(attr("data-start")), dur=float(attr("data-duration")),
                      vol=float(attr("data-volume", "1")), skip=float(attr("data-media-start", "0")),
                      fin=float(attr("data-fade-in", "0")), fout=float(attr("data-fade-out", "0"))))

inputs, a = [], []
FMT = "aformat=sample_rates=48000:channel_layouts=stereo"
mix = []
for n, c in enumerate(clips):
    inputs += ["-i", os.path.join(FILM, c["src"])]
    if c["id"] == "music":
        inputs[-1] = MUSIC
        ms = int(round(MUSIC_LEAD * 1000))
        a.append(f"[{n + 1}:a]{FMT},adelay={ms}|{ms},apad=whole_dur={total},atrim=0:{total},volume={c['vol']}[mus]")
        mix.append("[mus]")
        continue
    if os.environ.get("MUSIC_ONLY"):
        continue
    t0, t1 = new_time(c["start"]), new_time(c["start"] + c["dur"])
    dur = c["dur"]
    chain = f"[{n + 1}:a]atrim=start={c['skip']}:duration={dur},asetpts=PTS-STARTPTS,{FMT}"
    if dur >= 1.5:   # a long one (the typing, the riser) is stretched to span the same scene
        chain += f",rubberband=tempo={dur / (t1 - t0):.5f}"
        dur = t1 - t0
    if c["fin"]:
        chain += f",afade=t=in:st=0:d={c['fin']}"
    if c["fout"]:
        chain += f",afade=t=out:st={max(dur - c['fout'], 0):.3f}:d={c['fout']}"
    ms = int(round(t0 * 1000))
    gain = GAIN.get(os.path.splitext(os.path.basename(c["src"]))[0], DEFAULT_GAIN)
    chain += f",volume={c['vol'] * gain:.3f},adelay={ms}|{ms}[s{n}]"
    a.append(chain)
    mix.append(f"[s{n}]")
a.append("".join(mix) + f"amix=inputs={len(mix)}:normalize=0:duration=longest,atrim=0:{total},"
         f"loudnorm=I={LUFS}:TP=-1.5:LRA=9[aout]")

cmd = ["ffmpeg", "-y", "-hide_banner", "-loglevel", "error", "-i", SRC, *inputs,
       "-filter_complex", ";".join(v + a), "-map", "[vout]", "-map", "[aout]",
       "-c:v", "libx264", "-preset", "slow", "-crf", "16", "-pix_fmt", "yuv420p",
       "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", OUT]
print(f"film {END:.2f}s -> {total:.2f}s, {len(clips)} sounds")
subprocess.run(cmd, check=True)
print("wrote", OUT)
