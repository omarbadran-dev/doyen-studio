import { useEffect, useRef, useState } from 'react';
import { Button } from '../components/Button';
import { Field } from '../components/Field';
import { PriceTag } from '../components/PriceTag';
import { CATEGORIES, SERVICES, SPECIALISTS, servicesIn } from '../data/services';
import { useLang } from '../i18n/LanguageContext';
import { ApiError, createBooking } from '../lib/api';
import { isEmail, startTimes, toUaeMobile, todayInDubai } from '../lib/booking';
import { VAT_RATE, formatAED } from '../lib/money';

const LAST_STEP = 5;
type Problem = 'slot' | 'validation' | 'server';
type Errors = Partial<
  Record<'category' | 'services' | 'date' | 'time' | 'name' | 'mobile' | 'email' | 'policy', string>
>;

export function Book() {
  const { lang, t } = useLang();
  const b = t.book;
  const [step, setStep] = useState(0);
  const [categoryId, setCategoryId] = useState('');
  const [serviceIds, setServiceIds] = useState<string[]>([]);
  const [specialistId, setSpecialistId] = useState<string | null>(null);
  const [date, setDate] = useState('');
  const [time, setTime] = useState('');
  const [name, setName] = useState('');
  const [mobile, setMobile] = useState('');
  const [email, setEmail] = useState('');
  const [notes, setNotes] = useState('');
  const [policy, setPolicy] = useState(false);
  const [errors, setErrors] = useState<Errors>({});
  const [sending, setSending] = useState(false);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [reference, setReference] = useState<string | null>(null);
  // A second tap must not create a second booking: the API does not de-duplicate.
  const inFlight = useRef(false);
  const heading = useRef<HTMLHeadingElement>(null);

  const chosen = SERVICES.filter((service) => serviceIds.includes(service.id));
  const duration = chosen.reduce((sum, service) => sum + service.durationMin, 0);
  const times = startTimes(duration);
  const specialists = SPECIALISTS.filter((s) => s.categoryIds.includes(categoryId));
  const priced = chosen.filter((service) => service.price !== null);
  const subtotal = priced.reduce((sum, service) => sum + (service.price ?? 0), 0);
  const vat = Math.round(subtotal * VAT_RATE * 100) / 100;
  const estimateIsPartial = priced.length < chosen.length || chosen.some((s) => s.from);

  useEffect(() => {
    heading.current?.focus();
  }, [step, reference]);

  function chooseCategory(id: string) {
    if (id === categoryId) return;
    setCategoryId(id);
    setServiceIds([]);
    setSpecialistId(null);
    setTime('');
  }

  function toggleService(id: string) {
    setServiceIds((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]));
  }

  function check(current: number): Errors {
    const found: Errors = {};
    if (current === 0 && !categoryId) found.category = b.errors.category;
    if (current === 1 && serviceIds.length === 0) found.services = b.errors.services;
    if (current === 3) {
      if (!date) found.date = b.errors.date;
      else if (date < todayInDubai()) found.date = b.errors.datePast;
      if (!times.includes(time)) found.time = b.errors.time;
    }
    if (current === 4) {
      if (!name.trim()) found.name = b.errors.name;
      if (!toUaeMobile(mobile)) found.mobile = b.errors.mobile;
      if (email.trim() && !isEmail(email.trim())) found.email = b.errors.email;
    }
    if (current === LAST_STEP && !policy) found.policy = b.errors.policy;
    return found;
  }

  function next() {
    const found = check(step);
    setErrors(found);
    if (Object.keys(found).length === 0) setStep(step + 1);
  }

  function back() {
    setErrors({});
    setProblem(null);
    setStep(step - 1);
  }

  async function send() {
    const found = check(LAST_STEP);
    setErrors(found);
    const e164 = toUaeMobile(mobile);
    if (Object.keys(found).length || !e164 || inFlight.current) return;
    inFlight.current = true;
    setSending(true);
    setProblem(null);
    try {
      const confirmation = await createBooking({
        serviceIds,
        specialistId,
        date,
        time,
        customer: {
          name: name.trim(),
          mobile: e164,
          email: email.trim() || null,
          notes: notes.trim(),
        },
        locale: lang,
        policyAccepted: true,
      });
      setReference(confirmation.reference);
    } catch (error) {
      const status = error instanceof ApiError ? error.status : 0;
      setProblem(status === 409 ? 'slot' : status === 422 ? 'validation' : 'server');
    } finally {
      inFlight.current = false;
      setSending(false);
    }
  }

  if (reference) {
    return (
      <section className="booking-done" aria-live="polite">
        <h1 ref={heading} tabIndex={-1}>
          {b.doneTitle}
        </h1>
        <p className="lead">{b.done}</p>
        <p>
          {b.reference} <bdi dir="ltr">{reference}</bdi>
        </p>
        <a className="btn btn-ghost" href="#/">
          {t.nav.home}
        </a>
      </section>
    );
  }

  return (
    <>
      <header className="page-head">
        <h1>{b.title}</h1>
        <p className="lead">{b.lead}</p>
      </header>

      <ol className="steps" aria-label={b.progress}>
        {b.steps.map((label, index) => (
          <li
            key={label}
            className={index === step ? 'is-current' : index < step ? 'is-done' : ''}
            aria-current={index === step ? 'step' : undefined}
          >
            <span className="sr-only">{label}</span>
          </li>
        ))}
      </ol>
      <p className="step-count">
        <bdi dir="ltr">
          {step + 1} / {b.steps.length}
        </bdi>
      </p>

      <form
        className="booking"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          if (step === LAST_STEP) void send();
          else next();
        }}
      >
        <h2 ref={heading} tabIndex={-1} className="section-title">
          {b.steps[step]}
        </h2>

        {step === 0 && (
          <fieldset className="choices">
            <legend className="sr-only">{b.steps[0]}</legend>
            {CATEGORIES.map((category) => (
              <label key={category.id} className="choice">
                <input
                  type="radio"
                  name="category"
                  checked={categoryId === category.id}
                  onChange={() => chooseCategory(category.id)}
                />
                <span>{category.name[lang]}</span>
              </label>
            ))}
            {errors.category && (
              <p className="field-error" role="alert">
                {errors.category}
              </p>
            )}
          </fieldset>
        )}

        {step === 1 && (
          <fieldset className="choices">
            <legend className="sr-only">{b.steps[1]}</legend>
            {servicesIn(categoryId).map((service) => (
              <label key={service.id} className="choice">
                <input
                  type="checkbox"
                  checked={serviceIds.includes(service.id)}
                  onChange={() => toggleService(service.id)}
                />
                <span className="choice-main">
                  {service.name[lang]}
                  <span className="menu-duration">
                    {' '}
                    {service.durationMin} {t.services.min}
                  </span>
                </span>
                <PriceTag price={service.price} from={service.from} />
              </label>
            ))}
            {errors.services && (
              <p className="field-error" role="alert">
                {errors.services}
              </p>
            )}
          </fieldset>
        )}

        {step === 2 && (
          <fieldset className="choices">
            <legend className="sr-only">{b.steps[2]}</legend>
            <label className="choice">
              <input
                type="radio"
                name="specialist"
                checked={specialistId === null}
                onChange={() => setSpecialistId(null)}
              />
              <span>{b.noPreference}</span>
            </label>
            {specialists.map((specialist) => (
              <label key={specialist.id} className="choice">
                <input
                  type="radio"
                  name="specialist"
                  checked={specialistId === specialist.id}
                  onChange={() => setSpecialistId(specialist.id)}
                />
                <span>{specialist.name[lang]}</span>
              </label>
            ))}
          </fieldset>
        )}

        {step === 3 && (
          <>
            <Field id="book-date" label={b.date} error={errors.date}>
              <input
                id="book-date"
                type="date"
                min={todayInDubai()}
                value={date}
                onChange={(event) => setDate(event.target.value)}
                aria-invalid={errors.date ? true : undefined}
                aria-describedby={errors.date ? 'book-date-error' : undefined}
              />
            </Field>
            <Field id="book-time" label={b.time} hint={b.timeHint} error={errors.time}>
              <select
                id="book-time"
                value={time}
                onChange={(event) => setTime(event.target.value)}
                aria-invalid={errors.time ? true : undefined}
                aria-describedby={`book-time-hint${errors.time ? ' book-time-error' : ''}`}
              >
                <option value="">{b.chooseTime}</option>
                {times.map((slot) => (
                  <option key={slot} value={slot}>
                    {slot}
                  </option>
                ))}
              </select>
            </Field>
          </>
        )}

        {step === 4 && (
          <>
            <Field id="book-name" label={b.name} error={errors.name}>
              <input
                id="book-name"
                autoComplete="name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                aria-invalid={errors.name ? true : undefined}
                aria-describedby={errors.name ? 'book-name-error' : undefined}
              />
            </Field>
            <Field id="book-mobile" label={b.mobile} hint={b.mobileHint} error={errors.mobile}>
              <input
                id="book-mobile"
                type="tel"
                dir="ltr"
                inputMode="tel"
                autoComplete="tel"
                value={mobile}
                onChange={(event) => setMobile(event.target.value)}
                aria-invalid={errors.mobile ? true : undefined}
                aria-describedby={`book-mobile-hint${errors.mobile ? ' book-mobile-error' : ''}`}
              />
            </Field>
            <Field id="book-email" label={b.email} error={errors.email}>
              <input
                id="book-email"
                type="email"
                dir="ltr"
                autoComplete="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                aria-invalid={errors.email ? true : undefined}
                aria-describedby={errors.email ? 'book-email-error' : undefined}
              />
            </Field>
            <Field id="book-notes" label={b.notes}>
              <textarea
                id="book-notes"
                rows={3}
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
              />
            </Field>
          </>
        )}

        {step === LAST_STEP && (
          <>
            <ul className="summary">
              {chosen.map((service) => (
                <li key={service.id} className="menu-row">
                  <span className="menu-name">{service.name[lang]}</span>
                  <PriceTag price={service.price} from={service.from} />
                </li>
              ))}
            </ul>
            <dl className="summary-facts">
              <dt>{b.steps[2]}</dt>
              <dd>
                {SPECIALISTS.find((s) => s.id === specialistId)?.name[lang] ?? b.noPreference}
              </dd>
              <dt>{b.steps[3]}</dt>
              <dd>
                <bdi dir="ltr">
                  {date} · {time}
                </bdi>
              </dd>
              <dt>{b.name}</dt>
              <dd>{name}</dd>
              <dt>{b.mobile}</dt>
              <dd>
                <bdi dir="ltr">{toUaeMobile(mobile)}</bdi>
              </dd>
            </dl>
            {priced.length > 0 && (
              <dl className="estimate">
                <dt>{b.subtotal}</dt>
                <dd>
                  <bdi dir="ltr">{formatAED(subtotal)}</bdi>
                </dd>
                <dt>{b.vat}</dt>
                <dd>
                  <bdi dir="ltr">{formatAED(vat)}</bdi>
                </dd>
                <dt>{b.total}</dt>
                <dd>
                  <bdi dir="ltr">{formatAED(subtotal + vat)}</bdi>
                </dd>
              </dl>
            )}
            {estimateIsPartial && <p className="note">{b.estimateNote}</p>}
            <label className="choice">
              <input
                type="checkbox"
                checked={policy}
                onChange={(event) => setPolicy(event.target.checked)}
                aria-describedby="policy-text"
              />
              <span>{b.agree}</span>
            </label>
            <p className="note" id="policy-text">
              {b.policy}
            </p>
            {errors.policy && (
              <p className="field-error" role="alert">
                {errors.policy}
              </p>
            )}
            {problem && (
              <div className="booking-problem" role="alert">
                <p>{b.problems[problem]}</p>
                {problem === 'slot' && (
                  <Button variant="ghost" onClick={() => setStep(3)}>
                    {b.pickAnotherTime}
                  </Button>
                )}
              </div>
            )}
          </>
        )}

        <div className="booking-actions">
          {step > 0 && (
            <Button variant="ghost" onClick={back} disabled={sending}>
              {b.back}
            </Button>
          )}
          {step < LAST_STEP ? (
            <Button type="submit">{b.next}</Button>
          ) : (
            <Button type="submit" disabled={sending}>
              {sending ? b.sending : b.send}
            </Button>
          )}
        </div>
      </form>
    </>
  );
}
