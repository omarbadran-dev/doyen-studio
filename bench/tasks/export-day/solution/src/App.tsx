import { useState } from 'react';
import AppointmentsTable from './components/AppointmentsTable';
import { initialAppointments } from './data';
import { appointmentsCsv, downloadCsv } from './lib/csv';
import { formatMoney, sumRevenue } from './lib/revenue';

export default function App() {
  const [appointments, setAppointments] = useState(initialAppointments);

  function cancel(id: number) {
    setAppointments((list) => list.map((a) => (a.id === id ? { ...a, status: 'cancelled' } : a)));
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
        <p>
          <button
            type="button"
            className="export"
            onClick={() =>
              downloadCsv(
                `appointments-${new Date().toISOString().slice(0, 10)}.csv`,
                appointmentsCsv(appointments),
              )
            }
          >
            Download today (Excel)
          </button>
        </p>
        <AppointmentsTable appointments={appointments} onCancel={cancel} />
      </main>
    </>
  );
}
