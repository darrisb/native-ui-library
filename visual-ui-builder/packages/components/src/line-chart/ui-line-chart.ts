import {
  createValueAxis,
  drawValueAxisGrid,
  categoryLabel,
  categoryLabelIndices,
  parseFormat,
  round,
  SVG_NAMESPACE,
} from "../chart/axis.js";
import { applyChartStatus } from "../chart/state.js";
import {
  makeChartPointInteractive,
  rawCategory,
} from "../chart/interactive.js";
import { formatValue, parseRows, toNumber } from "../chart/chart-data.js";

const lineChartStyles = `
:host {
  display: block;
}

[part="title"] {
  display: block;
  margin-bottom: 0.25rem;
  font-size: 0.875rem;
  font-weight: 600;
  color: var(--ui-line-chart-title-color, var(--ui-color-foreground, #09090b));
  line-height: 1.5;
}

svg {
  display: block;
  width: 100%;
  height: auto;
}

.grid-line {
  stroke: var(--ui-line-chart-grid-color, var(--ui-color-border, #e4e4e7));
  stroke-width: 1;
}

.baseline {
  stroke: var(--ui-line-chart-baseline-color, var(--ui-color-border, #e4e4e7));
  stroke-width: 1;
}

.axis-label,
.category-label {
  fill: var(--ui-line-chart-label-color, var(--ui-color-muted-foreground, #71717a));
  font-size: 11px;
}

.line {
  fill: none;
  stroke-width: 2;
  stroke-linecap: round;
  stroke-linejoin: round;
}

[part="legend"] {
  display: flex;
  flex-wrap: wrap;
  gap: 0.75rem;
  margin-top: 0.5rem;
  font-size: 0.75rem;
  color: var(--ui-line-chart-legend-color, var(--ui-color-muted-foreground, #71717a));
  line-height: 1.5;
}

[part="legend-item"] {
  display: inline-flex;
  align-items: center;
  gap: 0.375rem;
}

.legend-swatch {
  display: inline-block;
  width: 0.75rem;
  height: 0.75rem;
  border-radius: 2px;
}

[part="status"] {
  display: block;
  padding: 2rem 0;
  font-size: 0.875rem;
  color: var(--ui-line-chart-status-color, var(--ui-color-muted-foreground, #71717a));
  line-height: 1.5;
}

[part="error"] {
  display: block;
  margin-top: 0.25rem;
  font-size: 0.75rem;
  color: var(--ui-line-chart-error-color, var(--ui-color-danger, #dc2626));
}

/* Interactive points are focusable buttons; the attribute selector only ever
   matches circles when the component opts in via the interactive attribute. */
svg [role="button"] {
  cursor: pointer;
}

svg [role="button"]:hover,
svg [role="button"]:focus {
  opacity: 0.8;
}

svg [role="button"]:focus {
  outline: 2px solid var(--ui-line-chart-focus-color, var(--ui-color-ring, #a1a1aa));
  outline-offset: 1px;
}
`;

/** Fixed drawing surface; the svg scales to the host width via viewBox. */
const VIEW_WIDTH = 600;
const VIEW_HEIGHT = 300;

/** Margins inside the viewBox: left for value labels, bottom for categories. */
const MARGIN_LEFT = 72;
const MARGIN_RIGHT = 16;
const MARGIN_TOP = 16;
const MARGIN_BOTTOM = 40;

/**
 * Line colors, assigned to the y fields in order and cycled when exhausted.
 * Each entry resolves through its --ui-chart-N theme token, falling back to
 * the literal color when the token is unset; the chains are applied through
 * style attributes because SVG presentation attributes cannot hold var().
 */
const LINE_COLORS = [
  "var(--ui-chart-1, #2563eb)",
  "var(--ui-chart-2, #16a34a)",
  "var(--ui-chart-3, #9333ea)",
  "var(--ui-chart-4, #ea580c)",
  "var(--ui-chart-5, #0891b2)",
] as const;

/** Tooltip text for a point: "category, field: value"; the category part is
 * omitted when the row has no label. */
function tooltipText(
  category: string,
  field: string,
  formatted: string
): string {
  return category === ""
    ? `${field}: ${formatted}`
    : `${category}, ${field}: ${formatted}`;
}

