# Waiter reservations

Backend login opens LiveReservationsScreen. The authenticated mobile flow follows
manual reservation approval: review contact details, call the customer, and confirm
or reject after checking the restaurant's ability to receive the party.

- POST /api/reservations/{id}/confirm has no request body or table allocation.
- PUT /api/reservations/{id} sends only startAt to change the arrival time.
- Reject, check-in and cancel have no request body.
- Approval and schedule editing do not load table availability or require an area.
- Confirmed reservations without assigned tables are expected, not an error.
- Check-in records arrival only. Seating and opening service tables are separate.

Lists and detail refresh every 60 seconds. Mutations refresh account-scoped waiter
queries on success or failure and are never automatically retried. The action sheet
prevents repeated submissions and blocks actions against stale statuses. Backend
opening hours, deadlines and authorization remain authoritative.

Date/time edits use device-local DD/MM/YYYY and HH:mm converted to ISO UTC.
Check-in uses the server holdUntil deadline and opens 30 minutes before startAt.
The legacy demo screen is separate from the authenticated API workflow.

Validation: npm run typecheck, npm run test:reservations, npm run test:waiter-styles.
Contract tests use an injected transport and do not modify real bookings.
