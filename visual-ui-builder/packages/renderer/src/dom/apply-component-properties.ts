import type { ComponentInstance } from "@visual-ui/core";
import { parseStaticOptions, parseTableColumns } from "@visual-ui/core";

type PropertyAdapter = (
  element: HTMLElement,
  properties: ComponentInstance["properties"]
) => void;

const cardAdapter: PropertyAdapter = (element, properties) => {
  if (properties.title !== undefined) {
    element.setAttribute("title", String(properties.title));
  }

  if (properties.description !== undefined) {
    element.setAttribute("description", String(properties.description));
  }

  if (properties.padding !== undefined) {
    element.style.setProperty(
      "--ui-card-padding",
      `${String(properties.padding)}px`
    );
  }

  if (properties.backgroundColor !== undefined) {
    element.style.setProperty(
      "--ui-card-background",
      String(properties.backgroundColor)
    );
  }
};

const textAdapter: PropertyAdapter = (element, properties) => {
  if (properties.content !== undefined) {
    element.setAttribute("content", String(properties.content));
  }

  if (properties.color !== undefined) {
    element.setAttribute("color", String(properties.color));
  }

  if (properties.align !== undefined) {
    element.setAttribute("align", String(properties.align));
  }
};

const buttonAdapter: PropertyAdapter = (element, properties) => {
  if (properties.label !== undefined) {
    element.setAttribute("label", String(properties.label));
  }

  if (properties.variant !== undefined) {
    element.setAttribute("variant", String(properties.variant));
  }

  if (properties.disabled === true) {
    element.setAttribute("disabled", "");
  } else if (properties.disabled === false) {
    element.removeAttribute("disabled");
  }
};

const dropdownAdapter: PropertyAdapter = (element, properties) => {
  if (properties.label !== undefined) {
    element.setAttribute("label", String(properties.label));
  }

  if (properties.placeholder !== undefined) {
    element.setAttribute("placeholder", String(properties.placeholder));
  }

  if (properties.name !== undefined) {
    element.setAttribute("name", String(properties.name));
  }

  if (properties.required === true) {
    element.setAttribute("required", "");
  } else if (properties.required === false) {
    element.removeAttribute("required");
  }

  if (properties.disabled === true) {
    element.setAttribute("disabled", "");
  } else if (properties.disabled === false) {
    element.removeAttribute("disabled");
  }

  if (properties.staticOptions !== undefined) {
    const raw = String(properties.staticOptions).trim();
    let options;
    // Try JSON array first: [{"value":"a","label":"Alpha"}, ...]
    if (raw.startsWith("[")) {
      try {
        options = JSON.parse(raw);
      } catch {
        options = parseStaticOptions(raw);
      }
    } else {
      // Multiline value|label format
      options = parseStaticOptions(raw);
    }
    element.setAttribute("options", JSON.stringify(options));
  }

  // Data-source properties: written as data attributes so a data-binding layer
  // can read them and perform a fetch to populate data-bound-options.
  if (properties.dataSourceUrl !== undefined) {
    element.setAttribute("data-source-url", String(properties.dataSourceUrl));
  }

  if (properties.dataSourceResponsePath !== undefined) {
    element.setAttribute(
      "data-source-response-path",
      String(properties.dataSourceResponsePath)
    );
  }

  if (properties.dataSourceLabelField !== undefined) {
    element.setAttribute(
      "data-source-label-field",
      String(properties.dataSourceLabelField)
    );
  }

  if (properties.dataSourceValueField !== undefined) {
    element.setAttribute(
      "data-source-value-field",
      String(properties.dataSourceValueField)
    );
  }

  // Filter-link properties: written as data attributes so the data source
  // runtime (and the builder canvas) can see which table this control
  // filters and on which column.
  if (properties.filterTarget !== undefined) {
    element.setAttribute("data-filter-target", String(properties.filterTarget));
  }

  if (properties.filterField !== undefined) {
    element.setAttribute("data-filter-field", String(properties.filterField));
  }

  if (properties.filterMode !== undefined) {
    element.setAttribute("data-filter-mode", String(properties.filterMode));
  }
};

