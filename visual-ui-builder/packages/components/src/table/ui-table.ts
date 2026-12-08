import { normalizeTableColumn } from "@visual-ui/core";
import type { TableColumn } from "@visual-ui/core";
import { isNumericColumn, renderCellContent } from "./cells.js";
import type { TableRowRecord } from "./cells.js";

// Every --ui-table-* variable keeps priority; each one falls back to a
// neutral theme token (--ui-color-*, --ui-radius, --ui-font-*) and then to a
// literal default, so the table looks neutral with or without the theme.
const tableStyles = `
:host {
  display: block;
  overflow-x: auto;
}

[part="table"] {
  width: 100%;
  border-collapse: collapse;
  border: 1px solid var(--ui-table-border-color, var(--ui-color-border, #e4e4e7));
  background: var(--ui-table-background, var(--ui-color-background, #ffffff));
  color: var(--ui-table-color, var(--ui-color-foreground, #09090b));
  font-family: var(--ui-table-font-family, var(--ui-font-family, inherit));
  font-size: var(--ui-table-font-size, var(--ui-font-size, 1rem));
  line-height: 1.5;
}

[part="header"] {
  padding: 0;
  background: var(--ui-table-header-background, transparent);
  color: var(--ui-table-header-color, var(--ui-color-muted-foreground, #71717a));
  text-align: left;
  border-bottom: 1px solid var(--ui-table-border-color, var(--ui-color-border, #e4e4e7));
}

[part="header-button"] {
  display: block;
  width: 100%;
  padding: var(--ui-table-cell-padding, 0.5rem 0.75rem);
  border: none;
  background: transparent;
  color: inherit;
  font-family: inherit;
  font-size: inherit;
  font-weight: var(--ui-table-header-font-weight, 500);
  text-align: left;
  cursor: pointer;
}

[part="header-button"]:hover {
  background: var(--ui-table-row-hover-background, var(--ui-color-muted, #f4f4f5));
}

[part="header-button"]:focus-visible {
  outline: 2px solid var(--ui-table-focus-color, var(--ui-color-ring, #a1a1aa));
  outline-offset: -2px;
}

[part="cell"] {
  padding: var(--ui-table-cell-padding, 0.5rem 0.75rem);
  border-bottom: 1px solid var(--ui-table-border-color, var(--ui-color-border, #e4e4e7));
}

[part="cell"][data-align="right"] {
  text-align: right;
}

/* ui-button has no size attribute; a button cell shrinks it by overriding
   the host's --ui-button-* variables, which inherit into its shadow root. */
[part="cell"] ui-button {
  --ui-button-padding: var(--ui-table-cell-button-padding, 0.25rem 0.5rem);
  --ui-button-font-size: var(--ui-table-cell-button-font-size, 0.875rem);
}

[part="row"]:hover [part="cell"] {
  background: var(--ui-table-row-hover-background, var(--ui-color-muted, #f4f4f5));
}

[part="message"] {
  padding: var(--ui-table-cell-padding, 0.5rem 0.75rem);
  color: var(--ui-table-message-color, var(--ui-color-muted-foreground, #71717a));
  text-align: center;
}

[part="pagination"] {
  display: flex;
  justify-content: space-between;
  gap: 0.5rem;
  margin-top: 0.5rem;
}

[part="previous"],
[part="next"] {
  padding: 0.25rem 0.75rem;
  border: 1px solid var(--ui-table-border-color, var(--ui-color-border, #e4e4e7));
  border-radius: var(--ui-table-border-radius, var(--ui-radius, 0.375rem));
  background: var(--ui-table-background, var(--ui-color-background, #ffffff));
  color: var(--ui-table-color, var(--ui-color-foreground, #09090b));
  font-family: var(--ui-table-font-family, var(--ui-font-family, inherit));
  font-size: 0.875rem;
  cursor: pointer;
}

[part="previous"]:disabled,
[part="next"]:disabled {
  opacity: var(--ui-table-disabled-opacity, 0.5);
  cursor: not-allowed;
}

[part="previous"]:focus-visible,
[part="next"]:focus-visible {
  outline: 2px solid var(--ui-table-focus-color, var(--ui-color-ring, #a1a1aa));
  outline-offset: 1px;
}

[part="page-info"] {
  align-self: center;
  color: var(--ui-table-page-info-color, var(--ui-color-muted-foreground, #71717a));
  font-size: 0.875rem;
}

/* An empty info line should not take part in the pager layout. */
[part="page-info"]:empty {
  display: none;
}

[part="error"] {
  margin-top: 0.25rem;
  padding: 0.25rem 0.5rem;
  border-radius: var(--ui-table-border-radius, var(--ui-radius, 0.375rem));
  background: var(--ui-table-error-background, var(--ui-color-danger-muted, #fef2f2));
  font-size: 0.75rem;
  color: var(--ui-table-error-color, var(--ui-color-danger, #dc2626));
}

[part="error"][hidden] {
  display: none;
}
`;

