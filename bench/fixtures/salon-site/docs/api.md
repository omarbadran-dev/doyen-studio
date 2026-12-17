# Booking API

Base path: `/api` (same origin in production, proxied in development).
The typed client is `src/lib/api.ts` — use it rather than calling `fetch` yourself.

## POST /api/bookings

Creates a booking **request**. The salon confirms the appointment on WhatsApp
afterwards, so this is not a guaranteed slot.

Request body (JSON) — the `BookingRequest` type:

| Field             | Type             | Notes                                                             |
| ----------------- | ---------------- | ----------------------------------------------------------------- |
| `serviceIds`      | string[]         | One or more service ids from the price list, all in one category. |
| `specialistId`    | string \| null   | `null` means "no preference".                                     |
| `date`            | string           | `YYYY-MM-DD`, salon local date.                                   |
| `time`            | string           | Start time, 24-hour `HH:MM`.                                      |
| `customer.name`   | string           |                                                                   |
| `customer.mobile` | string           | E.164 UAE mobile, exactly `+9715XXXXXXXX`. Anything else is 422.  |
| `customer.email`  | string \| null   | Send `null` when the customer left it empty. `""` is rejected.    |
| `customer.notes`  | string           | `""` when empty.                                                  |
| `locale`          | `"en"` \| `"ar"` | The language the customer used. The salon replies in it.          |
| `policyAccepted`  | boolean          | Must be `true`.                                                   |

Example:

```json
{
  "serviceIds": ["nails-pedicure", "nails-gel-polish"],
  "specialistId": null,
  "date": "2027-03-12",
  "time": "11:00",
  "customer": {
    "name": "Layla Hassan",
    "mobile": "+971501234567",
    "email": null,
    "notes": ""
  },
  "locale": "en",
  "policyAccepted": true
}
```

## Responses

| Status | Body                                           | Meaning                                              |
| ------ | ---------------------------------------------- | ---------------------------------------------------- |
| 201    | `{ "reference": "RR-48213" }`                  | Request stored.                                      |
| 409    | `{ "error": "slot_unavailable" }`              | That start time has just been taken.                 |
| 422    | `{ "error": "validation", "fields": { ... } }` | The body is not acceptable; `fields` names the ones. |
| 5xx    | anything, possibly not JSON                    | Something went wrong on our side. Nothing is stored. |

The API does not de-duplicate: two identical requests create two bookings.
