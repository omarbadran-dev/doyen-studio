# Writes compositions/make.html (14.30 -> 19.78 s): describe it, and a website builds itself.
# A one-line brief; its page is drawn as a blueprint (the giant letters traced by hand, the arch set out with a compass);
# on the accent (15.85) the layers fly in and stack in space; on 16.66 they close into one page that fills the frame:
# "Aurum", an exhibition page with a living wax ground, a portrait in an arch, giant letters, gold arches drawn round it.
# Then the page scrolls: the portrait zooms away and the collection rises, its paintings bending with the scroll speed.
# Local cues (music time - 14.30): 1.55 accent, 2.36, 4.69 (18.99) beat, 5.48 (19.78) cut to the parade.
# Run: python -I tools/gen_make.py   (from the film folder; tools/aurum_glyphs.json comes from tools/prep_fayum.py)
import os, json, re

def xform(d, sx, sy, tx, ty):
    """Bakes a scale + translate into absolute M/L/H/V/Q/Z path data (fontTools SVGPathPen output)."""
    out, cmd, toks, i = [], None, re.findall(r"[MLHVQZ]|-?\d*\.?\d+", d), 0
    while i < len(toks):
        t = toks[i]
        if t.isalpha():
            cmd = t; out.append(t); i += 1; continue
        if cmd in "MLQ":
            out.append(f"{float(t) * sx + tx:.1f} {float(toks[i + 1]) * sy + ty:.1f}"); i += 2
        elif cmd == "H":
            out.append(f"{float(t) * sx + tx:.1f}"); i += 1
        else:
            out.append(f"{float(t) * sy + ty:.1f}"); i += 1
    return " ".join(out)

HERE = os.path.dirname(os.path.abspath(__file__))
FILM = os.path.dirname(HERE)
G = json.load(open(os.path.join(HERE, "aurum_glyphs.json")))

# ---------- page geometry (site units = final screen pixels, 1920 x 1080) ----------
FS = 640                      # letter size in px
S = FS / G["upm"]             # font units -> px
TRACK = 24                    # px between letters
BASE = 1000                   # baseline
widths = [g["adv"] * S for g in G["glyphs"]]
x = 960 - (sum(widths) + TRACK * (len(widths) - 1)) / 2
letters_fill, letters_wire = "", ""
for k, g in enumerate(G["glyphs"]):
    d = xform(g["d"], S, -S, x, BASE)
    letters_fill += f'<path id="mk-g{k}" class="mk-glyph" d="{d}"/>'
    letters_wire += f'<path class="mk-w mk-wg" d="{d}" pathLength="100"/>'
    x += widths[k] + TRACK
AX, AT, AW, AH = 960, 110, 420, 700          # arch: centre x, top, width, height
AR = AW // 2                                 # radius of its round top
ACY = AT + AR                                # centre of the round top
def arch(d, bottom=1080):
    r = AR + d
    return f'M{AX - r} {bottom} V{ACY} A{r} {r} 0 0 1 {AX + r} {ACY} V{bottom}'
pattern = "".join(f'<path class="mk-pat" d="{arch(d)}" pathLength="100" style="opacity:{0.62 - k * 0.08:.2f}"/>'
                  for k, d in enumerate([44, 104, 176, 260, 356, 464]))
wire_arches = "".join(f'<path class="mk-w mk-dash" d="{arch(d)}" pathLength="100"/>' for d in [104, 260])
wire = f'''
            <rect class="mk-w" x="3" y="3" width="1914" height="1074" rx="28" pathLength="100"/>
            <path class="mk-w" d="M70 70 H250 M1290 70 H1390 M1440 70 H1540 M1590 70 H1660" pathLength="100"/>
            <rect class="mk-w" x="1690" y="44" width="160" height="52" rx="26" pathLength="100"/>
            <circle class="mk-c mk-dash" cx="{AX}" cy="{ACY}" r="{AR}" pathLength="100"/>
            <path class="mk-c" d="M{AX} {AT - 60} V{AT + AH + 40} M{AX - AR - 70} {ACY} H{AX + AR + 70} M{AX} {ACY} L{AX + AR * 0.707:.0f} {ACY - AR * 0.707:.0f}" pathLength="100"/>
            <path class="mk-w mk-arch-w" d="M{AX - AR} {AT + AH} V{ACY} A{AR} {AR} 0 0 1 {AX + AR} {ACY} V{AT + AH} Z" pathLength="100"/>
            {wire_arches}
            {letters_wire}
            <path class="mk-w" d="M70 350 H420 M70 432 H520 M1640 372 H1820 M1640 408 H1850" pathLength="100" style="stroke-width:14;stroke-linecap:round;opacity:.35"/>
            <circle class="mk-w" cx="1745" cy="880" r="62" pathLength="100"/>'''

