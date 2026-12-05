/**
 * Shared data-source status handling for the chart components.
 *
 * Charts never fetch: the renderer's binding adapter writes the
 * `data-ds-status` and `data-ds-error` attributes, and the component shows a
 * placeholder or its own error text instead of the chart while the data
 * source is loading, empty or failed.
 */

/** Placeholder shown for empty data and errors. */
export const EMPTY_VALUE = "\u2014";
/** Placeholder shown while data is loading. */
export const LOADING_VALUE = "\u2026";

export interface ChartStatusSource {
  getAttribute(name: string): string | null;
}

export interface ChartStatusOptions {
  /** The component, read for its data-ds-status and data-ds-error attributes. */
  element: ChartStatusSource;
  /** Placeholder part that receives the loading or empty marker. */
  statusElement: { textContent: string };
  /** Error part that receives the data-ds-error text. */
  errorElement: { textContent: string };
  /** Hides the chart content while a placeholder replaces it. */
  hideChart: () => void;
}

/**
 * Applies the data-source status to the placeholder parts.
 *
 * Loading shows "…", error shows "—" plus the data-ds-error text, and empty
 * shows "—"; every non-ready status calls {@link ChartStatusOptions.hideChart}.
 * Returns `true` only for a ready (or unset) status, meaning the caller
 * should render the chart.
 */
export function applyChartStatus(options: ChartStatusOptions): boolean {
  const status = options.element.getAttribute("data-ds-status");
  const errorText = options.element.getAttribute("data-ds-error");

  options.errorElement.textContent = "";

  if (status === "loading") {
    options.statusElement.textContent = LOADING_VALUE;
    options.hideChart();
    return false;
  }

  if (status === "error") {
    options.statusElement.textContent = EMPTY_VALUE;
    options.errorElement.textContent = errorText ?? "";
    options.hideChart();
    return false;
  }

  if (status === "empty") {
    options.statusElement.textContent = EMPTY_VALUE;
    options.hideChart();
    return false;
  }

  options.statusElement.textContent = "";
  return true;
}
