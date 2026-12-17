import { useEffect, useState, type FormEvent } from 'react';
import {
  HOURS,
  dentistById,
  dentists,
  initialAppointments,
  serviceById,
  services,
  type Appointment,
} from '../data';
import { formatMoney } from '../lib/money';
import { addMinutes, overlaps, toMinutes } from '../lib/time';
import ConfirmDialog from '../ui/ConfirmDialog';

const STORE_NAME = 'noura-schedule-v1';

type Draft = Omit<Appointment, 'id'>;

const endOf = (a: Draft) => addMinutes(a.start, serviceById(a.serviceId).minutes);

function load(): Appointment[] {
  try {
    const saved = localStorage.getItem(STORE_NAME);
    const parsed: unknown = saved ? JSON.parse(saved) : null;
    if (Array.isArray(parsed)) return parsed as Appointment[];
  } catch {
    /* unreadable storage: start from today's list */
  }
  return initialAppointments;
}

/** Returns why a booking is not allowed, or null when it is. `ignoreId` is the one being moved. */
function problem(draft: Draft, all: Appointment[], ignoreId?: number): string | null {
  if (!/^\d{2}:\d{2}$/.test(draft.start)) return 'Choose a start time.';
  const end = endOf(draft);
  if (toMinutes(draft.start) < toMinutes(HOURS.open)) return `We open at ${HOURS.open}.`;
  if (toMinutes(end) > toMinutes(HOURS.close)) {
    return `This would end at ${end}. We close at ${HOURS.close}.`;
  }
  if (overlaps(draft.start, end, HOURS.lunchStart, HOURS.lunchEnd)) {
    return `This runs into lunch (${HOURS.lunchStart}–${HOURS.lunchEnd}).`;
  }
  const clash = all.find(
    (a) =>
      a.id !== ignoreId &&
      a.dentistId === draft.dentistId &&
      overlaps(draft.start, end, a.start, endOf(a)),
  );
  if (clash) {
    return `${dentistById(draft.dentistId).name} already has ${clash.patient} at ${clash.start}–${endOf(clash)}.`;
  }
  return null;
}