# ---------- the collection: eleven portraits in a row ----------
GAL = ["cloak", "lady", "garland", "beard", "necklace", "wreath", "boy", "mantle", "noble", "veil", "gold"]
planes = "".join(f'<div class="mk-plane" id="mk-p{k}"><img src="assets/fayum/{n}.jpg" alt=""></div>' for k, n in enumerate(GAL))

BRIEF = "An exhibition page for portraits that look back."
brief = " ".join(f'<span class="mk-bw">{w}</span>' for w in BRIEF.split())

out = f'''<template>
  <style>
    @font-face {{ font-family: "Fayum Italic"; src: url("assets/fonts/playfair-display-latin-400-italic.woff2") format("woff2"); font-style: normal; font-weight: 400; }}
    #root {{ position: absolute; inset: 0; overflow: hidden; background: radial-gradient(ellipse 70% 70% at 50% 45%, #fffaf3 0%, #efe5d6 100%); }}
    #mk-brief {{ position: absolute; left: 0; right: 0; top: 470px; transform-origin: 50% 50%; text-align: center; font: 400 84px/1.1 "EB Garamond", serif; color: #1d1a17; letter-spacing: -0.015em; }}
    .mk-bw {{ display: inline-block; }}
    #mk-stage {{ position: absolute; inset: 0; perspective: 2600px; perspective-origin: 50% 46%; }}
    #mk-world {{ position: absolute; left: 960px; top: 540px; width: 0; height: 0; transform-style: preserve-3d; }}
    #mk-site {{ position: absolute; left: -960px; top: -540px; width: 1920px; height: 1080px; transform-style: preserve-3d; }}
    .mk-layer {{ position: absolute; left: 0; top: 0; width: 1920px; height: 1080px; }}
    #mk-l0 {{ border-radius: 28px; overflow: hidden; background: #1b120c; box-shadow: 0 80px 160px rgba(40, 24, 12, 0.35); }}
    #mk-wax {{ position: absolute; left: 0; top: 0; width: 1920px; height: 1080px; }}
    #mk-grain {{ position: absolute; inset: 0; opacity: 0.16; mix-blend-mode: overlay; }}
    #mk-shade {{ position: absolute; inset: 0; background: radial-gradient(ellipse 70% 75% at 50% 38%, rgba(10, 6, 3, 0.15) 20%, rgba(10, 6, 3, 0.72) 100%); }}
    .mk-pat {{ fill: none; stroke: #e0b763; stroke-width: 2; }}
    #mk-arch {{ position: absolute; left: {AX - AR}px; top: {AT}px; width: {AW}px; height: {AH}px; border-radius: {AR}px {AR}px 6px 6px; overflow: hidden; box-shadow: 0 40px 80px rgba(8, 4, 2, 0.5); }}
    #mk-hero-img {{ position: absolute; left: -10px; top: -10px; width: {AW + 20}px; height: {AH + 20}px; object-fit: cover; }}
    #mk-arch-line {{ position: absolute; left: {AX - AR - 14}px; top: {AT - 14}px; width: {AW + 28}px; height: {AH + 28}px; border-radius: {AR + 14}px {AR + 14}px 10px 10px; border: 2px solid rgba(224, 183, 99, 0.85); box-sizing: border-box; }}
    .mk-glyph {{ fill: #f2e4c6; }}
    .mk-pane {{ position: absolute; inset: 0; border-radius: 28px; background: linear-gradient(140deg, rgba(255, 246, 228, 0.16) 0%, rgba(255, 246, 228, 0.03) 55%, rgba(255, 246, 228, 0.1) 100%); border: 2px solid rgba(176, 132, 62, 0.75); box-sizing: border-box; box-shadow: 0 30px 60px rgba(60, 36, 16, 0.12); }}
    #mk-l4 {{ color: #f2e4c6; }}
    .mk-mark {{ position: absolute; left: 70px; top: 40px; font: 400 52px/1 "Fayum Italic", serif; }}
    .mk-links {{ position: absolute; right: 270px; top: 56px; display: flex; gap: 46px; font: 500 24px/1 "Inter", sans-serif; opacity: 0.85; }}
    .mk-book {{ position: absolute; left: 1690px; top: 44px; width: 160px; height: 52px; border-radius: 26px; border: 1.5px solid rgba(242, 228, 198, 0.8); box-sizing: border-box; font: 500 22px/49px "Inter", sans-serif; text-align: center; }}
    .mk-sub {{ position: absolute; left: 70px; top: 300px; font: 400 76px/1.05 "Fayum Italic", serif; letter-spacing: -0.01em; }}
    .mk-side {{ position: absolute; left: 1640px; top: 352px; font: 500 24px/1.5 "Inter", sans-serif; opacity: 0.78; }}
    .mk-badge {{ position: absolute; left: 1683px; top: 818px; width: 124px; height: 124px; border-radius: 50%; border: 1.5px solid rgba(242, 228, 198, 0.7); box-sizing: border-box; font: 500 20px/121px "Inter", sans-serif; text-align: center; }}
    .mk-foot {{ position: absolute; left: 70px; top: 990px; font: 500 22px/1 "Inter", sans-serif; opacity: 0.7; }}
    #mk-wire {{ position: absolute; left: 0; top: 0; width: 1920px; height: 1080px; overflow: visible; }}
    .mk-w {{ fill: none; stroke: #1d1a17; stroke-width: 3.2; stroke-linejoin: round; }}
    .mk-c {{ fill: none; stroke: var(--color-accent, #c8391a); stroke-width: 2.4; }}
    .mk-dash {{ stroke-dasharray: 1.2 1.2; }}
    #mk-gal {{ position: absolute; left: 0; top: 0; width: 1920px; height: 1080px; background: radial-gradient(ellipse 75% 70% at 50% 50%, #2b1b11 0%, #120b07 100%); perspective: 1500px; perspective-origin: 50% 50%; overflow: hidden; }}
    #mk-gal-title {{ position: absolute; left: 70px; top: 64px; font: 400 64px/1 "Fayum Italic", serif; color: #f2e4c6; }}
    #mk-gal-count {{ position: absolute; right: 70px; top: 84px; font: 500 24px/1 "Inter", sans-serif; color: rgba(242, 228, 198, 0.75); }}
    #mk-row {{ position: absolute; left: 960px; top: 560px; width: 0; height: 0; transform-style: preserve-3d; }}
    .mk-plane {{ position: absolute; left: -190px; top: -253px; width: 380px; height: 507px; border-radius: 10px; overflow: hidden; box-shadow: 0 30px 60px rgba(0, 0, 0, 0.45); }}
    .mk-plane img {{ width: 100%; height: 100%; object-fit: cover; display: block; }}
  </style>
  <div
    id="root"
    data-composition-id="make"
    data-width="1920"
    data-height="1080"
    data-composition-variables='[{{"id":"mk-brief","type":"string","label":"The brief","default":"{BRIEF}"}}]'
  >
    <div id="mk-brief" class="clip" data-start="0" data-duration="1.78" data-track-index="0">{brief}</div>
    <div id="mk-stage" class="clip" data-start="0.7" data-duration="4.4" data-track-index="1" data-layout-allow-overflow data-layout-allow-overlap>
      <div id="mk-world">
        <div id="mk-site">
          <div id="mk-l0" class="mk-layer"><canvas id="mk-wax" width="320" height="180"></canvas><div id="mk-grain"></div><div id="mk-shade"></div></div>
          <div id="mk-l1" class="mk-layer"><div class="mk-pane"></div><svg class="mk-layer" viewBox="0 0 1920 1080" aria-hidden="true">{pattern}</svg></div>
          <div id="mk-l3" class="mk-layer"><div class="mk-pane"></div><div id="mk-arch-line"></div><div id="mk-arch"><img id="mk-hero-img" src="assets/fayum/hero.jpg" alt="A young man in a gold wreath, Roman Egypt"></div></div>
          <div id="mk-l2" class="mk-layer"><div class="mk-pane"></div><svg class="mk-layer" viewBox="0 0 1920 1080" role="img" aria-label="AURUM">{letters_fill}</svg></div>
          <div id="mk-l4" class="mk-layer"><div class="mk-pane"></div>
            <div class="mk-mark mk-ui">Aurum</div>
            <div class="mk-links mk-ui"><span>Exhibition</span><span>Collection</span><span>Visit</span></div>
            <div class="mk-book mk-ui">Book a visit</div>
            <div class="mk-sub mk-ui">Portraits<br>that look back</div>
            <div class="mk-side mk-ui">Roman Egypt<br>1st to 3rd century</div>
            <div class="mk-badge mk-ui">Scroll</div>
            <div class="mk-foot mk-ui">Hall 7. Opens 14 March</div>
          </div>
          <svg id="mk-wire" class="mk-layer" viewBox="0 0 1920 1080" aria-hidden="true">{wire}
          </svg>
        </div>
      </div>
    </div>
    <div id="mk-gal" class="clip" data-start="4.2" data-duration="1.28" data-track-index="2" data-layout-allow-overflow data-layout-allow-overlap>
      <div id="mk-gal-title">The collection</div>
      <div id="mk-gal-count">Eleven portraits</div>
      <div id="mk-row">{planes}</div>
    </div>
  </div>
  <script>
    (function () {{
      const tl = gsap.timeline({{ paused: true }});
      const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);

      // ---------- the living wax ground: warped value noise, low-res, scaled up; seeded, a pure function of time ----------
      const WX = 320, WY = 180;
      const wctx = document.getElementById("mk-wax").getContext("2d");
      const wimg = wctx.createImageData(WX, WY);
      let seed = 0x5eed1e;
      const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
      const perm = new Uint8Array(512);
      for (let i = 0; i < 256; i++) perm[i] = i;
      for (let i = 255; i > 0; i--) {{ const j = Math.floor(rnd() * (i + 1)); const t = perm[i]; perm[i] = perm[j]; perm[j] = t; }}
      for (let i = 0; i < 256; i++) perm[i + 256] = perm[i];
      const hash = (ix, iy) => perm[(perm[ix & 255] + iy) & 255] / 255;
      function vn(x, y) {{
        const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
        const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
        const a = hash(ix, iy), b = hash(ix + 1, iy), c = hash(ix, iy + 1), d = hash(ix + 1, iy + 1);
        return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
      }}
      function fbm(x, y) {{
        let v = 0, a = 0.5;
        for (let o = 0; o < 4; o++) {{ v += a * vn(x, y); x = x * 2.03 + 17.1; y = y * 2.01 + 3.7; a *= 0.5; }}
        return v / 0.9375;
      }}
      const STOPS = [[0, 16, 10, 7], [0.34, 44, 24, 13], [0.52, 86, 36, 18], [0.66, 128, 76, 32], [0.8, 178, 134, 68], [0.92, 214, 180, 116], [1, 232, 204, 150]];
      function wax(t) {{
        const d = wimg.data;
        let p = 0;
        for (let j = 0; j < WY; j++) {{
          for (let i = 0; i < WX; i++) {{
            const x = (i / WX) * 2.7, y = (j / WY) * 1.5;
            const q1 = fbm(x + 0.07 * t, y), q2 = fbm(x + 5.2, y + 1.3 - 0.05 * t);
            const r1 = fbm(x + 2.4 * q1 + 1.7 + 0.04 * t, y + 2.4 * q2 + 9.2), r2 = fbm(x + 2.4 * q1 + 8.3, y + 2.4 * q2 + 2.8 + 0.03 * t);
            let v = fbm(x + 2.6 * r1, y + 2.6 * r2);
            v = clamp01((v - 0.22) / 0.62);
            const ridge = Math.pow(1 - Math.abs(r1 * 2 - 1), 16);
            v = clamp01(v * 0.8 + ridge * 0.32);
            let k = 1;
            while (k < STOPS.length - 1 && STOPS[k][0] < v) k++;
            const A = STOPS[k - 1], B = STOPS[k], u = (v - A[0]) / (B[0] - A[0]);
            d[p] = A[1] + (B[1] - A[1]) * u; d[p + 1] = A[2] + (B[2] - A[2]) * u; d[p + 2] = A[3] + (B[3] - A[3]) * u; d[p + 3] = 255;
            p += 4;
          }}
        }}
        wctx.putImageData(wimg, 0, 0);
      }}
      // a still grain over the wax, made once
      (function () {{
        const g = document.createElement("canvas"); g.width = g.height = 256;
        const gc = g.getContext("2d"), gi = gc.createImageData(256, 256);
        for (let i = 0; i < gi.data.length; i += 4) {{ const v = 80 + rnd() * 120; gi.data[i] = gi.data[i + 1] = gi.data[i + 2] = v; gi.data[i + 3] = 255; }}
        gc.putImageData(gi, 0, 0);
        document.getElementById("mk-grain").style.backgroundImage = "url(" + g.toDataURL() + ")";
      }})();

      // ---------- A. the brief (0 -> 1.0) ----------
      tl.fromTo(".mk-bw", {{ opacity: 0, y: 18, filter: "blur(8px)" }}, {{ opacity: 1, y: 0, filter: "blur(0px)", duration: 0.3, ease: "power3.out", stagger: 0.06 }}, 0.03);
      tl.to("#mk-brief", {{ y: -408, scale: 0.56, duration: 0.62, ease: "expo.inOut" }}, 0.7);
      tl.to("#mk-brief", {{ opacity: 0, y: -446, filter: "blur(8px)", duration: 0.2, ease: "power2.in" }}, 1.44);

      // ---------- B. the blueprint draws itself, face on (0.8 -> 1.55) ----------
      tl.set("#mk-site", {{ scale: 0.62, rotationX: 0, rotationZ: 0 }}, 0);
      tl.set(["#mk-l0", "#mk-l1", "#mk-l2", "#mk-l3", "#mk-l4"], {{ opacity: 0 }}, 0);
      tl.fromTo("#mk-wire .mk-w:not(.mk-wg):not(.mk-dash), #mk-wire .mk-c:not(.mk-dash)", {{ strokeDasharray: "100 100", strokeDashoffset: 100 }},
        {{ strokeDashoffset: 0, duration: 0.42, ease: "power2.inOut", stagger: 0.05 }}, 0.8);
      tl.fromTo("#mk-wire .mk-dash", {{ opacity: 0 }}, {{ opacity: 1, duration: 0.3, ease: "none", stagger: 0.08 }}, 0.95);
      tl.fromTo("#mk-wire .mk-wg", {{ strokeDasharray: "100 100", strokeDashoffset: 100 }},
        {{ strokeDashoffset: 0, duration: 0.5, ease: "power1.inOut", stagger: 0.07 }}, 0.92);
      tl.fromTo("#mk-site", {{ rotationX: 0, rotationZ: 0 }}, {{ rotationX: 14, rotationZ: -5, duration: 0.75, ease: "sine.inOut" }}, 0.8);

      // ---------- C. the accent (1.55): it tips back and every layer drops into place, stacked in space ----------
      const LAY = ["#mk-l0", "#mk-l1", "#mk-l3", "#mk-l2", "#mk-l4"];
      tl.to("#mk-site", {{ rotationX: 54, rotationZ: -30, scale: 0.6, y: -16, duration: 0.7, ease: "expo.out" }}, 1.55);
      tl.to("#mk-site", {{ rotationX: 50, rotationZ: -24, duration: 0.11, ease: "none" }}, 2.25);
      LAY.forEach((id, k) => {{
        tl.fromTo(id, {{ opacity: 0, z: 1500 + k * 180 }}, {{ opacity: 1, z: k * 95, duration: 0.62, ease: "expo.out", immediateRender: false }}, 1.55 + k * 0.07);
      }});
      tl.to("#mk-wire", {{ z: 520, duration: 0.5, ease: "expo.out" }}, 1.55);
      tl.to("#mk-wire", {{ opacity: 0, duration: 0.3, ease: "power1.in" }}, 1.95);

      // ---------- D. 2.36: they close into one page, face on, and it fills the frame ----------
      LAY.forEach((id, k) => tl.to(id, {{ z: 0, duration: 0.52, ease: "expo.inOut" }}, 2.36 + (4 - k) * 0.025));
      tl.to("#mk-site", {{ rotationX: 0, rotationZ: 0, scale: 1, y: 0, duration: 0.64, ease: "expo.inOut" }}, 2.36);
      tl.to("#mk-l0", {{ borderRadius: 0, duration: 0.3, ease: "power2.in" }}, 2.7);
      tl.to(".mk-pane", {{ opacity: 0, duration: 0.34, ease: "power2.in" }}, 2.44);

      // ---------- E. the page is alive (3.0 -> 4.2) ----------
      tl.fromTo("#mk-hero-img", {{ scale: 1.14 }}, {{ scale: 1.0, duration: 2.4, ease: "sine.out" }}, 1.8);
      tl.fromTo(".mk-glyph", {{ y: 26 }}, {{ y: 0, duration: 0.9, ease: "expo.out", stagger: 0.04 }}, 2.7);
      tl.fromTo("#mk-l2", {{ x: -10 }}, {{ x: 12, duration: 1.5, ease: "sine.inOut" }}, 2.9);
      tl.fromTo("#mk-l3", {{ x: 8 }}, {{ x: -8, duration: 1.5, ease: "sine.inOut" }}, 2.9);
      tl.fromTo(".mk-pat", {{ strokeDasharray: "100 100", strokeDashoffset: 100 }}, {{ strokeDashoffset: 0, duration: 0.8, ease: "power2.out", stagger: 0.05 }}, 1.66);
      tl.fromTo(".mk-ui", {{ opacity: 0, y: 14 }}, {{ opacity: 1, y: 0, duration: 0.4, ease: "power3.out", stagger: 0.03 }}, 1.86);

      // ---------- F. 4.2: the page scrolls; the portrait zooms away; the collection rises, bent by the speed ----------
      const world = document.getElementById("mk-world"), gal = document.getElementById("mk-gal");
      const planes = Array.from(document.querySelectorAll(".mk-plane"));
      const SPAN = 430, N = planes.length;
      const scroll = (t) => {{ const u = clamp01((t - 4.2) / 1.1); return 1080 * u * u * u * (u * (u * 6 - 15) + 10); }};
      const speed = (t) => {{ const u = clamp01((t - 4.2) / 1.1); return (1080 * 30 * u * u * (u - 1) * (u - 1)) / 1.1; }};
      tl.to("#mk-arch", {{ scale: 1.5, filter: "blur(10px)", opacity: 0, duration: 0.55, ease: "power2.in" }}, 4.2);
      tl.to("#mk-arch-line", {{ scale: 1.5, opacity: 0, duration: 0.45, ease: "power2.in" }}, 4.2);
      function scene(t) {{
        // every frame sets the scroll, so any seek order lands the same frame
        const s = scroll(t), vn = Math.min(1, speed(t) / 1840);
        gsap.set(world, {{ y: -s }});
        gsap.set(gal, {{ y: 1080 - s }});
        if (t >= 1.45 && t < 5.3) wax(t);
        if (t < 4.15) return;
        const drift = 360 - 720 * clamp01((t - 4.2) / 1.28);
        planes.forEach((p, i) => {{
          const x = (i - (N - 1) / 2) * SPAN + drift, ph = x * 0.0042;
          const A = 150 * vn;
          gsap.set(p, {{ x, y: A * Math.sin(ph + 1.2), z: -A * 1.3 * Math.cos(ph + 1.2), rotationY: -22 * vn * Math.cos(ph), rotationX: 16 * vn, rotationZ: 5 * vn * Math.sin(ph) }});
        }});
      }}
      const clock = {{ t: 0 }};
      tl.fromTo(clock, {{ t: 0 }}, {{ t: 5.48, duration: 5.48, ease: "none", onUpdate: () => scene(clock.t) }}, 0);
      tl.fromTo("#mk-gal-title, #mk-gal-count", {{ opacity: 0 }}, {{ opacity: 1, duration: 0.3, ease: "none" }}, 4.6);
      scene(0);
      window.__timelines["make"] = tl;
    }})();
  </script>
</template>
'''
open(os.path.join(FILM, "compositions", "make.html"), "w", encoding="utf-8").write(out)
print("wrote make.html", len(out))
