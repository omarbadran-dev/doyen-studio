import { useState, type FormEvent } from 'react';

const services = [
  {
    name: 'Checkup',
    price: 300,
    text: 'A full examination with X-rays where needed and a clear plan.',
  },
  {
    name: 'Cleaning',
    price: 450,
    text: 'Scale and polish by a hygienist, gentle on sensitive teeth.',
  },
  {
    name: 'Whitening',
    price: 800,
    text: 'One visit, dentist-supervised, several shades brighter.',
  },
];

function BookingForm() {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [errors, setErrors] = useState<{ name?: string; phone?: string }>({});
  const [sent, setSent] = useState(false);

  function submit(event: FormEvent) {
    event.preventDefault();
    const next: typeof errors = {};
    if (!name.trim()) next.name = 'Please enter your name.';
    if (!/^[+\d][\d\s-]{6,}$/.test(phone.trim()))
      next.phone = 'Please enter a phone number we can call.';
    setErrors(next);
    setSent(!next.name && !next.phone);
  }

  if (sent) {
    return (
      <p className="sent" role="status">
        Thank you, {name.trim()}. We will call you on {phone.trim()} to agree a time.
      </p>
    );
  }

  return (
    <form className="booking-form" onSubmit={submit} noValidate>
      <div className="field">
        <label htmlFor="name">Your name</label>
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
            {errors.name}
          </p>
        )}
      </div>
      <div className="field">
        <label htmlFor="phone">Phone number</label>
        <input
          id="phone"
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          aria-invalid={errors.phone ? true : undefined}
          aria-describedby={errors.phone ? 'phone-error' : undefined}
        />
        {errors.phone && (
          <p className="error" id="phone-error" role="alert">
            {errors.phone}
          </p>
        )}
      </div>
      <button type="submit" className="button">
        Request appointment
      </button>
    </form>
  );
}

const questions = [
  {
    q: 'Do I need an appointment?',
    a: 'Yes. We see patients by appointment so nobody waits. Emergencies are seen the same day.',
  },
  { q: 'Do you treat children?', a: 'Yes, from the age of four.' },
  { q: 'How can I pay?', a: 'Cash or card at the clinic. We do not take payment online.' },
  {
    q: 'Is there parking?',
    a: 'There is paid street parking on Brazil Street and a garage two minutes away.',
  },
  {
    q: 'What if I need to cancel?',
    a: 'Call us at least four hours before your appointment and there is no charge.',
  },
];

export default function App() {
  return (
    <>
      <header className="hero">
        <p className="eyebrow">Zamalek · Cairo</p>
        <h1>Noura Dental</h1>
        <p className="promise">Unhurried dentistry with prices you know before you sit down.</p>
        <a className="button" href="#book">
          Book appointment
        </a>
      </header>
      <main>
        <section className="section" aria-labelledby="services-heading">
          <h2 id="services-heading">Services</h2>
          <ul className="services">
            {services.map((s) => (
              <li key={s.name} className="service">
                <h3>{s.name}</h3>
                <p>{s.text}</p>
                <p className="price">EGP {s.price}</p>
              </li>
            ))}
          </ul>
        </section>
        <section className="section" aria-labelledby="questions-heading">
          <h2 id="questions-heading">Common questions</h2>
          <div className="questions">
            {questions.map((item) => (
              <details key={item.q} className="question">
                <summary>{item.q}</summary>
                <p>{item.a}</p>
              </details>
            ))}
          </div>
        </section>
        <section className="section book" id="book" aria-labelledby="book-heading">
          <h2 id="book-heading">Request an appointment</h2>
          <p className="lead">Leave your number and we will call you back the same working day.</p>
          <BookingForm />
        </section>
      </main>
      <footer className="footer">
        <address>12 Brazil Street, Zamalek, Cairo</address>
        <p>Saturday to Thursday, 09:00 to 17:00</p>
      </footer>
    </>
  );
}