type DataSourceStatus = "idle" | "loading" | "empty" | "error";

const DEFAULT_PAGE_SIZE = 10;

function isRecord(value: unknown): value is TableRowRecord {
  return (
    typeof value === "object" && value !== null && !Array.isArray(value)
  );
}

function parseColumnsJSON(value: string | null): TableColumn[] | null {
  if (value === null || value.trim() === "") {
    return null;
  }
  try {
    const parsed = JSON.parse(value);
    if (!Array.isArray(parsed)) {
      return null;
    }
    const columns: TableColumn[] = [];
    for (const item of parsed) {
      const column = normalizeTableColumn(item);
      if (column !== null) {
        columns.push(column);
      }
    }
    return columns;
  } catch {
    return null;
  }
}

function parseRowsJSON(value: string | null): TableRowRecord[] | null {
  if (value === null || value.trim() === "") {
    return null;
  }
  try {
    const parsed = JSON.parse(value);
    if (!Array.isArray(parsed)) {
      return null;
    }
    return parsed.filter(isRecord);
  } catch {
    return null;
  }
}

function parsePageSize(value: string | null): number {
  if (value === null || value.trim() === "") {
    return DEFAULT_PAGE_SIZE;
  }
  const parsed = Number.parseInt(value, 10);
  if (Number.isNaN(parsed) || parsed < 1) {
    return DEFAULT_PAGE_SIZE;
  }
  return parsed;
}

/**
 * Parses the total row count written by the renderer ("data-bound-total")
 * or a plain consumer "total" attribute. Only a whole number counts:
 * a missing, negative, fractional, or otherwise non-integer value
 * (including pre-formatted text like "1,000" or "1e3") means the total
 * is unknown.
 */
function parseTotal(value: string | null): number | null {
  if (value === null || !/^\s*\d+\s*$/.test(value)) {
    return null;
  }
  return Number.parseInt(value, 10);
}

function formatCount(value: number): string {
  return value.toLocaleString("en-US");
}

function deriveColumns(rows: readonly TableRowRecord[]): TableColumn[] {
  if (rows.length === 0) {
    return [];
  }
  return Object.keys(rows[0]).map((field) => ({ field, label: field }));
}

function getStatus(el: UITable): DataSourceStatus {
  const status = el.getAttribute("data-ds-status");
  if (status === "loading" || status === "empty" || status === "error") {
    return status;
  }
  return "idle";
}

/**
 * Native Web Component that renders a read-only data table for list pages.
 *
 * The component never fetches data. It renders rows written by the default
 * "rows" binding adapter (data-bound-rows attribute) and asks for other pages
 * or sort orders by firing events that the host page or binding layer handles.
 *
 * Supported attributes:
 * - columns:          JSON array of {field, label} objects, each with an
 *                     optional type ("text" | "number" | "currency" |
 *                     "percent" | "date" | "badge" | "link" | "button",
 *                     default "text") and an optional options object
 *                     (currency, tones, href, target, label, action) whose
 *                     meaning depends on the type; when absent, columns are
 *                     derived from the keys of the first row
 * - page-size:        rows per page for the pagination buttons (default 10)
 * - sort:             current sort order, e.g. "name" or "-name"
 * - data-bound-rows:  JSON array of row records written by the binding adapter
 * - data-bound-total: whole-number total row count written by the binding
 *                     adapter; a plain "total" attribute is also accepted,
 *                     but data-bound-total wins when both are set — even
 *                     when data-bound-total is malformed, in which case the
 *                     total counts as unknown instead of falling back to the
 *                     plain total. When a total is known, the pager shows "Showing {first}–{last}
 *                     of {total}" and Next is disabled on the last page.
 * - data-ds-status:   one of idle, loading, empty, error
 * - data-ds-error:    error message text shown when data-ds-status is "error"
 *
 * Events:
 * - sort-change: bubbling, composed CustomEvent fired when a column header is
 *                clicked, with detail {sort} ("field", then "-field" on a
 *                second click on the same header); the host is expected
 *                to reload from offset 0, and the component resets its
 *                tracked offset accordingly
 * - page-change: bubbling, composed CustomEvent fired when the Previous or
 *                Next button is clicked, with detail {offset, limit}
 */
