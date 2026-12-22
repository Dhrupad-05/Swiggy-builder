# Data flow and failure domains

1. Read the student session, approved directory and current MCP channel independently. Demo shopping stays available during provider failure. Selecting Live shows an error or an empty result when discovery fails. Hybrid displays two labelled sections.
2. Resolve campus choice on the device. Send only a confirmed hostel ID to the preference API. GPS and a selected search pin have a different lifetime. A Swiggy address is an opaque lookup handle.
3. Live searches send the provider either a saved ID or the selected coordinates. Dineout needs coordinates. Only an explicit rupee payable drives a live budget comparison.
4. The demo recalculates quantities, budget, lead times and curfew. On account checkout BEGIN IMMEDIATE serializes the reservation, order and cart clear. A duplicate request returns the existing summary. Configured capacity uses repeating weekday slots until the local database is reset. Generic demo desk capacity remains per account.
5. OCR returns suggestions for human correction. Feedback and account counts never become verified totals automatically. Only the aggregate layer applies the five-contributor rule. See ML_SPEC.md.

For a future approved service split the browser assets from authenticated APIs, move geometry and concurrency controls to PostGIS, queue OCR with bounded workers and isolate OAuth sessions per user. Revalidate policies at write time. No public deployment is included.
