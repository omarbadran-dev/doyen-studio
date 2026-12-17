// Used only at build time (scripts/prerender.mjs): each language's words and its <head>.
import { renderToString } from 'react-dom/server';
import App from './App';
import { copy, faq, REPO, RELEASES, SITE, type Lang } from './content';

export const render = (lang: Lang) => renderToString(<App lang={lang} />);

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

/** Everything search engines, social cards and AI assistants read before the page runs. */
export function head(lang: Lang) {
  const t = copy[lang];
  const path = lang === 'en' ? '/' : '/ar/';
  const url = SITE + path;
  const image = `${SITE}/og-image.jpg`;
  const q = faq[lang];

  const graph = [
    {
      '@type': 'WebSite',
      '@id': `${SITE}/#website`,
      url: SITE + '/',
      name: 'Doyen Studio',
      alternateName: ['Doyen', 'Doyen AI', 'دوين ستوديو'],
      inLanguage: ['en', 'ar'],
    },
    {
      '@type': 'SoftwareApplication',
      '@id': `${SITE}/#app`,
      name: 'Doyen Studio',
      alternateName: ['Doyen', 'Doyen AI', 'دوين ستوديو'],
      url: SITE + '/',
      description: t.description,
      applicationCategory: 'DeveloperApplication',
      operatingSystem: 'Windows, macOS, Linux',
      isAccessibleForFree: true,
      license: 'https://www.apache.org/licenses/LICENSE-2.0',
      downloadUrl: RELEASES,
      sameAs: [REPO],
      inLanguage: ['en', 'ar'],
      image,
      screenshot: ['work.jpg', 'chat.jpg', 'journey.jpg', 'merge-tree.jpg'].map((f) => `${SITE}/screens/${f}`),
      offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
      author: { '@type': 'Person', name: 'Omar Badran' },
    },
    {
      '@type': 'VideoObject',
      name: lang === 'en' ? 'Doyen Studio: the launch film' : 'دوين ستوديو: فيلم الإطلاق',
      description: t.film.lead,
      thumbnailUrl: `${SITE}/media/film-poster.jpg`,
      contentUrl: `${SITE}/media/doyen-film.mp4`,
      uploadDate: '2026-12-17',
      duration: 'PT33S',
    },
    {
      '@type': 'FAQPage',
      mainEntity: q.items.map(([name, text]) => ({ '@type': 'Question', name, acceptedAnswer: { '@type': 'Answer', text } })),
    },
  ];
  const ld = JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }).replace(/</g, '\\u003c');

  return `<title>${esc(t.title)}</title>
    <meta name="description" content="${esc(t.description)}" />
    <meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1" />
    <link rel="canonical" href="${url}" />
    <link rel="alternate" hreflang="en" href="${SITE}/" />
    <link rel="alternate" hreflang="ar" href="${SITE}/ar/" />
    <link rel="alternate" hreflang="x-default" href="${SITE}/" />
    <meta property="og:type" content="website" />
    <meta property="og:site_name" content="Doyen Studio" />
    <meta property="og:locale" content="${lang === 'en' ? 'en_US' : 'ar_AR'}" />
    <meta property="og:locale:alternate" content="${lang === 'en' ? 'ar_AR' : 'en_US'}" />
    <meta property="og:title" content="${esc(t.title)}" />
    <meta property="og:description" content="${esc(t.description)}" />
    <meta property="og:url" content="${url}" />
    <meta property="og:image" content="${image}" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta property="og:image:alt" content="${lang === 'en' ? 'The Doyen eye and wordmark' : 'عين دوين واللوجو'}" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${esc(t.title)}" />
    <meta name="twitter:description" content="${esc(t.description)}" />
    <meta name="twitter:image" content="${image}" />
    <script type="application/ld+json">${ld}</script>`;
}
