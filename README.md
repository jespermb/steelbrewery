# Steel Brewery

A GM Binder–style homebrew editor for **Draw Steel**. Write Markdown on the left and see print-ready, two-column book pages on the right, with Draw Steel ability cards, power roll tiers, monster stat blocks, Malice features, tests and treasure.

## Running it

There's no build step and no server needed. Open `index.html` in a browser.

If you'd rather serve it:

```sh
python3 -m http.server 8000   # then open http://localhost:8000
```

Fonts load from Google Fonts. `marked`, `DOMPurify` and `supabase-js` (2.45.4) are vendored in `vendor/`.

## Features

- Live two-column page preview (Letter or A4) with Steel, Quest (classic adventure), Parchment, Ink and Night themes
- Draw Steel blocks: `:::ability`, `:::trait`, `:::test`, `:::item`, `:::malice`, `:::statblock`, `:::terrain` (hazards / dynamic terrain), `:::negotiation`
- Stat blocks with role-coloured headers, ability icons, inline `2d10` rolls, potency badges (`M<2`) and villain actions
- Inline tests anywhere: tier lines (`≤11:`, `12-16:`, `17+:`, `Natural 19-20:`) in ordinary text
- Adventure layout: `:::cover` (with `art=URL` for a full-page background, `dark` / `light` for readable text over it, `noframe` to drop the border), chapter titles spanning both columns, side thumb-tabs (`\tab`), framed boxes, captioned ornament tables (`:::table`), maps and figures, full-bleed art (`:::art page|top|bottom`), hanging-indent `**Label:**` paragraphs, and cross-reference links to any heading
- Layout commands: `\page`, `\column`, `\toc`, `\footer`, `\tab`, `\nopagenum`, `\vspace`
- Callouts: `:::note`, `:::sidebar`, `:::read`, `:::quote`, `:::box`, `:::wide`, `:::title`
- Overflow warnings when a page holds more than fits
- Multiple documents, saved automatically in the browser's localStorage
- Optional accounts (one-time email code or Discord) that sync documents between browsers and devices
- Export to the Draw Steel Codex: a journal-ready Markdown file (drag onto the Codex journal), and monster/Malice text for the Codex importer *MCDM Monsters (text)* (Import Assets)
- Import and export `.md`, and print to PDF (use the browser's "Save as PDF" with margins set to *None* and background graphics on)
- Syntax highlighting, toolbar snippets, and the preview follows the editor cursor. Double-click a page to jump to its source.

Click **Syntax** in the app for the full reference.

## Rules reference

**Rules** in the top bar opens `reference.html`, the *Draw Steel: Heroes* rules text, as one page per chapter:

- A chapter sidebar with an outline that follows your scroll position
- Search across section names and the full text. Press `/` to jump to the search box.
- A link to every heading (`reference.html#/combat/flanking`)
- **Copy block** on every ability card, which copies it as a Steel Brewery `:::ability` block to paste into your document

### Referencing rules in a document

- `[[Flanking]]` links to a rule. Hovering the link in the preview shows the rule text, and clicking opens it in the reference. `[[Grabbed|grabbed]]` changes the link text. `[[Censor > Judgment]]` narrows the search by chapter or parent heading. `[[combat/flanking]]` uses the exact id from a reference URL.
- `:::rule Flanking` … `:::` prints the rule's full text in the document, with its source. Abilities come out as Steel Brewery ability cards.
- Type `[[` or use **Draw Steel → Link to a rule… / Embed a rule…** to search the rules and insert either one.
- Unknown names are underlined in red. In the Codex journal export, links become plain text and embedded rules are written out in full.

The Markdown chapters are in `srd/heroes/*.md` and come from the [Steel Compendium](https://steelcompendium.io) (`SteelCompendium/data-rules-md`). To update them:

```sh
git clone --depth 1 https://github.com/SteelCompendium/data-rules-md.git /tmp/data-rules-md
python3 tools/build-srd.py /tmp/data-rules-md
```

While building, the script:

- applies the corrections listed in `FIXES` in `tools/build-srd.py`: typos, two tables that the PDF conversion put under the wrong heading, a wrong resource name in the talent's psi boost rules, and similar. Each one must match the source exactly once, so the build stops with a message if a source update makes one obsolete. `data-rules-md` is frozen (its successor is `data-unified`), so these corrections won't arrive upstream.
- puts every ability in a `> ` quote, as the Classes chapter already does, so all abilities show as cards and embed as `:::ability` blocks.
- turns the PDF's page links into links to the right chapter and heading, using the page numbers to choose when a name appears in several chapters.

The script also writes `srd/heroes/js/*.js`, which wrap each chapter so the reference works when opened straight from disk. It never loads the whole book at once: chapters load as you open them, and search loads the rest the first time you search.

## Accounts and cloud sync (optional)

Steel Brewery works with no account. To let people sign in and sync their documents, connect it to a free [Supabase](https://supabase.com) project:

1. **Create a project** at supabase.com.
2. **Create the table.** The Cloudflare deploy does this for you (see *Deploying* below). To do it by hand, open *SQL Editor → New query*, paste in `supabase/migrations/20261209000000_documents.sql`, and click *Run*. This creates a `documents` table with row-level security, so each user can only read and write their own documents.
3. **Add your keys.** In *Project Settings → API*, copy the *Project URL* and the *anon public* key into `js/config.js`. The anon key is meant to be public.
4. **Turn on email codes.** Go to *Authentication → Emails → Templates → Magic Link*. Replace the link with the code, for example:
   ```html
   <h2>Your Steel Brewery sign-in code</h2>
   <p>Enter this code in Steel Brewery: <strong>{{ .Token }}</strong></p>
   ```
   Do the same in the *Confirm signup* template, which goes to first-time users. Supabase's built-in mailer only sends a few emails per hour. For real use, set up your own SMTP server under *Project Settings → Authentication → SMTP*.
5. **Turn on Discord.**
   - In the [Discord Developer Portal](https://discord.com/developers/applications), create an application. Under *OAuth2*, add the redirect `https://<your-project>.supabase.co/auth/v1/callback`, then copy the *Client ID* and *Client Secret*.
   - In Supabase, open *Authentication → Sign In / Providers → Discord*, turn it on, and paste the ID and secret.
6. **Allow your site's address.** In *Authentication → URL Configuration*, set the *Site URL* to where Steel Brewery is hosted. Add it under *Redirect URLs* too, along with `http://localhost:8000` for local testing.

Discord sign-in needs Steel Brewery served over http(s), so use `python3 -m http.server` or real hosting. Email codes also work when `index.html` is opened as a file.

How sync behaves:

- Documents are still saved in the browser first, so editing works offline.
- When you're signed in, changes upload a couple of seconds after you stop typing. Steel Brewery also syncs when the tab regains focus and once a minute.
- If the same document changed on two devices between syncs, both versions are kept. Your local one is renamed *"(conflict copy)"*.
- Deleting a document deletes it everywhere.
- *Sign out* keeps your documents in that browser. *Sign out and remove documents from this browser* syncs first, then clears them, which is useful on a shared computer.
- The untouched example document is never uploaded.

## Deploying

Deploy with Cloudflare Workers connected to the GitHub repository (*Workers & Pages → Create → Import a repository*). `wrangler.jsonc` holds the settings, so the defaults are fine: no build command, deploy command `npx wrangler deploy`.

On every deploy, `wrangler deploy` first runs `tools/cloudflare-build.sh`. On `main` it applies any new files in `supabase/migrations/` (`supabase db push`), then it copies only the site files to `_site`, which is what gets published. If a migration fails, the deploy fails and the live site stays as it was. Other branches never touch the database.

1. **Database (optional).** In the Worker's *Settings → Build → Build variables and secrets*, add a secret `SUPABASE_DB_URL`. Use the **Session pooler** connection string from *Supabase → Connect*, and URL-encode special characters in the password. Put it under *Build* variables: the Worker's runtime *Variables and Secrets* aren't available while building. Without it, the migration step is skipped.
2. If you use sign-in, add the site address (for example `https://steelbrewery.<you>.workers.dev`) in Supabase under *Authentication → URL Configuration*, as the *Site URL* and a *Redirect URL*.

The same script also works on Cloudflare Pages: use `bash tools/cloudflare-build.sh` as the build command and `_site` as the output directory.

To change the database, add a new file such as `supabase/migrations/20270115120000_add_tags.sql` (the timestamp sets the order). Never edit a migration that has already been applied: it won't run again.

Every table must have row-level security so users only reach their own rows: `enable row level security`, grant access to `authenticated` only (never `anon`), and add a policy for each of select, insert, update and delete on `(select auth.uid()) = user_id`. See `supabase/migrations/20261217000000_documents_access.sql`.

## Files

| Path | Purpose |
|------|---------|
| `index.html` | App shell and syntax reference |
| `js/render.js` | Markdown + Draw Steel block parser |
| `js/export.js` | Draw Steel Codex exports (journal Markdown, monster importer text) |
| `js/config.js` | Supabase URL and anon key (empty = offline only) |
| `js/cloud.js` | Sign-in (email code, Discord) and document sync |
| `supabase/migrations/` | Database migrations for sync (table and security rules) |
| `wrangler.jsonc` | Cloudflare Workers deploy settings (runs the build, publishes `_site`) |
| `tools/cloudflare-build.sh` | Build step: runs migrations, then collects the site files |
| `js/app.js` | Editor, preview, storage, dialogs |
| `js/snippets.js` | Toolbar snippet menus |
| `js/sample.js` | Example document shown on first launch |
| `css/page.css` | Page/book styles and themes |
| `css/app.css` | Editor UI styles |
| `assets/` | Placeholder art and map used by the example and snippets |
| `reference.html`, `js/reference.js`, `css/reference.css` | Rules reference page |
| `srd/heroes/` | Draw Steel rules chapters (Markdown + generated loader scripts) |
| `tools/build-srd.py` | Rebuilds `srd/heroes/` from Steel Compendium Markdown |
| `js/rules.js` | Resolves `[[rule]]` links and `:::rule` embeds against the rules |

---

Steel Brewery is an independent product published under the DRAW STEEL Creator License and is not affiliated with MCDM Productions, LLC. DRAW STEEL © 2026 MCDM Productions, LLC.

The rules text in `srd/` is from *Draw Steel: Heroes*, used under the [DRAW STEEL Creator License](https://www.mcdmproductions.com/draw-steel-creator-license). The Markdown conversion is by the Steel Compendium.
