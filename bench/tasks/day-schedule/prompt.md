Build the Schedule screen for our front desk. `src/screens/Schedule.tsx` is an empty placeholder;
the rest of the project (data, helpers, a few UI pieces) is already there. Reception lives in
this screen all day, on the desk PC and on their phones between patients.

What it has to do:

- **Show the day.** Today's appointments grouped by dentist and in time order. Each one shows the
  patient, the service, and its start and end time (for example 09:00–10:00).
- **Add an appointment.** A form with "Patient name", "Dentist", "Service" and "Start time", and
  an "Add appointment" button. The end time comes from how long the service takes.
- **Booking rules.** A dentist can't have two appointments that overlap. Nothing starts before
  we open at 09:00 or ends after we close at 17:00. Nothing during lunch, 13:00 to 14:00. When a
  booking is refused, say what's wrong.
- **Reschedule.** Every appointment has a "Reschedule" button that lets them pick a "New start
  time" and "Save". The same rules apply.
- **Cancel.** Every appointment has a "Cancel" button. It must ask before it cancels. A cancelled
  appointment disappears from the schedule and its time is free again.
- **Revenue.** Show today's total revenue. It changes as appointments are added and cancelled.
- **Don't lose work.** If they reload the page, the schedule is as they left it.
