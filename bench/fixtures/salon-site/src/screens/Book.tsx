import { SALON } from '../data/salon';
import { useLang } from '../i18n/LanguageContext';

// Placeholder until the booking request form from the brief (section 6) is built.
export function Book() {
  const { t } = useLang();
  return (
    <>
      <header className="page-head">
        <h1>{t.book.title}</h1>
        <p className="lead">{t.book.soon}</p>
      </header>
      <p>
        <a className="contact-link" href={`tel:${SALON.phone}`}>
          <bdi dir="ltr">{SALON.phoneDisplay}</bdi>
        </a>
      </p>
    </>
  );
}
