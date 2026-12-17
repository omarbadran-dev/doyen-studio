import { useState, type FormEvent } from 'react';
import { services, type Appointment } from '../data';
import { formatMoney } from '../lib/revenue';

const OPENS = '09:00';
const CLOSES = '17:00';

interface Props {
  onAdd: (appointment: Omit<Appointment, 'id' | 'status'>) => void;
}

interface Errors {
  patient?: string;
  time?: string;
}

export default function NewAppointmentForm({ onAdd }: Props) {
  const [patient, setPatient] = useState('');
  const [serviceId, setServiceId] = useState(services[0]!.id);
  const [time, setTime] = useState('');
  const [errors, setErrors] = useState<Errors>({});

  function submit(event: FormEvent) {
    event.preventDefault();
    const next: Errors = {};
    if (!patient.trim()) next.patient = 'Enter the patient name.';
    if (!time) next.time = 'Choose a time.';
    else if (time < OPENS || time > CLOSES) next.time = `We are open ${OPENS} to ${CLOSES}.`;
    setErrors(next);
    if (next.patient || next.time) return;
    onAdd({ patient: patient.trim(), serviceId, time });
    setPatient('');
    setTime('');
  }

  return (
    <section className="card form-card" aria-labelledby="new-appointment-heading">
      <h2 id="new-appointment-heading">New appointment</h2>
      {/* noValidate: our own messages replace the browser bubbles, which screen readers miss. */}
      <form className="form" onSubmit={submit} noValidate>
        <div className="field">
          <label htmlFor="patient">Patient name</label>
          <input
            id="patient"
            value={patient}
            onChange={(e) => setPatient(e.target.value)}
            aria-invalid={errors.patient ? true : undefined}
            aria-describedby={errors.patient ? 'patient-error' : undefined}
            autoComplete="off"
          />
          {errors.patient && (
            <p className="field-error" id="patient-error" role="alert">
              {errors.patient}
            </p>
          )}
        </div>
        <div className="field">
          <label htmlFor="service">Service</label>
          <select id="service" value={serviceId} onChange={(e) => setServiceId(e.target.value)}>
            {services.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} — {formatMoney(s.price)}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="time">Time</label>
          <input
            id="time"
            type="time"
            min={OPENS}
            max={CLOSES}
            value={time}
            onChange={(e) => setTime(e.target.value)}
            aria-invalid={errors.time ? true : undefined}
            aria-describedby={errors.time ? 'time-error' : undefined}
          />
          {errors.time && (
            <p className="field-error" id="time-error" role="alert">
              {errors.time}
            </p>
          )}
        </div>
        <button type="submit" className="primary">
          Add appointment
        </button>
      </form>
    </section>
  );
}
