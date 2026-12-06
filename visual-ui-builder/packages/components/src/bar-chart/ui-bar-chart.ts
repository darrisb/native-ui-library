import {
  createValueAxis,
  drawValueAxisGrid,
  parseFormat,
  round,
  categoryLabel,
  SVG_NAMESPACE,
} from "../chart/axis.js";
import { applyChartStatus } from "../chart/state.js";
import {
  makeChartPointInteractive,
  rawCategory,
} from "../chart/interactive.js";
import { parseRows, toNumber, formatValue } from "../chart/chart-data.js";

const barChartStyles = `
:host {
  display: block;
}

[part="title"] {
  display: block;
  margin-bottom: 0.25rem;
  font-size: 0.875rem;
  font-weight: 600;
  color: var(--ui-bar-chart-title-color, var(--ui-color-foreground, #09090b));
  line-height: 1.5;
}

svg {
  display: block;
  width: 100%;
  height: auto;
}

.bar {
  fill: var(--ui-chart-1, #18181b);
}

.grid-line {
  stroke: var(--ui-bar-chart-grid-color, var(--ui-color-border, #e4e4e7));
  stroke-width: 1;
}

.baseline {
  stroke: var(--ui-bar-chart-baseline-color, var(--ui-color-border, #e4e4e7));
  stroke-width: 1;
}

.axis-label,
.category-label {
  fill: var(--ui-bar-chart-label-color, var(--ui-color-muted-foreground, #71717a));
  font-size: 11px;
}

.note {
  fill: var(--ui-bar-chart-note-color, var(--ui-color-muted-foreground, #71717a));
  font-size: 10px;
}

[part="status"] {
  display: block;
  padding: 2rem 0;
  font-size: 0.875rem;
  color: var(--ui-bar-chart-status-color, var(--ui-color-muted-foreground, #71717a));
  line-height: 1.5;
}

[part="error"] {
  display: block;
  margin-top: 0.25rem;
  font-size: 0.75rem;
  color: var(--ui-bar-chart-error-color, var(--ui-color-danger, #dc2626));
}

/* Interactive bars are focusable buttons; the attribute selector only ever
   matches rects when the component opts in via the interactive attribute. */
svg [role="button"] {
  cursor: pointer;
}

svg [role="button"]:hover,
svg [role="button"]:focus {
  opacity: 0.8;
}

svg [role="button"]:focus {
  outline: 2px solid var(--ui-bar-chart-focus-color, var(--ui-color-ring, #a1a1aa));
  outline-offset: 1px;
}
`;

/** Tooltip text for a bar; omits the category part when there is no label. */
function tooltipText(category: string, formatted: string): string {
  return category === "" ? formatted : `${category}: ${formatted}`;
}

/** Fixed drawing surface; the svg scales to the host width via viewBox. */
const VIEW_WIDTH = 600;
const VIEW_HEIGHT = 300;

/** Margins inside the viewBox: left for value labels, bottom for categories. */
const MARGIN_LEFT = 72;
const MARGIN_RIGHT = 16;
const MARGIN_TOP = 16;
const MARGIN_BOTTOM = 40;

/** Bar cap; extra rows are summarized with a "Showing N of M" note. */
const MAX_BARS = 24;

interface BarPoint {
  readonly category: string;
  readonly raw: string;
  readonly value: number;
  readonly index: number;
}

/**
 * Native Web Component that renders a vertical bar chart as SVG, for
 * dashboard tiles bound to data rows.
 *
 * Supported attributes:
 * - title:            visible title above the chart, also the svg aria-label
 * - x-field:          row field providing the category label of each bar
 * - y-field:          row field providing the numeric value of each bar
 * - format:           one of number, currency, or percent
 * - color:            CSS color used to fill the bars; without it the bars
 *                     use the --ui-chart-1 theme token (see the .bar rule)
 * - interactive:      boolean; when present every bar becomes a focusable
 *                     button that dispatches a bubbling, composed
 *                     "point-click" event with the point's data in detail
 * - data-bound-rows:  JSON array written by the binding adapter
 * - data-ds-status:   one of loading, ready, empty, error
 * - data-ds-error:    error message text shown when data-ds-status is "error"
 *
 * Rows are drawn in data order; rows whose y value is not a number (toNumber
 * returns null) are skipped. The value axis covers
 * niceTicks(min(0, smallest), max(0, largest)) so negative values render below
 * a baseline at 0. More than 24 rows keep the first 24 and show a
 * "Showing 24 of N" note. Loading, empty and error statuses show a placeholder
 * instead of the svg, like ui-kpi. Like every component in this package it
 * never fetches: data arrives through attributes written by the renderer's
 * binding adapter.
 */
export class UIBarChart extends HTMLElement {
  static get observedAttributes(): string[] {
    return [
      "title",
      "x-field",
      "y-field",
      "format",
      "color",
      "interactive",
      "data-bound-rows",
      "data-ds-status",
      "data-ds-error",
    ];
  }

