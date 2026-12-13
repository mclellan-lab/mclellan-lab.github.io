# McLellan Lab Widgets

Small, self-contained HTML tools used in the McLellan lab, served at <https://mclellan-lab.github.io/>.

| Widget | URL |
| --- | --- |
| PDB / mmCIF → FASTA | [/pdb-to-fasta/](https://mclellan-lab.github.io/pdb-to-fasta/) |
| PDBArrows (ChimeraX BILD arrows) | [/pdb-arrows/](https://mclellan-lab.github.io/pdb-arrows/) |
| Protein Domain Map | [/protein-domain-map/](https://mclellan-lab.github.io/protein-domain-map/) |
| PISA Interface Explorer | [/pisa-interface-explorer/](https://mclellan-lab.github.io/pisa-interface-explorer/) |

## Ground rules

- **This site is public.** Never commit unpublished sequences, data, credentials, or internal server addresses.
- Plain HTML, CSS and JavaScript only. No build step, npm, or frameworks.
- Each widget must work on its own by opening its `index.html`.
- Compute in the browser; avoid calls to outside services.

## Adding a widget

1. Make a folder with a lowercase, hyphenated name, e.g. `dilution-helper/`, and put the page in `dilution-helper/index.html`.
2. In the `<head>`, link the shared styles before the widget's own `<style>`:
   ```html
   <link rel="stylesheet" href="../shared/style.css">
   ```
3. Right after `<body>`, add the back link:
   ```html
   <nav class="site-nav"><a href="../">&larr; McLellan Lab widgets</a></nav>
   ```
4. Give the page a `<title>` and a short visible description of what it does.
5. Add a card for it in the root `index.html` (copy an existing `<li>`).
6. Test locally (below), then commit and push to `main`.

## Updating a widget

Edit the widget's `index.html` in place. Don't rename or move widget folders; people bookmark the URLs.

## Testing locally

```bash
python3 -m http.server 8000
```

Open <http://localhost:8000/>, check the landing page and the widget, and look at the browser console for errors.

## Deployment

GitHub Pages deploys from the root of `main`. Changes go live a couple of minutes after pushing.
