import { serviceById, type Appointment } from '../data';

export function sumRevenue(appointments: Appointment[]): number {
  return appointments.reduce((total, a) => total + serviceById(a.serviceId).price, 0);
}

export function formatMoney(amount: number): string {
  return `EGP ${amount.toLocaleString('en-US')}`;
}
