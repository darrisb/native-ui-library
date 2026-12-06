/**
 * Shared helpers that make chart shapes (bar rects, line point circles)
 * clickable/focusable when a chart's boolean `interactive` attribute is set.
 *
 * Every shape gets tabindex="0", role="button" and an aria-label, plus click
 * and keydown (Enter/Space) listeners that dispatch a bubbling, composed
 * `point-click` CustomEvent on the host chart element with the point's data in
 * the event detail, so pages can attach one listener per chart and drill down.
 *
 * Listeners are attached per shape during renderChart, which rebuilds the svg
 * children from scratch on every render, so re-rendering cannot duplicate them.
 */

/** Name of the event dispatched when a user activates a chart point. */
export const POINT_CLICK_EVENT = "point-click";

/** Event detail for a chart point activation. */
export interface ChartPointDetail {
  /** Raw value of the x field (e.g. "2026-03-01"), "" when there is none. */
  readonly category: string;
  /** Formatted category label shown on the axis (e.g. "Mar 2026"). */
  readonly label: string;
  /** Row field that produced the point's value. */
  readonly field: string;
  /** Numeric value of the point. */
  readonly value: number;
  /** Zero-based row index of the point in the data. */
  readonly index: number;
}

/** Options for makeChartPointInteractive: the detail plus the aria-label. */
export interface ChartPointOptions extends ChartPointDetail {
  /** Accessible name for the shape, normally the tooltip text. */
  readonly ariaLabel: string;
}

/**
 * Raw (unformatted) string of a row's x field; "" when the field is missing,
 * unset, or the row has no value for it. Mirrors categoryLabel's guards but
 * keeps the original value (e.g. "2026-03-01" instead of "Mar 2026").
 */
export function rawCategory(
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
  return String(raw);
}

/**
 * Turns one freshly created chart shape into a keyboard-focusable button that
 * dispatches `point-click` on the host chart element when clicked or activated
 * with Enter or Space. Call only for shapes that renderChart rebuilds on every
 * render; the old shape (and its listeners) is dropped with it.
 */
export function makeChartPointInteractive(
  host: HTMLElement,
  shape: Element,
  options: ChartPointOptions
): void {
  const detail: ChartPointDetail = {
    category: options.category,
    label: options.label,
    field: options.field,
    value: options.value,
    index: options.index,
  };

  shape.setAttribute("tabindex", "0");
  shape.setAttribute("role", "button");
  shape.setAttribute("aria-label", options.ariaLabel);

  const dispatchPointClick = (): void => {
    host.dispatchEvent(
      new CustomEvent(POINT_CLICK_EVENT, {
        bubbles: true,
        composed: true,
        detail,
      })
    );
  };

  shape.addEventListener("click", dispatchPointClick);
  shape.addEventListener("keydown", (event: Event) => {
    const key = (event as KeyboardEvent).key;
    if (key === "Enter" || key === " ") {
      event.preventDefault();
      dispatchPointClick();
    }
  });
}
