/**
 * Shared axis, grid and coordinate helpers for the SVG chart components.
 *
 * Like {@link ./chart-data.ts} this module holds no component state: the
 * functions build SVG elements and scales that both ui-bar-chart and
 * ui-line-chart reuse so their axes render identically.
 */

import {
  formatCategory,
  granularityFromField,
  formatValue,
  niceTicks,
  type ChartValueFormat,
} from "./chart-data.js";

export const SVG_NAMESPACE = "http://www.w3.org/2000/svg";

/** Parses the `format` attribute, falling back to plain numbers. */
export function parseFormat(value: string | null): ChartValueFormat {
  if (value === "currency" || value === "percent") {
    return value;
  }
  return "number";
}

/** Rounds a coordinate so attribute strings stay short and stable. */
export function round(value: number): number {
  return Math.round(value * 100) / 100;
}

/** Resolves the category label for a row, or "" when there is nothing to show. */
export function categoryLabel(
  row: Record<string, unknown>,
  xField: string | null
): string {
  if (xField === null || xField === "") {
    return "";
  }
  const raw = row[xField];
  if (raw === undefined || raw === null || raw === "") {
    return "";
  }
  return formatCategory(raw, granularityFromField(xField));
}

/** Most category labels drawn on the x axis; denser data shows every nth. */
export const MAX_CATEGORY_LABELS = 12;

/**
 * Picks the row indexes that get a category label, at most `maxLabels` of
 * them: all indexes when the data fits, otherwise every nth index. The first
 * row is always labeled so the axis keeps its left edge.
 *
 * @param count     Number of rows on the x axis.
 * @param maxLabels Upper bound on labels (default {@link MAX_CATEGORY_LABELS}).
 */
export function categoryLabelIndices(
  count: number,
  maxLabels = MAX_CATEGORY_LABELS
): number[] {
  if (count <= 0) {
    return [];
  }
  if (count <= maxLabels) {
    return Array.from({ length: count }, (_unused, index) => index);
  }
  const step = Math.ceil(count / maxLabels);
  const indices: number[] = [];
  for (let index = 0; index < count; index += step) {
    indices.push(index);
  }
  return indices;
}

/**
 * A value axis computed from the chart's numeric values.
 *
 * The axis always includes 0 so positive and negative values share a
 * baseline; without numeric values the axis still renders around 0.
 */
export interface ValueAxis {
  /** Nice tick values covering the data range, ascending. */
  readonly ticks: number[];
  /** Maps a data value to a y coordinate between the plot's top and bottom. */
  yOf(value: number): number;
}

/**
 * Builds the shared value axis from the given numeric values.
 *
 * @param values    Every numeric value drawn on the chart, across all series.
 * @param plotTop   y coordinate of the top of the plot area.
 * @param plotBottom y coordinate of the bottom of the plot area.
 */
export function createValueAxis(
  values: readonly number[],
  plotTop: number,
  plotBottom: number
): ValueAxis {
  let smallest = Infinity;
  let largest = -Infinity;
  for (const value of values) {
    smallest = Math.min(smallest, value);
    largest = Math.max(largest, value);
  }
  const ticks = niceTicks(
    Math.min(0, smallest === Infinity ? 0 : smallest),
    Math.max(0, largest === -Infinity ? 0 : largest)
  );

  // Fall back to the raw range if niceTicks cannot produce a scale.
  const lo = ticks.length > 0 ? ticks[0] : Math.min(0, smallest);
  const hi = ticks.length > 0 ? ticks[ticks.length - 1] : Math.max(0, largest);
  const span = hi > lo ? hi - lo : 1;

  return {
    ticks,
    yOf: (value: number): number =>
      plotBottom - ((value - lo) / span) * (plotBottom - plotTop),
  };
}

export interface ValueAxisGridOptions {
  /** Value format used for the tick labels. */
  format: ChartValueFormat;
  /** Left edge of the plot area; grid lines and labels align to it. */
  left: number;
  /** Right edge of the plot area. */
  right: number;
}

/**
 * Draws a light horizontal grid line plus a compact-formatted value label per
 * tick; the line at 0 doubles as the baseline.
 */
export function drawValueAxisGrid(
  svg: SVGElement,
  axis: ValueAxis,
  options: ValueAxisGridOptions
): void {
  for (const tick of axis.ticks) {
    const y = round(axis.yOf(tick));
    const line = document.createElementNS(SVG_NAMESPACE, "line");
    line.setAttribute("x1", String(options.left));
    line.setAttribute("x2", String(options.right));
    line.setAttribute("y1", String(y));
    line.setAttribute("y2", String(y));
    line.setAttribute("class", tick === 0 ? "baseline" : "grid-line");
    svg.appendChild(line);

    const label = document.createElementNS(SVG_NAMESPACE, "text");
    label.setAttribute("x", String(options.left - 8));
    label.setAttribute("y", String(y + 4));
    label.setAttribute("text-anchor", "end");
    label.setAttribute("class", "axis-label");
    // Tick labels always use the compact style so one axis keeps a single
    // abbreviation style instead of mixing "$500,000.00" with "$1M".
    label.textContent = formatValue(tick, options.format, "USD", "compact");
    svg.appendChild(label);
  }
}
