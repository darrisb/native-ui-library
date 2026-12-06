import { formatValue, toNumber } from "../chart/chart-data.js";
import { extractUrlScheme } from "@visual-ui/core";
import type { TableColumn, TableCellType } from "@visual-ui/core";

/**
 * Cell rendering for typed table columns.
 *
 * The functions here take a `document`-like object instead of using the
 * global `document`, so they can be exercised against a fake DOM in tests.
 * Text cells are returned as plain strings (the fake DOM has no text-node
 * constructor); the caller assigns them via `textContent`, never `innerHTML`.
 * Element cells (badge, link, button) are built with `createElement` plus
 * `setAttribute`/`textContent` only — consumer data never becomes markup.
 */

/** A row record as bound by the renderer (values of any shape). */
export type TableRowRecord = Record<string, unknown>;

/** The minimal document surface cell rendering needs. */
export type CellDocument = Pick<Document, "createElement">;

/** Column types that render numeric content and are right-aligned. */
const NUMERIC_CELL_TYPES: readonly TableCellType[] = [
  "number",
  "currency",
  "percent",
];

/** Schemes a link cell may use; anything else renders as plain text. */
const SAFE_CELL_SCHEMES: readonly string[] = ["http", "https", "mailto"];

/** Strict calendar-date pattern: YYYY-MM-DD. */
const ISO_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Time-of-day marker used to decide whether to show hours and minutes. */
const TIME_PATTERN = /\d{1,2}:\d{2}/;

/** Trailing UTC designator or ±HH(:)?MM offset used to decide the time zone. */
const ZONE_SUFFIX_PATTERN = /(?:Z|[+-]\d{2}:?\d{2})$/;

/** String form of a cell value; `null` and `undefined` become "". */
export function cellText(value: unknown): string {
  if (value === null || value === undefined) {
    return "";
  }
  return String(value);
}

/** Whether the column renders numeric content (right-aligned). */
export function isNumericColumn(column: TableColumn): boolean {
  return (
    column.type !== undefined && NUMERIC_CELL_TYPES.includes(column.type)
  );
}

/**
 * Reports whether a fully built href is safe to put on a link cell.
 *
 * All whitespace and control characters are stripped first (browsers ignore
 * them when parsing schemes, and an obfuscated payload such as
 * `java\nscript:` must not slip through), then the scheme is extracted.
 * Relative URLs (no scheme) and http, https, and mailto are allowed;
 * everything else — including javascript:, data:, and tel: — is rejected.
 */
export function isSafeCellHref(href: string): boolean {
  const stripped = href.replace(/[\s\u0000-\u001f]+/g, "");
  const scheme = extractUrlScheme(stripped);
  return scheme === null || SAFE_CELL_SCHEMES.includes(scheme);
}

/**
 * Builds a link href by replacing `{field}` placeholders in the template
 * with the URL-encoded row value of that field. Missing or null row values
 * become the empty string.
 */
export function buildCellHref(template: string, row: TableRowRecord): string {
  return template.replace(/\{([^{}]*)\}/g, (_match, key: string) =>
    encodeURIComponent(cellText(row[key])),
  );
}

/**
 * Formats a value for a number, currency, or percent column using the exact
 * style. Returns `null` when the value is not numeric or the formatter
 * rejects it (e.g. an unassigned currency code), so callers can fall back
 * to plain text.
 */
function formatNumericCell(
  value: unknown,
  type: "number" | "currency" | "percent",
  currency: string,
): string | null {
  const numeric = toNumber(value);
  if (numeric === null) {
    return null;
  }
  try {
    return formatValue(numeric, type, currency, "exact");
  } catch {
    return null;
  }
}

/**
 * Formats a date cell value. Calendar dates (`YYYY-MM-DD`) render without
 * time in UTC so they never shift across time zones. Values with a
 * time-of-day show hours and minutes; values carrying an explicit UTC
 * designator or offset are formatted in UTC, everything else in the local
 * time zone. Non-parseable values return `null` for a text fallback.
 */
