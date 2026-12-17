import '@fontsource-variable/inter';
import '@fontsource/eb-garamond/400.css';
import '@fontsource/eb-garamond/500.css';
import '@fontsource/eb-garamond/600.css';
import '@fontsource/eb-garamond/400-italic.css';
import '@fontsource/ibm-plex-sans-arabic/400.css';
import '@fontsource/ibm-plex-sans-arabic/700.css';
import { StrictMode } from 'react';
import { createRoot, hydrateRoot } from 'react-dom/client';
import App from './App';
import type { Lang } from './content';
import './index.css';

const lang: Lang = document.documentElement.lang === 'ar' ? 'ar' : 'en';
const root = document.getElementById('root')!;
const app = (
  <StrictMode>
    <App lang={lang} />
  </StrictMode>
);
// The built page already holds the words (see scripts/prerender.mjs); in development it is empty.
if (root.firstElementChild) hydrateRoot(root, app);
else createRoot(root).render(app);
