# SQLite migrations

Back up the stopped server before upgrade. The original users, sessions, records, carts and budgets remain. database.js runs the v3 bootstrap, registry migration 004, spatial migration 005, idempotent scripts 006–008 and the v9 site import. Use node server.js to apply them. The v4 transaction rebuilds menus and shared together. It preserves zero counts, original owner and ambiguous entries. Destructive downgrade is unsupported.

- universities → campuses → places. Places carry a typed kind and JSON details. Hostels, blocks, zones, gates, mess facilities, pickup points, restaurants and verified directory locations are views. Preferences reference places. H3 cells index each pinned place at resolutions 7–11.
- campus_policies associates a gate or pickup with a validated schedule and walking paths. reservations has a unique request key and an indexed slot.
- signals has a unique user/date/meal key. demand_aggregates releases a month and cell only following consent and suppression. observations stores reviewed totals by place/date/meal. models stores evaluation runs. Owner 0 denotes reviewed totals.
- roles is provisioned locally. requests stores pending text. approved is the chosen menu per slot. versions holds replaced private menu text and is purged on explicit removal. Approval creates an independent copy.