/**
 * Native Web Component that renders a line chart as SVG, for dashboard tiles
 * bound to data rows.
 *
 * Supported attributes:
 * - title:            visible title above the chart, also the svg aria-label
 * - x-field:          row field providing the category label of each point
 * - y-fields:         comma-separated row fields, one line per field
 * - format:           one of number, currency, or percent
 * - interactive:      boolean; when present every point becomes a focusable
 *                     button that dispatches a bubbling, composed
 *                     "point-click" event with the point's data in detail
 * - data-bound-rows:  JSON array written by the binding adapter
 * - data-ds-status:   one of loading, ready, empty, error
 * - data-ds-error:    error message text shown when data-ds-status is "error"
 *
 * Points are evenly spaced along x in data order; each y field draws one
 * <path> joining its numeric points, broken wherever its value is missing
 * (toNumber returns null), with a small circle and a "category, field: value"
 * tooltip at every drawn point. Lines take colors from the --ui-chart-1 to
 * --ui-chart-5 theme palette in order (with literal fallbacks), and a legend
 * lists the fields once there are two or more lines. At
 * most 12 category labels are drawn on the x axis, every nth label when there
 * are more points. Loading, empty and error statuses show a placeholder
 * instead of the svg, like ui-bar-chart. Like every component in this package
 * it never fetches: data arrives through attributes written by the renderer's
 * binding adapter.
 */
export class UILineChart extends HTMLElement {
  static get observedAttributes(): string[] {
    return [
      "title",
      "x-field",
      "y-fields",
      "format",
      "interactive",
      "data-bound-rows",
      "data-ds-status",
      "data-ds-error",
    ];
  }

  private readonly titleElement: HTMLSpanElement;
  private readonly legendElement: HTMLDivElement;
  private readonly statusElement: HTMLSpanElement;
  private readonly errorElement: HTMLSpanElement;
  private readonly svgElement: SVGElement;

  constructor() {
    super();

    const shadow = this.attachShadow({ mode: "open" });

    const style = document.createElement("style");
    style.textContent = lineChartStyles;
    shadow.appendChild(style);

    this.titleElement = document.createElement("span");
    this.titleElement.setAttribute("part", "title");
    shadow.appendChild(this.titleElement);

    this.svgElement = document.createElementNS(
      SVG_NAMESPACE,
      "svg"
    ) as SVGElement;
    this.svgElement.setAttribute("viewBox", `0 0 ${VIEW_WIDTH} ${VIEW_HEIGHT}`);
    this.svgElement.setAttribute("width", "100%");
    this.svgElement.setAttribute("role", "img");
    this.svgElement.setAttribute("aria-label", "");
    shadow.appendChild(this.svgElement);

    this.legendElement = document.createElement("div");
    this.legendElement.setAttribute("part", "legend");
    shadow.appendChild(this.legendElement);

    this.statusElement = document.createElement("span");
    this.statusElement.setAttribute("part", "status");
    shadow.appendChild(this.statusElement);

    this.errorElement = document.createElement("span");
    this.errorElement.setAttribute("part", "error");
    shadow.appendChild(this.errorElement);
  }

  attributeChangedCallback(
    _name: string,
    _oldValue: string | null,
    _newValue: string | null
  ): void {
    this.update();
  }

  connectedCallback(): void {
    this.update();
  }

  private update(): void {
    const title = this.getAttribute("title") ?? "";
    this.titleElement.textContent = title;
    this.svgElement.setAttribute("aria-label", title);

    const shouldRender = applyChartStatus({
      element: this,
      statusElement: this.statusElement,
      errorElement: this.errorElement,
      hideChart: () => this.clearChart(),
    });

    if (shouldRender) {
      this.renderChart();
    }
  }

  /** Hides the svg and drops its contents while a status replaces it. */
  private clearChart(): void {
    this.svgElement.style.display = "none";
    this.svgElement.replaceChildren();
    this.legendElement.replaceChildren();
    this.legendElement.style.display = "none";
  }

  /** Parses the comma-separated y-fields attribute into field names. */
  private yFields(): string[] {
    const raw = this.getAttribute("y-fields");
    if (raw === null) {
      return [];
    }
    return raw
      .split(",")
      .map((field) => field.trim())
      .filter((field) => field !== "");
  }

