# Writes compositions/gather.html (10.76 -> 12.31 s): every AI orbits Doyen's eye, then is drawn into it.
# Run: python -I tools/gen_gather.py   (from the film folder)
import os, re

HERE = os.path.dirname(os.path.abspath(__file__))
FILM = os.path.dirname(HERE)
LOGOS = os.path.join(FILM, "..", "material", "logos")
SLUGS = ["openai", "claude", "googlegemini", "cursor", "perplexity", "mistralai",
         "windsurf", "ollama", "huggingface", "lmstudio", "openrouter", "anthropic"]

def path(slug):
    svg = open(os.path.join(LOGOS, slug + ".svg"), encoding="utf-8").read()
    return " ".join(re.findall(r'<path[^>]*\sd="([^"]+)"', svg))

N = len(SLUGS)
tiles = ""
for i, slug in enumerate(SLUGS):
    a = round(360 * i / N, 2)
    tiles += f'''
        <div class="ga-arm" data-a="{a}"><div class="ga-tile"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="{path(slug)}"/></svg></div></div>'''

out = f"""<template>
  <style>
    #root {{ position: absolute; inset: 0; overflow: hidden; background: radial-gradient(ellipse 60% 60% at 50% 42%, #fffaf2 0%, #f1e8da 100%); }}
    #ga-field {{ position: absolute; left: 0; top: 0; width: 1920px; height: 1080px; }}
    #ga-cam {{ position: absolute; inset: 0; transform-origin: 960px 450px; }}
    #ga-stage {{ position: absolute; inset: 0; perspective: 1500px; perspective-origin: 50% 42%; }}
    #ga-world {{ position: absolute; left: 960px; top: 450px; width: 0; height: 0; transform-style: preserve-3d; }}
    .ga-arm {{ position: absolute; left: 0; top: 0; transform-style: preserve-3d; }}
    .ga-tile {{ position: absolute; left: -60px; top: -60px; width: 120px; height: 120px; border-radius: 31px; background: #fffdf9; box-shadow: 0 22px 36px rgba(40, 28, 16, 0.18), 0 0 0 1px rgba(29, 26, 23, 0.06); display: flex; align-items: center; justify-content: center; }}
    .ga-tile svg {{ width: 58px; height: 58px; fill: #1d1a17; }}
    /* The pupil (56,48 of 100) sits on the world origin, so everything falls into it. */
    #ga-eye {{ position: absolute; left: -168px; top: -144px; width: 300px; height: 300px; overflow: visible; }}
    #ga-eye .ga-half {{ fill: var(--color-ink, #1d1a17); }}
    #ga-eye #ga-pupil {{ fill: var(--color-pupil, #e4481f); }}
    #ga-line {{ position: absolute; left: 0; right: 0; top: 808px; text-align: center; font: 400 104px/1.1 "EB Garamond", serif; color: #1d1a17; letter-spacing: -0.015em; }}
    #ga-line span {{ display: inline-block; }}
  </style>
  <!--
    10.76 -> 12.31. Every AI swings in onto a ring around Doyen's eye (stab 10.76), the line comes and goes fast,
    then they spiral into the pupil, faster as they close in, while the ink-dot field sinks toward the eye like a well;
    on stab 11.55 the eye beats twice (lub-dub) and the beat runs out through the dots as rings.
  -->
  <div
    id="root"
    data-composition-id="gather"
    data-width="1920"
    data-height="1080"
    data-composition-variables='[
      {{"id":"ga-a","type":"string","label":"First half","default":"Every AI you use,"}},
      {{"id":"ga-b","type":"string","label":"Second half","default":"in one place."}}
    ]'
  >
    <div id="ga-cam">
      <canvas id="ga-field" class="clip" data-start="0" data-duration="1.55" data-track-index="0" width="1920" height="1080"></canvas>
      <div id="ga-stage" class="clip" data-start="0" data-duration="1.55" data-track-index="1" data-layout-allow-overflow data-layout-allow-overlap>
        <div id="ga-world">
          <svg id="ga-eye" viewBox="0 0 100 100" role="img" aria-label="Doyen">
            <path class="ga-half" d="M6 62C4 36 26 8 62 8c20 0 32 8 30 19-2 10-14 12-26 11C46 36 22 42 6 62Z" />
            <path class="ga-half" d="M94 38c2 26-20 54-56 54C18 92 6 84 8 73c2-10 14-12 26-11 20 2 44-4 60-24Z" />
            <circle id="ga-pupil" cx="56" cy="48" r="7" />
          </svg>{{tiles}}
        </div>
      </div>
    </div>
    <div id="ga-line" class="clip" data-start="0" data-duration="0.7" data-track-index="2"><span id="ga-a" data-var-text="ga-a">Every AI you use,</span> <span id="ga-b" data-var-text="ga-b">in one place.</span></div>
  </div>
  <script>
    (function () {{
      const TILT = 34, R = 380, LUB = 0.79, DUB = 0.98;
      const tl = gsap.timeline({{ paused: true }});
      // The ring is tilted toward us; the eye and the tiles stay facing the camera.
      tl.set("#ga-world", {{ rotationX: -TILT }}, 0);
      tl.set("#ga-eye", {{ rotationX: TILT, transformOrigin: "56% 48%" }}, 0);
      tl.fromTo("#ga-world", {{ scale: 1.2 }}, {{ scale: 1, duration: 0.7, ease: "expo.out" }}, 0);
      tl.fromTo("#ga-eye", {{ scale: 0.55, opacity: 0 }}, {{ scale: 1, opacity: 1, duration: 0.42, ease: "back.out(1.7)" }}, 0);
      // One continuous orbit that speeds up as the ring closes (power1.in), so the spiral reads as one motion.
      document.querySelectorAll(".ga-arm").forEach((arm, i) => {{
        const a = +arm.dataset.a, tile = arm.firstElementChild;
        tl.fromTo(arm, {{ rotationY: a - 150 }}, {{ rotationY: a + 390, duration: LUB, ease: "power1.in" }}, 0);
        tl.fromTo(tile, {{ rotationY: -(a - 150), rotationX: TILT }}, {{ rotationY: -(a + 390), rotationX: TILT, duration: LUB, ease: "power1.in" }}, 0);
        // stab 1 (10.76): in from a wide ring
        tl.fromTo(tile, {{ z: 1500, opacity: 0 }}, {{ z: R, opacity: 1, duration: 0.42, ease: "expo.out" }}, i * 0.014);
        // then into the pupil, one after another
        const s0 = 0.44 + i * 0.011;
        tl.fromTo(tile, {{ z: R, scale: 1 }}, {{ z: 0, scale: 0.08, duration: 0.22, ease: "power2.in", immediateRender: false }}, s0);
        tl.to(tile, {{ opacity: 0, duration: 0.04, ease: "none" }}, s0 + 0.19);
      }});
      // The eye leans in as it takes them, then beats: lub (11.55), dub.
      tl.to("#ga-eye", {{ scale: 1.07, duration: 0.33, ease: "power1.in" }}, 0.46);
      tl.to("#ga-eye", {{ scale: 1.26, duration: 0.07, ease: "power3.out" }}, LUB);
      tl.to("#ga-eye", {{ scale: 0.96, duration: 0.12, ease: "power2.inOut" }}, LUB + 0.07);
      tl.to("#ga-eye", {{ scale: 1.13, duration: 0.06, ease: "power3.out" }}, DUB);
      tl.to("#ga-eye", {{ scale: 1, duration: 0.5, ease: "elastic.out(1, 0.4)" }}, DUB + 0.06);
      tl.to("#ga-pupil", {{ attr: {{ r: 11 }}, duration: 0.07, ease: "power3.out" }}, LUB);
      tl.to("#ga-pupil", {{ attr: {{ r: 7 }}, duration: 0.12, ease: "power2.inOut" }}, LUB + 0.07);
      tl.to("#ga-pupil", {{ attr: {{ r: 9.5 }}, duration: 0.06, ease: "power3.out" }}, DUB);
      tl.to("#ga-pupil", {{ attr: {{ r: 7 }}, duration: 0.4, ease: "power2.out" }}, DUB + 0.06);
      // The whole frame takes the beat with it, then drifts in toward the cut.
      tl.to("#ga-cam", {{ scale: 1.035, duration: 0.07, ease: "power3.out" }}, LUB);
      tl.to("#ga-cam", {{ scale: 1, duration: 0.12, ease: "power2.inOut" }}, LUB + 0.07);
      tl.to("#ga-cam", {{ scale: 1.018, duration: 0.06, ease: "power3.out" }}, DUB);
      tl.to("#ga-cam", {{ scale: 1.05, duration: 0.51, ease: "power1.inOut" }}, DUB + 0.06);
      // The line: in fast, out before they go in.
      tl.fromTo("#ga-a", {{ opacity: 0, y: 26, filter: "blur(8px)" }}, {{ opacity: 1, y: 0, filter: "blur(0px)", duration: 0.22, ease: "power3.out" }}, 0.03);
      tl.fromTo("#ga-b", {{ opacity: 0, y: 26, filter: "blur(8px)" }}, {{ opacity: 1, y: 0, filter: "blur(0px)", duration: 0.22, ease: "power3.out" }}, 0.13);
      tl.to("#ga-line", {{ opacity: 0, y: -14, filter: "blur(6px)", duration: 0.14, ease: "power2.in" }}, 0.44);

      // The ink-dot field: a hex grid of faint dots; a well that pulls them toward the eye while the AIs go in,
      // and the two beats running out through it as rings.
      const cv = document.getElementById("ga-field"), ctx = cv.getContext("2d");
      const W = 1920, H = 1080, CX = 960, CY = 450, SP = 34;
      const dots = [];
      for (let row = 0, y = -SP; y < H + SP; row++, y += SP * 0.866)
        for (let x = (row % 2 ? SP / 2 : 0) - SP; x < W + SP; x += SP) dots.push(x, y);
      const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
      const smooth = (x) => {{ x = clamp01(x); return x * x * (3 - 2 * x); }};
      function ring(t, t0, amp) {{
        const tau = t - t0;
        if (tau < 0) return null;
        return {{ R: 175 + 1450 * (1 - Math.exp(-2.6 * tau)), a: amp * Math.min(1, tau / 0.04) * Math.exp(-2.2 * tau) }};
      }}
      function paint(t) {{
        ctx.clearRect(0, 0, W, H);
        // well strength: grows as the ring closes, lets go on the beat
        const P = t < LUB ? smooth((t - 0.2) / (LUB - 0.2)) : Math.max(0, 1 - (t - LUB) / 0.1);
        const r1 = ring(t, LUB, 1), r2 = ring(t, DUB, 0.65);
        const ink = new Path2D(), acc = new Path2D();
        for (let i = 0; i < dots.length; i += 2) {{
          let x = dots[i], y = dots[i + 1];
          let dx = x - CX, dy = y - CY;
          const d = Math.hypot(dx, dy) || 1;
          // pull and swirl toward the eye
          const pull = P * 190 * Math.exp(-d / 460);
          const sw = P * 1.25 * Math.exp(-d / 380);
          const cs = Math.cos(sw), sn = Math.sin(sw);
          let nd = Math.max(0, d - pull);
          let ux = (dx * cs - dy * sn) / d, uy = (dx * sn + dy * cs) / d;
          let rad = 2.4 * (1 - 0.7 * P * Math.exp(-d / 300));
          let hot = 0;
          for (const rg of [r1, r2]) {{
            if (!rg) continue;
            const k = Math.exp(-Math.pow((d - rg.R) / 58, 2)) * rg.a;
            nd += 30 * k;
            rad += 5.2 * k;
            hot = Math.max(hot, k);
          }}
          x = CX + ux * nd; y = CY + uy * nd;
          const p = hot > 0.28 ? acc : ink;
          p.moveTo(x + rad, y);
          p.arc(x, y, rad, 0, 6.2832);
        }}
        ctx.fillStyle = "rgba(29, 26, 23, 0.2)";
        ctx.fill(ink);
        ctx.fillStyle = "#c8391a";
        ctx.fill(acc);
      }}
      const clock = {{ t: 0 }};
      tl.fromTo(clock, {{ t: 0 }}, {{ t: 1.55, duration: 1.55, ease: "none", onUpdate: () => paint(clock.t) }}, 0);
      paint(0);
      window.__timelines["gather"] = tl;
    }})();
  </script>
</template>
"""
out = out.replace("{tiles}", tiles)
open(os.path.join(FILM, "compositions", "gather.html"), "w", encoding="utf-8").write(out)
print("wrote gather.html")
