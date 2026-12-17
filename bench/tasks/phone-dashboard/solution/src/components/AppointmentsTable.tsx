import { useState } from 'react';
import { serviceById, type Appointment } from '../data';
import { formatMoney } from '../lib/revenue';

interface Props {
  appointments: Appointment[];
  onCancel: (id: number) => void;
}

export default function AppointmentsTable({ appointments, onCancel }: Props) {
  const [query, setQuery] = useState('');
  const visible = appointments.filter((a) => a.patient.toLowerCase().includes(query.toLowerCase()));

  return (
    <section className="card">
      <div className="card-head">
        <h2>Appointments</h2>
        <input
          type="search"
          className="search"
          aria-label="Search patients"
          placeholder="Search patients"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <td>Time</td>
              <td>Patient</td>
              <td>Service</td>
              <td>Price</td>
              <td></td>
              <td></td>
            </tr>
          </thead>
          <tbody>
            {visible.map((a) => {
              const service = serviceById(a.serviceId);
              return (
                <tr key={a.id}>
                  <td data-label="Time">{a.time}</td>
                  <td data-label="Patient">{a.patient}</td>
                  <td data-label="Service">{service.name}</td>
                  <td data-label="Price">{formatMoney(service.price)}</td>
                  <td data-label="Status">
                    <span className={`dot dot-${a.status}`} aria-hidden="true" />{' '}
                    <span className="status-text">{a.status}</span>
                  </td>
                  <td>
                    {a.status === 'confirmed' && (
                      <button type="button" className="row-action" onClick={() => onCancel(a.id)}>
                        Cancel
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
