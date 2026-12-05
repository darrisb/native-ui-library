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
- `npm run dev:json-renderer` — Start the standalone JSON renderer example (serves `index.html`, `data-bound.html` and `dashboard.html`)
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

## Components

All components are native Web Components with Shadow DOM; they never fetch.
Data arrives through attributes written by the renderer's binding adapters:
`data-bound-rows` (JSON array of mapped records) plus the data source status
attributes `data-ds-status` (`loading`, `ready`, `empty`, `error`) and
`data-ds-error`.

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
| `data-bound-rows`| JSON array written by the renderer's `rows` binding adapter.             |
| `data-ds-status` | Data source lifecycle state: `loading`, `ready`, `empty`, `error`.       |
| `data-ds-error`  | Error message shown when `data-ds-status` is `error`.                    |

### Value formatting (`formatValue`)

`<ui-kpi>`, `<ui-bar-chart>` and `<ui-line-chart>` share the `formatValue`
helper, which takes a `format` (`number`, `currency` or `percent`) and a
`style`:

| Style      | Behaviour                                                                                                      | Example                      |
| ---------- | -------------------------------------------------------------------------------------------------------------- | ---------------------------- |
| `exact`    | The default. Always shows the full number: up to 2 decimals for `number` and `currency`, 1 for `percent`.        | `18368749.06` → `$18,368,749.06` |
| `compact`  | Plain values below 1,000; compact notation (`K`/`M`) at or above 1,000, with up to 3 significant digits.         | `18400` → `18.4K`, `1500000` → `$1.5M` |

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
