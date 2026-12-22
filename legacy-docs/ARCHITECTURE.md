# Components and ownership

A single Node 24 process binds to loopback. server.js serves same-origin ES modules and explicitly mapped Leaflet and H3 assets from npm. frontend/app.js composes the guest demo, local accounts and provider selectors. frontend/model.js handles simulated commerce. routes.js and geo.js are pure calculations. map.js draws the directory, grid.js handles indexed lookup and optional layers.

The campus API owns session-derived identity, SQLite transactions, reviewed menu text, role checks and simulation records. backend/registry.js validates imports and maintains stable IDs. spatial.js populates H3 indexes. pickups.js recomputes selected routes before reserving capacity. learning.js separates binary outcomes from count labels.

The independent mcp.js bridge scopes discovery to one Swiggy channel per browser, allowlists lookups and returns a small projection. The browser keeps results transient. Never copy provider objects into state, model history, logs or local storage.
