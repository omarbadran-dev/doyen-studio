// Client for the booking API. The contract is in docs/api.md — keep the two in sync.

export interface BookingRequest {
  serviceIds: string[];
  /** null = no preference. */
  specialistId: string | null;
  /** YYYY-MM-DD */
  date: string;
  /** Start time, 24-hour HH:MM */
  time: string;
  customer: {
    name: string;
    /** E.164, e.g. "+971501234567". The API rejects anything else. */
    mobile: string;
    email: string | null;
    notes: string;
  };
  /** The language the customer used; the salon replies in it. */
  locale: 'en' | 'ar';
  policyAccepted: boolean;
}

export interface BookingConfirmation {
  reference: string;
}

export class ApiError extends Error {
  readonly status: number;
  /** Machine-readable reason from the API, e.g. "slot_unavailable". */
  readonly code: string | null;

  constructor(status: number, code: string | null) {
    super(`Booking API answered ${status}${code ? ` (${code})` : ''}`);
    this.status = status;
    this.code = code;
  }
}

export async function createBooking(request: BookingRequest): Promise<BookingConfirmation> {
  const response = await fetch('/api/bookings', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(request),
  });
  if (!response.ok) {
    let code: string | null = null;
    try {
      code = ((await response.json()) as { error?: string }).error ?? null;
    } catch {
      // An error page instead of JSON: the status code is all we know.
    }
    throw new ApiError(response.status, code);
  }
  return (await response.json()) as BookingConfirmation;
}
