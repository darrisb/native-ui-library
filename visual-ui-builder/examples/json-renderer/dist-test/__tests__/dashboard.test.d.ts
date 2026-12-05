/**
 * Focused integration tests: the dashboard example — two KPI tiles, a bar
 * chart and a line chart bound to a canned Schema-to-Entity style aggregate
 * response through the generic fetch -> map -> bind pipeline.
 *
 * Verifies:
 *   - The dashboard document JSON renders kpi / bar-chart / line-chart
 *     instances through renderComponent with no builder modules involved.
 *   - The renderer's default "rows" binding adapter writes the mapped
 *     aggregate rows to the data-bound-rows attribute the components read.
 *   - The data source mapping projects the aggregate response fields
 *     (created_at_month, sum_amount, count) onto the component field names.
 *   - The dashboard example JSON survives serialize/import round-tripping and
 *     re-renders identically (export/import contract).
 *   - The dashboard entry point stays independent of the builder application.
 */
export {};
//# sourceMappingURL=dashboard.test.d.ts.map