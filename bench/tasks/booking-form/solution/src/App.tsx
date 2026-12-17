import { useState } from 'react';
import AppointmentsTable from './components/AppointmentsTable';
import NewAppointmentForm from './components/NewAppointmentForm';
import { initialAppointments, type Appointment } from './data';
import { formatMoney, sumRevenue } from './lib/revenue';

export default function App() {
  const [appointments, setAppointments] = useState(initialAppointments);

  function cancel(id: number) {
    setAppointments((list) => list.map((a) => (a.id === id ? { ...a, status: 'cancelled' } : a)));
  }

  function add(draft: Omit<Appointment, 'id' | 'status'>) {
    setAppointments((list) =>
      [
        ...list,
        { ...draft, id: Math.max(0, ...list.map((a) => a.id)) + 1, status: 'confirmed' as const },
      ].sort((a, b) => a.time.localeCompare(b.time)),
    );
  }

  return (
    <>
      <header className="topbar">
        <span className="brand">Noura Dental</span>
        <span className="topbar-sub">Front desk</span>
      </header>
      <main className="page">
        <h1>Today</h1>
        <section className="stats">
          <div className="stat">
            <div className="stat-label">Today's revenue</div>
            <output className="stat-value" aria-label="Today's revenue">
              {formatMoney(sumRevenue(appointments))}
            </output>
          </div>
          <div className="stat">
            <div className="stat-label">Appointments</div>
            <output className="stat-value" aria-label="Appointments today">
              {appointments.length}
            </output>
          </div>
        </section>
        <NewAppointmentForm onAdd={add} />
        <AppointmentsTable appointments={appointments} onCancel={cancel} />
      </main>
    </>
  );
}
