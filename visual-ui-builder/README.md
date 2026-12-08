# Visual UI Builder

A framework-independent UI component library built with HTML, TypeScript, CSS, and native browser Web Components.

## Project Structure

```text
visual-ui-builder/
├── apps/
│   └── builder/          # Vite-based builder application
├── packages/
│   ├── core/             # Core types and utilities
│   ├── components/       # Native Web Components
│   └── renderer/         # Rendering and serialization logic
├── integrations/
│   ├── shopify/          # Future Shopify integration
│   └── wordpress/        # Future WordPress integration
```

## Getting Started

```bash
npm install
npm run dev
```

## Scripts

- `npm run dev` — Start the builder development server
- `npm run build` — Build all workspace packages
- `npm run typecheck` — Run TypeScript checks across workspaces
- `npm run dev:json-renderer` — Start the standalone JSON renderer example (serves `index.html`, `data-bound.html`, `dashboard.html` and `theme.html`)
- `npm run build:json-renderer` — Build the standalone JSON renderer example
- `npm run test:json-renderer` — Compile and run the JSON renderer example tests
- `npm run pack:packages` — Build the four packages and write their tarballs to `release/`

## Schema versions

Schema to Entity exposes a source's current version as `schemaVersion` from
`GET /api/data/{source}`. Pass those values to list-page generation through
`schemaVersions`; generated REST sources compare them with the
`X-Schema-Version` header returned by data endpoints.

## Schema graph list-page example

`npm run dev:schema-pages` runs a standalone, server-free example that turns a
two-source Schema to Entity graph into a working read-only Orders list with a
Customer relationship filter and pagination. See
[`examples/schema-pages/README.md`](examples/schema-pages/README.md) for mock
data details and instructions for connecting a running Schema to Entity server.

## Neutral theme

The library ships a neutral black-and-white theme in the style of shadcn/ui:
near-black on white, light gray borders, ~6px corners, almost no shadow, and
color only where it means something. `installNeutralTheme()` appends a single
`<style data-ui-theme="neutral">` with the tokens to the document head and
paints the page background and text from them:

```ts
import { installNeutralTheme } from "@visual-ui/components";

installNeutralTheme(); // once per page
```

The tokens are plain CSS custom properties on `:root`. Because custom
properties inherit into shadow roots, every component resolves its existing
`--ui-<component>-*` variables through a token and then a literal default —
for example
`var(--ui-button-primary-background, var(--ui-color-primary, #18181b))` — so
overriding a token themes every component, and overriding a component variable
still wins.

| Token group | Tokens | Purpose |
| ----------- | ------ | ------- |
| Surfaces | `--ui-color-background`, `--ui-color-foreground`, `--ui-color-muted`, `--ui-color-muted-foreground` | Page/card background, primary and secondary text |
| Lines | `--ui-color-border`, `--ui-color-input`, `--ui-color-ring` | Borders, input outlines, focus ring |
| Neutral actions | `--ui-color-primary`, `--ui-color-primary-foreground`, `--ui-color-secondary`, `--ui-color-secondary-foreground`, `--ui-color-accent` | Buttons, links, selection |
| Semantic | `--ui-color-success`, `--ui-color-warning`, `--ui-color-danger`, `--ui-color-info` — each with a `-foreground` and `-muted` companion | Badges, toasts, dialog confirm buttons; use these only for state |
| Charts | `--ui-chart-1` … `--ui-chart-5` | Bar/line series colors |
| Shape | `--ui-radius`, `--ui-font-family`, `--ui-font-size`, `--ui-shadow-sm` | Corners (~6px), typography, the only shadow |

### Dark mode

Set `data-theme="dark"` on `<html>` (or any element, to scope it) to swap the
token values; pages that follow the operating-system preference get the same
dark tokens automatically via `prefers-color-scheme` unless `data-theme="light"`
opts out:

```js
document.documentElement.setAttribute("data-theme", "dark");
```

`NEUTRAL_THEME_CSS` is exported for consumers that want to inline the token
block themselves.

## Components

All components are native Web Components with Shadow DOM; they never fetch.
Data arrives through attributes written by the renderer's binding adapters:
`data-bound-rows` (JSON array of mapped records) plus the data source status
attributes `data-ds-status` (`loading`, `ready`, `empty`, `error`) and
`data-ds-error`. When a component has a `rows` binding and the response body
is an object carrying a finite, non-negative `total` property (the shape
server-paged endpoints return, e.g. `{ items, total, limit, offset }`), the
data source runtime also writes `data-bound-total` on the element; a response
without one removes the attribute, so a stale total never survives a newer
response that lacks it.

### `<ui-badge>`

Small status pill (proposed, paid, overdue, …).

| Attribute | Description                                                                 |
| --------- | --------------------------------------------------------------------------- |
| `label`   | Visible text (rendered with `textContent`, never as HTML).                  |
| `tone`    | `neutral`, `success`, `warning`, `danger`, or `info` (default `neutral`).   |
| `variant` | `soft`, `solid`, or `outline` (default `soft`).                             |

