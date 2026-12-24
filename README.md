# AMK Advisory — Valuation Report Portal

Static web app (HTML/CSS/vanilla JS, no build step) for creating bank
valuation reports, saving drafts, submitting them for review, and
generating formatted A4 PDFs in the browser.

## Run / deploy

Serve this folder with any static host (GitHub Pages, Netlify, nginx, …)
or a local static server, e.g. `npx serve .`. Opening the files directly
(`file://`) mostly works, but a server is recommended so relative paths
and PDF header/footer images load reliably.

Backend is Supabase (Auth + Postgres). Credentials live in `config.js`
(the anon key is safe to expose; access is controlled by Row Level
Security policies in the Supabase project).

Expected tables:

- `profiles` — `id` (uuid, FK to auth user), `full_name`, `email`,
  `role` (`'admin'` for admins, anything else/null for regular users)
- `submissions` — `id`, `user_id`, `form_type`, `status`
  (`draft` | `submitted` | `reviewed`), `form_data` (jsonb — all form
  fields, photos as data URLs), `created_at`, `updated_at`

RLS must let users read/write their own submissions and let admins
read/update all of them. The SQL for tables/policies is **not** in this
repo — it lives in the Supabase project. Export it here if you rebuild
the project.

## Pages

| Page | Purpose |
|---|---|
| `index.html` | Login / register |
| `dashboard.html` | User's own reports, grouped by type; PDF preview/download |
| `admin.html` | Admin: all users' reports, mark reviewed, PDF download |
| `form.html` | BBPLC vehicle valuation |
| `cbplc-vehicle.html` | CBPLC vehicle valuation |
| `property-form.html` | EBL SME land & building |
| `ebl-land-building-form.html` | EBL HL land & building |
| `ebl-flat-form.html` | EBL HL flat |
| `ucb-flat-form.html` | UCB HL flat |
| `lbfl-flat-form.html` | LBFL (LankaBangla Finance PLC.) flat |
| `cbplc-report-form.html` | CBPLC (City Bank PLC.) multi-schedule report — Land / Flat / Land & Building schedules mixable in one report; PDF preview + DOCX download (`forms/cbplc-report/model.js` + `pdf-template.js` + `docx-template.js`) |

## Structure

- `config.js` — Supabase client (only place credentials should change)
- `auth.js` — session/profile helpers, `requireAuth` / `requireAdmin`
- `ui.js` — toast + date/time formatting
- `core/db.js` — all `submissions` queries (save draft / submit / delete).
  Saving never downgrades a submitted/reviewed report back to draft.
- `core/pdf-engine.js` — shared jsPDF primitives (A4 layout, header/footer
  from `img/AMK Header.png` + `img/AKM Footer.png`, tables, photos, QR)
- `forms/<type>/pdf-template.js` — PDF layout for one report type.
  To change a report's PDF, edit only its template.
- `css/style.css` — shared styles (navy/gold theme)
- `img/` — letterhead header/footer images used in PDFs

Note: `core/form-engine.js` and `forms/*/schema.js` are an unfinished
schema-driven refactor — no page loads them yet. The live forms are the
standalone HTML pages above; edit those to change fields/calculations.

## Adding a report type

1. Copy the closest existing form page, change its fields/calculations,
   and set a unique `data._formType` in `collectFormData()`.
2. Add `forms/<type>/pdf-template.js` exporting a `…PDF` object with
   `async render(formData, PDFEngine, mode)` (`mode` is `'download'` or
   `'preview'`; return `doc.output('bloburl')` for preview).
3. Wire it into `dashboard.html` (New Report menu, section, grouping,
   download/preview template maps) and `admin.html` (section, grouping,
   template map, script include).
