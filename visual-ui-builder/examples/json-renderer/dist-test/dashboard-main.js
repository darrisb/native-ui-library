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
import { ComponentRegistry } from "@visual-ui/core";
import { NativeComponentRegistry, registerBarChart, registerKpi, registerLineChart, } from "@visual-ui/components";
import { createRestFetchAdapter, DataSourceRuntime, renderComponent, } from "@visual-ui/renderer";
import dashboardDocument from "./dashboard-document.json";
const MOCK_RESPONSE = {
    data: {
        rows: [
            { created_at_month: "2025-07", sum_amount: 38120.5, count: 284 },
            { created_at_month: "2025-08", sum_amount: 41755.25, count: 301 },
            { created_at_month: "2025-09", sum_amount: 46210.75, count: 342 },
            { created_at_month: "2025-10", sum_amount: 44892.0, count: 327 },
            { created_at_month: "2025-11", sum_amount: 51034.5, count: 376 },
            { created_at_month: "2025-12", sum_amount: 55418.25, count: 401 },
        ],
    },
};
function createMockFetch() {
    return (async () => new Response(JSON.stringify(MOCK_RESPONSE), {
        status: 200,
        statusText: "OK",
        headers: { "Content-Type": "application/json" },
    }));
}
function showError(container, message) {
    container.innerHTML = "";
    const div = document.createElement("div");
    div.className = "error-message";
    div.setAttribute("role", "alert");
    const heading = document.createElement("h2");
    heading.textContent = "Dashboard render failed";
    const paragraph = document.createElement("p");
    paragraph.textContent = message;
    div.appendChild(heading);
    div.appendChild(paragraph);
    container.appendChild(div);
}
async function renderDashboard() {
    const container = document.getElementById("app");
    if (!container) {
        return;
    }
    const metadataRegistry = new ComponentRegistry();
    const nativeRegistry = new NativeComponentRegistry();
    registerKpi(metadataRegistry, nativeRegistry);
    registerBarChart(metadataRegistry, nativeRegistry);
    registerLineChart(metadataRegistry, nativeRegistry);
    // The default binding adapter registry already maps the "rows" target to the
    // data-bound-rows attribute contract the three components read.
    const fetchAdapter = createRestFetchAdapter({
        fetchImpl: createMockFetch(),
    });
    const runtime = new DataSourceRuntime({
        fetchAdapter,
        mode: "interactive",
    });
    for (const instance of dashboardDocument) {
        const element = renderComponent(instance, {
            metadataRegistry,
            nativeRegistry,
            mode: "interactive",
            dataSourceRuntime: runtime,
        });
        container.appendChild(element);
    }
}
renderDashboard().catch((error) => {
    const container = document.getElementById("app");
    if (container) {
        showError(container, error instanceof Error ? error.message : String(error));
    }
});
//# sourceMappingURL=dashboard-main.js.map