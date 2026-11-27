# JMCP Valves — Production Website

Static multi-page web application for **JMCP Valves** using the `#FFFFFF`, `#0B0F17`, and `#0041CD` industrial brand palette.

## Pages

- `index.html` — Landing page with hero video/fallback schematic, company capabilities overview, interactive 9-valve showcase carousel, and four-stage service workflow.
- `products.html` — Instrumentation & Process Valves catalog featuring **9 active valve families** (`Needle`, `Ball`, `Check`, `DBB`, `SBB`, `Gate`, `Globe`, `Butterfly`, and `Control`).
- `valve-details.html` — Interactive 8-segment engineering configurator (`valve-catalog.js`) paired with a real-time 360° 3D part-by-part assembly viewer (`valve-assembly.js`) supporting 2-finger phone pinch-zoom, UI zoom controls, changed-part enlargement (`+26%`), X-ray internal seat/packing reveal, and dimensional deltas.
- `services.html` — Supply & Maintenance scopes across WHCP (Wellhead Control Panels), Christmas Tree Overhaul, Chemical Injection Skids, and Field & Workshop Pressure Testing.
- `about.html` — Operations overview and interactive **Partner Collaboration Graph** across partner companies and divisions.
- `request-service.html` — Service, testing, and valve enquiry form pre-populated via URL query parameters (`?equipment=...&part=...`).
- `loading.html` — Standalone 3D reloading viewport rendering the perspective-shaded 5-valve manifold (`assets/js/manifold-3d.js`).
- `404.html` — Custom fallback page for unmatched static routes.

## Static Hosting & Local Preview

Serve the root directory (`c:\Maintainance`) cleanly over any static web server or CDN (no build step required):

```bash
python -m http.server 4173
```