function formatDateCell(value: unknown): string | null {
  const raw = cellText(value);
  const trimmed = raw.trim();
  if (trimmed === "") {
    return null;
  }

  const strict = ISO_DATE_PATTERN.exec(trimmed);
  if (strict !== null) {
    const year = Number(strict[1]);
    const month = Number(strict[2]);
    const day = Number(strict[3]);
    const date = new Date(Date.UTC(year, month - 1, day));
    // Round-trip check rejects impossible calendar dates such as 2026-02-30.
    // Do not fall through to the lenient Date parser for them: it rolls the
    // value over to a valid day (2026-03-02), silently changing the date.
    if (
      date.getUTCFullYear() !== year ||
      date.getUTCMonth() !== month - 1 ||
      date.getUTCDate() !== day
    ) {
      return null;
    }
    return new Intl.DateTimeFormat("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
      timeZone: "UTC",
    }).format(date);
  }

  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) {
    return null;
  }

  const options: Intl.DateTimeFormatOptions = {
    month: "short",
    day: "numeric",
    year: "numeric",
  };
  if (TIME_PATTERN.test(trimmed)) {
    options.hour = "numeric";
    options.minute = "2-digit";
  }
  if (ZONE_SUFFIX_PATTERN.test(trimmed)) {
    options.timeZone = "UTC";
  }
  return new Intl.DateTimeFormat("en-US", options).format(parsed);
}

/**
 * Renders the content of one cell for the given column and row.
 *
 * Returns a plain string for text-like results (assigned via `textContent`
 * by the caller) or an element for badge, link, and button cells. Unknown
 * or missing column types fall back to text, as do non-numeric values in
 * numeric columns, non-parseable dates, badge cells when `<ui-badge>` is
 * not registered, and links whose href is missing or unsafe.
 */
export function renderCellContent(
  doc: CellDocument,
  column: TableColumn,
  row: TableRowRecord,
): Element | string {
  const value = row[column.field];
  const options = column.options;

  switch (column.type) {
    case "number":
    case "currency":
    case "percent": {
      const formatted = formatNumericCell(
        value,
        column.type,
        options?.currency ?? "USD",
      );
      return formatted ?? cellText(value);
    }

    case "date": {
      const formatted = formatDateCell(value);
      return formatted ?? cellText(value);
    }

    case "badge": {
      // The badge element must be registered on the page; otherwise the
      // cell degrades to plain text instead of rendering an unknown tag.
      if (
        typeof customElements === "undefined" ||
        customElements.get("ui-badge") === undefined
      ) {
        return cellText(value);
      }
      const badge = doc.createElement("ui-badge");
      const label = cellText(value);
      badge.setAttribute("label", label);
      // Own-property lookup only: a value like "constructor" must not pick up
      // Object.prototype members from the tones map.
      const tones = options?.tones;
      const tone =
        tones !== undefined && Object.prototype.hasOwnProperty.call(tones, label)
          ? tones[label]
          : undefined;
      badge.setAttribute("tone", tone ?? "neutral");
      return badge;
    }

    case "link": {
      const template = options?.href;
      if (template === undefined || template === "") {
        return cellText(value);
      }
      const href = buildCellHref(template, row).trim();
      if (!isSafeCellHref(href)) {
        return cellText(value);
      }
      const link = doc.createElement("a");
      link.setAttribute("href", href);
      if (options?.target === "_blank") {
        link.setAttribute("target", "_blank");
        link.setAttribute("rel", "noopener noreferrer");
      }
      link.textContent = cellText(value);
      return link;
    }

    case "button": {
      const button = doc.createElement("ui-button");
      button.setAttribute("label", options?.label ?? column.label);
      button.setAttribute("variant", "secondary");
      button.addEventListener("click", (event: Event) => {
        // The cell button must not trigger the row's own handlers (e.g. a
        // row click that navigates); it only reports the cell action.
        event.stopPropagation();
        button.dispatchEvent(
          new CustomEvent("cell-action", {
            bubbles: true,
            composed: true,
            detail: {
              action: options?.action ?? column.field,
              row,
              field: column.field,
            },
          }),
        );
      });
      return button;
    }

    default:
      // "text", absent type, or any unrecognized type: plain text.
      return cellText(value);
  }
}