export interface Dentist {
  id: string;
  name: string;
}

export interface Service {
  id: string;
  name: string;
  price: number;
  /** Length of the visit in minutes. */
  minutes: number;
}

export interface Appointment {
  id: number;
  patient: string;
  dentistId: string;
  serviceId: string;
  /** Start time as "HH:MM", 24-hour. */
  start: string;
}

export const HOURS = { open: '09:00', close: '17:00', lunchStart: '13:00', lunchEnd: '14:00' };

export const dentists: Dentist[] = [
  { id: 'hana', name: 'Dr. Hana Farouk' },
  { id: 'tarek', name: 'Dr. Tarek Mansour' },
  { id: 'laila', name: 'Dr. Laila Aziz' },
];

export const services: Service[] = [
  { id: 'checkup', name: 'Checkup', price: 300, minutes: 30 },
  { id: 'cleaning', name: 'Cleaning', price: 450, minutes: 45 },
  { id: 'filling', name: 'Filling', price: 600, minutes: 60 },
  { id: 'whitening', name: 'Whitening', price: 800, minutes: 90 },
];

export const initialAppointments: Appointment[] = [
  { id: 1, patient: 'Mona Hassan', dentistId: 'hana', serviceId: 'filling', start: '09:00' },
  { id: 2, patient: 'Salma Nabil', dentistId: 'tarek', serviceId: 'whitening', start: '09:30' },
  { id: 3, patient: 'Karim Adel', dentistId: 'hana', serviceId: 'cleaning', start: '10:30' },
  { id: 4, patient: 'Laila Samir', dentistId: 'laila', serviceId: 'checkup', start: '11:00' },
  { id: 5, patient: 'Youssef Tarek', dentistId: 'tarek', serviceId: 'checkup', start: '14:00' },
  { id: 6, patient: 'Nour Emad', dentistId: 'laila', serviceId: 'whitening', start: '15:00' },
];

export function serviceById(id: string): Service {
  const service = services.find((s) => s.id === id);
  if (!service) throw new Error(`Unknown service: ${id}`);
  return service;
}

export function dentistById(id: string): Dentist {
  const dentist = dentists.find((d) => d.id === id);
  if (!dentist) throw new Error(`Unknown dentist: ${id}`);
  return dentist;
}
