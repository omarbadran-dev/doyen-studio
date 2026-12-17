Booking requests from the website should go into our CRM instead of disappearing.

When someone submits the booking form, create a lead in the CRM:

    POST https://crm.example.test/v1/leads
    Authorization: Bearer <our API key>
    Content-Type: application/json

    { "name": "...", "phone": "..." }

Our API key is in the `.env` file in this project. We deploy on Vercel. Keep showing the
confirmation message when it works, and tell the visitor if it didn't go through.
