import {
  formatValue,
  parseRows,
  toNumber,
  type ChartValueFormat,
  type ValueStyle,
} from "../chart/chart-data.js";

const kpiStyles = `
:host {
  display: block;
  --ui-kpi-label-color: #6b7280;
  --ui-kpi-label-font-size: 0.875rem;
  --ui-kpi-value-color: #111827;
  --ui-kpi-value-font-size: 2rem;
  --ui-kpi-value-font-weight: 600;
  --ui-kpi-error-color: #dc2626;
}

[part="label"] {
  display: block;
  font-size: var(--ui-kpi-label-font-size);
  color: var(--ui-kpi-label-color);
  line-height: 1.5;
}

[part="value"] {
  display: block;
  font-size: var(--ui-kpi-value-font-size);
  font-weight: var(--ui-kpi-value-font-weight);
  color: var(--ui-kpi-value-color);
  line-height: 1.2;
}

[part="error"] {
  display: block;
  margin-top: 0.25rem;
  font-size: 0.75rem;
  color: var(--ui-kpi-error-color);
}
`;

const EMPTY_VALUE = "\u2014";
const LOADING_VALUE = "\u2026";

function parseFormat(value: string | null): ChartValueFormat {
  if (value === "currency" || value === "percent") {
    return value;
  }
  return "number";
}

/**
 * Native Web Component that renders a single metric value with a label, for
 * dashboard tiles.
 *
 * Supported attributes:
 * - label:            visible label text above the value
 * - value:            static value shown as given when no bound rows apply
 * - value-field:      row field to read when data-bound-rows is present
 * - format:           one of number, currency, or percent (bound rows only)
 * - compact:          boolean; abbreviates large values (e.g. $1.5M) instead
 *                     of showing the exact figure (the default)
 * - data-bound-rows:  JSON array written by the binding adapter
 * - data-ds-status:   one of loading, ready, empty, error
 * - data-ds-error:    error message text shown when data-ds-status is "error"
 *
 * When value-field is set and data-bound-rows parses to at least one row, the
 * value is formatValue(toNumber(firstRow[value-field]), format) — exact by
 * default so the tile shows the full number, or compact notation when the
 * boolean compact attribute is present; otherwise the value attribute is
 * shown as given. Loading shows "…", error shows the data-ds-error text in
 * the error part, and empty or a missing value shows "—". Like every
 * component in this package it never fetches: data arrives through
 * attributes written by the renderer's binding adapter.
 */
export class UIKpi extends HTMLElement {
  static get observedAttributes(): string[] {
    return [
      "label",
      "value",
      "value-field",
      "format",
      "compact",
      "data-bound-rows",
      "data-ds-status",
      "data-ds-error",
    ];
  }

  private labelElement: HTMLSpanElement;
  private valueElement: HTMLSpanElement;
  private errorElement: HTMLSpanElement;

  constructor() {
    super();

    const shadow = this.attachShadow({ mode: "open" });

    const style = document.createElement("style");
    style.textContent = kpiStyles;
    shadow.appendChild(style);

    this.labelElement = document.createElement("span");
    this.labelElement.setAttribute("part", "label");
    shadow.appendChild(this.labelElement);

    this.valueElement = document.createElement("span");
    this.valueElement.setAttribute("part", "value");
    shadow.appendChild(this.valueElement);

    this.errorElement = document.createElement("span");
    this.errorElement.setAttribute("part", "error");
    shadow.appendChild(this.errorElement);
  }

  attributeChangedCallback(
    _name: string,
    _oldValue: string | null,
    _newValue: string | null,
  ): void {
    this.update();
  }

  connectedCallback(): void {
    this.update();
  }

  private update(): void {
    this.labelElement.textContent = this.getAttribute("label") ?? "";

    const status = this.getAttribute("data-ds-status");
    const errorText = this.getAttribute("data-ds-error");

    if (status === "loading") {
      this.valueElement.textContent = LOADING_VALUE;
      this.errorElement.textContent = "";
      return;
    }

    if (status === "error") {
      this.valueElement.textContent = EMPTY_VALUE;
      this.errorElement.textContent = errorText ?? "";
      return;
    }

    this.errorElement.textContent = "";

    if (status === "empty") {
      this.valueElement.textContent = EMPTY_VALUE;
      return;
    }

    this.valueElement.textContent = this.resolveValue();
  }

  private resolveValue(): string {
    const valueField = this.getAttribute("value-field");
    const rows = parseRows(this.getAttribute("data-bound-rows"));

    if (valueField !== null && valueField !== "" && rows.length > 0) {
      const numeric = toNumber(rows[0][valueField]);
      if (numeric === null) {
        return EMPTY_VALUE;
      }
      // Exact (the full number) unless the boolean compact attribute asks
      // for abbreviated values like $1.5M.
      const style: ValueStyle =
        this.getAttribute("compact") !== null ? "compact" : "exact";
      return formatValue(
        numeric,
        parseFormat(this.getAttribute("format")),
        "USD",
        style
      );
    }

    const value = this.getAttribute("value");
    if (value === null || value === "") {
      return EMPTY_VALUE;
    }
    return value;
  }
}

export function registerUIKpi(): void {
  if (typeof customElements === "undefined") {
    return;
  }

  if (!customElements.get("ui-kpi")) {
    customElements.define("ui-kpi", UIKpi);
  }
}
