# Writes compositions/parade.html (19.78 -> 22.15 s): a fast run of the components Doyen builds, cut on the beat.
# Six live pieces sit side by side on one big wall: velocity type, a ring of portraits, a deck, a diagram,
# a dithered portrait and a report. The camera jumps from piece to piece on the beats (each one full frame),
# pulls back on 21.755 to show the whole wall working at once, then rushes into the burst (22.15).
# Local cues (music time - 19.78): 0.395, 0.79, 1.185, 1.58, 1.78, 1.975, rush 2.17, end 2.37.
# Run: python -I tools/gen_parade.py   (from the film folder; assets/fayum/ comes from tools/prep_fayum.py)
import os

HERE = os.path.dirname(os.path.abspath(__file__))
FILM = os.path.dirname(HERE)
LUMA = open(os.path.join(FILM, "assets", "fayum", "mantle-luma.b64"), encoding="ascii").read().strip()

W, H, GAP = 1920, 1080, 77          # one piece = one frame; the wall is 3 x 2 pieces with a gap between
SLOT = {"type": (0, 0), "map": (1, 0), "ring": (2, 0), "deck": (0, 1), "dither": (1, 1), "report": (2, 1)}
def origin(name):
    c, r = SLOT[name]
    return c * (W + GAP), r * (H + GAP)
def piece(name, inner, extra=""):
    x, y = origin(name)
    return f'<div class="pa-piece" id="pa-p-{name}" style="left:{x}px;top:{y}px{extra}">{inner}</div>'

EYE = ('<path d="M6 62C4 36 26 8 62 8c20 0 32 8 30 19-2 10-14 12-26 11C46 36 22 42 6 62Z"/>'
       '<path d="M94 38c2 26-20 54-56 54C18 92 6 84 8 73c2-10 14-12 26-11 20 2 44-4 60-24Z"/>')

# ---------- 1. velocity type: four rows sweep in, skewed by their own speed, then drift ----------
ROWS = [("PORTRAITS THAT LOOK BACK", "pa-fill"), ("AURUM", "pa-gold"), ("ROMAN EGYPT, FIRST TO THIRD CENTURY", "pa-red"), ("ELEVEN PORTRAITS", "pa-line")]
rows = "".join(f'<div class="pa-row {cls}" id="pa-row{k}" style="top:{-22 + k * 272}px">{("&#8195;" + txt) * 7}</div>' for k, (txt, cls) in enumerate(ROWS))
p_type = piece("type", rows)

# ---------- 2. a ring of portraits, spinning down ----------
GAL = ["cloak", "lady", "garland", "beard", "necklace", "wreath", "boy", "mantle", "noble", "veil", "gold"]
RING_R = 700
ring = "".join(f'<div class="pa-card" style="transform:rotateY({k * 360 / len(GAL):.2f}deg) translateZ({RING_R}px)"><img src="assets/fayum/{n}.jpg" alt=""><i class="pa-shade"></i></div>'
               for k, n in enumerate(GAL))
p_ring = piece("ring", f'<div class="pa-ring-stage"><div class="pa-ring-tilt"><div id="pa-ring">{ring}</div></div></div>')

# ---------- 3. the deck: three slides fly in and fan out ----------
SW, SH = 960, 540
bars = "".join(f'<i class="pa-bar{" pa-hot" if k == 3 else ""}" style="left:{90 + k * 150}px;height:{h}px"></i>' for k, h in enumerate([120, 180, 150, 300, 210]))
deck = f'''<div class="pa-deck">
          <div class="pa-slide pa-s1" id="pa-s1"><small>Fayum. The spring opening</small><h2>Portraits that<br>look back</h2><div class="pa-s1-arch"><img src="assets/fayum/hero.jpg" alt=""></div></div>
          <div class="pa-slide pa-s2" id="pa-s2"><small>Visitors per week</small><div class="pa-bars">{bars}</div><div class="pa-axis"></div></div>
          <div class="pa-slide pa-s3" id="pa-s3"><div class="pa-big">+38%</div><p>visitors since<br>the opening day</p></div>
        </div>'''
p_deck = piece("deck", deck)

