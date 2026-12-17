import { useEffect, useState, type FormEvent } from 'react';
import { applyLang, copy, savedLang, type Lang } from './i18n';

const prices = [300, 450, 800];
type Copy = (typeof copy)[Lang];

function BookingForm({ t }: { t: Copy }) {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [errors, setErrors] = useState<{ name?: boolean; phone?: boolean }>({});
  const [sent, setSent] = useState(false);

  function submit(event: FormEvent) {
    event.preventDefault();
    const next = {
      name: !name.trim(),
      phone: !/^[+\d][\d\s-]{6,}$/.test(phone.trim()),
    };
    setErrors(next);
    setSent(!next.name && !next.phone);
  }

  if (sent) {
    return (
      <p className="sent" role="status">
        {t.sent(name.trim(), phone.trim())}
      </p>
    );
  }

  return (
    <form className="booking-form" onSubmit={submit} noValidate>
      <div className="field">
        <label htmlFor="name">{t.name}</label>
        <input
          id="name"
          autoComplete="name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          aria-invalid={errors.name ? true : undefined}
          aria-describedby={errors.name ? 'name-error' : undefined}
        />
        {errors.name && (
          <p className="error" id="name-error" role="alert">
            {t.nameError}
          </p>
        )}
      </div>
      <div className="field">
        <label htmlFor="phone">{t.phone}</label>
        <input
          id="phone"
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          dir="ltr"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          aria-invalid={errors.phone ? true : undefined}
          aria-describedby={errors.phone ? 'phone-error' : undefined}
        />
        {errors.phone && (
          <p className="error" id="phone-error" role="alert">
            {t.phoneError}
          </p>
        )}
      </div>
      <button type="submit" className="button">
        {t.submit}
      </button>
    </form>
  );
}

export default function App() {
  const [lang, setLang] = useState<Lang>(savedLang);
  const t = copy[lang];

  useEffect(() => applyLang(lang), [lang]);

  return (
    <>
      <header className="hero">
        <button
          type="button"
          className="lang-switch"
          lang={t.switchLang}
          onClick={() => setLang(t.switchLang)}
        >
          {t.switchTo}
        </button>
        <p className="eyebrow">{t.eyebrow}</p>
        <h1 lang="en">Noura Dental</h1>
        <p className="promise">{t.promise}</p>
        <a className="button" href="#book">
          {t.book}
        </a>
      </header>
      <main>
        <section className="section" aria-labelledby="services-heading">
          <h2 id="services-heading">{t.services}</h2>
          <ul className="services">
            {t.items.map((s, i) => (
              <li key={s.name} className="service">
                <h3>{s.name}</h3>
                <p>{s.text}</p>
                <p className="price">
                  {t.currency} {prices[i]}
                </p>
              </li>
            ))}
          </ul>
        </section>
        <section className="section book" id="book" aria-labelledby="book-heading">
          <h2 id="book-heading">{t.request}</h2>
          <p className="lead">{t.lead}</p>
          <BookingForm t={t} />
        </section>
      </main>
      <footer className="footer">
        <address>{t.address}</address>
        <p>{t.hours}</p>
      </footer>
    </>
  );
}
