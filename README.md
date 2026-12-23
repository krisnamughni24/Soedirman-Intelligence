# Soedirman Intelligence

War-room style web edition of the **Seri Pembekalan Satgas TPP** (Tim Penatar Pemerintah untuk Transformasi Bangsa), compiled by Risdikti - Pendidikan, Senat P3MD.

The site holds all 43 books of the series (Buku 1–9, Lampiran A, the 32 provincial Lampiran B–G and Lampiran H; Buku 1, Lampiran A and B–G at v1.2, data as of 23 December 2026) and turns them into an interactive console.

## Menus

| Menu | What it does |
| --- | --- |
| **PUSKODAL** | Home: situation map of 32 provinces with unit markers, key totals, order of battle per sector, the doctrine books and the latest updates (SITREP). |
| **DOKTRIN** | Core books (Buku 1–9, Lampiran A, Lampiran H) with their tables of contents; every section opens the reader at its page. |
| **MANDALA** | Theatre map and province list. Each province opens an intelligence dossier: leaders and Forkopimda, indicators against the national figures, strategic issues with 4W cards, a regency/city chart (population, poverty, sub-districts, villages) with every sub-district, a DPRD seat hemicycle, GRDP donut and growth line, a zoomable provincial organisation chart, local potential, society and customs, languages, field risks, service routes, findings-to-action matrix, timeline and sources. |
| **DATA** | Interactive charts across the 32 provinces: ranking by any measure, a bubble matrix with selectable axes, sector composition and a treemap of the work load (villages or sub-districts). Every mark opens that province's dossier. |
| **KOMANDO** | Interactive diagrams. *Rantai komando*: six parallel ladders (government, TNI AD, Polri, prosecution, religious affairs, village facilitators) with the Forkopimda/Forkopimcam forums where they meet; hover to trace a chain, click for leader, forum and source page. *Tata organisasi*: collapsible, zoomable organisation charts for Satgas TPP, state institutions, province, regency/city, sub-district, village government, TNI headquarters and Kodim, with a list view for small screens. |
| **PANTAU** | The 19 government dashboards of *Real Time Government* (compiled by Bagian Risdikti, validated by the agencies concerned): dashboard cards by group, a province selector that highlights the dashboards each provincial appendix calls for and why, a pre-departure checklist saved in the browser, resident questions mapped to dashboards and service routes, and a 32-province priority matrix. Each province dossier also lists its priority dashboards. |
| **INTEL** | Full-text search across every page of the 43 books, ranked, opening the reader at the matching page. |

The **reader** shows the book pages exactly as printed (page mode, for wide screens) or reflowed for phones (reading mode), with a table of contents, in-book search with highlights, zoom and a link to the PDF on Drive.

Night (radar) and day (field manual) themes follow the device setting and can be switched with the button in the header.

## Structure

```
index.html          shell
assets/app.css      war-room styles
assets/app.js       router, views, map and reader (plain JS, no build step)
assets/viz.js       charts and diagrams (D3)
assets/vendor/      d3.min.js v7, self-hosted
assets/book/        book stylesheet, rewritten to work inside a shadow root
assets/fonts/       Saira Stencil One, Share Tech Mono, Saira Condensed, plus the book fonts
books/*.html        the 43 books as HTML fragments (pages as printed)
data/pantau.json    dashboards, checklist, resident questions, per-province priorities
data/catalog.json   books, tables of contents, provinces, map outlines
data/search.json    text of every page for full-text search
data/dosir/*.json   one dossier per province
data/struktur.json  chain-of-command and organisation chart data, with source pages
assets/icons/       site icon (SVG + PNG sizes), maskable app icon, social preview image
site.webmanifest    install-to-home-screen metadata
```

It is a static site: serve the folder with any static host (GitHub Pages, Vercel, Netlify) or locally with `python3 -m http.server`. Opening `index.html` straight from disk will not work, because the pages load their data with `fetch`.

## Sources

Content is generated from the same sources as the PDFs in the series Drive folder. Names of officials and figures can change; check the official sources listed in each book before using them in letters or formal events.
