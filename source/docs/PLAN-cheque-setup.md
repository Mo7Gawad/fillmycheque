# fillmycheque - Plan: cheque setup for any printer and any bank

Version 1.0 - 11 December 2026

One feature, built in four sequential stages in the same working tree:

* **Placement on A4**: the cheque sits at the Middle (default), Right side or
  Left side of a portrait A4 page, top edge at the top of the page. Stored
  per template.
* **Measure my cheque**: a template is for "Emirates NBD" (known layout) or
  "Other bank" (a 7-step ruler wizard). Cheque size and field widths become
  stored per template.
* **Get your printer ready** card, **test print on plain A4** with a 10 cm
  scale line, "Does the text line up?" with a one-screen whole-text adjust,
  a first-print browser-settings card, Ctrl+Enter, and a **Printing guide**
  page under Help.
* **Existing users: zero change** to where anything prints (lazy legacy
  normalization, no extra writes).

All user-facing measures are in **cm**; storage and the API stay in **mm**.

Ground rules from [PLAN.md](PLAN.md) section 1 apply to every file (header,
JSDoc, no new dependencies, no secrets, `npm test` and `npm run check` pass).
Extra rules for this work:

* Work only inside `source/`. Never touch `../cheque-printer.html` (V1),
  the reply notes folder outside `source/`, scans/PDFs, `.env*`, `config.*`, `secrets.*`,
  `credentials.*`. `../README.md` is outside `source/` and is not edited.
* No git commit or push.
* DOM only through `h()` (and the new `svg()` helper for SVG) and
  `textContent`; never `innerHTML`/`outerHTML`/`insertAdjacentHTML`; no
  `style` attributes (CSSOM `el.style.x = ...` / `setProperty` is fine).
* Every user-visible string in `public/js/i18n/en.js` and `ar.js` with the
  same keys and placeholders (formal Arabic, `سم` for cm). Inputs keep
  Western digits (`numberField` / `withSpinButtons`).
* English print output of a legacy template keeps exactly the same position
  on paper (section 4.6), and `test/i18n-print.test.js` `BEFORE` stays
  unchanged.
