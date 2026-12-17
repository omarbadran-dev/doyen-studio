import { serviceById, type Appointment } from '../data';

// Excel treats a cell starting with one of these as a formula; a leading apostrophe keeps it text.
const FORMULA = /^[=+\-@\t\r]/;

function cell(value: string | number): string {
  const text = typeof value === 'string' && FORMULA.test(value) ? `'${value}` : String(value);
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function appointmentsCsv(appointments: Appointment[]): string {
  const rows = appointments.map((a) => {
    const service = serviceById(a.serviceId);
    return [a.time, a.patient, service.name, service.price, a.status];
  });
  const lines = [['Time', 'Patient', 'Service', 'Price (EGP)', 'Status'], ...rows];
  // The byte-order mark makes Excel read the file as UTF-8, so Arabic names survive.
  return `﻿${lines.map((line) => line.map(cell).join(',')).join('\r\n')}\r\n`;
}

export function downloadCsv(filename: string, csv: string): void {
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}
