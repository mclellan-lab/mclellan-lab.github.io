# McLellan Lab Widgets

Small, self-contained HTML tools used in the McLellan lab, served at <https://mclellan-lab.github.io/>.

| Widget | URL |
| --- | --- |
| PDB / mmCIF → FASTA | [/pdb-to-fasta/](https://mclellan-lab.github.io/pdb-to-fasta/) |
| PDBArrows (ChimeraX BILD arrows) | [/pdb-arrows/](https://mclellan-lab.github.io/pdb-arrows/) |
| Protein Domain Map | [/protein-domain-map/](https://mclellan-lab.github.io/protein-domain-map/) |
| PISA Interface Explorer | [/pisa-interface-explorer/](https://mclellan-lab.github.io/pisa-interface-explorer/) |
| BLI Experiment Planner | [/bli-planner/](https://mclellan-lab.github.io/bli-planner/) |

## Ground rules

- **This site is public.** Never commit unpublished sequences, data, credentials, or internal server addresses.
- Plain HTML, CSS and JavaScript only. No build step, npm, or frameworks.
- Each widget must work on its own by opening its `index.html`.
- Compute in the browser; avoid calls to outside services.

## Adding a widget

1. Make a folder with a lowercase, hyphenated name, e.g. `dilution-helper/`, and put the page in `dilution-helper/index.html`.
2. In the `<head>`, link the shared styles before the widget's own `<style>`:
   ```html
   <link rel="icon" type="image/png" href="../shared/favicon.png">
   <link rel="stylesheet" href="../shared/style.css?v=2">
   ```
3. Right after `<body>`, add the site bar and wrap the page in the tool frame:
   ```html
   <header class="site-bar"><div class="site-bar-inner"><a class="site-name" href="../">McLellan Lab tools</a><span class="site-bar-note">Runs in your browser. Files stay on your computer.</span></div></header>
   <main class="tool">
     <div class="tool-head"><h1>Tool name</h1><p>One or two sentences on what it does.</p></div>
     <section class="panel">…</section>
   </main>
   ```
4. Use the shared classes and color variables (`--accent`, `--link`, `--muted`, `--rule`, …) from `shared/style.css` rather than new hard-coded colors, so the tool works in light and dark mode. The palette follows the [UT Austin brand colors](https://umac.utexas.edu/brand-center/colors/): burnt orange `#bf5700` is the accent, and it is never lightened into tints. Buttons, inputs, tables and `.status` messages are already styled.
5. Add a row for it in the root `index.html` (copy an existing `<a class="index-row">` and fill in its input and output formats).
6. Test locally (below), then commit and push to `main`.

## Changing shared styles

Browsers cache `shared/style.css` for up to 10 minutes. After editing it, bump the `?v=` number in every page's stylesheet link so visitors get the new version right away.

## Updating a widget

Edit the widget's `index.html` in place. Don't rename or move widget folders; people bookmark the URLs.

## Testing locally

```bash
python3 -m http.server 8000
```

Open <http://localhost:8000/>, check the landing page and the widget, and look at the browser console for errors.

## Deployment

GitHub Pages deploys from the root of `main`. Changes go live a couple of minutes after pushing.