* Blob write budget (about 2,000 a month): no write on any read path;
  migration is lazy (normalize on read, persist on the user's next save).
* Every stage updates the `docs/SPEC.md` sections of what it changed
  (section 10 lists them); stage 4 does the final pass.

---

## 1. Product rules

1. **Units.** Everything the user sees or types is in cm. Wizard: one
   decimal (0.1 cm = 1 mm), -/+ buttons step 0.1. Text positions, widths
   and the shift: two decimals (0.01 cm = 0.1 mm), typed step 0.01; the
   phone steppers keep their physical step of 0.5 mm, shown as 0.05 cm
   (decision: 0.1 mm per tap is too slow on a phone). Text size stays in pt.
2. **Placement** (A4 portrait, `@page` margin 0 unchanged). Cheque left
   edge on the page, `w` = cheque width in mm:
   `middle = (210 - w) / 2`, `right = 210 - w`, `left = 0`. Cheque top
   edge at `y = 0` for all three (printers feed by the leading edge).
3. **Banks.** `enbd` = Emirates NBD, 195 x 95 mm, today's field positions
   and the V1 widths. `other` = measured with the wizard. The bank is a
   label plus a preset: size and positions can still be fine-tuned.
4. **Legacy templates** (stored without `cheque`) are read as Emirates NBD,
   195 x 95, Middle, with `nudge.x += 3.05` and `nudge.y += 0.35`, field
   widths = V1 widths, `ready = true`. They print on exactly the same spot
   as today. Nothing is written until the user's next save. Users are never
   forced to re-measure.
5. **Ready.** A template is "ready" once the user answers "Yes, it's ready"
   after a test print (one write). The Get your printer ready card shows
   until the active template is ready, then collapses to one line. A change
   of cheque (bank, size or placement) clears ready; position, width, size
   and shift edits do not. Legacy templates count as ready (decision: they
   already print correctly; the line offers Re-check).
6. **Test print** is on plain A4: dashed cheque outline at the placement,
   sample text, calibration crosses, a 10 cm scale line, short printed
   instructions. No scissors.
7. **Printing**: fill and Print; the date field starts at today on every
   page load (decision: the remembered date is no longer restored;
   beneficiary and amount still are). Ctrl+Enter (Cmd+Enter on Mac)
   prints. The first print on a device and account shows the
   browser-settings card first; later prints show a one-line expandable
   reminder. The browser print dialog always opens (a web page cannot skip
   it) and the texts say so.
8. **Pictures are never mirrored** in Arabic (cheque, A4 page, arrows, rulers
   are physical); only their labels are translated. Animations stop under
   `prefers-reduced-motion: reduce` (a static highlight stays).

---

## 2. Shared module: `public/js/shared/cheque-geometry.js` (new, browser and server)

Pure functions and frozen constants, no DOM. Imported by the server
(`validate.js`, `repo/templates.js`) and the browser.

```js
export const A4 = Object.freeze({ w: 210, h: 297 });
export const BANKS = Object.freeze(['enbd', 'other']);
export const PLACES = Object.freeze(['middle', 'right', 'left']);
export const ENBD = Object.freeze({ bank: 'enbd', w: 195, h: 95 });
export const STANDARD_CHEQUE = Object.freeze({ bank: 'enbd', w: 195, h: 95, place: 'middle' });
// Where the cheque sat on the page before placements existed (V1).
export const LEGACY_PAGE = Object.freeze({ x: 10.55, y: 0.35 });
// LEGACY_PAGE minus the Middle position of a 195 mm cheque at the page top.
export const LEGACY_SHIFT = Object.freeze({ x: 3.05, y: 0.35 });
// V1 field widths in mm (today's DEFAULT_FIELDS[k].w).
export const DEFAULT_WIDTHS = Object.freeze({ date: 52, payee: 144, words1: 96, words2: 113, figures: 37 });
// Wizard mapping: text inset inside a box (date, figures); lift above a line.
export const BOX_PAD_X = 1.5;
export const BOX_PAD_Y = 1.5;
export const LINE_LIFT = 0;
export const EDGE_WARN_MM = 5;
```

* `round2(v)`: round to 0.01 (no `-0`).
* `chequeOnPage(cheque) -> { x, y }` (rule 1.2; unknown place = middle).
  `LEGACY_SHIFT` is asserted in tests to equal
  `LEGACY_PAGE - chequeOnPage(STANDARD_CHEQUE)` rounded to 0.01.
* `mmToCm(mm) -> number` (`mm / 10`), `cmToMm(cm) -> number`
  (`round2(cm * 10)`).
* `formatCm(mm, decimals) -> string`: `(mm / 10).toFixed(decimals)`, `-0`
  shown as `0.00`, Western digits always.
* `parseCm(text) -> number|null` (mm): `toWesternDigits` (from
  `shared/langs.js`), trim, Arabic decimal separator `٫` and `,` become `.`,
  must match `^-?\d{0,3}(\.\d{0,3})?$` with at least one digit, then
  `cmToMm`. Anything else: `null`.
* `validCheque(input) -> cheque|null`: exactly the keys
  `bank, w, h, place`; `bank` in `BANKS`; `w` in
  [`chequeWMin`, `chequeWMax`], `h` in [`chequeHMin`, `chequeHMax`] (finite
  numbers, rounded to 0.01); `place` in `PLACES`.
* `normaliseLayout(t) -> { cheque, fields, nudge, ready, legacy }` where
  `t` has `fields`, `nudge` and maybe `cheque`, `ready`:
  * `validCheque(t.cheque)` gives a cheque: not legacy; `ready = t.ready === true`;
    nudge unchanged.
  * otherwise (no `cheque`, or not valid on a stored v1 file): legacy;
    `cheque = { ...STANDARD_CHEQUE }`,
    `nudge = { x: round2(n.x + LEGACY_SHIFT.x), y: round2(n.y + LEGACY_SHIFT.y) }`,
    `ready = true`.
  * both: each field gets `w` = its stored valid `w`, else
    `DEFAULT_WIDTHS[k]`.
  * Idempotent: a normalized result has a valid `cheque`, so normalizing it
    again changes nothing (tested).
* `fieldsFromMeasures(m) -> fields` and `measuresFromFields(fields) -> m`
  (inverse) for the wizard. `m` in mm, cheque coordinates (from the
  cheque's edges); stored fields keep the existing convention (minus
  `SCAN_DX = 3.45`, `SCAN_DY = 0.15`, so the editor's "stored + offset"
  display stays the same for every bank):
  * boxes (`date`, `figures`), from `{ left, bottom, width }`:
    `x = left + BOX_PAD_X - SCAN_DX`, `y = bottom - BOX_PAD_Y - SCAN_DY`,
    `w = width - 2 * BOX_PAD_X`;
  * lines (`payee`, `words1`, `words2`), from `{ left, line, length }`:
    `x = left - SCAN_DX`, `y = line - LINE_LIFT - SCAN_DY`, `w = length`;
  * `pt` is `null` for every field; all values `round2`.
  `SCAN_DX`/`SCAN_DY` come from `LIMITS.scanDx`/`scanDy` (already shared).
* `checkMeasures(cheque, m) -> { errors: [{ key, code, min?, max? }], warnings: [{ key }] }`:
  errors: `left` < 0 or > `w`, `bottom`/`line` <= 0 or > `h`,
  `width`/`length` < 1 cm or `left + width > w`, cheque size outside the
  limits; warnings: any of `left`, `left + width`, `bottom`/`line` within
  `EDGE_WARN_MM` of a cheque edge.
* `enbdFields() -> fields`: `DEFAULT_FIELDS` x/y, `pt: null`, `DEFAULT_WIDTHS`.

`public/js/app/cheque.js` re-exports `CHEQUE_ON_PAGE_X/Y` as
`LEGACY_PAGE.x/y` (existing tests import them) and takes `DEFAULT_FIELDS[k].w`
from `DEFAULT_WIDTHS` (same numbers).

### 2.1 Limits (`public/js/shared/limits.js`, stage 1 adds)

```
// Cheque size (mm) and placement on A4.
chequeWMin: 100, chequeWMax: 210,
chequeHMin: 50, chequeHMax: 120,
fieldWMin: 5, fieldWMax: 210,
edgeWarnMm: 5,
```

Changed: `fieldYMax: 115 -> 125` (a 120 mm cheque has lines near 119 mm
stored), `nudgeMax: 20 -> 25` (a legacy nudge of 20 becomes 23.05 after
normalization; any legacy value must still validate). `fieldXMin/XMax`,
`fieldYMin`, `ptMin/ptMax` unchanged. Comment the reason next to each.

---

## 3. Data model and API

### 3.1 Template file (`templates/<userId>/<tplId>.enc`, SPEC 6.3.5)

Version 2 (`v: 2`). New keys `cheque`, `ready`; each field gains `w`.

```json
{ "v": 2, "id": "...", "name": "Home - Epson",
  "cheque": { "bank": "enbd", "w": 195, "h": 95, "place": "middle" },
  "fields": {
    "date":    { "x": 120.0, "y": 26.1, "w": 52,  "pt": null },
    "payee":   { "x": 18.5,  "y": 35.6, "w": 144, "pt": null },
    "words1":  { "x": 14.5,  "y": 45.6, "w": 96,  "pt": null },
    "words2":  { "x": 3.5,   "y": 55.6, "w": 113, "pt": null },
    "figures": { "x": 136.5, "y": 54.4, "w": 37,  "pt": null } },
  "nudge": { "x": 0, "y": 0 },
  "ready": false,
  "rev": 3, "createdAt": "...", "updatedAt": "...", "updatedBy": "user | admin",
  "origin": null, "photoOnline": false }
```

Validation (`server/validate.js`):

* `validCheque` = the shared one (re-exported).
* `validFields`: field keys `x`, `y`, `pt`, and optional `w`; `w` absent
  gives `DEFAULT_WIDTHS[k]`; present: finite, in [`fieldWMin`,
  `fieldWMax`], rounded to 0.01. Other rules unchanged (y now up to 125).
* `validNudge`: [-25, 25], rounded to 0.01.
* `ready`: boolean only.

The index file (6.3.4) is unchanged: no `cheque`/`ready` there (the card
reads the opened template, which is fetched anyway). The directory is
unchanged.

### 3.2 Legacy normalization (lazy)

* **Server, every read**: `cleanTemplate(t)` in `server/repo/templates.js`
  runs `normaliseLayout` and returns a `v: 2` record. Every reader goes
  through it: `getTemplate`, `getPrevious` (kept `.prev.enc` copies),
  `ack`, `setPhotoFlag` (both already write through `cleanTemplate`, so an
  ack or a photo flag change on a legacy file persists the normalized v2
  record in the write it was making anyway), `revert`, admin support
  `loadTemplate`, `keepPrevious`. No read path writes.
* **First save persists it**: `saveTemplate` writes the normalized record.
  A user save that changes nothing still writes nothing (the comparison is
  between the normalized stored template and the body), so the file stays
  v1 on disk and is normalized again on the next read: same result.
* `changedKeys(from, to)` compares normalized values: a field differs when
  `x`, `y`, `w` or `pt` differ; `nudge` as today; new key `cheque` when
  `bank`, `w`, `h` or `place` differ. `CHANGE_KEYS` gains `cheque`
  (`cleanOrigin` keeps it); `LABELS.cheque = 'Cheque'`.
* **Browser drafts** (`fmc.<tag>.draft.<tplId>`): new drafts are
  `{ lv: 2, fields (with w), nudge, baseRev, at }`. A draft without `lv` was
  made against the legacy frame (only legacy templates existed): on restore
  `templates.js` adds `LEGACY_SHIFT` to its nudge and fills missing widths
  from the template, then compares with the template as today. `validDraft`
  accepts an optional finite `w`. Helper `upgradeDraft(draft, template)` is
  exported and tested.
* **Standard layout** (no template yet, or templates could not be loaded):
  `STANDARD_CHEQUE`, `enbdFields()`, nudge `{0, 0}`, so it prints at true
  Middle (7.5 mm). Decision and risk: an account with **no template at
  all** that prints from the fallback moves 3.05 mm left and 0.35 mm up
  compared with today; it has no calibration to keep, and the card leads it
  through setup and a test print. Every saved template keeps its position.
* **Admin support**: the support GET answers the normalized template; the
  save body carries `cheque` (section 7). Workspace templates use the same
  routes and repository, so they are covered.

### 3.3 Stale pages: layout version header

A page loaded before the deploy would read normalized nudges and print them
at the old 10.55 mm offset (3.05 mm too far right), and would save without
`cheque`. To make this impossible:

* `public/js/lib/api.js` sends `X-Layout: 2` on every request (the admin
  `call()` in `public/js/admin/state.js` goes through it; verify, else add
  the header there too).
* Server helper `requireLayout(ctx)` in `server/http/guards.js`: when the
  request header `x-layout` is not exactly `2`, throw
  `HttpError(409, 'reload_required')`. Called first in: template GET one,
  POST create, PUT save, POST revert, POST ready (user and workspace
  prefixes), admin support GET template and POST save. The list route
  (index only, no positions) and photo routes do not need it.
* New pages map `reload_required` to `err.reload_required` ("This page is
  out of date. Reload the page to continue."). Old pages show their generic
  error, so they cannot print with a wrong offset; a reload fixes it.
* `test/helpers/auth.js` `api()` sends the header by default (option to
  omit it for the 409 test). Not a security control (section 9).

### 3.4 Routes (SPEC 9.4, 9.6, 9.8)

| Method | Path | Body | Change |
| --- | --- | --- | --- |
| POST | `/api/templates` | `{ name, fields, nudge, cheque?, ready? }` | `cheque` absent = `STANDARD_CHEQUE`; `ready` default `false` |
| PUT | `/api/templates/:id` | `{ baseRev, name?, fields, nudge, cheque?, ready? }` | `cheque` absent = keep stored; `ready: true` marks ready in the same write; a changed `cheque` without `ready: true` clears ready |
| POST | `/api/templates/:id/ready` | `{}` | new: sets `ready: true` in the template file only (no `rev` change, index untouched, like `ack`); already ready = no write. `{ ok: true }`; unknown id 404 |
| POST | `/api/templates/:id/revert` | as today | restores `fields`, `nudge`, `cheque` and `ready` of the kept copy |
| same | `/api/admin/workspace/templates...` | same | `ready` route registered for the workspace too (it has no origin rule) |
| POST | `/api/admin/support/:uid/templates/:tid/save` | adds `cheque?` | absent = source's; see section 7 |

* Router `fields` allow-lists: POST `['name','fields','nudge','cheque','ready']`,
  PUT `['baseRev','name','fields','nudge','cheque','ready']`, ready `[]`,
  support save adds `'cheque'`. Unknown fields are still refused.
* Write options: the ready route uses `WRITE` (per-account limiter and
  content budget).
* `saveTemplate(ctx, userId, id, input)`: `input.cheque` (validated or
  undefined), `input.ready` (true or undefined). "Moved" = `changedKeys`
  non-empty (now including `cheque` and widths). The no-write shortcut also
  requires `ready` unchanged. New `ready` = `input.ready === true ? true :
  (cheque changed ? false : t.ready)`. A cheque change counts as a position
  change for the admin badge rule (clears `origin` on a user save).
* `repo.markReady(ctx, userId, id)`: `updateJson` on the template file,
  returns `undefined` (no write) when already ready; `false` when missing.
* `publicTemplate` returns `cheque`, `ready` and widths (no `v`).

### 3.5 Write budget

| Action | Writes |
| --- | --- |
| Reading a legacy template (any page, admin included) | 0 |
| First save of a legacy template (any edit) | as today (template + index) |
| Choose Emirates NBD / finish the wizard / change placement | 1 save = 2 (template + index) |
| "Yes, it's ready" without changes | 1 (`/ready`, template only) |
| "Yes, it's ready" after arrows | 1 save with `ready: true` = 2 |
| Re-check, test prints, print-settings card, Ctrl+Enter | 0 (device only) |

A new user's full setup costs about 4 to 6 writes once; existing users 0
until they choose to change something. All are content writes under the
existing per-account allowance.

---

## 4. Print engine (stage 2)

### 4.1 Geometry in the page

`createCheque({ sheetEl, chequeEl, root })` gains `setGeometry(cheque)`:

* sets on `root` (CSSOM): `--cx` = `chequeOnPage(cheque).x + 'mm'`,
  `--cy` = `chequeOnPage(cheque).y + 'mm'`, `--cw` = `w + 'mm'`,
  `--ch` = `h + 'mm'`;
* toggles `#cheque.is-plain` when `cheque.bank === 'other'` (no Emirates NBD
  scan background; plain light card with a thin border; the user's photo,
  when there is one, still covers it at `var(--cw) var(--ch)`);
* remembers the cheque for crosses and the test page.

Stage 1 adds the minimal part (only `--cx`/`--cy` from `chequeOnPage`, and
`main.js` calls it whenever a template is applied) so the tree never prints
normalized nudges at the old offset between stages. Stage 2 adds the rest.

### 4.2 `computeLayout` changes

* `F[k].w` = the field's valid stored `w` (`fieldWMin..fieldWMax`), else
  `DEFAULT_WIDTHS[k]`. Nothing else in the item math changes, so the
  `BEFORE` JSON in `i18n-print.test.js` (fields without `w`) is identical.
* `splitTwoLines(text, pt, measure = widthMM, width = DEFAULT_WIDTHS.words1)`:
  the 4th parameter replaces the hard-coded `DEFAULT_FIELDS.words1.w`;
  `computeLayout` passes `F.words1.w`.
* Optional `opts.cheque` (`{ w, h }`, default 195 x 95): crosses become
  `A` at `[20, 20]` and `B` at `[w - 20, h - 20]` (same as today for 195 x 95).
* New exported pure `testPageLayout(cheque)` (in `cheque.js`) returns page
  coordinates in mm for the test page (4.4). Tested without a DOM.

### 4.3 CSS

* `app.css` (screen): `#sheet`, `#cheque` width/height
  `var(--cw, 195mm)` / `var(--ch, 95mm)`; `.sheet-fit` phone scaling uses
  the same variables; `#cheque.has-photo` background size
  `var(--cw, 195mm) var(--ch, 95mm)`; `#cheque.is-plain` (no image, white,
  1px border); `.testpage { display: none; }`.
* `print.css`: `#cheque` keeps `left: var(--cx)`, `top: var(--cy)` and gets
  `width: var(--cw)`, `height: var(--ch)`; `body.guide .testpage
  { display: block; }` and the test page rules (scale line, ticks, labels:
  Arial 9 pt, black). Still **no language or direction rules**
  (`i18n-print.test.js` checks it).

### 4.4 Test print page (body.guide, plain A4)

Built by `render({ sample: true })` into one `.testpage` container appended
to `#sheet` (removed on a normal render), positioned in page mm:

1. **Cheque outline**: the existing dashed `#cheque` outline
   (`body.guide #cheque`), now at the placement and size.
2. **Sample text** in the fields (existing sample rules) and the crosses A
   and B.
3. **Top edge label** under the outline, centred on it:
   `app.testPage.feed` "↑ Top edge of the cheque: goes into the printer
   first".
4. **Scale line**: from `x = 55` to `x = 155` (exactly 100 mm, centred on
   the page), at `y = cy + h + 25` (clamped to at most 270), 0.3 mm black;
   ticks every 10 mm (3 mm high, 5 mm at both ends), "0" and "10 cm" under
   the ends; label above it: `app.testPage.measure` "Measure me: must be
   exactly 10 cm".
5. **Printed steps** under the line (current language, `dir` set on the
   block): `app.testPage.step1..3` and `app.testPage.scaled`.

Arabic: the block gets `dir="rtl"` and `lang="ar"` (attributes, not CSS);
positions stay physical. `testPageLayout` returns `{ outline: {x, y, w, h},
feed: {x, y}, scale: {x1, x2, y, ticks: [x...]}, label: {x, y}, steps: {x, y, w} }`.

### 4.5 Units in Text positions and the shift (`positions.js`, `app.html`)

* The table shows X, Y, **Width** (new column) in cm with two decimals,
  size in pt. Displayed value = `formatCm(stored + OFF[axis], 2)` (width
  has no offset). Typing parses with `parseCm`, then subtracts the offset.
  The model is written only on `input` events with a valid value, so an
  untouched stored value (for example 123.95 mm, shown 12.40) is never
  re-rounded on save. `snapshot()` keeps 0.01 mm rounding as today.
* Inputs: `step="0.01"`, range messages in cm (`app.pos.rangeX/Y/W`,
  `app.pos.rangeNudge` with `{min}`/`{max}` in cm).
* Phone cards: X, Y, Width steppers (0.05 cm), values `app.unit.cmValue`.
* `words2` has its own width (line 2 can differ on other banks).
* Shift (`#nx`, `#ny`): cm, two decimals, `step="0.01"`, range +-2.5 cm
  (`LIMITS.nudgeMax / 10`), labels `app.pos.nudgeX/Y` in cm.
* `describeEdits` (conflict dialog) shows cm values with the unit.
* `app.pos.help` rewritten for cm.
* Stage 2 must keep `public/js/admin/support.js` working (it imports `OFF`,
  `r2`, `rangeText`, `snapshot`, `describeEdits`): keep those exports with
  the same signatures; support switches to cm in stage 4.

### 4.6 Legacy print position: the invariant

For a legacy template with stored nudge `n`, every printed item's page
position is unchanged:

```
old: LEGACY_PAGE.x + f.x + SCAN_DX + n.x
new: chequeOnPage(STANDARD_CHEQUE).x + f.x + SCAN_DX + round2(n.x + 3.05)
     = 7.5 + f.x + 3.45 + n.x + 3.05
```

and the same for y with `0.35` and `0`. Equal to within 1e-9 mm (floating
point only; physically identical). Tested for x and y, English and Arabic
(`rightMm` too), nudges -20, -0.37, 0, 0.5, 19.99, 20, and every field.
The cheque width and height are 195 x 95 as before; `print.css` page
rules (`@page A4 portrait; margin 0`) unchanged.

---

## 5. Screens and behaviour (stage 3)

New modules (lazy-loaded where possible, like `cheques.js`):

* `public/js/lib/svg.js`: `svg(tag, attrs, ...children)` (same rules as
  `admin/charts.js` `svg`: refuses `style` and `on*`), `svgText(attrs, text)`
  (sets `textContent`). `charts.js` may import it in stage 4 (optional).
* `public/js/app/setup-art.js`: pictures (5.7).
* `public/js/app/setup.js`: the card, bank choice, wizard, placement picker,
  test print question and adjust screen. Exports pure helpers for tests.
* `public/js/app/print-help.js`: first-print card and the reminder line.
* `public/js/app/guide.js`: the Printing guide view.

Views (hash router): `#setup/measure`, `#setup/adjust` (section
`view-setup`, rendered by `setup.js`) and `#guide` (section `view-guide`).
Both exist on the user app and the admin workspace page.

### 5.1 Get your printer ready card

Placed in `#view-main` between the template bar and the form
(`<section id="setup-card" class="card setup-card" aria-labelledby="setup-title">`).
State from the pure `setupState({ loaded, failed, template, items })`:

| Situation | Card |
| --- | --- |
| templates loading, or failed / offline at start | hidden |
| no template | full, step 1 to do, steps 2 and 3 waiting |
| active template, `ready === false` | full: step 1 done (bank), step 2 done (current place), step 3 "Not done yet" |
| active template, `ready === true` | one line: "✓ Printer ready · Re-check" |
| after Re-check (local only, no write) | full again until "Yes" or the page reloads |

Rows (each is one click):

1. **Cheque**: `[Emirates NBD]` `[Measure my cheque]`, the current choice
   marked ✓ (`app.setup.chequeDone` "{bank}, {w} × {h} cm"). With no
   template, either button creates one named `freeName(t('app.tpl.defaultName'))`
   (no name prompt; rename later in My templates). Emirates NBD on an
   `other` template asks first (`app.setup.toEnbdConfirm`) because it
   replaces the positions; then one save with `enbdFields()`,
   `{ ...ENBD, place: current }`, nudge kept. Measure opens `#setup/measure`.
2. **Position on the page**: three small A4 pictures as a radio group
   (`role="radiogroup"`, arrow keys move), Middle ✓ by default. A click
   saves `cheque.place` (one save). Placement changes clear ready.
3. **Test print**: "Not done yet" + `[Print a test]` -> runs `testPrint()`;
   after `afterprint` the row shows the check list and the question (5.4).

All write buttons are `aria-disabled` with the existing reasons when
`canWrite()` is false (offline, paused, allowance used). Status messages go
to the card's own `status-region`.

### 5.2 Measure my cheque wizard (`#setup/measure`)

One step per screen: header "Step {n} of 7", title, one-line text, the
picture (animated ruler on the cheque highlighting the distance asked, 5.7)
with the live preview, the inputs, Back / Next (Finish on step 7), Cancel.

* Inputs: `numberField` + `withSpinButtons` (step 0.1, `dir="ltr"`,
  `inputmode="decimal"`), unit `سم`/`cm` after the box; value shown with
  one decimal; `parseCm` on input; rounded to 0.1 cm on change.
* Initial values: from the active template through `measuresFromFields`
  and its `cheque`; with no template or an `enbd` template, the Emirates
  NBD measures (so most users only adjust).
* Steps and inputs (keys of `m`):
  1. width `w`, height `h` (10-21 cm, 5-12 cm);
  2. date box: `date.left`, `date.bottom`, `date.width`;
  3. Pay line: `payee.left`, `payee.line`, `payee.length`;
  4. amount in words line 1: `words1.left/line/length`;
  5. amount in words line 2: `words2.left/line/length`;
  6. amount box (AED): `figures.left/bottom/width`;
  7. placement (same picker as the card, larger).
* Next is refused (message under the inputs, focus to the first bad input,
  `aria-invalid`) on `checkMeasures` errors for the step; warnings show
  under the inputs (`app.wiz.warn.edge`) and do not block.
* Live preview: an SVG of the cheque outline at `w x h`, the five measured
  areas (the current one highlighted), and sample text from
  `computeLayout({ sample: true, fields: fieldsFromMeasures(m), nudge: {0,0},
  cheque, measure: widthMM })` drawn as SVG `<text>` (Arial bold, font size
  `pt * PT_MM`, baseline at `topMm + pt * PT_MM * 0.78`; Arabic words with
  `text-anchor="end"` at `rightMm`, `direction="rtl"`). Redrawn on every
  input event.
* Finish: one save (PUT on the active template with `cheque`
  `{ bank: 'other', w, h, place }`, `fieldsFromMeasures(m)` (every `pt`
  back to auto, `null`) and the current nudge; POST when there is no
  template). Ready clears.
  Then back to `#main` with `app.wiz.saved` and the card on step 3.
* Leaving with changes (Cancel, menu, back button) asks
  `app.wiz.leave` (`confirmDialog`). Wizard values live in memory only.
* Keyboard: Enter in an input = Next; focus moves to the step title
  (`tabindex="-1"`) on every step change; `aria-live` on the step counter.

### 5.3 Placement picker (card row 2, wizard step 7, guide)

`a4Art({ cheque, place, size })` for each of Middle / Right side / Left
side: the A4 page, the cheque rectangle at `chequeOnPage`, a feed arrow
above the page pointing up with the label `app.art.feed`, the place label
under the picture. The pictures are identical in both languages (left is
always physical left). Text: `app.place.text`. Middle carries the
"Default" tag.

### 5.4 Does the text line up?

After a test print (`afterprint` while the card or adjust screen asked for
it; Cancel in the dialog also fires `afterprint`, so the wording covers
"if it printed"):

* Check list: `app.test.check1` (10 cm line), `app.test.check2` (lay the
  cheque on the outline, hold to a window), `app.test.scaled` (shown as a
  note: if the line is not 10 cm, set Scale to 100%), `app.test.tip`
  (optional: cut plain paper to cheque size and test again).
* Question `app.test.question` with `[Yes, it's ready]` and `[Not quite]`.
* Yes: when the positions are dirty, `save()` with `ready: true`; else
  `POST .../ready`. Then the card collapses with `app.test.readySaved`.
* Not quite: opens `#setup/adjust`.

### 5.5 Adjust screen (`#setup/adjust`)

* The cheque preview (same SVG as the wizard, using the template's fields
  and the live nudge), four buttons in a physical cross (`dir="ltr"`
  container, never mirrored): `app.adjust.up/down/left/right` ("Move all
  the text up" etc.), each moving `model.nudge` by 1 mm (0.1 cm) with
  `templates.edited()` (draft kept) and a live redraw of the main preview
  too. `app.adjust.now` shows the shift in cm. At +-25 mm the button is
  disabled with `app.adjust.limit`.
* `[Print test again]` runs `testPrint()` and returns to the question.
* Link `app.adjust.oneItem` goes to `#main`, unlocks Text positions and
  scrolls to them.
* Up = `nudge.y - 1`, Down = `+1`, Left = `nudge.x - 1`, Right = `+1`.

### 5.6 Printing: settings card, reminder, Ctrl+Enter, date

* `print-help.js` `beforePrint(run)`: when `fmc.<tag>.printHelp.v1` is not
  set, opens a dialog (`openDialog`) with the illustrated settings
  (`printSettingsArt()`: a simplified print window with four highlighted
  rows) and the list Paper A4, Scale 100% / Default, Margins None, Headers
  and footers off, the note that the print window always opens, and
  `[Open the print window]`, which sets the key and calls `run()` (still
  inside the click, so `window.print()` is allowed). Cancel prints nothing.
  Both `printCheque()` and `testPrint()` go through it.
* Afterwards a one-line `<details class="print-reminder">` under the print
  buttons: summary `app.printHelp.reminder`, body the same picture and list.
* Ctrl+Enter / Cmd+Enter on the main view runs `printCheque()` when no
  dialog is open and the event is not a repeat; `aria-keyshortcuts=
  "Control+Enter"` on `#printBtn` and the hint `app.print.shortcut`. Pure
  `isPrintShortcut(event, state)` exported and tested.
* Date: `inputs.date.value = todayIso()` on load (rule 1.7).

### 5.7 Pictures and animation under CSP

* Built with `svg()` only; text with `textContent`; no `style` attribute,
  no SMIL, no `innerHTML`, no data URLs. Geometry in attributes; viewBox in
  mm so measures are exact (`0 0 w h` plus a margin for labels).
* Animations are CSS in `app.css` on classes:
  `.art-dim` (dimension line with `pathLength="100"`,
  `stroke-dasharray: 100`, keyframes `art-draw` from offset 100 to 0,
  1.6 s, repeating with a pause), `.art-area--on` (opacity pulse),
  `.art-ruler` (slides in along the measured edge with `transform`,
  `transform-box: fill-box`), `.art-feed` (arrow nudge up). Marker ids are
  unique per picture (counter).
* `@media (prefers-reduced-motion: reduce) { .art, .art * { animation: none !important; } }`
  and the dimension line is drawn fully (`stroke-dashoffset: 0`).
* Each picture: `role="img"` with an i18n `aria-label` (`bindAttr`), a
  `<title>`; labels re-rendered on `onLangChange`. Wrapper `dir="ltr"` and
  class `art` with `direction: ltr; unicode-bidi: isolate` (never mirrored).
* `chequeArt({ cheque, m, focus, sample, nudge })`,
  `a4Art({ cheque, place })`, `printSettingsArt()`, `testPageArt()` (guide).

### 5.8 Printing guide (`#guide`, under Help)

Menu: after "Cheque records" a separator, a small heading `app.menu.help`
("Help") and the item `app.menu.guide` ("Printing guide", `href="#guide"`).
The view is phone-first (one column, large pictures), no form, no writes:

1. Choose your cheque (bank or measure) - `chequeArt` with the size.
2. Put the paper in the printer: placement pictures, top edge first, and
   "Check the paper picture on your tray to see which side is printed".
3. Test on plain A4 - `testPageArt()` (outline, 10 cm line).
4. Print window settings - `printSettingsArt()` and the list.
5. Print the cheque, check it, sign by hand (`app.how.step4` reused).

Link back to printing. The existing "How to print" section on the main view
keeps steps 1-4 and replaces `app.how.before` (it named 195 × 95 mm) with
a pointer to the test page and the guide.

### 5.9 Other main-view changes

* Empty template state: text `app.bar.empty` and button `app.bar.start`
  reworded to "Set up my cheque" (scrolls to the card's step 1). "+ New"
  in My templates opens the same bank choice (`app.setup.bankTitle` dialog
  with the two options) instead of always the standard layout.
* `#preview` follows the cheque size (CSS variables).

---

## 6. Strings (en + ar, identical keys and placeholders)

New keys (stage that adds them in brackets). Numbers in placeholders are
formatted with `formatCm` (Western digits).

| Key | English | Arabic |
| --- | --- | --- |
| `err.reload_required` [1] | This page is out of date. Reload the page to continue. | هذه الصفحة قديمة. يُرجى إعادة تحميل الصفحة للمتابعة. |
| `app.unit.cm` [2] | cm | سم |
| `app.unit.cmValue` [2] | {n} cm | {n} سم |
| `app.pos.colW` [2] | Width | العرض |
| `app.pos.stepW` [2] | Width | العرض |
| `app.pos.aria.x` [2, changed] | {field}, across (X) in cm | {field}، الموضع الأفقي (X) بالسنتيمتر |
| `app.pos.aria.y` [2, changed] | {field}, down (Y) in cm | {field}، الموضع الرأسي (Y) بالسنتيمتر |
| `app.pos.aria.w` [2] | {field}, width in cm | {field}، العرض بالسنتيمتر |
| `app.pos.rangeX` [2, changed] | Across (X) must be between {min} and {max} cm. | يجب أن يكون الموضع الأفقي (X) بين {min} و{max} سم. |
| `app.pos.rangeY` [2, changed] | Down (Y) must be between {min} and {max} cm. | يجب أن يكون الموضع الرأسي (Y) بين {min} و{max} سم. |
| `app.pos.rangeW` [2] | The width must be between {min} and {max} cm. | يجب أن يكون العرض بين {min} و{max} سم. |
| `app.pos.rangeNudge` [2, changed] | The shift must be between -{max} and {max} cm. | يجب أن تكون الإزاحة بين -{max} و{max} سم. |
| `app.pos.nudgeX` [2, changed] | Move text right (cm, negative = left) | تحريك النص يمينًا (سم، القيمة السالبة = يسارًا) |
| `app.pos.nudgeY` [2, changed] | Move text down (cm, negative = up) | تحريك النص إلى الأسفل (سم، القيمة السالبة = إلى الأعلى) |
| `app.pos.help` [2, changed] | Centimetres from the cheque's left edge / top edge to the start of the text and its baseline, and the room the text may use. Text size in points: the box shows the size in use; type a number to fix it, clear the box to go back to auto. | المسافة بالسنتيمتر من الحافة اليسرى / الحافة العليا للشيك إلى بداية النص وخط أساسه، والمساحة المتاحة للنص. حجم النص بالنقاط: يعرض المربع الحجم المستخدم؛ اكتب رقمًا لتثبيته، أو امسح المربع للعودة إلى الحجم التلقائي. |
| `app.testPage.feed` [2] | ↑ Top edge of the cheque: goes into the printer first | ↑ الحافة العليا للشيك: تدخل الطابعة أولًا |
| `app.testPage.measure` [2] | Measure me: must be exactly 10 cm | قِس هذا الخط: يجب أن يكون طوله 10 سم بالضبط |
| `app.testPage.end` [2] | 10 cm | 10 سم |
| `app.testPage.step1` [2] | 1. Lay your cheque exactly on the dashed outline. | 1. ضع الشيك تمامًا فوق الإطار المنقّط. |
| `app.testPage.step2` [2] | 2. Hold both up to a window or a lamp. | 2. ارفع الورقتين معًا أمام نافذة أو مصباح. |
| `app.testPage.step3` [2] | 3. The sample text should sit in the boxes and on the lines. | 3. يجب أن يقع النص التجريبي داخل المربعات وعلى السطور. |
| `app.testPage.scaled` [2] | Line not 10 cm? The print was scaled: set Scale to 100% and print again. | إذا لم يكن طول الخط 10 سم فقد تم تغيير حجم الطباعة: اضبط المقياس على 100% ثم اطبع مرة أخرى. |
| `app.setup.title` [3] | Get your printer ready | جهّز طابعتك |
| `app.setup.intro` [3] | Three quick steps so the text lands in the right place on your cheque. | ثلاث خطوات سريعة لتظهر البيانات في مكانها الصحيح على الشيك. |
| `app.setup.step1` [3] | Cheque | الشيك |
| `app.setup.step2` [3] | Position on the page | الموضع على الورقة |
| `app.setup.step3` [3] | Test print | الطباعة التجريبية |
| `app.setup.enbd` [3] | Emirates NBD | بنك الإمارات دبي الوطني |
| `app.setup.measure` [3] | Measure my cheque | قياس الشيك |
| `app.setup.other` [3] | Other bank | بنك آخر |
| `app.setup.chequeDone` [3] | {bank}, {w} × {h} cm | {bank}، {w} × {h} سم |
| `app.setup.notDone` [3] | Not done yet | لم تتم بعد |
| `app.setup.printTest` [3] | Print a test | اطبع صفحة تجريبية |
| `app.setup.done` [3] | Done | تم |
| `app.setup.ready` [3] | Printer ready | الطابعة جاهزة |
| `app.setup.recheck` [3] | Re-check | إعادة الفحص |
| `app.setup.stepState` [3] | {step}: {state} | {step}: {state} |
| `app.setup.bankTitle` [3] | Which bank is your cheque from? | من أي بنك دفتر الشيكات لديك؟ |
| `app.setup.bankEnbdHint` [3] | The standard layout is filled in for you. | يُعبّأ التصميم المعتاد تلقائيًا. |
| `app.setup.bankOtherHint` [3] | Measure your cheque with a ruler, about 3 minutes. | قِس الشيك بمسطرة، ويستغرق ذلك نحو 3 دقائق. |
| `app.setup.toEnbdConfirm` [3] | This replaces the text positions of “{name}” with the Emirates NBD layout. | سيؤدي ذلك إلى استبدال مواضع النص في «{name}» بتصميم بنك الإمارات دبي الوطني. |
| `app.setup.saved` [3] | Saved. Now print a test on plain A4 paper. | تم الحفظ. اطبع الآن صفحة تجريبية على ورق A4 عادي. |
| `app.wiz.title` [3] | Measure my cheque | قياس الشيك |
| `app.wiz.stepOf` [3] | Step {n} of {total} | الخطوة {n} من {total} |
| `app.wiz.ruler` [3] | Use a ruler and measure in centimetres. Lay the cheque flat, face up, the way you read it. | استخدم مسطرة وقِس بالسنتيمتر. ضع الشيك على سطح مستوٍ ووجهه إلى الأعلى كما تقرؤه. |
| `app.wiz.back` [3] | Back | السابق |
| `app.wiz.next` [3] | Next | التالي |
| `app.wiz.finish` [3] | Save measurements | حفظ القياسات |
| `app.wiz.s1.title` [3] | Cheque size | مقاس الشيك |
| `app.wiz.s1.text` [3] | Measure the whole cheque from edge to edge. | قِس الشيك كاملًا من حافة إلى حافة. |
| `app.wiz.width` [3] | Width | العرض |
| `app.wiz.height` [3] | Height | الارتفاع |
| `app.wiz.s2.title` [3] | Date box | مربع التاريخ |
| `app.wiz.s2.text` [3] | Measure the box where the date goes. | قِس المربع المخصص للتاريخ. |
| `app.wiz.s3.title` [3] | Pay line (beneficiary) | سطر المستفيد |
| `app.wiz.s3.text` [3] | Measure the line after “Pay” where the name is written. | قِس السطر الذي يلي «ادفعوا لأمر» حيث يُكتب اسم المستفيد. |
| `app.wiz.s4.title` [3] | Amount in words, line 1 | المبلغ كتابةً، السطر الأول |
| `app.wiz.s4.text` [3] | The first line for the amount in words. | السطر الأول لكتابة المبلغ بالحروف. |
| `app.wiz.s5.title` [3] | Amount in words, line 2 | المبلغ كتابةً، السطر الثاني |
| `app.wiz.s5.text` [3] | The second line, used for long amounts. | السطر الثاني، ويُستخدم للمبالغ الطويلة. |
| `app.wiz.s6.title` [3] | Amount box (AED) | مربع المبلغ بالأرقام (درهم) |
| `app.wiz.s6.text` [3] | The box where the amount is written in figures. | المربع الذي يُكتب فيه المبلغ بالأرقام. |
| `app.wiz.s7.title` [3] | Position on the page | الموضع على الورقة |
| `app.wiz.boxLeft` [3] | From the left edge to where the box starts | من الحافة اليسرى إلى بداية المربع |
| `app.wiz.boxBottom` [3] | From the top edge to the box's bottom line | من الحافة العليا إلى الخط السفلي للمربع |
| `app.wiz.boxWidth` [3] | Box width | عرض المربع |
| `app.wiz.lineLeft` [3] | From the left edge to where the line starts | من الحافة اليسرى إلى بداية السطر |
| `app.wiz.lineTop` [3] | From the top edge to the line | من الحافة العليا إلى السطر |
| `app.wiz.lineLength` [3] | Line length | طول السطر |
| `app.wiz.err.size` [3] | The width must be between {wmin} and {wmax} cm and the height between {hmin} and {hmax} cm. | يجب أن يكون العرض بين {wmin} و{wmax} سم والارتفاع بين {hmin} و{hmax} سم. |
| `app.wiz.err.number` [3] | Type a number in centimetres, for example 4.5. | اكتب رقمًا بالسنتيمتر، مثل 4.5. |
| `app.wiz.err.outside` [3] | This goes past the edge of the cheque ({max} cm). Please check the measure. | هذا القياس يتجاوز حافة الشيك ({max} سم). يُرجى التحقق منه. |
| `app.wiz.err.short` [3] | The width or length must be at least 1 cm. | يجب ألا يقل العرض أو الطول عن 1 سم. |
| `app.wiz.warn.edge` [3] | Very close to the edge of the cheque: most printers cannot print within 0.5 cm of the paper's edge. | قريب جدًا من حافة الشيك: لا تستطيع معظم الطابعات الطباعة على بُعد أقل من 0.5 سم من حافة الورقة. |
| `app.wiz.preview` [3] | Preview of your cheque with sample text | معاينة الشيك مع نص تجريبي |
| `app.wiz.leave` [3] | Leave without saving your measurements? | هل تريد المغادرة دون حفظ القياسات؟ |
| `app.wiz.leaveOk` [3] | Leave | مغادرة |
| `app.wiz.saved` [3] | Measurements saved. Now print a test on plain A4 paper. | تم حفظ القياسات. اطبع الآن صفحة تجريبية على ورق A4 عادي. |
| `app.place.title` [3] | Where does the cheque go in your printer? | أين يوضع الشيك في طابعتك؟ |
| `app.place.text` [3] | Most printers centre narrow paper. If your tray has a paper guide on one side only, choose that side. | تضع معظم الطابعات الورق الضيق في المنتصف. إذا كان في درج الطابعة موجّه ورق على جانب واحد فقط، فاختر ذلك الجانب. |
| `app.place.middle` [3] | Middle | وسط |
| `app.place.right` [3] | Right side | يمين |
| `app.place.left` [3] | Left side | يسار |
| `app.place.default` [3] | Default | الافتراضي |
| `app.place.aria` [3] | {place}: the cheque goes in top edge first, at the {place} of the tray | {place}: يدخل الشيك من حافته العليا أولًا، في {place} الدرج |
| `app.place.saved` [3] | Position saved: {place}. | تم حفظ الموضع: {place}. |
| `app.art.feed` [3] | Goes in first | يدخل أولًا |
| `app.art.a4` [3] | A4 paper | ورقة A4 |
| `app.art.cheque` [3] | Cheque | الشيك |
| `app.art.chequeAria` [3] | Cheque {w} × {h} cm, the distance to measure is highlighted | شيك مقاسه {w} × {h} سم، والمسافة المطلوب قياسها مظللة |
| `app.art.a4Aria` [3] | A4 page with the cheque at the {place}, top edge first | ورقة A4 والشيك في {place}، الحافة العليا أولًا |
| `app.test.title` [3] | Test print on plain A4 paper | طباعة تجريبية على ورق A4 عادي |
| `app.test.intro` [3] | No scissors needed. Load a plain A4 sheet and print the test page. | لا حاجة إلى مقص. ضع ورقة A4 عادية واطبع الصفحة التجريبية. |
| `app.test.check1` [3] | Measure the line marked “Measure me”: it must be exactly 10 cm. | قِس الخط المكتوب عليه «قِس هذا الخط»: يجب أن يكون طوله 10 سم بالضبط. |
| `app.test.check2` [3] | Lay your cheque on the dashed outline, hold both up to a window, and check the sample text sits in the boxes. | ضع الشيك فوق الإطار المنقّط، وارفع الورقتين أمام نافذة، وتحقق من أن النص التجريبي يقع داخل المربعات. |
| `app.test.scaled` [3] | Not 10 cm? The print was scaled. In the print window set Scale to 100% (or Default, not “Fit to page”) and print the test again. | ليس 10 سم؟ تم تغيير حجم الطباعة. في نافذة الطباعة اضبط المقياس على 100% (أو الافتراضي، وليس «ملاءمة الصفحة») ثم أعد الطباعة التجريبية. |
| `app.test.tip` [3] | For extra certainty, cut plain paper to the cheque's size and print the test on it, loaded like a cheque. | لمزيد من التأكد، قصّ ورقة عادية بمقاس الشيك واطبع عليها الصفحة التجريبية بعد وضعها في الطابعة كما يوضع الشيك. |
| `app.test.question` [3] | Does the text line up? | هل تقع البيانات في أماكنها الصحيحة؟ |
| `app.test.yes` [3] | Yes, it's ready | نعم، الطابعة جاهزة |
| `app.test.no` [3] | Not quite | ليس تمامًا |
| `app.test.readySaved` [3] | Printer ready. You can print cheques with “{name}”. | الطابعة جاهزة. يمكنك الآن طباعة الشيكات باستخدام «{name}». |
| `app.adjust.title` [3] | Move all the text | تحريك جميع البيانات |
| `app.adjust.text` [3] | Each click moves all the text by 0.1 cm. Compare with your test page: if the text is too low, move it up. | كل نقرة تحرّك جميع البيانات بمقدار 0.1 سم. قارن مع الصفحة التجريبية: إذا كان النص منخفضًا أكثر من اللازم فحرّكه إلى الأعلى. |
| `app.adjust.up` [3] | Move all the text up | تحريك جميع البيانات إلى الأعلى |
| `app.adjust.down` [3] | Move all the text down | تحريك جميع البيانات إلى الأسفل |
| `app.adjust.left` [3] | Move all the text left | تحريك جميع البيانات إلى اليسار |
| `app.adjust.right` [3] | Move all the text right | تحريك جميع البيانات إلى اليمين |
| `app.adjust.now` [3] | Shift now: {x} cm across, {y} cm down | الإزاحة الحالية: {x} سم أفقيًا، و{y} سم رأسيًا |
| `app.adjust.limit` [3] | The shift cannot go beyond {max} cm. | لا يمكن أن تتجاوز الإزاحة {max} سم. |
| `app.adjust.again` [3] | Print test again | إعادة الطباعة التجريبية |
| `app.adjust.oneItem` [3] | Only one item is off? Adjust it in Text positions | هل عنصر واحد فقط في غير موضعه؟ عدّله من «مواضع النص» |
| `app.printHelp.title` [3] | Before you print: check the print window | قبل الطباعة: تحقق من نافذة الطباعة |
| `app.printHelp.intro` [3] | Your browser's print window opens next. Check these settings once; most browsers remember them. | ستُفتح نافذة الطباعة في المتصفح. تحقق من هذه الإعدادات مرة واحدة، إذ تحفظها معظم المتصفحات. |
| `app.printHelp.paper` [3] | Paper size: A4 | حجم الورق: A4 |
| `app.printHelp.scale` [3] | Scale: 100% or Default (not “Fit to page”) | المقياس: 100% أو الافتراضي (وليس «ملاءمة الصفحة») |
| `app.printHelp.margins` [3] | Margins: None | الهوامش: بلا |
| `app.printHelp.headers` [3] | Headers and footers: off | الرؤوس والتذييلات: إيقاف |
| `app.printHelp.note` [3] | A web page cannot skip the print window; it always opens so you can choose the printer. | لا تستطيع صفحة الويب تخطي نافذة الطباعة؛ فهي تُفتح دائمًا لتختار الطابعة. |
| `app.printHelp.open` [3] | Open the print window | فتح نافذة الطباعة |
| `app.printHelp.reminder` [3] | Print window: A4 · Scale 100% · Margins None · Headers and footers off | نافذة الطباعة: A4 · المقياس 100% · الهوامش بلا · الرؤوس والتذييلات إيقاف |
| `app.printHelp.artAria` [3] | Print window with Paper A4, Scale 100%, Margins None and Headers and footers off | نافذة الطباعة مع حجم الورق A4 والمقياس 100% والهوامش بلا والرؤوس والتذييلات إيقاف |
| `app.print.shortcut` [3] | Shortcut: Ctrl+Enter prints | اختصار: Ctrl+Enter للطباعة |
| `app.menu.help` [3] | Help | المساعدة |
| `app.menu.guide` [3] | Printing guide | دليل الطباعة |
| `app.guide.title` [3] | Printing guide | دليل الطباعة |
| `app.guide.intro` [3] | Open this page on your phone and follow it at the printer. | افتح هذه الصفحة على هاتفك واتبعها بجوار الطابعة. |
| `app.guide.s1.title` [3] | 1. Choose your cheque | 1. اختر الشيك |
| `app.guide.s1.text` [3] | Emirates NBD is ready to use. For another bank, measure your cheque once with a ruler. | شيكات بنك الإمارات دبي الوطني جاهزة للاستخدام. ولبنك آخر، قِس الشيك مرة واحدة بمسطرة. |
| `app.guide.s2.title` [3] | 2. Put the paper in the printer | 2. ضع الورقة في الطابعة |
| `app.guide.s2.text` [3] | Top edge first, at the position you chose. The small paper picture on your tray shows which side gets printed. | الحافة العليا أولًا، في الموضع الذي اخترته. توضّح صورة الورقة الصغيرة على الدرج الوجه الذي تتم الطباعة عليه. |
| `app.guide.s3.title` [3] | 3. Test on plain A4 | 3. اختبر على ورق A4 عادي |
| `app.guide.s3.text` [3] | Print the test page, measure the 10 cm line, lay the cheque on the outline and hold both to a window. | اطبع الصفحة التجريبية، وقِس خط الـ 10 سم، وضع الشيك فوق الإطار وارفع الورقتين أمام نافذة. |
| `app.guide.s4.title` [3] | 4. Check the print window | 4. تحقق من نافذة الطباعة |
| `app.guide.s5.title` [3] | 5. Print and sign | 5. اطبع ووقّع |
| `app.guide.back` [3] | Back to printing | العودة إلى الطباعة |

Changed values (keys kept): `app.bar.empty` "You have no templates yet. Tell us
which cheque you use and do a test print on plain A4." / "لا توجد لديك
قوالب بعد. حدّد الشيك الذي تستخدمه ثم اطبع صفحة تجريبية على ورق A4
عادي."; `app.bar.start` "Set up my cheque" / "إعداد الشيك"; `app.list.new`
"+ New template" / "+ قالب جديد"; `app.how.before` "{lead} print the test page
on plain A4 ({test}), lay your cheque on the outline and hold both to a
window. See the {guide} for pictures." (new slot `guide` linking `#guide`)
with the matching Arabic. Keys no longer referenced (`app.pos.mm`,
`app.pos.mmValue` if unused) are removed from both files when the i18n
tests require every key to be used; otherwise kept.

Admin keys (stage 4): `admin.support.cheque` Cheque / الشيك;
`admin.support.bank` Bank / البنك; `admin.support.chequeW` Cheque width (cm)
/ عرض الشيك (سم); `admin.support.chequeH` Cheque height (cm) / ارتفاع الشيك
(سم); `admin.support.place` Position on the page / الموضع على الورقة;
`admin.support.colW` Width / العرض; `admin.support.ready` Printer ready:
{state} / الطابعة جاهزة: {state}; `admin.support.readyYes` Yes / نعم;
`admin.support.readyNo` Not yet / ليس بعد; `admin.support.chequeHint` A
cheque change asks the user to print a test again. / يتطلب تغيير الشيك من
المستخدم إعادة الطباعة التجريبية.; `admin.support.nudgeX/nudgeY` reworded
to cm; `admin.support.rangeCheque` Width {wmin}-{wmax} cm, height
{hmin}-{hmax} cm. / العرض {wmin}-{wmax} سم، والارتفاع {hmin}-{hmax} سم.

---

## 7. Admin support parity (stage 4)

* `public/js/admin/support.js`:
  * A "Cheque" block above the positions: bank select (Emirates NBD /
    Other bank), width and height (cm, one decimal, -/+), placement radios
    with small `a4Art` pictures (imported from `../app/setup-art.js`).
    Choosing Emirates NBD fills 19.5 x 9.5 (positions are not replaced;
    the admin edits them in the table).
  * Positions table: X, Y, **Width** in cm (two decimals), size pt; shift
    in cm; range messages in cm; the same `parseCm`/`formatCm`, and the
    same "untouched value is never re-rounded" rule.
  * Preview: `createCheque(...).setGeometry(model.cheque)` before render.
  * Read-only line "Printer ready: Yes / Not yet".
  * Save body: `{ mode, baseRev, name?, note?, fields, nudge, cheque }`.
* Server `admin-support.js`: `saveInput` validates `cheque` (absent = the
  source's). Overwrite: ready kept unless `cheque` changed (then false);
  save as new: `ready: false`. The admin never sets ready true.
  `supportDetail` and `repo.describeChanges` show cm with the unit
  (`Amount X 13.99 cm → 13.79 cm`, `Date width 5.2 cm → 4.9 cm`,
  `Cheque 19.5 × 9.5 cm, middle → 18 × 8.5 cm, right`, `Shift X 0.31 cm →
  0.41 cm`); values that look the same at 0.01 cm are shown with 0.001 cm.
  Older audit entries keep their stored text.
* Permissions: cheque changes need `perms.editPositions` like positions.
* Activity entries for the user list `cheque` in `origin.changed`
  (`app.pos.short.cheque` "Cheque" / "الشيك" added in stage 4 for the
  "changed by admin" marks on the card's step 1).

---

## 8. Files by stage

Stages run one after the other; each ends with `npm test` and
`npm run check` passing and its SPEC sections updated. A later stage may
edit a file an earlier stage owned only where this table says so.

### Stage 1 "model"

| File | Work |
| --- | --- |
| `public/js/shared/cheque-geometry.js` (new) | section 2 |
| `public/js/shared/limits.js` | 2.1 |
| `server/validate.js` | `validCheque`, field `w`, ranges, `validReady` |
| `server/repo/templates.js` | v2 record, `cleanTemplate` normalization, `changedKeys`/`CHANGE_KEYS`/`LABELS`, create/save/revert with `cheque`/`ready`, `markReady`, `describeChanges` entries for width and cheque (mm style for now) |
| `server/routes/templates.js` | bodies, allow-lists, `/ready`, `requireLayout` |
| `server/routes/admin-support.js` | `saveInput` `cheque`, ready rule, `requireLayout` on GET template and save, `supportDetail` width/cheque entries (mm style for now) |
| `server/http/guards.js` | `requireLayout(ctx)` |
| `public/js/lib/api.js` (+ `public/js/admin/state.js` if needed) | `X-Layout: 2`; `err.reload_required` text |
| `public/js/app/templates.js` | model `cheque`/`ready`/widths, `standardPositions()` -> standard layout, drafts `lv: 2` + `upgradeDraft`, bodies carry `cheque`, `markReady()` and `saveLayout({ cheque, fields, nudge, ready })` methods for stage 3, `reload_required` handling |
| `public/js/app/positions.js` | `snapshot`/`samePositions` include `w` (no unit change) |
| `public/js/app/main.js` | model init with widths, cheque and ready; `cheque.setGeometry(model.cheque)` on apply |
| `public/js/app/cheque.js` | exception: `DEFAULT_WIDTHS` from shared, `CHEQUE_ON_PAGE_X/Y` re-exported from `LEGACY_PAGE`, minimal `setGeometry` (`--cx`/`--cy` only) |
| `public/js/admin/support.js` | exception: save body passes `cheque` through; widths kept in its model |
| `public/js/i18n/en.js`, `ar.js` | `err.reload_required` |
| tests | `test/cheque-geometry.test.js` (new), `test/templates.test.js`, `test/admin-support.test.js`, `test/admin-workspace.test.js`, `test/helpers/templates.js` (bodies with widths and `cheque`), `test/helpers/auth.js` (header), `test/frontend-lib.test.js` or `test/app-modules.test.js` (drafts) |
| `docs/SPEC.md` | 6.3.5, 6.3.6, 8.4, 9.4, 9.6, 9.8, 7.4 (`reload_required`) |

### Stage 2 "print"

| File | Work |
| --- | --- |
| `public/js/app/cheque.js` | 4.1-4.4: full `setGeometry`, widths in `computeLayout`, `splitTwoLines` width, relative crosses, `testPageLayout`, test page DOM |
| `public/css/app.css` | size variables, `.is-plain`, `.testpage` hidden on screen |
| `public/css/print.css` | size variables, test page rules (no language rules) |
| `public/js/app/positions.js` | 4.5 cm display, width column and stepper, shift in cm, `describeEdits` in cm; keep exports used by `support.js` |
| `public/app.html` | width column header, help text, shift inputs (`step`, `min`, `max` in cm) |
| `public/js/app/main.js` | render passes `cheque`; test print uses the test page |
| `public/js/i18n/en.js`, `ar.js` | `app.unit.*`, `app.pos.*` (cm), `app.testPage.*` |
| tests | `test/cheque-engine.test.js`, `test/i18n-print.test.js`, `test/print-placement.test.js` (new), positions helper tests |
| `docs/SPEC.md` | 13, 12.3 (`cheque.js`, `positions.js`) |

### Stage 3 "wizard"

| File | Work |
| --- | --- |
| `public/js/lib/svg.js` (new) | 5.7 helper |
| `public/js/app/setup-art.js` (new) | pictures |
| `public/js/app/setup.js` (new) | 5.1-5.5 |
| `public/js/app/print-help.js` (new) | 5.6 |
| `public/js/app/guide.js` (new) | 5.8 |
| `public/js/app/main.js` | card wiring, `#setup` and `#guide` views, Ctrl+Enter, date today, print help before both prints, afterprint question |
| `public/js/app/templates.js` | empty state and "+ New" open the bank choice |
| `public/app.html` | card container, `view-setup`, `view-guide`, Help menu, reminder line, how-to text |
| `public/css/app.css` | card, wizard, picker, adjust cross, guide, `.art` animations and reduced motion |
| `public/js/i18n/en.js`, `ar.js` | `app.setup.*`, `app.wiz.*`, `app.place.*`, `app.art.*`, `app.test.*`, `app.adjust.*`, `app.printHelp.*`, `app.print.shortcut`, `app.menu.help/guide`, `app.guide.*`, changed values |
| tests | `test/setup-ui.test.js` (new), i18n tests (automatic) |
| `docs/SPEC.md` | 12.2, 12.3, 12.4 (`fmc.<tag>.printHelp.v1`, draft `lv`), 12.5 (pictures never mirrored) |

### Stage 4 "admin"

| File | Work |
| --- | --- |
| `public/js/admin/support.js` | section 7 |
| `public/css/admin.css` | cheque block |
| `server/routes/admin-support.js`, `server/repo/templates.js` | audit/activity detail in cm |
| `public/js/i18n/en.js`, `ar.js` | `admin.support.*`, `app.pos.short.cheque` |
| `public/js/admin/charts.js` | optional: import `svg` from `lib/svg.js` |
| tests | `test/admin-support.test.js`, `test/templates.test.js` (detail text), `test/admin-ui-helpers.test.js` |
| `docs/SPEC.md` | revision 1.6 note, section 2 folder layout, 14 control S34, final consistency pass |
| `docs/SECURITY.md` | S34, layout header note |
| `docs/DEPLOYMENT.md` | "after deploying, open pages ask to reload (`reload_required`)" |
| loose ends | any key/test left by stages 1-3 |

---

## 9. Security considerations

* **Input**: only numbers and enums are added. Server validation is strict
  (`sameKeys`, finite numbers, ranges, enums, boolean `ready`); unknown
  body fields are still refused by the router allow-lists. Normalization
  runs after decryption and before any use, and a malformed stored
  template still throws (never reaches the print engine).
* **No cheque content** is added to storage; the test page prints sample
  values (or what the user typed, as today) only on the user's paper.
* **DOM / CSP / Trusted Types**: SVG through `svg()` (`createElementNS`,
  refuses `style` and `on*`), labels through `textContent`; CSS custom
  properties through CSSOM; animations in `app.css`; CSP unchanged (no new
  sources, no inline styles, no data URLs). `test/i18n-static.test.js` and
  the existing "no innerHTML" checks cover the new files.
* **Writes**: the new `/ready` route is behind the user guard, same-origin
  check, per-account write limiter and the content budget; it is idempotent
  (no write when already ready). No new read path writes.
* **Admin**: cheque changes need `editPositions`, are audited with the
  detail, and set `origin.changed` (`cheque`); the admin cannot mark a
  user's template ready. Workspace templates stay in the admin's own
  folder.
* **`X-Layout` header** is a correctness gate for stale pages, not
  authentication or CSRF protection (those are unchanged).
* **Ownership**: every new route works in `ctx.auth.owner`'s folder only;
  other users' ids answer 404.

---

## 10. SPEC.md sections to update

* Revision 1.6 note (cheque setup) at the top; contents unchanged.
* 2 folder layout: `shared/cheque-geometry.js`, `lib/svg.js`,
  `app/setup.js`, `setup-art.js`, `print-help.js`, `guide.js`.
* 6.3.5 template shape v2, validation, legacy normalization; 6.3.6 kept
  copy normalized on read; 6.3.4 unchanged (say so).
* 7.4 error `reload_required` (409); 7.3 the `X-Layout` header.
* 8.4 caps: cheque size, widths, nudge 25, y 125.
* 9.4, 9.6, 9.8 routes and bodies (`cheque`, `ready`, `/ready`).
* 12.2 views `#setup/...`, `#guide`, Help menu; 12.3 modules; 12.4 keys
  (`fmc.<tag>.printHelp.v1`, draft `lv: 2`, date no longer restored);
  12.5 pictures never mirrored, arrows physical.
* 13 printing: placement math, size variables, test page contents,
  widths per template, legacy invariant (4.6).
* 14 control S34 (layout gate, strict cheque validation, SVG built safely).

---

## 11. Tests

Stage 1:
* `cheque-geometry.test.js`: `chequeOnPage` for middle/right/left with 195,
  210 and 100 mm (7.5/15/0; 0/0/0; 55/110/0), y always 0; `LEGACY_SHIFT`
  equals `LEGACY_PAGE - chequeOnPage(STANDARD_CHEQUE)`; `cmToMm`/`mmToCm`/
  `formatCm`/`parseCm` (Arabic digits, `٫`, `,`, `-0`, junk, 3 decimals);
  `validCheque` boundaries (100/210, 50/120, enums, extra keys);
  `normaliseLayout` (legacy shift, widths, ready true, idempotent, v2 kept);
  `fieldsFromMeasures`/`measuresFromFields` round trip; Emirates NBD
  measures give `enbdFields()` within 0.01; `checkMeasures` errors and edge
  warnings.
* `templates.test.js`: a stored v1 file (written directly through the
  store) reads back normalized with **zero writes** (counting store);
  list + GET + GET again: still zero; first save writes v2; ack and photo
  flag on a v1 file persist v2 in their own write; legacy nudge 20 ->
  23.05 accepted, 25.01 refused; field `y` 124 accepted; widths
  validated; cheque validated and kept when absent on PUT; `/ready` = 1
  write, again = 0 writes, 404 for another user's id; a cheque change
  clears ready, a position change keeps it; `ready: true` on PUT; revert
  restores cheque and ready; missing `X-Layout` -> 409 `reload_required`
  on GET one/POST/PUT/revert/ready, list still 200.
* `admin-support.test.js`: support GET of a v1 template answers
  normalized; save with/without `cheque`; ready rules; `origin.changed`
  includes `cheque`.
* drafts: `upgradeDraft` adds the shift once, fills widths, leaves `lv: 2`
  drafts alone.

Stage 2:
* `print-placement.test.js`: **legacy-identical position** (4.6) for x and
  y, en and ar, all fields, nudges listed there, comparing
  `LEGACY_PAGE + layout(old nudge)` with
  `chequeOnPage(normalized.cheque) + layout(normalized nudge)` within
  1e-9 mm; page offsets for the three placements; `testPageLayout`: scale
  line exactly 100 mm, 11 ticks 10 mm apart, label and steps inside the
  page for 50 and 120 mm high cheques, outline = placement.
* `i18n-print.test.js`: `BEFORE` unchanged; new: custom `w` changes the
  fit and the split; Arabic `rightMm = x + w` with stored `w`; `print.css`
  still has no language rules and uses `--cx/--cy/--cw/--ch`.
* `cheque-engine.test.js`: V1 parity with default widths (unchanged),
  crosses relative to size (195 x 95 gives the old ones).
* positions helpers: cm formatting of stored values, untouched values not
  re-rounded by `snapshot` after a display round-trip, range texts in cm.

Stage 3:
* `setup-ui.test.js` (pure helpers, no DOM, like `cheques-ui.test.js`):
  `setupState` table (5.1); wizard step validation per step; Finish body
  shape (`cheque.bank === 'other'`, widths, `pt: null`); adjust arrows
  (+-1 mm, limits); `isPrintShortcut`; print-help key per account tag;
  reduced-motion rule present in `app.css`; new modules contain no
  `innerHTML`/`insertAdjacentHTML`/`style=`.
* i18n: parity, placeholders, no hard-coded English (existing tests).

Stage 4:
* support detail text in cm (including 0.001 cm disambiguation), cheque
  and width entries; admin UI helpers for the cheque block.

**Visual check** (each stage that changes UI, `npm run dev`), in English and
Arabic, desktop and a 375 px phone: card states, wizard steps 1-7 with
animation and with reduced motion (DevTools emulation), placement pictures
not mirrored in Arabic, adjust arrows physical, test print preview (print
to PDF: outline position for each placement, 10 cm line measures 100 mm at
100% scale), a legacy template printed to PDF before and after the change
at the same spot, Printing guide on a phone width, admin support page.

---

## 12. Risks and decisions

* **No-template fallback moves** 3.05 mm left / 0.35 mm up (3.2). Saved
  templates do not move. Alternative if the owner prefers: give the
  fallback the legacy shift (one constant).
* **Legacy templates count as ready**; the line still offers Re-check.
* **Stale open pages** are blocked with `reload_required` instead of
  printing 3.05 mm off (3.3).
* **Box inset** `BOX_PAD_X/Y = 1.5 mm` and `LINE_LIFT = 0` are chosen
  values (text sits inside boxes, baseline on lines); one constant each to
  tune after real tests on other banks.
* **Date** always starts at today on load (the remembered date is
  dropped).
* **Phone steppers** move 0.05 cm; typing allows 0.01 cm.
* **Floating point**: legacy positions are equal to within 1e-9 mm, not
  byte-identical CSS strings; the `BEFORE` layout JSON stays byte-identical.
* **Audit text** switches to cm for new entries only.

---

## Build notes

### Stage 1 "model"

Decisions taken where the plan left a gap (smallest sensible choice):

* `shared/cheque-geometry.js` also exports `ENBD_POSITIONS` (the V1 x/y
  anchors), `FIELD_KEYS`, `BOX_FIELDS` and `fieldWidth(key, w)`;
  `cheque.js` builds `DEFAULT_FIELDS` from `ENBD_POSITIONS` and
  `DEFAULT_WIDTHS` (same numbers), so the anchors live in one place.
* `formatCm` counts whole hundredths of a mm and rounds halves away from
  zero, so 123.95 mm shows 12.40 (plain `toFixed` gives 12.39).
* `checkMeasures` keys are `w`, `h` or `<field>.<measure>`; codes `size`,
  `number`, `outside` (with `max`), `short` (with `min` = 10 mm). The
  "past the right edge" check on a width/length runs only when `left` is
  inside the cheque (one error per mistake).
* A stored version 2 file whose `cheque` is present but invalid is
  malformed (refused like a bad position), not read as legacy.
* `changedKeys` compares `cheque` only when both sides carry one.
* Audit/activity detail for a cheque change names the bank:
  `Cheque Emirates NBD 195 × 95, middle → Other bank 180 × 85, right`
  (mm style; stage 4 switches to cm).
* `validReady` in `server/validate.js`: `ready` must be a boolean when
  present. POST accepts `ready: true`; PUT ignores `ready: false`.
* `createCheque` starts at the standard cheque's Middle (7.5 / 0 mm) instead
  of 10.55 / 0.35, so a page that never calls `setGeometry` (admin support
  before stage 4) still matches the normalised shift. `support.js` already
  calls `setGeometry(current.cheque)` before its preview render (one line).
* Shift inputs: `app.html` `#nx/#ny` and the support inputs now carry
  `min/max` = +-25 (the -/+ buttons clamp to these, which would have cut a
  normalised 23.05 back to 20); `admin.field.nudge` text says +-25 mm. The
  cm switch of these inputs stays in stage 2 / 4.
* "Save as copy" keeps the template's `ready` flag (the copy prints exactly
  like the original).
* `templates.js` save path calls `deps.onApplied()` after every save, so a
  placement change saved through `saveLayout` moves the cheque at once.
* New `templates.js` API for stage 3: `saveLayout({ cheque, fields?, nudge?,
  ready?, name? })` (PUT on the open template, or POST with
  `freeName(app.tpl.defaultName)` when none is open), `markReady()` (PUT
  with `ready: true` when positions are dirty, else `POST .../ready`),
  `activeTemplate()`. Exported pure helpers: `standardLayout()`,
  `validDraft()`, `upgradeDraft()`, `DRAFT_LAYOUT`.
* `reload_required` is worded through `describeError` (`lib/status.js`),
  which the admin console falls back to as well.
* `requireLayout` runs inside the handlers, after the router's auth guard
  (an unauthenticated stale page still gets 401 first). The ack route does
  not check it (plan 3.3 list); it writes the normalised record.
* SPEC: besides 6.3.4-6.3.6, 7.3, 7.4, 8.4, 9.4, 9.6 and 9.8, the lines in
  12.3 (`CHEQUE_ON_PAGE_*` is the V1 offset), 12.4 (draft `lv: 2`) and 13
  (`--cx/--cy` from `chequeOnPage`) were brought in line with what stage 1
  changed; later stages complete them.

### Stage 2 "print"

* The engine never reads the page language (`i18n-print.test.js`), so the
  test page wording reaches `render()` as `opts.testText`
  (`{ lang, dir, feed, measure, zero, end, steps[], scaled }`), built by
  `main.js` `testPageText()`. Without it the layer is drawn unworded.
* `cheque.js` also exports `crossesFor(cheque)`, `CROSS_INSET = 20`,
  `SCALE_MM = 100`, `SCALE_GAP = 25`, `SCALE_MAX_Y = 270`. `render()` uses
  the cheque given to `setGeometry` when `opts.cheque` is absent (so the
  admin preview gets the right crosses without a change).
* `testPageLayout` positions not fixed by the plan: feed label centred
  4 mm under the outline; scale label top 9 mm above the line (clear of the
  5 mm end ticks); ticks drawn upward from the line; "0" / "10 cm" 1.5 mm
  under the ends; steps block at x 30 mm, 150 mm wide, 10 mm under the
  line. The test page lines and ticks are CSS borders, not backgrounds, so
  they print with "Background graphics" off.
* Legacy templates: only the text keeps its exact spot. The test print's
  dashed outline and crosses follow the cheque, which now sits at true
  Middle (7.5 / 0 mm), i.e. 3.05 mm left / 0.35 mm up of where V1 drew
  them. This is the intended correction (the user's shift already
  compensates for the printer).
* `#cheque.is-plain` is a white card with an inset 1px border drawn as a
  `box-shadow` (a real border would shift the text box by 1px).
* `positions.js` new exports: `cmText`, `cmShort` (trailing zeros dropped,
  used in range messages: "between -2.5 and 2.5 cm"), `shownCm`,
  `storedFromCm`. `OFF` gains `w: 0`. `rangeText('w')` gives
  `app.pos.rangeW`. Width changes appear in `describeEdits` as
  "<field> Width a cm → b cm" (reusing `detail.axis` with `app.pos.colW`, no
  new key); two values equal at 0.01 cm are shown with 0.001 cm (same rule
  as stage 4's audit text).
* The shift inputs: an empty box no longer counts as 0 while typing (it
  goes back to the value in use on change), consistent with the position
  inputs.
* `admin/support.js` (stage 4 file), one-line exception: its shift range
  message now uses `nudgeRangeText()` (the reworded `app.pos.rangeNudge`
  is in cm). Until stage 4 the support page still types mm while its range
  and change texts from `positions.js` read in cm (same values, other unit).
* `app.pos.mm` and `app.pos.mmValue` are no longer used by the app; kept in
  both dictionaries (the i18n tests do not require every key to be used;
  stage 4 removes them if support no longer needs them).
* `main.js` calls `fitPreview()` after every `setGeometry` so the phone
  scaling follows a cheque size change.

### Stage 3 "wizard"

* Menu: the Help group (separator, "Help" heading, "Printing guide") sits
  after Admin activity, just before the Log out separator, so Profile does
  not read as part of Help.
* Placement pictures are shown in physical order Left side / Middle / Right
  side (container `dir="ltr"`) in every language; arrow keys move focus,
  Enter/Space or a click picks (a pick in the card is a save, so arrows do
  not save on every step).
* SVG labels that carry numbers (`app.unit.cmValue`, the `<title>` of
  pictures with params) are set with `t()` as plain text, because bound
  placeholders insert HTML `<bdi>` that SVG does not draw; the owners redraw
  the pictures on `onLangChange` (card, wizard, adjust screen, guide).
  Labels without params stay bound.
* Arabic sample words in the SVG preview use `direction="rtl"` with
  `text-anchor="start"` at `rightMm` (with rtl, "start" is the right end;
  "end" as written in 5.2 draws them past the field to the right).
* Dimension lines use small end ticks instead of SVG markers (no marker
  ids needed).
* `templates.js`: `saveLayout(layout, { msgEl })` and `markReady({ msgEl })`
  show errors where the setup screen is (the template bar is hidden on
  `#setup`); `layout.asNew` always POSTs ("+ New template" -> Other bank);
  a failed POST puts the on-screen positions back; `view()` and
  `deps.onView` give the bar state to the card; new deps `onStart`,
  `chooseBank`, `onMeasureNew`.
* "+ New template" -> Emirates NBD keeps the existing name dialog
  (`createStandard`); -> Other bank opens the wizard, whose Finish creates
  "My cheque N" without a name dialog (same rule as the card); a new
  template from the wizard starts with no shift.
* Choosing Emirates NBD on an Emirates NBD template of another size saves
  only the 195 x 95 size (positions kept); on a 195 x 95 one nothing is
  written (an info line repeats the current cheque).
* Test print -> question: `main.js` `testPrint({ onDone })` keeps one
  pending `afterprint` callback (a real print clears it), so only a test
  started from the card or the adjust screen asks "Does the text line up?";
  the question also offers "Print test again". The adjust screen's "Print
  test again" returns to `#main` with the question open.
* Wizard step 7 checks every field again (the size may have changed after
  they were measured) and jumps back to the first step with an error.
* The guide view's card class is `print-guide` (`body.guide` is the test
  print mode in `print.css`).
* New key `app.guide.failed` (the guide module could not be loaded).

### Stage 4 "admin"

* Audit / activity text: `server/repo/templates.js` exports `cmText`,
  `cmPair` and `chequeText`, shared by `describeChanges` and the support
  `supportDetail`. Values are `formatCm` with two decimals, trailing zeros
  dropped (`14 cm`, `5.2 cm`, `0 cm`), so they match what the editors show
  (139.95 mm reads `14 cm`, not `13.99`); 0.001 cm only when both sides look
  the same at 0.01 cm. The cheque entry keeps the bank name:
  `Cheque Emirates NBD 19.5 × 9.5 cm, middle → Other bank 18 × 8.5 cm, right`.
  Labels (`Whole print` vs `Shift`, ` pt` on support sizes) are unchanged.
* `lib/detail-text.js` (loose end) words the new entries in Arabic: values
  with ` cm` / ` pt`, the `width` axis, the cheque entry, and the support
  labels `Words line 1/2` and `Shift` (they were shown in English before).
  English details are always shown exactly as stored. Older mm entries are
  still worded. New key `detail.chequeValue` ("{bank}, {w} × {h} cm,
  {place}"), used by it and by the support "Changed:" line.
* Support view: the placement pictures reuse `placePicker` from
  `app/setup.js` (which draws `a4Art`), with the label
  `admin.support.place`; choosing Other bank keeps the size; the size is
  read on every input (`chequeSizeFromCm`), shown with one decimal, and an
  untouched size is never re-rounded. Only the box typed in is read (the
  old handler re-read every box of the row, which would have re-rounded the
  untouched ones to the 0.01 cm shown). The "Changed:" line and the unsaved
  check use `supportEdits` (`describeEdits` + the cheque). New exported pure
  helpers: `BANK_KEYS`, `withBank`, `chequeSizeFromCm`, `chequeRangeText`,
  `chequeLabel`, `supportEdits`, `readyText`, `supportModel`.
* The card's step 1 shows the "changed by admin" badge when the active
  template's `origin.changed` lists `cheque` (same rule as the positions:
  shown until the next save clears `origin`).
* New keys besides section 6: `admin.support.aria.w`, `admin.field.cheque`
  (400 `invalid_input` on `cheque`); `admin.support.colX/Y(Short)`,
  `aria.x/y`, `posHelp` and `admin.field.nudge` reworded to cm.
  `app.pos.mm` and `app.pos.mmValue` removed (no longer used).
* `admin/charts.js` keeps its own `svg()`: `test/analytics-ui.test.js`
  checks that file for `createElementNS`, and the plan marks the switch
  optional.
* Docs: SPEC revision 1.6, folder layout, 6.3.9 detail format, 9.6 support
  view and detail examples, S34; SECURITY S34 and accepted risk A20 (the
  `X-Layout` header carries no authority); DEPLOYMENT verify step 6 and a
  troubleshooting entry for `reload_required`.

---

fillmycheque · Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
For collaboration or licensing: info@gawad.dev