export default function Schedule() {
  const [appointments, setAppointments] = useState<Appointment[]>(load);
  const [patient, setPatient] = useState('');
  const [dentistId, setDentistId] = useState(dentists[0]!.id);
  const [serviceId, setServiceId] = useState(services[0]!.id);
  const [start, setStart] = useState('');
  const [errors, setErrors] = useState<{ patient?: string; start?: string }>({});
  const [moving, setMoving] = useState<{ id: number; start: string; error?: string } | null>(null);
  const [cancelling, setCancelling] = useState<Appointment | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(STORE_NAME, JSON.stringify(appointments));
    } catch {
      /* storage full or blocked: the screen still works for this visit */
    }
  }, [appointments]);

  const revenue = appointments.reduce((sum, a) => sum + serviceById(a.serviceId).price, 0);

  function add(event: FormEvent) {
    event.preventDefault();
    const draft: Draft = { patient: patient.trim(), dentistId, serviceId, start };
    const next = {
      patient: draft.patient ? undefined : 'Enter the patient name.',
      start: problem(draft, appointments) ?? undefined,
    };
    setErrors(next);
    if (next.patient || next.start) return;
    const id = Math.max(0, ...appointments.map((a) => a.id)) + 1;
    setAppointments([...appointments, { ...draft, id }]);
    setPatient('');
    setStart('');
  }

  function saveMove(event: FormEvent, appointment: Appointment) {
    event.preventDefault();
    if (!moving) return;
    const error = problem({ ...appointment, start: moving.start }, appointments, appointment.id);
    if (error) return setMoving({ ...moving, error });
    setAppointments(
      appointments.map((a) => (a.id === appointment.id ? { ...a, start: moving.start } : a)),
    );
    setMoving(null);
  }

  return (
    <>
      <p className="revenue">
        <span>Today's revenue</span>
        <output aria-label="Today's revenue">{formatMoney(revenue)}</output>
      </p>

      <section className="panel" aria-labelledby="new-heading">
        <h2 id="new-heading">New appointment</h2>
        {/* noValidate: our own messages replace the browser bubbles, which screen readers miss. */}
        <form className="new-form" onSubmit={add} noValidate>
          <div className="field">
            <label htmlFor="patient">Patient name</label>
            <input
              id="patient"
              value={patient}
              autoComplete="off"
              onChange={(e) => setPatient(e.target.value)}
              aria-invalid={errors.patient ? true : undefined}
              aria-describedby={errors.patient ? 'patient-error' : undefined}
            />
            {errors.patient && (
              <p className="error" id="patient-error" role="alert">
                {errors.patient}
              </p>
            )}
          </div>
          <div className="field">
            <label htmlFor="dentist">Dentist</label>
            <select id="dentist" value={dentistId} onChange={(e) => setDentistId(e.target.value)}>
              {dentists.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="service">Service</label>
            <select id="service" value={serviceId} onChange={(e) => setServiceId(e.target.value)}>
              {services.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} · {s.minutes} min · {formatMoney(s.price)}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="start">Start time</label>
            <input
              id="start"
              type="time"
              step={900}
              value={start}
              onChange={(e) => setStart(e.target.value)}
              aria-invalid={errors.start ? true : undefined}
              aria-describedby={errors.start ? 'start-error' : undefined}
            />
            {errors.start && (
              <p className="error" id="start-error" role="alert">
                {errors.start}
              </p>
            )}
          </div>
          <button type="submit" className="primary">
            Add appointment
          </button>
        </form>
      </section>

      <div className="dentists">
        {dentists.map((dentist) => {
          const list = appointments
            .filter((a) => a.dentistId === dentist.id)
            .sort((a, b) => toMinutes(a.start) - toMinutes(b.start));
          return (
            <section key={dentist.id} className="panel" aria-labelledby={`dentist-${dentist.id}`}>
              <h2 id={`dentist-${dentist.id}`}>{dentist.name}</h2>
              {list.length === 0 && <p className="empty">Nothing booked today.</p>}
              <ul className="appointments">
                {list.map((a) => {
                  const editing = moving?.id === a.id ? moving : null;
                  return (
                    <li key={a.id} className="appointment">
                      <p className="time">
                        {a.start}–{endOf(a)}
                      </p>
                      <p className="who">{a.patient}</p>
                      <p className="what">{serviceById(a.serviceId).name}</p>
                      {editing ? (
                        <form className="move" onSubmit={(e) => saveMove(e, a)} noValidate>
                          <label htmlFor={`move-${a.id}`}>New start time</label>
                          <input
                            id={`move-${a.id}`}
                            type="time"
                            step={900}
                            value={editing.start}
                            autoFocus
                            onChange={(e) => setMoving({ id: a.id, start: e.target.value })}
                            aria-invalid={editing.error ? true : undefined}
                            aria-describedby={editing.error ? `move-error-${a.id}` : undefined}
                          />
                          {editing.error && (
                            <p className="error" id={`move-error-${a.id}`} role="alert">
                              {editing.error}
                            </p>
                          )}
                          <div className="actions">
                            <button type="submit" className="primary">
                              Save
                            </button>
                            <button type="button" className="quiet" onClick={() => setMoving(null)}>
                              Keep {a.start}
                            </button>
                          </div>
                        </form>
                      ) : (
                        <div className="actions">
                          <button
                            type="button"
                            className="quiet"
                            aria-label={`Reschedule ${a.patient}`}
                            onClick={() => setMoving({ id: a.id, start: a.start })}
                          >
                            Reschedule
                          </button>
                          <button
                            type="button"
                            className="quiet danger"
                            aria-label={`Cancel ${a.patient}`}
                            onClick={() => setCancelling(a)}
                          >
                            Cancel
                          </button>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })}
      </div>

      <ConfirmDialog
        open={cancelling !== null}
        title="Cancel this appointment?"
        confirmLabel="Cancel appointment"
        cancelLabel="Keep it"
        onCancel={() => setCancelling(null)}
        onConfirm={() => {
          if (cancelling) setAppointments(appointments.filter((a) => a.id !== cancelling.id));
          setCancelling(null);
        }}
      >
        {cancelling && (
          <p>
            {cancelling.patient}, {cancelling.start}–{endOf(cancelling)} with{' '}
            {dentistById(cancelling.dentistId).name}.
          </p>
        )}
      </ConfirmDialog>
    </>
  );
}
