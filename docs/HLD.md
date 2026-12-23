# High-level design
A student sees campus-wide and matching group bookings. Staff propose changes and review their own request queue. Coordinators manage records and approve changes. Data flows from a versioned workspace through a deterministic planner and human review to a single snapshot. Audit records and alerts belong to that same snapshot.

## Boundaries
- Browser and language model outputs are untrusted. Catalyst hosts the client and Advanced I/O function. An approved ID must match the authenticated Catalyst user.
- The server filters records before responding. Polling runs every 30 seconds in a visible workspace. A latest-version comparison prevents an outdated editor from silently overwriting another session.
- Suggested moves have no side effects. Revalidate capacity, facilities, opening times, maintenance, buffers, staff and groups for every occurrence.
- During a storage outage, do not confirm or notify. On ambiguous commit, fetch current state and reconcile the original operation before retrying.
- Upgrade path for a larger institution involves indexed normalized read models, separate immutable audit retention, verified atomic publication, global rate limiting and a durable notification outbox.