  private readonly titleElement: HTMLSpanElement;
  private readonly statusElement: HTMLSpanElement;
  private readonly errorElement: HTMLSpanElement;
  private readonly svgElement: SVGElement;

  constructor() {
    super();

    const shadow = this.attachShadow({ mode: "open" });

    const style = document.createElement("style");
    style.textContent = barChartStyles;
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
  }

  private renderChart(): void {
    this.svgElement.style.display = "";
    this.svgElement.replaceChildren();

    const rows = parseRows(this.getAttribute("data-bound-rows"));
    // The bar cap applies to the input rows, so rows with invalid values
    // cannot push later rows past the limit.
    const rowCount = rows.length;
    const visibleRows = rowCount > MAX_BARS ? rows.slice(0, MAX_BARS) : rows;
    const xField = this.getAttribute("x-field");
    const yField = this.getAttribute("y-field");
    const format = parseFormat(this.getAttribute("format"));
    // Bars get their default color from the --ui-chart-1 token via the .bar
    // CSS rule; a color attribute overrides it with an inline style, since
    // SVG presentation attributes cannot hold var() chains.
    const colorAttribute = this.getAttribute("color");
    const interactive = this.getAttribute("interactive") !== null;

    // Rows stay in data order; rows without a numeric y value are skipped.
    const points: BarPoint[] = [];
    visibleRows.forEach((row, index) => {
      const value =
        yField === null || yField === "" ? null : toNumber(row[yField]);
      if (value === null) {
        return;
      }
      points.push({
        category: categoryLabel(row, xField),
        raw: rawCategory(row, xField),
        value,
        index,
      });
    });

    const truncated = rowCount > MAX_BARS;
    const bars = truncated ? points.slice(0, MAX_BARS) : points;

    const plotLeft = MARGIN_LEFT;
    const plotRight = VIEW_WIDTH - MARGIN_RIGHT;
    const plotTop = MARGIN_TOP;
    const plotBottom = VIEW_HEIGHT - MARGIN_BOTTOM;

    const axis = createValueAxis(
      points.map((point) => point.value),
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

    // One rect per bar in data order, hanging from the baseline so negative
    // values draw below it, plus its category label and hover tooltip.
    const band = (plotRight - plotLeft) / Math.max(bars.length, 1);
    const barWidth = Math.min(band * 0.6, 48);
    bars.forEach((point, index) => {
      const center = plotLeft + band * (index + 0.5);
      const valueY = yOf(point.value);
      const baselineY = yOf(0);
      const rect = document.createElementNS(SVG_NAMESPACE, "rect");
      rect.setAttribute("x", String(round(center - barWidth / 2)));
      rect.setAttribute("y", String(round(Math.min(valueY, baselineY))));
      rect.setAttribute("width", String(round(barWidth)));
      rect.setAttribute("height", String(round(Math.abs(valueY - baselineY))));
      rect.setAttribute("class", "bar");
      if (colorAttribute !== null && colorAttribute !== "") {
        rect.setAttribute("style", `fill: ${colorAttribute}`);
      }

      const tooltip = document.createElementNS(SVG_NAMESPACE, "title");
      // Tooltips always show the exact, full number even when the axis uses
      // compact tick labels.
      const tooltipLabel = tooltipText(
        point.category,
        formatValue(point.value, format, "USD", "exact")
      );
      tooltip.textContent = tooltipLabel;
      rect.appendChild(tooltip);

      if (interactive) {
        makeChartPointInteractive(this, rect, {
          category: point.raw,
          label: point.category,
          field: yField ?? "",
          value: point.value,
          index: point.index,
          ariaLabel: tooltipLabel,
        });
      }

      this.svgElement.appendChild(rect);

      const category = document.createElementNS(SVG_NAMESPACE, "text");
      category.setAttribute("x", String(round(center)));
      category.setAttribute("y", String(plotBottom + 16));
      category.setAttribute("text-anchor", "middle");
      category.setAttribute("class", "category-label");
      category.textContent = point.category;
      this.svgElement.appendChild(category);
    });

    if (truncated) {
      const note = document.createElementNS(SVG_NAMESPACE, "text");
      note.setAttribute("x", String(plotRight));
      note.setAttribute("y", String(MARGIN_TOP - 4));
      note.setAttribute("text-anchor", "end");
      note.setAttribute("class", "note");
      note.textContent = `Showing ${MAX_BARS} of ${rowCount}`;
      this.svgElement.appendChild(note);
    }
  }
}

export function registerUIBarChart(): void {
  if (typeof customElements === "undefined") {
    return;
  }

  if (!customElements.get("ui-bar-chart")) {
    customElements.define("ui-bar-chart", UIBarChart);
  }
}
