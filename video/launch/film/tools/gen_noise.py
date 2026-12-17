# Writes compositions/noise.html: the opening (0 -> 8.81 s).
# Tool windows fly in on the downbeats, tabs and errors pile up, a frantic cursor;
# then everything blows back into depth, calm, and a cursor clicks Download into the BOOM.
# Run: python -I tools/gen_noise.py   (from the film folder)
import os, re, html

HERE = os.path.dirname(os.path.abspath(__file__))
FILM = os.path.dirname(HERE)
LOGOS = os.path.join(FILM, "..", "material", "logos")

TOOLS = [
    ("ChatGPT", "openai"), ("Claude", "claude"), ("Gemini", "googlegemini"), ("Cursor", "cursor"),
    ("Perplexity", "perplexity"), ("Mistral", "mistralai"), ("Windsurf", "windsurf"), ("Ollama", "ollama"),
    ("Hugging Face", "huggingface"), ("LM Studio", "lmstudio"),
]

def logo_path(slug):
    svg = open(os.path.join(LOGOS, slug + ".svg"), encoding="utf-8").read()
    return " ".join(re.findall(r'<path[^>]*\sd="([^"]+)"', svg))

def logo_svg(slug, size, cls="nz-logo"):
    return f'<svg class="{cls}" width="{size}" height="{size}" viewBox="0 0 24 24" aria-hidden="true"><path d="{logo_path(slug)}"/></svg>'

# Seeded so every render is identical.
def rng(seed):
    s = seed
    while True:
        s = (s * 1103515245 + 12345) & 0x7FFFFFFF
        yield s / 0x7FFFFFFF
R = rng(7)

# Window arrivals: the bar downbeats first, then every beat, then half beats: the pile speeds up.
ARRIVE = [0, 0.5, 0.9, 1.3, 1.68, 2.05, 2.45, 2.84, 3.24, 3.44, 3.63, 3.83, 4.03, 4.22, 4.42, 4.62, 4.8]
# Final places (stage px from centre), depth and tilt; the first two stay clear of the headline.
PLACES = [
    (-600, 250, -200, 14, -6, -3), (650, -330, -320, -16, 8, 4), (-760, -330, -700, 20, 6, -2), (300, 330, -260, -12, -8, 3), (820, 120, -560, -22, 0, 2), (-640, -250, -420, 18, 4, -5),
    (620, 250, -300, -20, -6, 3), (-120, -330, -650, 6, 10, 2), (180, 300, -80, -8, -10, -4),
    (-420, 20, 60, 22, 2, 6), (430, -20, 120, -24, -4, -6), (-760, 60, -900, 26, 0, 1),
    (800, 40, -820, -26, 2, -2), (0, 80, 220, 4, -2, 5), (-300, 330, 160, 12, -12, -7),
    (320, -330, 200, -10, 12, 8), (40, -40, 320, -2, 4, -3),
]

def window(i, at, place):
    name, slug = TOOLS[i % len(TOOLS)]
    x, y, z, ry, rx, rz = place
    bubbles = []
    top = 0
    for k in range(3):
        w = int(170 + next(R) * 230)
        mine = k % 2 == 1
        bubbles.append(f'<i class="nz-bubble{" nz-mine" if mine else ""}" style="width:{w}px;top:{top}px"></i>')
        top += 62
    return f'''
      <div id="nz-w{i}" class="nz-win" data-x="{x}" data-y="{y}" data-z="{z}" data-ry="{ry}" data-rx="{rx}" data-rz="{rz}" data-at="{at}">
        <div class="nz-head">{logo_svg(slug, 34)}<b>{html.escape(name)}</b><span class="nz-dots"><i></i><i></i><i></i></span></div>
        <div class="nz-body">{"".join(bubbles)}</div>
        <div class="nz-input">Ask anything…</div>
      </div>'''

TOASTS = [
    (3.24, "Rate limit reached", 1220, 700), (3.63, "Context window full", 230, 300),
    (4.03, "Session expired", 1330, 330), (4.22, "Upgrade to continue", 360, 760),
    (4.42, "API key missing", 1180, 840), (4.62, "New plan: $20 a month", 640, 250),
]
def toast(k, t):
    at, text, x, y = t
    return f'<div id="nz-toast{k}" class="nz-toast" data-at="{at}" style="left:{x}px;top:{y}px"><i></i>{html.escape(text)}</div>'

