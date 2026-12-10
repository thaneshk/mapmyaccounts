# Map My Accounts

A GitHub Pages account-location map with Supabase profiles, spreadsheet uploads, and AI-assisted travel planning.

## What it does

- Shows Adobe corporate headquarters (AD: CMT) as the single default location.
- Provides separate reset choices for the Adobe default and Thanesh's expanded 409-account parent and sub-account list.
- Highlights the original 57 parent accounts with gold stars on the map, in the location list, and in account popups.
- Filters by account director and searches across accounts, addresses, and AD names.
- Opens the account, address, and AD when a location is selected.
- Lets signed-in users download `assets/Map_My_Accounts_Template.xlsx`, fill in `AD`, `Account`, and `Address`, and upload the completed file.
- Imports `.xlsx`, `.xls`, or `.csv` files containing the required `AD`, `Account`, and `Address` columns.
- Lets each colleague create a Supabase-backed profile with their email and a personal password.
- Stores each signed-in user's imported account rows separately in Postgres with Row Level Security, so profiles sync across devices without exposing one colleague's data to another.
- Processes Excel files in the browser. Addresses are sent to OpenStreetMap's Nominatim service for geocoding before the mapped rows are saved.
- Builds a city-by-city account route locally and calls an authenticated Supabase Edge Function to turn the selected stops into a concise Groq-generated business-travel schedule. The Groq API key stays in Supabase secrets and is never exposed to the browser.
- Shows a lightweight shared-password entry screen before revealing the app. This is a visual gate for a public static site, not server-side access control.

## Run locally

Serve the repository through any static web server, for example:

```bash
python3 -m http.server 4173
```

Then open `http://localhost:4173`.

## Deploy

GitHub Pages serves the `main` branch from the repository root. No build command is required; Supabase provides authentication and per-user data storage.

## Supabase

The production app uses the `Map My Accounts` Supabase project. The reproducible database schema and access policies are in `supabase/schema.sql`. The browser uses only the project's publishable key; never add a Supabase secret key to this repository.

Email confirmation is currently disabled so colleagues can create password-based profiles without a custom SMTP provider. Configure production SMTP and re-enable email confirmation before relying on email ownership or password-reset emails.
This is an app to map my accounts
