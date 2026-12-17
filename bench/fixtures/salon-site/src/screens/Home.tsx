import { PriceTag } from '../components/PriceTag';
import { CATEGORIES, fromPrice } from '../data/services';
import { SALON } from '../data/salon';
import { useLang } from '../i18n/LanguageContext';

export function Home() {
  const { lang, t } = useLang();
  return (
    <>
      <section className="hero">
        <p className="eyebrow">{t.home.eyebrow}</p>
        <h1>{t.home.title}</h1>
        <p className="lead">{t.home.lead}</p>
        <div className="hero-actions">
          <a className="btn btn-primary" href="#/book">
            {t.home.cta}
          </a>
          <a className="btn btn-ghost" href="#/services">
            {t.home.secondary}
          </a>
        </div>
      </section>

      <section aria-labelledby="what-we-do">
        <h2 id="what-we-do" className="section-title">
          {t.home.whatWeDo}
        </h2>
        <ul className="card-grid">
          {CATEGORIES.map((category) => {
            const price = fromPrice(category.id);
            return (
              <li key={category.id}>
                <a className="card card-link" href="#/services">
                  <span className="card-title">{category.name[lang]}</span>
                  <PriceTag price={price} from={price !== null} />
                </a>
              </li>
            );
          })}
        </ul>
        <p className="note">{t.price.vatNote}</p>
      </section>

      <section className="visit" aria-labelledby="visit">
        <h2 id="visit" className="section-title">
          {t.home.visit}
        </h2>
        <p>{t.home.hours}</p>
        <p>{t.home.address}</p>
        <p>
          <a className="contact-link" href={`tel:${SALON.phone}`}>
            {t.home.call}: <bdi dir="ltr">{SALON.phoneDisplay}</bdi>
          </a>
        </p>
      </section>
    </>
  );
}