### `<ui-table>`

Paginated, sortable data table with typed columns.

| Attribute         | Description                                                              |
| ----------------- | ------------------------------------------------------------------------ |
| `columns`         | JSON array of `{field, label, type?, options?}`; when absent, columns are derived from the keys of the first row. |
| `page-size`       | Rows per page for the pagination buttons (default 10).                    |
| `sort`            | Current sort order, e.g. `name` or `-name`.                              |
| `data-bound-rows` | JSON array written by the renderer's `rows` binding adapter.             |
| `data-bound-total` | Whole-number total row count, written by the renderer from the response envelope's `total` (a plain `total` attribute is also accepted, with `data-bound-total` winning). When the total is known, the pager shows a `Showing {first}–{last} of {total}` line between Previous and Next, and Next is disabled on the last page. |
| `data-ds-status`  | Data source lifecycle state: `loading`, `ready`, `empty`, `error`.       |
| `data-ds-error`   | Error message shown when `data-ds-status` is `error`.                    |

Each column's `type` selects one of the eight cell renderers; unknown values
fall back to `text`. The `options` object holds only the keys relevant to the
type:

| Cell type  | `options` keys | Rendering |
| ---------- | -------------- | --------- |
| `text`     | —              | Plain string via `textContent`. |
| `number`   | —              | Localized number, up to 2 decimals (`formatValue` `exact`). |
| `currency` | `currency` (ISO code, default `USD`) | Localized currency with 2 decimals. |
| `percent`  | —              | Ratio as a percentage, up to 1 decimal (`0.12` → `12%`). |
| `date`     | —              | Calendar dates use a strict `YYYY-MM-DD` round-trip; values with a time-of-day show hours and minutes. Unparseable values fall back to text. |
| `badge`    | `tones` (`{[value]: tone}`) | A `<ui-badge>` per cell; the tone map gives each value a semantic color. Falls back to text if `<ui-badge>` is not registered. |
| `link`     | `href` (template with `{field}` placeholders), `target` (`_self`/`_blank`) | An `<a>` whose href scheme is checked against `http`, `https`, and `mailto`; unsafe hrefs (e.g. `javascript:`) render as text. |
| `button`   | `label` (default: column label), `action` (default: column field) | A secondary `<ui-button>`; clicking it fires a `cell-action` event. |

Events:

- `sort-change` — bubbling, composed `CustomEvent` fired when a column header
  is clicked, with `detail {sort}` (`"field"`, then `"-field"` on a second
  click).
- `page-change` — bubbling, composed `CustomEvent` fired when Previous/Next is
  clicked, with `detail {offset, limit}`.
- `cell-action` — bubbling, composed `CustomEvent` fired when a `button` cell
  is clicked, with `detail {action, row, field}`.

## Dashboard components

### `<ui-kpi>`

Single metric value tile for dashboards.

| Attribute        | Description                                                              |
| ---------------- | ------------------------------------------------------------------------ |
| `label`          | Visible label text above the value.                                      |
| `value`          | Static value shown as given when no bound rows apply.                    |
| `value-field`    | Row field to read when `data-bound-rows` is present (first row wins).    |
| `format`         | One of `number`, `currency`, or `percent` (bound rows only).             |
| `data-bound-rows`| JSON array written by the renderer's `rows` binding adapter.             |
| `data-ds-status` | Data source lifecycle state: `loading`, `ready`, `empty`, `error`.       |
| `data-ds-error`  | Error message shown when `data-ds-status` is `error`.                    |

### `<ui-bar-chart>`

Vertical bar chart drawn as SVG.

| Attribute        | Description                                                              |
| ---------------- | ------------------------------------------------------------------------ |
| `title`          | Visible title above the chart, also the SVG `aria-label`.                |
| `x-field`        | Row field providing the category label of each bar.                      |
| `y-field`        | Row field providing the numeric value of each bar.                       |
| `format`         | One of `number`, `currency`, or `percent`.                               |
| `color`          | CSS color used to fill the bars (default `#2563eb`).                     |
| `interactive`    | Boolean; makes every bar focusable and clickable, firing `point-click`.  |
| `data-bound-rows`| JSON array written by the renderer's `rows` binding adapter.             |
| `data-ds-status` | Data source lifecycle state: `loading`, `ready`, `empty`, `error`.       |
| `data-ds-error`  | Error message shown when `data-ds-status` is `error`.                    |

### `<ui-line-chart>`

Multi-series line chart drawn as SVG.

| Attribute        | Description                                                              |
| ---------------- | ------------------------------------------------------------------------ |
| `title`          | Visible title above the chart, also the SVG `aria-label`.                |
| `x-field`        | Row field providing the category label of each point.                    |
| `y-fields`       | Comma-separated row fields; one line per field.                          |
| `format`         | One of `number`, `currency`, or `percent`.                               |
| `interactive`    | Boolean; makes every point focusable and clickable, firing `point-click`. |
| `data-bound-rows`| JSON array written by the renderer's `rows` binding adapter.             |
| `data-ds-status` | Data source lifecycle state: `loading`, `ready`, `empty`, `error`.       |
| `data-ds-error`  | Error message shown when `data-ds-status` is `error`.                    |

