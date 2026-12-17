# Images, video, logos and documents

Checked 2026-12-10. Part of the [research index](README.md).

## Images

**Nano Banana has no free API tier** (as reported by several pricing guides; about $0.034 per 1K
image). It is free only by hand inside the Gemini app.

| Option | Free amount | Licence of the model | Setup |
| --- | --- | --- | --- |
| **Cloudflare Workers AI, FLUX.2 klein 4B** (our pick) | 10,000 "neurons" a day, about **95 images at 1024×1024** | Apache-2.0 | a free Cloudflare account and an API token |
| Local FLUX.2 klein 4B | unlimited | Apache-2.0 | maker says about 13 GB VRAM; your 8 GB card needs a compressed build |
| Local Z-Image Turbo | unlimited | Apache-2.0 | maker says it fits 16 GB; same caveat |

The 95 figure is our arithmetic from Cloudflare's price list (26.05 neurons per 512×512 output
tile, four tiles per image).

Sources: [Cloudflare pricing](https://developers.cloudflare.com/workers-ai/platform/pricing/),
[FLUX.2 klein 4B](https://huggingface.co/black-forest-labs/FLUX.2-klein-4B),
[Z-Image Turbo](https://huggingface.co/Tongyi-MAI/Z-Image-Turbo).

### Arabic text rule

Z-Image renders English and Chinese text only, and FLUX's own card warns that its text may come out
wrong. So **the model never draws the words**: generate the picture without text, set the headline in
HTML/CSS with a real Arabic font, and export the composed banner as PNG. Letters join correctly, the
brand font is used, and a typo is a one-line fix.

### How an image gets approved

1. Generate four variants.
2. Automatic checks: size and aspect ratio, file weight, text contrast of at least 4.5:1, nothing
   important under the headline area.
3. A vision model scores each against the brief: subject, brand colours, no broken hands, faces or
   fake logos, culturally right for the audience.
4. You pick. The prompt, seed and model are saved with the file so it can be made again.

## Banners and campaign design

- `banner-design` from [ui-ux-pro-max-skill](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill)
  (MIT, 162k stars): several art directions as HTML/CSS. Already installed in your Claude Code.
- [open-design-agent-kit](https://github.com/feimacode/open-design-agent-kit) (MIT, 1.2k stars):
  posters, social posts and slides with 198 design systems and PNG/PDF/PowerPoint export.
- [marketingskills](https://github.com/coreyhaines31/marketingskills) (MIT, 65.6k stars): the copy.

## Logos

**[logo-design-skill](https://github.com/kaankiziltug/logo-design-skill)** (MIT, 9.1k stars): takes
a brief, shows concepts and waits for your choice, then produces SVG files, brand guidelines and a
favicon set.

```text
/plugin marketplace add kaankiziltug/logo-design-skill
/plugin install logo-design@logo-design-skill
```

Skip `op7418/logo-generator-skill`: no licence. Before a client uses any logo, search the trademark
register; no tool does that for you.

## Video

| Need | Pick | Why |
| --- | --- | --- |
| Promo and product videos in the site's own design | [HyperFrames](https://github.com/heygen-com/hyperframes) (Apache-2.0, 98.4k stars) | renders HTML and GSAP to video, locally |
| React-based video | [Remotion](https://www.remotion.dev/license) | its own licence; paid above a small team size |
| AI-generated footage | [Wan 2.2](https://github.com/Wan-Video/Wan2.2) (Apache-2.0) | later: the maker lists 24 GB for its small model, 8 GB only with community workarounds |
| openvid.dev | no | [noncommercial licence](02-tools-and-integrations.md#openviddev) |

## Documents: offer, research report, quotation, system design

**Pick: HTML templates printed to PDF by Chromium.** Doyen's checks already drive a browser, Arabic
shapes correctly, and the document uses the same colours and fonts as the site we propose.
[Typst](https://github.com/typst/typst) (Apache-2.0) is the alternative if we want typesetting
without a browser.

Small skills worth borrowing ideas from:
[lekhan-pdf-skill](https://github.com/nayan-kunwar/lekhan-pdf-skill) (renders each page to PNG to
check the layout) and
[interior-proposal-pdf](https://github.com/caotin/interior-proposal-pdf) (checks quotation totals in
code).

### The quotation, section by section

1. Client, project, date, valid-until.
2. What we understood (from the meeting transcript, confirmed by you).
3. Scope: included, and not included.
4. References chosen, and why.
5. Stages with dates and what the client approves at each one.
6. Price table, or "no charge". **Totals are computed by code, never written by a model.**
7. Payment terms and how revisions work.
8. Signature.
