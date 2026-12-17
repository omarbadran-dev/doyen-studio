# Doyen Studio's web page

The one-page site at https://doyen.onlinenow-eg.com, made as a Doyen Studio project: the brief,
requirements and decisions are in this folder, and the page is in `site/`. The design is in
`docs/superpowers/specs/2026-12-17-doyen-web-page-design.md`.

```sh
cd website/site
npm install
npm run dev      # http://localhost:5173 (English) and /ar/ (Arabic)
npm run build    # writes dist/, with each language's words already in its HTML
npm run deploy   # uploads dist/ over SSH (host "doyen-site" in ~/.ssh/config)
```

- Every word is in `site/src/content.ts`, in English and Arabic.
- `site/src/story.ts` is the scroll story; `site/src/three/eyeField.ts` is the 3D eye.
- With reduced motion, the eye is drawn once and nothing moves; with no WebGL or no script,
  the logo stands in for the eye and the page reads top to bottom.
- Where the images, marks and fonts come from: `site/SOURCES.md`.
