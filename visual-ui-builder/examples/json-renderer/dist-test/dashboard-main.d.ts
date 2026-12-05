/**
 * Standalone dashboard example entry point.
 *
 * Shows the three dashboard components — <ui-kpi>, <ui-bar-chart> and
 * <ui-line-chart> — working together with the shared renderer and the generic
 * fetch -> map -> bind pipeline, without the builder application. A mock fetch
 * adapter injects a canned aggregate response whose rows are shaped like the
 * Schema-to-Entity aggregate endpoint (`created_at_month`, `sum_amount`,
 * `count`); the data source `mapping` projects them onto stable field names
 * that the components read via the renderer's default "rows" binding adapter.
 *
 * In production the mock fetch would be replaced by the browser's native fetch
 * (the default when no `fetchImpl` override is supplied), and the external API
 * endpoint must permit CORS — see README.
 */
export {};
//# sourceMappingURL=dashboard-main.d.ts.map