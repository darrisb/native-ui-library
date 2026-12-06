/** The cell rendering kinds a table column may declare. */
export type TableCellType =
  | "text"
  | "number"
  | "currency"
  | "percent"
  | "date"
  | "badge"
  | "link"
  | "button";

/** Valid cell types, in declaration order. */
const VALID_CELL_TYPES: readonly string[] = [
  "text",
  "number",
  "currency",
  "percent",
  "date",
  "badge",
  "link",
  "button",
];

/** Semantic tones a badge cell may use, mirroring the ui-badge contract. */
const VALID_TONES: readonly string[] = [
  "neutral",
  "success",
  "warning",
  "danger",
  "info",
];

/** Link target values for a link column. */
const VALID_TARGETS: readonly string[] = ["_self", "_blank"];

/** ISO 4217 currency codes are three ASCII letters (e.g. USD, EUR). */
const CURRENCY_CODE_PATTERN = /^[A-Za-z]{3}$/;

/** Per-column rendering options; only the keys relevant to the column type. */
export interface TableCellOptions {
  /** ISO currency code for `currency` columns (default USD). */
  readonly currency?: string;

  /** Maps a badge cell value to its tone (`badge` columns). */
  readonly tones?: Readonly<Record<string, string>>;

  /**
   * URL template for `link` columns; `{field}` placeholders are replaced
   * with the URL-encoded row value of that field.
   */
  readonly href?: string;

  /** Where a link cell opens: `_self` (default) or `_blank`. */
  readonly target?: "_self" | "_blank";

  /** Visible text of a `button` cell (default: the column label). */
  readonly label?: string;

  /** Action identifier reported in the `cell-action` event detail. */
  readonly action?: string;
}

/** A single table column with a row field and display label. */
export interface TableColumn {
  /** The row record field the column displays. */
  readonly field: string;

  /** The column's human-readable label. */
  readonly label: string;

  /** How cell values render; `"text"` (the default) when absent. */
  readonly type?: TableCellType;

  /** Rendering options for typed columns; absent when none apply. */
  readonly options?: TableCellOptions;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value !== "";
}

/**
 * Normalizes one raw column entry (from JSON) into a {@link TableColumn}.
 *
 * Rules:
 * - `field` must be a non-empty string, otherwise the entry is invalid and
 *   `null` is returned.
 * - `label` falls back to the field when it is not a non-empty string.
 * - `type` is kept only when it is a valid {@link TableCellType}; anything
 *   else falls back to text by omitting the key.
 * - `options` keeps only the known keys with valid values (unknown keys are
 *   ignored); when nothing survives, the key is omitted entirely.
 *
 * @param raw The unparsed column entry.
 * @returns The normalized column, or `null` when the entry is unusable.
 */
export function normalizeTableColumn(raw: unknown): TableColumn | null {
  if (!isPlainObject(raw)) {
    return null;
  }
  if (!isNonEmptyString(raw.field)) {
    return null;
  }

  const field = raw.field;
  const label = isNonEmptyString(raw.label) ? raw.label : field;

  const column: {
    field: string;
    label: string;
    type?: TableCellType;
    options?: TableCellOptions;
  } = { field, label };

  if (
    typeof raw.type === "string" &&
    VALID_CELL_TYPES.includes(raw.type)
  ) {
    column.type = raw.type as TableCellType;
  }

  const options = normalizeTableOptions(raw.options);
  if (options !== null) {
    column.options = options;
  }

  return column;
}

/**
 * Extracts the valid subset of a raw `options` object. Returns `null` when
 * no known key survives, so callers can omit the key entirely.
 */
function normalizeTableOptions(raw: unknown): TableCellOptions | null {
  if (!isPlainObject(raw)) {
    return null;
  }

  const options: {
    currency?: string;
    tones?: Record<string, string>;
    href?: string;
    target?: "_self" | "_blank";
    label?: string;
    action?: string;
  } = {};

  if (isNonEmptyString(raw.currency) && CURRENCY_CODE_PATTERN.test(raw.currency)) {
    options.currency = raw.currency;
  }

  if (isPlainObject(raw.tones)) {
    const tones: Record<string, string> = {};
    for (const [key, value] of Object.entries(raw.tones)) {
      if (isNonEmptyString(value) && VALID_TONES.includes(value)) {
        tones[key] = value;
      }
    }
    if (Object.keys(tones).length > 0) {
      options.tones = tones;
    }
  }

  if (isNonEmptyString(raw.href)) {
    options.href = raw.href;
  }

  if (
    typeof raw.target === "string" &&
    VALID_TARGETS.includes(raw.target)
  ) {
    options.target = raw.target as "_self" | "_blank";
  }

  if (isNonEmptyString(raw.label)) {
    options.label = raw.label;
  }

  if (isNonEmptyString(raw.action)) {
    options.action = raw.action;
  }

  return Object.keys(options).length > 0 ? options : null;
}

/**
 * Parses a multiline string into an array of {@link TableColumn}.
 *
 * Format — one column per line:
 *   - `field|Label` → field = left side, label = right side
 *   - `field`       → field = field, label = field
 *   - `{...}`       → a JSON object with `field`, optional `label`, `type`
 *                     and `options` (see {@link normalizeTableColumn});
 *                     lines that do not parse or yield no usable column are
 *                     skipped
 *   - extra `|` characters are kept as part of the label
 *   - blank lines are skipped
 *   - each line is trimmed before parsing
 *
 * @param text The raw multiline string (may be empty).
 * @returns Parsed columns, or an empty array for blank input.
 */
export function parseTableColumns(text: string): TableColumn[] {
  if (!text) return [];

  const columns: TableColumn[] = [];

  for (const rawLine of text.split("\n")) {
    const line = rawLine.trim();
    if (!line) continue;

    if (line.startsWith("{")) {
      let parsed: unknown;
      try {
        parsed = JSON.parse(line);
      } catch {
        continue;
      }
      const column = normalizeTableColumn(parsed);
      if (column !== null) {
        columns.push(column);
      }
      continue;
    }

    const pipeIndex = line.indexOf("|");
    if (pipeIndex === -1) {
      // field-only line: label equals field
      columns.push({ field: line, label: line });
    } else {
      const field = line.slice(0, pipeIndex);
      // Everything after the first "|" is the label (may contain more "|")
      const label = line.slice(pipeIndex + 1);
      columns.push({ field, label });
    }
  }

  return columns;
}
