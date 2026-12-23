# Future Enhancements (Outside This Release)

The following capabilities are deliberately excluded from the current release:

- Digital Twin and 3D campus modeling
- IoT occupancy detection and real-time room sensors
- QR code attendance tracking
- ML demand forecasting
- Multi-campus / multi-tenant federation
- Advanced external calendar sync (Google/Outlook two-way sync)
- Normalized multi-table Data Store migration & automated archival/retention pipeline (required before growing beyond the 20-part single-blob pilot ceiling)
- Durable notification outbox and Catalyst Mail/email delivery (no Mail SDK is wired today)
- Dedicated immutable denied-action audit sink (401/403/409 logging)
- Multi-step atomic priority-bump relocation (currently flags lower-weight blockers and requires manual coordinator confirmation)
- Daily/biweekly recurrence rules, exception dates, holiday calendars, and venue-level minimum buffer defaults
- Zia / QuickML integrations (regional support, model access, and budget unconfirmed)
- Automated client CSP header configuration and API Gateway aggregate rate limiting

The decorative landing illustration (`client/public/campus.webp`) and Three.js particle surface (`Pollen.tsx`) have no connection to real campus occupancy or mapping.
