# Toronto Home Rebates

Source of https://torontohomerebates.ca, an independent calculator for the City of Toronto Basement Flooding Protection Subsidy Program. Not affiliated with the City of Toronto.

- Edit `src/`, then run `npm install && npm run build`. The pages are written to `site/`, which is what gets published.
- Amounts and rules: `src/calculator.js`, `src/index.html`, `src/faq.json` and `src/pages/`. Check them against toronto.ca before changing them, and update `checked` in `src/config.json`.
- New page: add a Markdown file to `src/pages/` with the Address, Title and Description comment at the top.