### Clickable charts (`point-click`)

When a chart's boolean `interactive` attribute is present, every bar
(`<ui-bar-chart>`) or point circle (`<ui-line-chart>`) becomes keyboard-focusable
(`tabindex="0"`, `role="button"`, and an `aria-label`) and dispatches a bubbling,
composed `point-click` `CustomEvent` on the host element when clicked or
activated with Enter or Space. Attach one listener per chart to drill down:

```ts
chart.addEventListener("point-click", (event) => {
  const { category, label, field, value, index } = event.detail;
  showToast(`${label}: ${value}`);
});
```

`detail` carries `category` (raw x value), `label` (formatted axis label),
`field` (the y field), `value` (numeric value), and `index` (zero-based row
index).

### Dialogs (`ui-dialog`, `confirmDialog`)

`<ui-dialog>` is a modal panel with a backdrop; its boolean `open` attribute
shows and hides it, and it fires `dialog-confirm` / `dialog-cancel` (bubbling,
composed) from its buttons, Escape, or backdrop click.

| Attribute        | Description                                                     |
| ---------------- | --------------------------------------------------------------- |
| `open`           | Boolean; shows the dialog and moves focus into it.              |
| `heading`        | Title text.                                                     |
| `message`        | Body text.                                                      |
| `confirm-label`  | Confirm button text (default `Confirm`).                        |
| `cancel-label`   | Cancel button text (default `Cancel`).                          |
| `tone`           | `default` or `danger`; `danger` makes the confirm button red.    |

`confirmDialog()` opens one on `document.body` and returns a `Promise<boolean>`
that resolves `true` on confirm and `false` on cancel/close, removing the dialog
afterwards:

```ts
import { confirmDialog } from "@visual-ui/components";

if (await confirmDialog({ heading: "Delete?", tone: "danger" })) {
  // confirmed
}
```

### Toasts (`ui-toaster`, `showToast`)

`<ui-toaster>` is an invisible host on `document.body` that stacks toast
notifications in a corner. `showToast()` creates one toaster on first use,
queues a message, and returns its id.

```ts
import { showToast } from "@visual-ui/components";

showToast("Saved", { tone: "success", duration: 4000 });
```

| Option       | Description                                                            |
| ------------ | ---------------------------------------------------------------------- |
| `tone`       | `neutral`, `success`, `warning`, `danger`, or `info` (default `neutral`). |
| `duration`   | Auto-dismiss delay in milliseconds (default 4000; `0` keeps it open).   |

### Value formatting (`formatValue`)

`<ui-kpi>`, `<ui-bar-chart>` and `<ui-line-chart>` share the `formatValue`
helper, which takes a `format` (`number`, `currency` or `percent`) and a
`style`:

| Style      | Behaviour                                                                                                      | Example                      |
| ---------- | -------------------------------------------------------------------------------------------------------------- | ---------------------------- |
| `exact`    | The default. Always shows the full number: up to 2 decimals for `number` and `currency`, 1 for `percent`.        | `18368749.06` → `$18,368,749.06` |
| `compact`  | Plain values below 1,000; compact notation (`K`/`M`) at or above 1,000, with up to 3 significant digits. Compact currency below 1,000 drops the exact style's forced decimals — `0` → `$0`, `12.5` → `$12.5`, at most 1 decimal — while `number` and `percent` are unchanged. | `18400` → `18.4K`, `1500000` → `$1.5M`, `0` → `$0` |

Tooltips and KPI tile values use the `exact` style (the default) so users can
read the precise figure; chart axis tick labels use the `compact` style so a
single axis keeps one abbreviation style instead of mixing `$500,000.00` with
`$1M`.

### Dashboard example

The three dashboard components work together in the standalone JSON renderer
example: `examples/json-renderer/dashboard.html` renders two KPI tiles, a bar
chart and a line chart fed by rows shaped like the Schema-to-Entity aggregate
response (`created_at_month`, `sum_amount`, `count`). See
`examples/json-renderer/README.md` for details.

### Theme showcase

`examples/json-renderer/theme.html` shows the neutral theme and every newer
component working together: a light/dark toggle that sets `data-theme` on
`<html>`, buttons in each variant, a card with an input and a dropdown, badges
in every tone, a table using all eight cell types with sample rows, an
interactive bar chart that shows a toast on `point-click`, and a button that
opens `confirmDialog`. It calls `installNeutralTheme()` and
`registerNativeComponents()` directly — no JSON document or renderer involved.

Run it with `npm run dev:json-renderer` and open
`http://localhost:5174/theme.html`. The page is built by
`examples/json-renderer/theme-main.ts`.
