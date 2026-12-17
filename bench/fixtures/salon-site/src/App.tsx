import { LanguageProvider, useLang } from './i18n/LanguageContext';
import type { Lang } from './i18n/strings';
import { useHashRoute } from './lib/route';
import { Book } from './screens/Book';
import { Home } from './screens/Home';
import { Services } from './screens/Services';

const LANGUAGES: { id: Lang; short: string; name: string }[] = [
  { id: 'en', short: 'EN', name: 'English' },
  { id: 'ar', short: 'ع', name: 'العربية' },
];

function Shell() {
  const { lang, t, setLang } = useLang();
  const route = useHashRoute();
  const onBook = route === '/book';
  const links = [
    { href: '#/', path: '/', label: t.nav.home },
    { href: '#/services', path: '/services', label: t.nav.services },
    { href: '#/book', path: '/book', label: t.nav.book },
  ];

  return (
    <div className={`shell${onBook ? '' : ' has-book-bar'}`}>
      <header className="site-header">
        <div className="site-header-inner">
          <a className="brand" href="#/" aria-label={t.brandFull}>
            {t.brand}
          </a>
          <div className="lang-toggle" role="group" aria-label={t.lang.label}>
            {LANGUAGES.map((language) => (
              <button
                key={language.id}
                type="button"
                lang={language.id}
                aria-pressed={lang === language.id}
                onClick={() => setLang(language.id)}
              >
                <span aria-hidden="true">{language.short}</span>
                <span className="sr-only">{language.name}</span>
              </button>
            ))}
          </div>
          <nav className="site-nav" aria-label={t.nav.label}>
            {links.map((link) => (
              <a
                key={link.path}
                href={link.href}
                aria-current={route === link.path ? 'page' : undefined}
              >
                {link.label}
              </a>
            ))}
          </nav>
        </div>
      </header>

      <main id="main" className="page">
        {route === '/book' ? <Book /> : route === '/services' ? <Services /> : <Home />}
      </main>

      <footer className="site-footer">
        <p className="footer-brand">{t.brandFull}</p>
        <p>{t.footer.hours}</p>
        <p>{t.footer.rights}</p>
      </footer>

      {/* Phones get a one-thumb way to the booking page from everywhere else. */}
      {!onBook && (
        <div className="book-bar">
          <a className="btn btn-primary" href="#/book">
            {t.bottomBar.book}
          </a>
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <LanguageProvider>
      <Shell />
    </LanguageProvider>
  );
}
