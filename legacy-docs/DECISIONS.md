# Design decisions

- Use SQLite with indexed H3 cells and typed views for the small local directory. Move to spatial database queries before multi-institution hosting. The browser currently downloads the whole directory.
- Use Leaflet for lightweight, offline-capable point and polygon rendering. No hosted map token. Optional street tiles remain subject to provider limits.
- Local reverse lookup and reviewed polylines avoid sending student coordinates to third-party geocoding and routing services. Stop when access policy or geometry is missing.
- Keep the SDK discovery interface read-only. A provider error never triggers an unlabelled demo. No persistent storage of MCP responses. Account and guest demo purchases cannot flow to the external cart.
- Start with logistic and regularized log-count regression because no representative campus training sample exists. Keep eligible histories separate. Revisit more complex models after temporal validation.