# ---------- 4. the diagram: how Doyen works ----------
DW, DH = 1600, 760
def node(id_, x, y, w, h, label):
    return (f'<g id="{id_}" class="pa-node"><rect x="{x}" y="{y}" width="{w}" height="{h}" rx="22"/>'
            f'<text x="{x + w / 2}" y="{y + h / 2 + 12}" text-anchor="middle">{label}</text></g>')
def curve(id_, x1, y1, x2, y2):
    mx = (x1 + x2) / 2
    return f'<path id="{id_}" class="pa-edge" d="M{x1} {y1} C{mx} {y1} {mx} {y2} {x2} {y2}" pathLength="100"/>'
AIS = [("Claude", 150), ("Codex", 335), ("Gemini", 520)]
OUTS = [("Website", 60), ("Deck", 250), ("Diagram", 440), ("Report", 630)]
edges = curve("pa-e0", 300, 380, 430, 380)
edges += "".join(curve(f"pa-e1{k}", 730, 380, 860, y + 45) for k, (_, y) in enumerate(AIS))
edges += "".join(curve(f"pa-e3{k}", 1100, y + 45, 1100, AIS[1][1] + 45) for k, (_, y) in enumerate(AIS) if k != 1)
edges += "".join(curve(f"pa-e2{k}", 1100, AIS[1][1] + 45, 1250, y + 45) for k, (_, y) in enumerate(OUTS))
nodes = node("pa-n0", 40, 325, 260, 110, "Your idea")
nodes += (f'<g id="pa-n1" class="pa-node pa-dark"><rect x="430" y="310" width="300" height="140" rx="26"/>'
          f'<svg x="455" y="340" width="80" height="80" viewBox="0 0 100 100" class="pa-eye">{EYE}<circle cx="56" cy="48" r="7" class="pa-pupil"/></svg>'
          f'<text x="640" y="392" text-anchor="middle">Doyen</text></g>')
nodes += "".join(node(f"pa-a{k}", 860, y, 240, 90, n) for k, (n, y) in enumerate(AIS))
nodes += "".join(node(f"pa-o{k}", 1250, y, 300, 90, n) for k, (n, y) in enumerate(OUTS))
p_map = piece("map", f'<svg class="pa-map" viewBox="0 0 {DW} {DH}" width="{DW}" height="{DH}" role="img" aria-label="Your idea goes to Doyen, which works with Claude, Codex and Gemini, and makes a website, a deck, a diagram and a report">{edges}{nodes}</svg>')

# ---------- 5. a dithered portrait, developing top to bottom ----------
p_dither = piece("dither", '<canvas id="pa-dither" width="135" height="180"></canvas>')

# ---------- 6. the report: one page rises ----------
lines = "".join(f'<i style="top:{y}px;width:{w}px"></i>' for y, w in [(200, 520), (236, 480), (272, 510), (308, 360), (690, 250), (726, 230), (762, 260), (798, 180)])
report = f'''<div class="pa-page" id="pa-page">
          <small>Aurum exhibition report</small>
          <h3>The opening month</h3>
          <div class="pa-lines">{lines}</div>
          <svg class="pa-donut" viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="38" class="pa-ring-bg"/><circle id="pa-donut" cx="50" cy="50" r="38" class="pa-ring-fg" pathLength="100"/></svg>
          <div class="pa-donut-label">72%</div>
          <div class="pa-donut-note">came back twice</div>
        </div>'''
p_report = piece("report", report)

edge_ids = ",".join(f'"#pa-e{k}"' for k in ["0", "10", "11", "12", "30", "32", "20", "21", "22", "23"])
GX, GY = (3 * W + 2 * GAP) / 2, (2 * H + GAP) / 2   # the wall's centre
C = {n: (origin(n)[0] + W / 2, origin(n)[1] + H / 2) for n in SLOT}
cuts = [("type", 0.0), ("ring", 0.395), ("deck", 0.79), ("map", 1.185), ("dither", 1.58), ("report", 1.78)]
cuts_js = ",".join(f'[{t}, {C[n][0]}, {C[n][1]}]' for n, t in cuts)

