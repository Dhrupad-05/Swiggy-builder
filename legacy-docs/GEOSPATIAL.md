# Location selection

Use the location button or Campus Map. Search by campus, city, short form or alternate name. Locate me performs one browser reading after a click. The app holds accuracy, source and timestamp in memory. A map click or coordinate entry creates a search pin. Reverse lookup uses the local place index and polygon checks. It does not provide house numbers or general street addresses.

Candidate points are narrowed by a resolution 7 neighbourhood. Geometry-bearing rows remain candidates regardless of point. Use ray crossing on rings, then haversine distance. The list covers two kilometres. Shortlist hostels within device error plus 50 metres, capped at 300 metres. More than 60 metres of uncertainty, overlapping campuses and multiple nearby buildings require correction. The user always confirms a destination. An opaque saved address changes Food discovery only. No background tracking.

## GateSync

A policy applies to a gate or pickup ID. Set allowed, open, close and curfew in HH:mm, days as three-letter weekdays, capacity per quarter hour, and paths as objects with from equal to the hostel ID and line equal to a reviewed array of latitude/longitude pairs. The endpoints must be within 15 m of the source and target. Path length sums great-circle segments. Walking time rounds up at 72 m/min. Restricted intersections, exhausted capacity, unavailable hours and cutoff failures block the configured pickup. Score feasible routes by walk minutes plus shared wait plus ten times booked fraction. Preview draws only reviewed, unrestricted routes. The operating clock and ETA are simulation inputs. Campus administrators must verify access independently.

Straight-line estimates never unlock a configured slot. A self-hosted pedestrian OSRM service would still need local path permissions. For the current pilot use administrator-reviewed paths with no routing API costs.