  private renderChart(): void {
    this.svgElement.style.display = "";
    this.svgElement.replaceChildren();

    const rows = parseRows(this.getAttribute("data-bound-rows"));
    const fields = this.yFields();
    const xField = this.getAttribute("x-field");
    const format = parseFormat(this.getAttribute("format"));
    const interactive = this.getAttribute("interactive") !== null;

    this.renderLegend(fields);

    // Every row takes an x slot in data order, even when a field's value is
    // missing there, so all lines stay aligned on the same category grid.
    const rowCount = rows.length;
    const plotLeft = MARGIN_LEFT;
    const plotRight = VIEW_WIDTH - MARGIN_RIGHT;
    const xOf = (index: number): number =>
      rowCount <= 1
        ? (plotLeft + plotRight) / 2
        : plotLeft + ((plotRight - plotLeft) * index) / (rowCount - 1);

    interface LinePoint {
      readonly index: number;
      readonly x: number;
      readonly value: number;
      readonly category: string;
    }

    // One point list per field, in data order, skipping missing values.
    const lines: LinePoint[][] = fields.map((field) => {
      const points: LinePoint[] = [];
      for (let index = 0; index < rowCount; index++) {
        const value = toNumber(rows[index][field]);
        if (value === null) {
          continue;
        }
        points.push({
          index,
          x: xOf(index),
          value,
          category: categoryLabel(rows[index], xField),
        });
      }
      return points;
    });

    const plotTop = MARGIN_TOP;
    const plotBottom = VIEW_HEIGHT - MARGIN_BOTTOM;

    const axis = createValueAxis(
      lines.flat().map((point) => point.value),
      plotTop,
      plotBottom
    );
    const { yOf } = axis;

    // Light horizontal grid line plus a formatted value label per tick; the
    // line at 0 doubles as the baseline.
    drawValueAxisGrid(this.svgElement, axis, {
      format,
      left: plotLeft,
      right: plotRight,
    });

    // One <path> per field; a missing value starts a new segment so gaps
    // visibly break the line.
    fields.forEach((field, fieldIndex) => {
      const color = LINE_COLORS[fieldIndex % LINE_COLORS.length];

      let d = "";
      let drawing = false;
      for (let index = 0; index < rowCount; index++) {
        const value = toNumber(rows[index][field]);
        if (value === null) {
          drawing = false;
          continue;
        }
        d += `${drawing ? " L" : "M"} ${round(xOf(index))} ${round(
          yOf(value)
        )}`;
        drawing = true;
      }

      // One path per y-field, even when every value is missing so the path
      // stays drawable but empty.
      const path = document.createElementNS(SVG_NAMESPACE, "path");
      path.setAttribute("d", d);
      path.setAttribute("style", `stroke: ${color}`);
      path.setAttribute("class", "line");
      this.svgElement.appendChild(path);

      // A small circle at every drawn point, with a hover tooltip.
      for (const point of lines[fieldIndex]) {
        const circle = document.createElementNS(SVG_NAMESPACE, "circle");
        circle.setAttribute("cx", String(round(point.x)));
        circle.setAttribute("cy", String(round(yOf(point.value))));
        circle.setAttribute("r", "3");
        circle.setAttribute("style", `fill: ${color}`);

        const tooltip = document.createElementNS(SVG_NAMESPACE, "title");
        // Tooltips always show the exact, full number even when the axis
        // uses compact tick labels.
        const tooltipLabel = tooltipText(
          point.category,
          field,
          formatValue(point.value, format, "USD", "exact")
        );
        tooltip.textContent = tooltipLabel;
        circle.appendChild(tooltip);

        if (interactive) {
          makeChartPointInteractive(this, circle, {
            category: rawCategory(rows[point.index], xField),
            label: point.category,
            field,
            value: point.value,
            index: point.index,
            ariaLabel: tooltipLabel,
          });
        }

        this.svgElement.appendChild(circle);
      }
    });

    // At most 12 category labels on the x axis; every nth label when the
    // data is denser.
    for (const index of categoryLabelIndices(rowCount)) {
      const label = categoryLabel(rows[index], xField);
      if (label === "") {
        continue;
      }
      const text = document.createElementNS(SVG_NAMESPACE, "text");
      text.setAttribute("x", String(round(xOf(index))));
      text.setAttribute("y", String(plotBottom + 16));
      text.setAttribute("text-anchor", "middle");
      text.setAttribute("class", "category-label");
      text.textContent = label;
      this.svgElement.appendChild(text);
    }
  }

  /**
   * Rebuilds the legend from the y fields; visible only with two or more
   * lines, since a single line needs no color key.
   */
  private renderLegend(fields: string[]): void {
    this.legendElement.replaceChildren();
    const visible = fields.length >= 2;
    this.legendElement.style.display = visible ? "" : "none";
    if (!visible) {
      return;
    }

    fields.forEach((field, index) => {
      const item = document.createElement("span");
      item.setAttribute("part", "legend-item");

      const swatch = document.createElement("span");
      swatch.setAttribute("class", "legend-swatch");
      swatch.setAttribute(
        "style",
        `background: ${LINE_COLORS[index % LINE_COLORS.length]}`
      );

      const name = document.createElement("span");
      name.textContent = field;

      item.appendChild(swatch);
      item.appendChild(name);
      this.legendElement.appendChild(item);
    });
  }
}

export function registerUILineChart(): void {
  if (typeof customElements === "undefined") {
    return;
  }

  if (!customElements.get("ui-line-chart")) {
    customElements.define("ui-line-chart", UILineChart);
  }
}
