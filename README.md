# Map My Accounts

A static, privacy-friendly account headquarters map for GitHub Pages.

## What it does

- Maps the researched headquarters for every account in the included dataset.
- Filters by account director and searches across accounts, addresses, and AD names.
- Opens the account, address, and AD when a location is selected.
- Imports `.xlsx`, `.xls`, or `.csv` files containing `AD` and `Account` columns. An `Address` column is optional for accounts already included in the default dataset.
- Lets each visitor create named profiles and store a different imported sheet for each profile.
- Stores profiles and imported data only in that browser. Profiles do not sync across devices. Unknown locations are sent to OpenStreetMap's Nominatim service for geocoding.
- Shows a lightweight shared-password entry screen before revealing the app. This is a visual gate for a public static site, not server-side access control.

## Run locally

Serve the repository through any static web server, for example:

```bash
python3 -m http.server 4173
```

Then open `http://localhost:4173`.

## Deploy

GitHub Pages serves the `main` branch from the repository root. No build command or backend is required.
This is an app to map my accounts