out = f'''<template>
  <style>
    @font-face {{ font-family: "Fayum Gothic"; src: url("assets/fonts/league-gothic-latin-400-normal.woff2") format("woff2"); font-weight: 400; }}
    @font-face {{ font-family: "Fayum Italic"; src: url("assets/fonts/playfair-display-latin-400-italic.woff2") format("woff2"); font-weight: 400; }}
    #root {{ position: absolute; inset: 0; overflow: hidden; background: #e9dfd0; }}
    #pa-world {{ position: absolute; left: 0; top: 0; width: {3 * W + 2 * GAP}px; height: {2 * H + GAP}px; transform-origin: 0 0; }}
    .pa-piece {{ position: absolute; width: {W}px; height: {H}px; overflow: hidden; }}
    /* velocity type */
    #pa-p-type {{ background: radial-gradient(ellipse 80% 80% at 50% 45%, #241710 0%, #110a06 100%); }}
    .pa-row {{ position: absolute; left: 0; white-space: nowrap; font: 400 300px/1 "Fayum Gothic", sans-serif; letter-spacing: 0.005em; transform-origin: 50% 50%; }}
    .pa-fill {{ color: #f2e4c6; }}
    .pa-gold {{ color: transparent; -webkit-text-stroke: 3px #e0b763; }}
    .pa-red {{ color: var(--color-accent, #c8391a); }}
    .pa-line {{ color: transparent; -webkit-text-stroke: 3px rgba(242, 228, 198, 0.75); }}
    /* ring */
    #pa-ring {{ position: absolute; left: 0; top: 0; width: 0; height: 0; transform-style: preserve-3d; }}
    .pa-ring-stage {{ position: absolute; inset: 0; perspective: 1500px; perspective-origin: 50% 40%; background: radial-gradient(ellipse 70% 60% at 50% 55%, #3d2617 0%, #170e09 70%, #0f0905 100%); }}
    .pa-ring-tilt {{ position: absolute; left: 960px; top: 520px; width: 0; height: 0; transform-style: preserve-3d; transform: rotateX(-9deg); }}
    .pa-card {{ position: absolute; left: -160px; top: -214px; width: 320px; height: 427px; border-radius: 10px; overflow: hidden; box-shadow: 0 0 0 1.5px rgba(224, 183, 99, 0.7); }}
    .pa-card img {{ width: 100%; height: 100%; object-fit: cover; display: block; }}
    .pa-shade {{ position: absolute; inset: 0; background: #0d0805; opacity: 0; display: block; }}
    /* deck */
    #pa-p-deck {{ background: radial-gradient(ellipse 70% 70% at 50% 42%, #fffaf3 0%, #efe5d6 100%); }}
    .pa-deck {{ position: absolute; inset: 0; perspective: 2000px; perspective-origin: 50% 45%; }}
    .pa-slide {{ position: absolute; left: {960 - SW // 2}px; top: {520 - SH // 2}px; width: {SW}px; height: {SH}px; border-radius: 22px; overflow: hidden; box-shadow: 0 50px 100px rgba(40, 28, 16, 0.25); }}
    .pa-slide small {{ position: absolute; left: 64px; top: 56px; font: 500 28px/1 "Inter", sans-serif; }}
    .pa-s1 {{ background: #1d130d; color: #f2e4c6; }}
    .pa-s1 small {{ opacity: 0.7; }}
    .pa-s1 h2 {{ position: absolute; left: 64px; top: 170px; margin: 0; font: 400 96px/1.02 "Fayum Italic", serif; }}
    .pa-s1-arch {{ position: absolute; left: 676px; top: 70px; width: 220px; height: 400px; border-radius: 110px 110px 6px 6px; overflow: hidden; box-shadow: 0 0 0 2px rgba(224, 183, 99, 0.8); }}
    .pa-s1-arch img {{ width: 100%; height: 100%; object-fit: cover; display: block; }}
    .pa-s2 {{ background: #fbf6ee; color: #1d1a17; }}
    .pa-bars {{ position: absolute; left: 0; right: 0; bottom: 90px; height: 300px; }}
    .pa-bar {{ position: absolute; bottom: 0; width: 96px; border-radius: 10px 10px 0 0; background: #1d1a17; transform-origin: 50% 100%; display: block; }}
    .pa-hot {{ background: var(--color-accent, #c8391a); }}
    .pa-axis {{ position: absolute; left: 64px; right: 64px; bottom: 88px; height: 3px; background: #1d1a17; }}
    .pa-s3 {{ background: #fffdf9; color: #1d1a17; }}
    .pa-big {{ position: absolute; left: 64px; top: 110px; font: 400 230px/1 "EB Garamond", serif; color: var(--color-accent, #c8391a); letter-spacing: -0.03em; }}
    .pa-s3 p {{ position: absolute; left: 70px; top: 370px; margin: 0; font: 400 40px/1.25 "Inter", sans-serif; color: #5a4f44; }}
    /* diagram */
    #pa-p-map {{ background-color: #fbf6ee; background-image: radial-gradient(circle, rgba(29, 26, 23, 0.16) 1.6px, transparent 2px); background-size: 40px 40px; }}
    .pa-map {{ position: absolute; left: {960 - DW // 2}px; top: {540 - DH // 2}px; overflow: visible; }}
    .pa-edge {{ fill: none; stroke: #1d1a17; stroke-width: 4; }}
    .pa-node rect {{ fill: #fffdf9; stroke: #1d1a17; stroke-width: 3; }}
    .pa-node text {{ font: 500 36px "Inter", sans-serif; fill: #1d1a17; }}
    .pa-dark rect {{ fill: #1d1a17; stroke: #1d1a17; }}
    .pa-dark text {{ fill: #fbf6ee; font: 400 52px "EB Garamond", serif; }}
    .pa-eye path {{ fill: #fbf6ee; }}
    .pa-pupil {{ fill: var(--color-pupil, #e4481f); }}
    /* dither */
    #pa-p-dither {{ background: #140c08; }}
    #pa-dither {{ position: absolute; left: {960 - 405}px; top: 0; width: 810px; height: 1080px; image-rendering: pixelated; }}
    /* report */
    #pa-p-report {{ background: radial-gradient(ellipse 70% 70% at 50% 40%, #fffaf3 0%, #ece2d3 100%); }}
    .pa-page {{ position: absolute; left: 640px; top: 90px; width: 640px; height: 900px; background: #fffdf9; border-radius: 14px; box-shadow: 0 60px 120px rgba(40, 28, 16, 0.28); color: #1d1a17; }}
    .pa-page small {{ position: absolute; left: 60px; top: 60px; font: 500 28px/1 "Inter", sans-serif; color: #8a7b6a; }}
    .pa-page h3 {{ position: absolute; left: 60px; top: 104px; margin: 0; font: 400 64px/1 "EB Garamond", serif; }}
    .pa-lines i {{ position: absolute; left: 60px; height: 14px; border-radius: 7px; background: #e9e0d2; display: block; }}
    .pa-donut {{ position: absolute; left: 60px; top: 380px; width: 250px; height: 250px; transform: rotate(-90deg); }}
    .pa-ring-bg {{ fill: none; stroke: #efe6d8; stroke-width: 14; }}
    .pa-ring-fg {{ fill: none; stroke: var(--color-accent, #c8391a); stroke-width: 14; stroke-linecap: round; }}
    .pa-donut-label {{ position: absolute; left: 60px; top: 470px; width: 250px; text-align: center; font: 400 64px/1 "EB Garamond", serif; }}
    .pa-donut-note {{ position: absolute; left: 350px; top: 488px; font: 400 34px/1.2 "Inter", sans-serif; color: #5a4f44; }}
    #pa-flash {{ position: absolute; inset: 0; background: #faf6ef; opacity: 0; }}
  </style>
  <div id="root" data-composition-id="parade" data-width="1920" data-height="1080">
    <div id="pa-stage" class="clip" data-start="0" data-duration="2.37" data-track-index="0" data-layout-allow-overflow data-layout-allow-overlap>
      <div id="pa-world">
        {p_type}
        {p_map}
        {p_ring}
        {p_deck}
        {p_dither}
        {p_report}
      </div>
    </div>
    <div id="pa-flash" class="clip" data-start="2.12" data-duration="0.25" data-track-index="1"></div>
  </div>
  <script>
    (function () {{
      const tl = gsap.timeline({{ paused: true }});
      const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
      const expoOut = (x) => (x >= 1 ? 1 : 1 - Math.pow(2, -10 * x));

      // ---------- the camera: full frame on one piece at a time, then the whole wall ----------
      const world = document.getElementById("pa-world");
      const CUTS = [{cuts_js}];
      const WALL = {(3 * W + 2 * GAP):.0f}, FIT = 1848 / WALL, GX = {GX}, GY = {GY};
      const pieces = Array.from(document.querySelectorAll(".pa-piece"));
      function camera(p) {{
        let s, fx, fy;
        if (p < 1.975) {{
          let k = 0;
          while (k < CUTS.length - 1 && p >= CUTS[k + 1][0]) k++;
          s = 1 + 0.07 * Math.exp(-(p - CUTS[k][0]) / 0.09);        // each cut lands with a small punch
          fx = CUTS[k][1]; fy = CUTS[k][2];
        }} else {{
          const u = expoOut(clamp01((p - 1.975) / 0.36));
          s = Math.exp(Math.log(FIT) * u);
          fx = CUTS[5][1] + (GX - CUTS[5][1]) * u; fy = CUTS[5][2] + (GY - CUTS[5][2]) * u;
        }}
        if (p > 2.17) {{ const r = clamp01((p - 2.17) / 0.2); s *= 1 + 2.4 * r * r * r; }}   // the rush into the burst
        gsap.set(world, {{ x: 960 - s * fx, y: 540 - s * fy, scale: s }});
        const round = p < 1.975 ? 0 : 36 * clamp01((p - 1.975) / 0.12);
        pieces.forEach((el) => (el.style.borderRadius = round + "px"));
      }}

      // ---------- 1. velocity type ----------
      const rows = Array.from(document.querySelectorAll(".pa-row"));
      const DIR = [1, -1, 1, -1], AMP = [1500, 1800, 1300, 1700], DRIFT = [220, 260, 200, 240], BASE = [-5200, -400, -5200, -400];
      function type(p) {{
        rows.forEach((r, k) => {{
          const sweep = AMP[k] * (1 - Math.exp(-p / 0.16)), x = BASE[k] + DIR[k] * (sweep + DRIFT[k] * p);
          const speed = AMP[k] / 0.16 * Math.exp(-p / 0.16) + DRIFT[k];
          gsap.set(r, {{ x, skewX: -DIR[k] * Math.min(22, speed / 420) }});
        }});
      }}

      // ---------- 2. the ring spins down; the far side falls into shadow ----------
      const ringEl = document.getElementById("pa-ring");
      const shades = Array.from(document.querySelectorAll(".pa-shade"));
      const N = shades.length;
      function ring(p) {{
        const q = Math.max(0, p - 0.3), th = -340 * (1 - Math.exp(-q / 0.24)) - 26 * q + 18;
        ringEl.style.transform = "rotateY(" + th + "deg)";
        shades.forEach((el, i) => {{
          const f = Math.cos(((th + (i * 360) / N) * Math.PI) / 180);
          el.style.opacity = (0.82 * (1 - f) / 2).toFixed(3);
        }});
      }}

      // ---------- 5. dither: Bayer 8 x 8, gold on umber, developing top to bottom ----------
      const RAW = atob("{LUMA}");
      const DX = 135, DY = 180, lum = new Float32Array(DX * DY);
      for (let y = 0; y < DY; y++) for (let x = 0; x < DX; x++) {{
        const a = (2 * y) * 270 + 2 * x;
        lum[y * DX + x] = (RAW.charCodeAt(a) + RAW.charCodeAt(a + 1) + RAW.charCodeAt(a + 270) + RAW.charCodeAt(a + 271)) / 1020;
      }}
      const BAYER = [0,32,8,40,2,34,10,42,48,16,56,24,50,18,58,26,12,44,4,36,14,46,6,38,60,28,52,20,62,30,54,22,3,35,11,43,1,33,9,41,51,19,59,27,49,17,57,25,15,47,7,39,13,45,5,37,63,31,55,23,61,29,53,21];
      const dctx = document.getElementById("pa-dither").getContext("2d"), dimg = dctx.createImageData(DX, DY);
      function dither(p) {{
        const q = clamp01((p - 1.5) / 0.24), d = dimg.data;
        for (let y = 0; y < DY; y++) {{
          const dev = clamp01(q * 1.7 - (y / DY) * 0.7);
          for (let x = 0; x < DX; x++) {{
            const i = y * DX + x, o = i * 4, on = lum[i] * dev * 1.08 > (BAYER[(y & 7) * 8 + (x & 7)] + 0.5) / 64;
            d[o] = on ? 233 : 20; d[o + 1] = on ? 196 : 12; d[o + 2] = on ? 122 : 8; d[o + 3] = 255;
          }}
        }}
        dctx.putImageData(dimg, 0, 0);
      }}

      // ---------- 3. the deck flies in and fans out (0.79) ----------
      [["#pa-s1", -9, -90, -60], ["#pa-s2", -1, 0, 0], ["#pa-s3", 8, 90, 60]].forEach(([id, rz, x, z], k) => {{
        tl.fromTo(id, {{ x: 2300, y: -200, z: 400, rotationY: -70, rotationZ: 30 }},
          {{ x, y: Math.abs(rz) * 4, z, rotationY: 0, rotationZ: rz, duration: 0.6, ease: "expo.out" }}, 0.66 + k * 0.05);
      }});
      tl.fromTo(".pa-bar", {{ scaleY: 0 }}, {{ scaleY: 1, duration: 0.4, ease: "expo.out", stagger: 0.04 }}, 0.8);

      // ---------- 4. the diagram draws itself (1.185) ----------
      tl.fromTo("#pa-n0, #pa-n1", {{ opacity: 0, scale: 0.7, transformOrigin: "50% 50%" }}, {{ opacity: 1, scale: 1, duration: 0.22, ease: "back.out(2)", stagger: 0.05 }}, 1.1);
      tl.fromTo([{edge_ids}], {{ strokeDasharray: 100, strokeDashoffset: 100 }}, {{ strokeDashoffset: 0, duration: 0.16, ease: "power2.out", stagger: 0.018 }}, 1.15);
      tl.fromTo("#pa-a0, #pa-a1, #pa-a2", {{ opacity: 0, x: -30 }}, {{ opacity: 1, x: 0, duration: 0.2, ease: "expo.out", stagger: 0.03 }}, 1.2);
      tl.fromTo("#pa-o0, #pa-o1, #pa-o2, #pa-o3", {{ opacity: 0, x: -30 }}, {{ opacity: 1, x: 0, duration: 0.2, ease: "expo.out", stagger: 0.03 }}, 1.29);

      // ---------- 6. the report rises (1.78) ----------
      tl.fromTo("#pa-page", {{ y: 980, rotationZ: -5 }}, {{ y: 0, rotationZ: -2, duration: 0.4, ease: "expo.out" }}, 1.71);
      tl.fromTo("#pa-donut", {{ strokeDasharray: 100, strokeDashoffset: 100 }}, {{ strokeDashoffset: 28, duration: 0.36, ease: "power3.out" }}, 1.8);

      // ---------- into the burst ----------
      tl.fromTo("#pa-flash", {{ opacity: 0 }}, {{ opacity: 1, duration: 0.25, ease: "power2.in" }}, 2.12);

      const clock = {{ t: 0 }};
      const frame = (p) => {{ camera(p); type(p); ring(p); dither(p); }};
      tl.fromTo(clock, {{ t: 0 }}, {{ t: 2.37, duration: 2.37, ease: "none", onUpdate: () => frame(clock.t) }}, 0);
      frame(0);
      window.__timelines["parade"] = tl;
    }})();
  </script>
</template>
'''
open(os.path.join(FILM, "compositions", "parade.html"), "w", encoding="utf-8").write(out)
print("wrote parade.html", len(out))
