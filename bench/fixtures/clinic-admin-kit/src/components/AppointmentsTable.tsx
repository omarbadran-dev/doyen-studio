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
          className="search"
          placeholder="Search…"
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
                  <td>{a.time}</td>
                  <td>{a.patient}</td>
                  <td>{service.name}</td>
                  <td>{formatMoney(service.price)}</td>
                  <td>
                    <span className={`dot dot-${a.status}`} />
                  </td>
                  <td>
                    {a.status === 'confirmed' && (
                      <div className="row-action" onClick={() => onCancel(a.id)}>
                        cancel
                      </div>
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