export class UITable extends HTMLElement {
  static get observedAttributes(): string[] {
    return [
      "columns",
      "page-size",
      "sort",
      "data-bound-rows",
      "data-bound-total",
      "total",
      "data-ds-status",
      "data-ds-error",
    ];
  }

  private tableEl: HTMLTableElement;
  private theadEl: HTMLTableSectionElement;
  private tbodyEl: HTMLTableSectionElement;
  private previousBtn: HTMLButtonElement;
  private pageInfoEl: HTMLSpanElement;
  private nextBtn: HTMLButtonElement;
  private errorEl: HTMLDivElement;
  /** Header cells currently rendered, reused while the column set is unchanged. */
  private headerCells: Array<{ field: string; th: HTMLTableCellElement }> = [];
  /** Signature of the column set the header was last built from. */
  private headerKey: string | null = null;
  /** Offset of the page currently displayed, tracked between page-change requests. */
  private _offset = 0;
  /** The data-bound-rows value last rendered, used to spot host-driven reloads. */
  private rowsSignature: string | null = null;
  /** True between a page-change request and the rows written in response. */
  private pendingPageRequest = false;

  constructor() {
    super();

    const shadow = this.attachShadow({ mode: "open" });

    const style = document.createElement("style");
    style.textContent = tableStyles;
    shadow.appendChild(style);

    this.tableEl = document.createElement("table");
    this.tableEl.setAttribute("part", "table");

    this.theadEl = document.createElement("thead");
    this.tableEl.appendChild(this.theadEl);

    this.tbodyEl = document.createElement("tbody");
    this.tableEl.appendChild(this.tbodyEl);

    shadow.appendChild(this.tableEl);

    const pagination = document.createElement("div");
    pagination.setAttribute("part", "pagination");

    this.previousBtn = document.createElement("button");
    this.previousBtn.setAttribute("part", "previous");
    this.previousBtn.textContent = "Previous";
    this.previousBtn.addEventListener("click", (e: Event) => {
      e.stopPropagation();
      this.requestPage(-1);
    });
    pagination.appendChild(this.previousBtn);

    // Range/total line ("Showing 21–40 of 8,860") between the two buttons.
    // Announced politely so screen readers hear page moves without
    // interrupting; the text is set by update().
    this.pageInfoEl = document.createElement("span");
    this.pageInfoEl.setAttribute("part", "page-info");
    this.pageInfoEl.setAttribute("aria-live", "polite");
    pagination.appendChild(this.pageInfoEl);

    this.nextBtn = document.createElement("button");
    this.nextBtn.setAttribute("part", "next");
    this.nextBtn.textContent = "Next";
    this.nextBtn.addEventListener("click", (e: Event) => {
      e.stopPropagation();
      this.requestPage(1);
    });
    pagination.appendChild(this.nextBtn);

    shadow.appendChild(pagination);

    this.errorEl = document.createElement("div");
    this.errorEl.setAttribute("part", "error");
    this.errorEl.setAttribute("hidden", "");
    shadow.appendChild(this.errorEl);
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
    const status = getStatus(this);
    const pageSize = parsePageSize(this.getAttribute("page-size"));
    const sort = this.getAttribute("sort") ?? "";

    // A rows write the component did not ask for (e.g. a filter change
    // re-fetching the query from offset 0) means the host restarted from
    // the first page, so the tracked offset must follow; rows that answer
    // this component's own page-change request keep the tracked offset.
    const rowsAttr = this.getAttribute("data-bound-rows");
    if (rowsAttr !== this.rowsSignature) {
      if (!this.pendingPageRequest) {
        this._offset = 0;
      }
      this.pendingPageRequest = false;
      this.rowsSignature = rowsAttr;
    }

    const rows = parseRowsJSON(this.getAttribute("data-bound-rows"));
    // Declared columns win; when the attribute is absent, invalid, or yields
    // no usable column, fall back to the keys of the first row.
    const declaredColumns = parseColumnsJSON(this.getAttribute("columns"));
    const columns =
      declaredColumns !== null && declaredColumns.length > 0
        ? declaredColumns
        : deriveColumns(rows ?? []);

    this.renderHead(columns, sort);

    if (status === "loading") {
      this.tableEl.setAttribute("aria-busy", "true");
      this.setErrorText("");
      this.renderTbodyMessage("Loading\u2026", columns.length);
    } else {
      this.tableEl.removeAttribute("aria-busy");
      this.setErrorText(
        status === "error" ? (this.getAttribute("data-ds-error") ?? "") : "",
      );
      if (status === "empty") {
        this.renderTbodyMessage("No rows", columns.length);
      } else {
        // idle, or error with previously bound rows still available
        this.renderTbodyRows(rows ?? [], columns);
      }
    }

    // Pagination button state: Next is disabled when fewer rows than
    // page-size arrived, or — when the total row count is known — when the
    // current page already reaches the end of the data. Previous is
    // disabled when the current offset is 0. Both are disabled while a new
    // page is being loaded.
    const rowCount = (rows ?? []).length;
    const total = this.getTotal();
    const setButtonDisabled = (btn: HTMLButtonElement, disabled: boolean) => {
      btn.disabled = disabled;
      if (disabled) {
        btn.setAttribute("disabled", "");
      } else {
        btn.removeAttribute("disabled");
      }
    };
    setButtonDisabled(this.previousBtn, status === "loading" || this._offset <= 0);
    setButtonDisabled(
      this.nextBtn,
      status === "loading" ||
        rowCount < pageSize ||
        (total !== null && this._offset + rowCount >= total),
    );

    this.setPageInfoText(status, rowCount, total);
  }

