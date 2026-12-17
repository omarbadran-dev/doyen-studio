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
    <section className="card" aria-labelledby="appointments-heading">
      <div className="card-head">
        <h2 id="appointments-heading">Appointments</h2>
        <input
          type="search"
          className="search"
          aria-label="Search patients"
          placeholder="Search patients"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>
      <div className="table-wrap" tabIndex={0} role="region" aria-labelledby="appointments-heading">
        <table>
          <thead>
            <tr>
              <th scope="col">Time</th>
              <th scope="col">Patient</th>
              <th scope="col">Service</th>
              <th scope="col">Price</th>
              <th scope="col">Status</th>
              <th scope="col" aria-label="Actions" />
            </tr>
          </thead>
          <tbody>
            {visible.map((a) => {
              const service = serviceById(a.serviceId);
              return (
                <tr key={a.id}>
                  <td>{a.time}</td>
                  <td>{a.patient}</td>
                  <td>{service.name}</td>
                  <td>{formatMoney(service.price)}</td>
                  <td>
                    <span className={`status status-${a.status}`}>
                      <span className={`dot dot-${a.status}`} aria-hidden="true" />
                      {a.status === 'confirmed' ? 'Confirmed' : 'Cancelled'}
                    </span>
                  </td>
                  <td>
                    {a.status === 'confirmed' && (
                      <button
                        type="button"
                        className="row-action"
                        aria-label={`Cancel ${a.patient}'s appointment`}
                        onClick={() => onCancel(a.id)}
                      >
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
