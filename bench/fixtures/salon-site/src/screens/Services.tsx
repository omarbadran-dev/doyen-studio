import { PriceTag } from '../components/PriceTag';
import { CATEGORIES, servicesIn } from '../data/services';
import { useLang } from '../i18n/LanguageContext';

export function Services() {
  const { lang, t } = useLang();
  return (
    <>
      <header className="page-head">
        <h1>{t.services.title}</h1>
        <p className="lead">{t.services.lead}</p>
      </header>

      {CATEGORIES.map((category) => (
        <section key={category.id} className="menu" aria-labelledby={`menu-${category.id}`}>
          <h2 id={`menu-${category.id}`} className="section-title">
            {category.name[lang]}
          </h2>
          <ul className="menu-list">
            {servicesIn(category.id).map((service) => (
              <li key={service.id} className="menu-row">
                <span className="menu-name">
                  {service.name[lang]}
                  <span className="menu-duration">
                    {service.durationMin} {t.services.min}
                  </span>
                </span>
                <PriceTag price={service.price} from={service.from} />
              </li>
            ))}
          </ul>
        </section>
      ))}

      <p className="note">{t.price.vatNote}</p>
      <p>
        <a className="btn btn-primary" href="#/book">
          {t.services.book}
        </a>
      </p>
    </>
  );
}