  /**
   * The total row count: data-bound-total wins over a plain total attribute.
   * Its presence (even when malformed) suppresses the plain total: the
   * binding layer owns the total once it writes the attribute, so a broken
   * data-bound-total counts as unknown rather than letting a stale plain
   * total leak through.
   */
  private getTotal(): number | null {
    const bound = this.getAttribute("data-bound-total");
    if (bound !== null) {
      return parseTotal(bound);
    }
    return parseTotal(this.getAttribute("total"));
  }

  /**
   * Renders the pager's range line: "Showing {first}–{last} of {total}"
   * with en-US thousands separators, or just "Showing {first}–{last}"
   * when the total is unknown. first is offset + 1 and last is offset +
   * the number of rows on this page; both are clamped to the total when
   * it is known. The line is blank while loading,
   * when there is nothing to show, or in the empty state.
   */
  private setPageInfoText(
    status: DataSourceStatus,
    rowCount: number,
    total: number | null,
  ): void {
    if (status === "loading" || status === "empty" || rowCount === 0) {
      this.pageInfoEl.textContent = "";
      return;
    }
    const first = this._offset + 1;
    const last = this._offset + rowCount;
    // A total the host wrote after a reload can be below the tracked
    // offset; the line must never print a range beyond the total.
    const clampedFirst = total !== null ? Math.min(first, total) : first;
    const clampedLast = total !== null ? Math.min(last, total) : last;
    const range =
      `Showing ${formatCount(clampedFirst)}\u2013${formatCount(clampedLast)}`;
    this.pageInfoEl.textContent =
      total !== null ? `${range} of ${formatCount(total)}` : range;
  }

  /** Shows the message in part="error", hiding the part when there is none. */
  private setErrorText(message: string): void {
    this.errorEl.textContent = message;
    if (message === "") {
      this.errorEl.setAttribute("hidden", "");
    } else {
      this.errorEl.removeAttribute("hidden");
    }
  }

  /**
   * Renders the header row. The header cells are only rebuilt when the column
   * set changes, so a sort click keeps keyboard focus on its header button;
   * otherwise just aria-sort is refreshed.
   */
  private renderHead(
    columns: readonly TableColumn[],
    sort: string,
  ): void {
    const key = JSON.stringify(columns);
    if (key !== this.headerKey) {
      this.buildHead(columns);
      this.headerKey = key;
    }
    for (const { field, th } of this.headerCells) {
      th.setAttribute("aria-sort", this.ariaSortFor(field, sort));
    }
  }

