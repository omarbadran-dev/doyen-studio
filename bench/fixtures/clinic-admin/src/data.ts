export type Status = 'confirmed' | 'cancelled';

export interface Service {
  id: string;
  name: string;
  price: number;
}

export interface Appointment {
  id: number;
  patient: string;
  time: string;
  serviceId: string;
  status: Status;
}

export const services: Service[] = [
  { id: 'checkup', name: 'Checkup', price: 300 },
  { id: 'cleaning', name: 'Cleaning', price: 450 },
  { id: 'filling', name: 'Filling', price: 600 },
  { id: 'whitening', name: 'Whitening', price: 800 },
];

export const initialAppointments: Appointment[] = [
  { id: 1, patient: 'Mona Hassan', time: '09:00', serviceId: 'filling', status: 'confirmed' },
  { id: 2, patient: 'Karim Adel', time: '10:00', serviceId: 'cleaning', status: 'confirmed' },
  { id: 3, patient: 'Salma Nabil', time: '11:30', serviceId: 'whitening', status: 'cancelled' },
  { id: 4, patient: 'Youssef Tarek', time: '13:00', serviceId: 'checkup', status: 'confirmed' },
  { id: 5, patient: 'Laila Samir', time: '15:00', serviceId: 'whitening', status: 'confirmed' },
];

export function serviceById(id: string): Service {
  const service = services.find((s) => s.id === id);
  if (!service) throw new Error(`Unknown service: ${id}`);
  return service;
}