# The cursor's frantic route over the pile (time, x, y), clicking at each stop.
CURSOR = [(2.45, 1500, 980), (2.84, 1180, 520), (3.24, 760, 380), (3.44, 1320, 640), (3.63, 420, 520),
          (3.83, 980, 300), (4.03, 640, 720), (4.22, 1460, 420), (4.42, 900, 860), (4.62, 520, 300), (4.8, 1220, 760)]

windows = "".join(window(i, at, PLACES[i]) for i, at in enumerate(ARRIVE))
toasts = "".join(toast(k, t) for k, t in enumerate(TOASTS))

js_windows = ",".join(f'"#nz-w{i}"' for i in range(len(ARRIVE)))
cursor_js = ",".join(f"[{t},{x},{y}]" for t, x, y in CURSOR)

DOWNLOAD_ICON = '<svg width="34" height="34" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v11m0 0l-5-5m5 5l5-5M5 20h14" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>'
CURSOR_SVG = '<svg width="56" height="74" viewBox="0 0 30 40" aria-hidden="true"><path d="M2 2 L2 34 L10 27 L15.5 38.5 L21 36 L15.6 24.6 L26 24.6 Z" fill="#1d1a17" stroke="#fbf6ee" stroke-width="2.2" stroke-linejoin="round"/></svg>'

