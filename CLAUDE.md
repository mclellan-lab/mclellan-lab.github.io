# mclellan-lab.github.io

Static GitHub Pages site hosting small, self-contained HTML widgets used in the McLellan lab. Served at https://mclellan-lab.github.io/. There is no build step, framework, or backend.

## Repo layout

```
mclellan-lab.github.io/
├── index.html          # landing page: one card per widget
├── README.md           # how lab members add or update a widget
├── CLAUDE.md
├── shared/
│   ├── style.css       # common design tokens + base styles (use these)
│   └── ...             # shared logo, small helper JS
└── <widget-name>/
    └── index.html      # one folder per widget, kebab-case name
```

Each widget lives in its own folder with an `index.html` so URLs are clean (`/primer-calculator/`).

## Hard rules

- **The site is public.** Never put unpublished sequences, data, credentials, API keys, or internal server addresses (including the lab SSH server) in any file.
- **No build tools.** Plain HTML, CSS, and vanilla JS only. No npm, bundlers, or frameworks unless the user explicitly asks.
- **Widgets must work standalone.** Each widget should run by opening its `index.html` and must not depend on another widget.
- **No network calls to other services at runtime** unless the widget cannot work without it. Compute in the browser.
- **External scripts:** avoid CDNs where possible. If one is unavoidable, pin an exact version and note it in a comment at the top of the file.
- **Do not break existing URLs.** Do not rename or move a widget folder without asking, since people have bookmarked them.
- **Do not delete or rewrite a widget wholesale** without asking. Prefer targeted edits.

## Conventions

- Widget folder names: lowercase kebab-case (`dilution-helper`, `plate-layout`).
- Every widget gets a `<title>`, a short visible description of what it does, and a link back to the landing page.
- Use relative paths for shared files (`../shared/style.css`) so widgets also work when opened locally.
- Keep JS in a `<script>` block at the bottom of the file, or a sibling `script.js` if it grows past ~200 lines.
- Validate inputs and show clear error messages for bad values (negative volumes, empty fields, wrong units). Label units explicitly everywhere.
- Scientific calculators: show the formula or assumptions used, with a short note on where constants come from.
- No localStorage dependence for core function; it is fine for remembering user preferences.

## Design guidelines

The goal is a clean, consistent, professional look across all widgets.

- Use the CSS variables in `shared/style.css` for colors, spacing, and type. Do not hard-code new colors in individual widgets.
- Readable system font stack unless `shared/style.css` specifies otherwise. Generous whitespace, one clear primary action per widget.
- Responsive: widgets should work on a laptop and a phone. Use flexbox or grid, relative units, and `max-width` on the main container.
- Support light and dark mode via `prefers-color-scheme`.
- Accessibility: every input has a `<label>`, sufficient color contrast, visible focus states, and full keyboard operation.
- Results should be easy to copy: put outputs in selectable text, and add a copy button where useful.

## Adding a new widget

1. Create `<widget-name>/index.html` using an existing widget as the template.
2. Link `../shared/style.css` and add a back link to `../`.
3. Add a card for it in the root `index.html` (name, one-line description).
4. Test locally (see below), then commit and push to `main`.

## Local testing

```
python3 -m http.server 8000
```

Then open http://localhost:8000/ and check the landing page, the widget, and the browser console for errors. Test with typical, edge-case, and invalid inputs.

## Deployment

GitHub Pages deploys automatically from `main` at the repo root. Changes go live within a couple of minutes of pushing. After pushing, confirm the live URL loads and that links and shared CSS resolve.

## Git

- Small, focused commits with plain-language messages (`Add dilution helper`, `Fix unit label in primer calculator`).
- Do not force-push to `main`.
- Do not commit large binaries or datasets.

When you commit anything, keep messages short and to the point, no extended descriptions. Do not announce yourself on this repo.