const inputAdapter: PropertyAdapter = (element, properties) => {
  if (properties.label !== undefined) {
    element.setAttribute("label", String(properties.label));
  }

  if (properties.placeholder !== undefined) {
    element.setAttribute("placeholder", String(properties.placeholder));
  }

  if (properties.name !== undefined) {
    element.setAttribute("name", String(properties.name));
  }

  if (properties.inputType !== undefined) {
    element.setAttribute("input-type", String(properties.inputType));
  }

  if (properties.required === true) {
    element.setAttribute("required", "");
  } else if (properties.required === false) {
    element.removeAttribute("required");
  }

  if (properties.disabled === true) {
    element.setAttribute("disabled", "");
  } else if (properties.disabled === false) {
    element.removeAttribute("disabled");
  }

  if (properties.readonly === true) {
    element.setAttribute("readonly", "");
  } else if (properties.readonly === false) {
    element.removeAttribute("readonly");
  }

  if (
    typeof properties.maxLength === "number" &&
    Number.isInteger(properties.maxLength) &&
    properties.maxLength > 0
  ) {
    element.setAttribute("max-length", String(properties.maxLength));
  }

  if (properties.defaultValue !== undefined) {
    element.setAttribute("default-value", String(properties.defaultValue));
  }

  // Data-source properties: written as data attributes so a data-binding layer
  // can read them and perform a fetch to populate data-bound-options. The
  // Input renders those suggestions in its shadow-DOM datalist.
  if (properties.dataSourceUrl !== undefined) {
    element.setAttribute("data-source-url", String(properties.dataSourceUrl));
  }

  if (properties.dataSourceResponsePath !== undefined) {
    element.setAttribute(
      "data-source-response-path",
      String(properties.dataSourceResponsePath)
    );
  }

  if (properties.dataSourceLabelField !== undefined) {
    element.setAttribute(
      "data-source-label-field",
      String(properties.dataSourceLabelField)
    );
  }

  if (properties.dataSourceValueField !== undefined) {
    element.setAttribute(
      "data-source-value-field",
      String(properties.dataSourceValueField)
    );
  }

  // Filter-link properties: written as data attributes so the data source
  // runtime (and the builder canvas) can see which table this control
  // filters and on which column.
  if (properties.filterTarget !== undefined) {
    element.setAttribute("data-filter-target", String(properties.filterTarget));
  }

  if (properties.filterField !== undefined) {
    element.setAttribute("data-filter-field", String(properties.filterField));
  }

  if (properties.filterMode !== undefined) {
    element.setAttribute("data-filter-mode", String(properties.filterMode));
  }
};

const tableAdapter: PropertyAdapter = (element, properties) => {
  if (properties.columns !== undefined) {
    const columns = parseTableColumns(String(properties.columns));
    element.setAttribute("columns", JSON.stringify(columns));
  }

  if (
    typeof properties.pageSize === "number" &&
    Number.isInteger(properties.pageSize) &&
    properties.pageSize > 0
  ) {
    element.setAttribute("page-size", String(properties.pageSize));
  }

  if (properties.sort !== undefined) {
    element.setAttribute("sort", String(properties.sort));
  }
};

const kpiAdapter: PropertyAdapter = (element, properties) => {
  if (properties.label !== undefined) {
    element.setAttribute("label", String(properties.label));
  }

  if (properties.value !== undefined) {
    element.setAttribute("value", String(properties.value));
  }

  if (properties.valueField !== undefined) {
    element.setAttribute("value-field", String(properties.valueField));
  }

  if (properties.format !== undefined) {
    element.setAttribute("format", String(properties.format));
  }
};

const barChartAdapter: PropertyAdapter = (element, properties) => {
  if (properties.title !== undefined) {
    element.setAttribute("title", String(properties.title));
  }

  if (properties.xField !== undefined) {
    element.setAttribute("x-field", String(properties.xField));
  }

  if (properties.yField !== undefined) {
    element.setAttribute("y-field", String(properties.yField));
  }

  if (properties.format !== undefined) {
    element.setAttribute("format", String(properties.format));
  }

  if (properties.color !== undefined) {
    element.setAttribute("color", String(properties.color));
  }
};

const lineChartAdapter: PropertyAdapter = (element, properties) => {
  if (properties.title !== undefined) {
    element.setAttribute("title", String(properties.title));
  }

  if (properties.xField !== undefined) {
    element.setAttribute("x-field", String(properties.xField));
  }

  if (properties.yFields !== undefined) {
    element.setAttribute("y-fields", String(properties.yFields));
  }

  if (properties.format !== undefined) {
    element.setAttribute("format", String(properties.format));
  }
};

const adapters = new Map<string, PropertyAdapter>([
  ["card", cardAdapter],
  ["text", textAdapter],
  ["button", buttonAdapter],
  ["dropdown", dropdownAdapter],
  ["input", inputAdapter],
  ["table", tableAdapter],
  ["kpi", kpiAdapter],
  ["bar-chart", barChartAdapter],
  ["line-chart", lineChartAdapter],
]);

export function applyComponentProperties(
  element: HTMLElement,
  instance: ComponentInstance
): void {
  const adapter = adapters.get(instance.type);
  if (!adapter) {
    throw new Error(
      `No property adapter registered for component type "${instance.type}".`
    );
  }
  adapter(element, instance.properties);
}