out = f'''<template>
  <style>
    #root {{ position: absolute; inset: 0; overflow: hidden; background: radial-gradient(ellipse 75% 70% at 50% 45%, #fbf6ee 0%, #f1e8da 100%); }}
    #nz-stage {{ position: absolute; inset: 0; perspective: 1800px; perspective-origin: 50% 46%; }}
    #nz-world {{ position: absolute; left: 960px; top: 540px; width: 0; height: 0; transform-style: preserve-3d; }}
    .nz-win {{ position: absolute; left: -260px; top: -180px; width: 520px; height: 360px; border-radius: 22px; background: #fffdf9; box-shadow: 0 30px 60px rgba(40, 28, 16, 0.22), 0 0 0 1px rgba(29, 26, 23, 0.08); overflow: hidden; opacity: 0; }}
    .nz-head {{ height: 72px; display: flex; align-items: center; gap: 14px; padding: 0 24px; border-bottom: 1px solid #efe7da; font: 600 28px/1 "Inter", sans-serif; color: #1d1a17; }}
    .nz-logo {{ fill: #1d1a17; flex: none; }}
    .nz-dots {{ margin-left: auto; display: flex; gap: 8px; }}
    .nz-dots i {{ width: 10px; height: 10px; border-radius: 50%; background: #d9cfc1; display: block; }}
    .nz-body {{ position: relative; height: 200px; margin: 22px 24px 0; }}
    .nz-bubble {{ position: absolute; left: 0; height: 40px; border-radius: 20px; background: #f1ebe1; display: block; }}
    .nz-mine {{ left: auto; right: 0; background: #1d1a17; }}
    .nz-input {{ position: absolute; left: 24px; right: 24px; bottom: 20px; height: 54px; border-radius: 27px; border: 1.5px solid #e4dbcd; font: 400 22px/54px "Inter", sans-serif; color: #a39684; padding-left: 22px; }}
    .nz-toast {{ position: absolute; display: flex; align-items: center; gap: 14px; padding: 20px 30px; border-radius: 18px; background: #1d1a17; color: #fbf6ee; font: 500 30px/1 "Inter", sans-serif; box-shadow: 0 20px 40px rgba(29, 26, 23, 0.3); white-space: nowrap; opacity: 0; }}
    .nz-toast i {{ width: 16px; height: 16px; border-radius: 50%; background: var(--color-pupil, #e4481f); display: block; }}
    #nz-head {{ position: absolute; left: 0; right: 0; top: 400px; text-align: center; font: 400 150px/1.1 "EB Garamond", serif; color: #1d1a17; letter-spacing: -0.02em; text-shadow: 0 0 50px #fbf6ee, 0 0 24px #fbf6ee; }}
    #nz-head span {{ display: inline-block; }}
    #nz-slam {{ position: absolute; left: 0; right: 0; top: 410px; text-align: center; font: 500 210px/1 "EB Garamond", serif; color: #1d1a17; letter-spacing: -0.03em; text-shadow: 0 0 60px #fbf6ee, 0 0 30px #fbf6ee; }}
    #nz-calm {{ position: absolute; left: 0; right: 0; top: 330px; text-align: center; font: 400 128px/1.1 "EB Garamond", serif; color: #1d1a17; letter-spacing: -0.015em; }}
    #nz-btn {{ position: absolute; left: 640px; top: 590px; width: 640px; height: 124px; border-radius: 62px; background: #1d1a17; color: #fbf6ee; box-shadow: 0 24px 50px rgba(29, 26, 23, 0.25); overflow: hidden; }}
    #nz-btn-label {{ position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; gap: 18px; font: 600 38px/1 "Inter", sans-serif; }}
    #nz-btn-label svg {{ color: var(--color-pupil, #e4481f); }}
    #nz-cursor {{ position: absolute; left: 0; top: 0; width: 56px; height: 74px; transform-origin: 4px 4px; filter: drop-shadow(0 8px 10px rgba(29, 26, 23, 0.3)); }}
  </style>
  <div
    id="root"
    data-composition-id="noise"
    data-width="1920"
    data-height="1080"
    data-composition-variables='[
      {{"id":"nz-head-a","type":"string","label":"Hook, first half","default":"Every week,"}},
      {{"id":"nz-head-b","type":"string","label":"Hook, second half","default":"a new AI tool."}},
      {{"id":"nz-slam","type":"string","label":"The mess","default":"Too many tools."}},
      {{"id":"nz-calm","type":"string","label":"The turn","default":"There’s a calmer way."}},
      {{"id":"nz-btn","type":"string","label":"Button","default":"Download Doyen Studio"}}
    ]'
  >
    <div id="nz-stage" class="clip" data-start="0" data-duration="8.81" data-track-index="0" data-layout-allow-overflow data-layout-allow-overlap>
      <div id="nz-world">{windows}
      </div>
    </div>
    <div id="nz-toasts" class="clip" data-start="3.2" data-duration="2.8" data-track-index="2" data-layout-allow-overlap>{toasts}</div>
    <div id="nz-head" class="clip" data-start="0" data-duration="2.75" data-track-index="3"><span id="nz-head-a" data-var-text="nz-head-a">Every week,</span> <span id="nz-head-b" data-var-text="nz-head-b">a new AI tool.</span></div>
    <div id="nz-slam" class="clip" data-start="4.0" data-duration="1.85" data-track-index="4" data-var-text="nz-slam">Too many tools.</div>
    <div id="nz-pulse" style="position:absolute;inset:0;transform-origin:960px 652px">
    <div id="nz-bg" class="clip" data-start="6.3" data-duration="2.51" data-track-index="2" style="position:absolute;inset:-60px;background:radial-gradient(ellipse 75% 70% at 50% 45%, #fbf6ee 0%, #f1e8da 100%)"></div>
    <div id="nz-calm" class="clip" data-start="5.8" data-duration="3.01" data-track-index="3" data-var-text="nz-calm">There’s a calmer way.</div>
    <div id="nz-btn-wrap" style="position:absolute;inset:0;transform-origin:960px 652px">
    <div id="nz-btn" class="clip" data-start="6.4" data-duration="2.41" data-track-index="6">
      <div id="nz-btn-label">{DOWNLOAD_ICON}<span data-var-text="nz-btn">Download Doyen Studio</span></div>
    </div>
    </div>
    <div id="nz-cursor" class="clip" data-start="2.3" data-duration="6.51" data-track-index="8">{CURSOR_SVG}</div>
    </div>
  </div>
  <script>
    (function () {{
      const tl = gsap.timeline({{ paused: true }});
      // Camera: a slow 3D drift over the desk of tools, the whole time.
      tl.fromTo("#nz-world", {{ rotationY: -16, rotationX: 12, z: -260 }}, {{ rotationY: 10, rotationX: 4, z: 140, duration: 5.67, ease: "power1.inOut" }}, 0);

      // Windows fly in out of depth, each on its beat, and keep floating.
      [{js_windows}].forEach((id) => {{
        const el = document.querySelector(id);
        const d = el.dataset, at = +d.at;
        if (at === 0) {{
          // Frame 0 is the thumbnail: the first window is already there, drifting in.
          tl.fromTo(el, {{ x: +d.x, y: +d.y + 40, z: +d.z - 500, rotationY: +d.ry + 10, rotationX: +d.rx, rotationZ: +d.rz, opacity: 1 }},
            {{ x: +d.x, y: +d.y, z: +d.z, rotationY: +d.ry, rotationX: +d.rx, rotationZ: +d.rz, duration: 0.9, ease: "power3.out" }}, 0);
        }} else
        tl.fromTo(el, {{ x: +d.x * 1.6, y: +d.y * 1.6 - 120, z: -2400, rotationY: +d.ry + 40, rotationX: +d.rx - 30, rotationZ: +d.rz * 3, opacity: 0, filter: "blur(14px)" }},
          {{ x: +d.x, y: +d.y, z: +d.z, rotationY: +d.ry, rotationX: +d.rx, rotationZ: +d.rz, opacity: 1, filter: "blur(0px)", duration: 0.55, ease: "expo.out" }}, at - 0.06);
        tl.to(el, {{ y: +d.y - 26, rotationZ: +d.rz + 2, duration: Math.max(0.2, 5.6 - at), ease: "sine.inOut" }}, at + 0.49);
        // The turn (5.67): blown back into the dark of the page.
        tl.to(el, {{ z: -5200, y: +d.y * 2.2, x: +d.x * 2.2, rotationY: +d.ry - 50, opacity: 0, duration: 0.6, ease: "power3.in" }}, 5.62 + (+d.z % 7) * 0.012);
      }});

      // The hook line, on the first two bar downbeats.
      tl.fromTo("#nz-head-a", {{ opacity: 1, scale: 1.06 }}, {{ opacity: 1, scale: 1, duration: 0.9, ease: "power3.out" }}, 0);
      tl.fromTo("#nz-head-b", {{ opacity: 0, y: 40, filter: "blur(14px)" }}, {{ opacity: 1, y: 0, filter: "blur(0px)", duration: 0.5, ease: "power4.out" }}, 0.86);
      tl.to("#nz-head", {{ opacity: 0, y: -60, scale: 0.92, filter: "blur(10px)", duration: 0.3, ease: "power3.in" }}, 2.42);


      // Errors pop over the pile.
      document.querySelectorAll(".nz-toast").forEach((el, k) => {{
        const at = +el.dataset.at;
        tl.fromTo(el, {{ opacity: 0, scale: 0.6, y: 20 }}, {{ opacity: 1, scale: 1, y: 0, duration: 0.32, ease: "back.out(2.2)" }}, at - 0.04);
        tl.to(el, {{ opacity: 0, y: 60, scale: 0.9, duration: 0.25, ease: "power3.in" }}, 5.6 + k * 0.02);
      }});

      // The slam on the downbeat (4.09), and the jolt on the next (4.88).
      tl.fromTo("#nz-slam", {{ opacity: 0, scale: 1.5, filter: "blur(18px)" }}, {{ opacity: 1, scale: 1, filter: "blur(0px)", duration: 0.12, ease: "expo.out" }}, 4.0);
      tl.fromTo("#nz-stage", {{ filter: "blur(0px)" }}, {{ filter: "blur(5px)", duration: 0.2, ease: "power2.out" }}, 4.03);
      tl.to("#nz-toasts", {{ filter: "blur(3px)", duration: 0.2, ease: "power2.out" }}, 4.03);
      [[4.88, 18], [4.93, -14], [4.98, 10], [5.03, -6], [5.08, 0]].forEach(([t, dx]) => tl.to("#nz-stage", {{ x: dx, y: -dx * 0.6, duration: 0.05, ease: "none" }}, t));
      tl.to("#nz-slam", {{ opacity: 0, scale: 0.94, filter: "blur(12px)", duration: 0.22, ease: "power3.in" }}, 5.6);

      // The calm (winds, 5.67): one line, then the button.
      tl.fromTo("#nz-calm", {{ opacity: 0, y: 24, filter: "blur(12px)" }}, {{ opacity: 1, y: 0, filter: "blur(0px)", duration: 0.7, ease: "power3.out" }}, 5.85);
      // The calm breathes: a slow push toward the button the whole time.
      tl.fromTo(["#nz-calm", "#nz-btn-wrap"], {{ scale: 1 }}, {{ scale: 1.07, duration: 2.9, ease: "sine.inOut" }}, 5.85);
      tl.fromTo("#nz-btn", {{ opacity: 0, scale: 0.86, y: 40 }}, {{ opacity: 1, scale: 1, y: 0, duration: 0.7, ease: "expo.out" }}, 6.4);

      // The cursor: frantic over the pile, then calm, gliding to the button.
      const route = [{cursor_js}];
      tl.set("#nz-cursor", {{ x: route[0][1], y: route[0][2] }}, 2.3);
      for (let k = 1; k < route.length; k++) {{
        const [t, x, y] = route[k], dt = t - route[k - 1][0];
        tl.to("#nz-cursor", {{ x, y, duration: dt * 0.8, ease: "power3.inOut" }}, route[k - 1][0]);
        tl.to("#nz-cursor", {{ scale: 0.82, duration: 0.05, ease: "power2.in" }}, t - 0.06);
        tl.to("#nz-cursor", {{ scale: 1, duration: 0.1, ease: "power2.out" }}, t - 0.01);
      }}
      tl.to("#nz-cursor", {{ x: 1960, y: 1200, duration: 0.4, ease: "power3.in" }}, 5.3);
      tl.to("#nz-cursor", {{ x: 1120, y: 660, duration: 1.1, ease: "power3.inOut" }}, 6.5);
      // Hover (7.55): the button lifts and warms a touch.
      tl.to("#nz-btn", {{ y: -6, backgroundColor: "#2c2621", duration: 0.3, ease: "power2.out" }}, 7.55);
      // Press (7.99): the button and the whole frame sink toward the cursor.
      tl.to("#nz-cursor", {{ scale: 0.8, duration: 0.06, ease: "power2.in" }}, 7.99);
      tl.to("#nz-btn", {{ scale: 0.9, y: 0, duration: 0.07, ease: "power2.in" }}, 7.98);
      tl.to("#nz-pulse", {{ scale: 0.975, duration: 0.07, ease: "power2.in" }}, 7.98);
      tl.to("#nz-bg", {{ scale: 0.97, duration: 0.07, ease: "power2.in" }}, 7.98);
      // Release (8.05): it springs back out, a pulse that runs through everything; the particles take over from here.
      tl.to("#nz-cursor", {{ scale: 1, duration: 0.14, ease: "power2.out" }}, 8.05);
      tl.to("#nz-btn", {{ scale: 1, duration: 0.6, ease: "elastic.out(1.1, 0.38)" }}, 8.05);
      // ...and it turns to ink: the colour floods out of it from here (the reveal scene draws the flood).
      tl.to("#nz-btn", {{ backgroundColor: "#c8391a", boxShadow: "0 24px 60px rgba(200, 57, 26, 0.35)", duration: 0.14, ease: "power2.out" }}, 8.05);
      tl.to("#nz-pulse", {{ scale: 1, duration: 0.7, ease: "elastic.out(1, 0.35)" }}, 8.05);
      tl.to("#nz-bg", {{ scale: 1.03, duration: 0.5, ease: "power3.out" }}, 8.05);
      window.__timelines["noise"] = tl;
    }})();
  </script>
</template>
'''
open(os.path.join(FILM, "compositions", "noise.html"), "w", encoding="utf-8").write(out)
print("wrote noise.html", len(out), "bytes")