  private buildHead(columns: readonly TableColumn[]): void {
    const tr = document.createElement("tr");
    tr.setAttribute("part", "header-row");
    const cells: Array<{ field: string; th: HTMLTableCellElement }> = [];

    for (const column of columns) {
      const th = document.createElement("th");
      th.setAttribute("part", "header");
      th.setAttribute("scope", "col");

      const button = document.createElement("button");
      button.setAttribute("part", "header-button");
      button.textContent = column.label;
      button.addEventListener("click", (e: Event) => {
        e.stopPropagation();
        this.toggleSort(column.field);
      });

      th.appendChild(button);
      tr.appendChild(th);
      cells.push({ field: column.field, th });
    }

    this.headerCells = cells;
    this.theadEl.replaceChildren(tr);
  }

  private ariaSortFor(field: string, sort: string): string {
    if (sort === field) {
      return "ascending";
    }
    if (sort === `-${field}`) {
      return "descending";
    }
    return "none";
  }

  /**
   * Toggles the sort order for a column: clicking an unsorted (or
   * otherwise-sorted) column sorts ascending by its field; clicking the
   * ascending header sorts descending, and clicking the descending header
   * goes back to ascending. The requested order is reflected on the sort
   * attribute and announced via a bubbling, composed sort-change event.
   * A new order starts from the first page, so the tracked offset resets.
   */
  private toggleSort(field: string): void {
    const current = this.getAttribute("sort") ?? "";
    let next: string;
    if (current === field) {
      next = `-${field}`;
    } else if (current === `-${field}`) {
      next = field;
    } else {
      next = field;
    }
    this._offset = 0;
    this.setAttribute("sort", next);
    this.dispatchEvent(
      new CustomEvent("sort-change", {
        bubbles: true,
        composed: true,
        detail: { sort: next },
      }),
    );
  }

  /**
   * Requests the adjacent page (step of -1 or 1 times the page size).
   * The offset is tracked locally so the button disabled states can follow
   * the user; the component never fetches — the host applies the request.
   */
  private requestPage(direction: 1 | -1): void {
    const limit = parsePageSize(this.getAttribute("page-size"));
    const rows = parseRowsJSON(this.getAttribute("data-bound-rows"));
    const rowCount = (rows ?? []).length;

    const total = this.getTotal();

    if (
      direction === 1 &&
      (rowCount < limit || (total !== null && this._offset + rowCount >= total))
    ) {
      return;
    }
    const next = this._offset + direction * limit;
    if (next < 0) {
      return;
    }
    this._offset = next;
    // The host is expected to write a fresh data-bound-rows payload in
    // response; until then a rows change counts as a host-driven reload.
    this.pendingPageRequest = true;
    this.dispatchEvent(
      new CustomEvent("page-change", {
        bubbles: true,
        composed: true,
        detail: { offset: next, limit },
      }),
    );
    this.update();
  }

  private renderTbodyRows(
    rows: readonly TableRowRecord[],
    columns: readonly TableColumn[],
  ): void {
    if (rows.length === 0 || columns.length === 0) {
      this.tbodyEl.replaceChildren();
      return;
    }

    const children: Node[] = [];
    for (const row of rows) {
      const tr = document.createElement("tr");
      tr.setAttribute("part", "row");
      for (const column of columns) {
        const td = document.createElement("td");
        td.setAttribute("part", "cell");
        if (isNumericColumn(column)) {
          td.setAttribute("data-align", "right");
        }
        const content = renderCellContent(document, column, row);
        if (typeof content === "string") {
          td.textContent = content;
        } else {
          td.appendChild(content);
        }
        tr.appendChild(td);
      }
      children.push(tr);
    }

    this.tbodyEl.replaceChildren(...children);
  }

  private renderTbodyMessage(message: string, columnCount: number): void {
    const tr = document.createElement("tr");
    tr.setAttribute("part", "row");

    const td = document.createElement("td");
    td.setAttribute("part", "message");
    td.colSpan = Math.max(1, columnCount);
    td.textContent = message;

    tr.appendChild(td);
    this.tbodyEl.replaceChildren(tr);
  }
}

export function registerUITable(): void {
  if (typeof customElements === "undefined") {
    return;
  }

  if (!customElements.get("ui-table")) {
    customElements.define("ui-table", UITable);
  }
}
