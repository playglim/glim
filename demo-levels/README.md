# Glim Demo Levels (stub)

This directory holds curated example levels in `.glim` format. Each subdirectory
is one level: it contains a `level.json` (the canonical bundle JSON) plus an
`assets/` folder with the tile images referenced by `imageRef` paths.

`index.json` at the root lists the available demos with metadata and the URL
where their built `.glim` ZIP can be downloaded from.

## How this is meant to live

Long-term, this content moves to a separate repository `playglim/demo-levels`.
The editor's "Browse demos" feature fetches `index.json` from
`https://raw.githubusercontent.com/playglim/demo-levels/main/index.json` and
imports the chosen `.glim` via the server's POST /api/levels/import-url
endpoint.

For local development, point `VITE_DEMO_LEVELS_INDEX_URL` at a local URL
(e.g. served via `python3 -m http.server` from this directory) to test the
flow without a network round-trip.

## Building a `.glim` from a directory

```bash
cd demo-levels/<demo-name>
zip -r ../<demo-name>.glim level.json assets/
```

That's it — the import endpoint accepts any HTTPS URL serving such a ZIP.
