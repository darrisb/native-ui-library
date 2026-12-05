import type { ComponentDefinition } from "../types/component-definition.js";
import type { ComponentRegistry } from "../registry/component-registry.js";

export const cardDefinition: ComponentDefinition = {
  type: "card",
  name: "Card",
  category: "content",
  description: "Container for related content.",
  allowChildren: true,
  dataBinding: ["options"],
  events: [
    {
      event: "click",
      label: "Click",
      requiresAction: true
    }
  ],
  properties: [
    {
      name: "title",
      type: "string",
      label: "Title",
      defaultValue: ""
    },
    {
      name: "description",
      type: "string",
      label: "Description",
      defaultValue: "",
      required: false,
      multiline: true
    },
    {
      name: "padding",
      type: "number",
      label: "Padding",
      defaultValue: 16
    },
    {
      name: "backgroundColor",
      type: "color",
      label: "Background Color",
      defaultValue: "#ffffff"
    }
  ]
};

export const buttonDefinition: ComponentDefinition = {
  type: "button",
  name: "Button",
  category: "actions",
  description: "Interactive button control.",
  allowChildren: false,
  events: [
    {
      event: "click",
      label: "Click"
    }
  ],
  properties: [
    {
      name: "label",
      type: "string",
      label: "Label",
      defaultValue: "Button"
    },
    {
      name: "variant",
      type: "select",
      label: "Variant",
      defaultValue: "primary",
      choices: ["primary", "secondary", "ghost"] as const
    },
    {
      name: "disabled",
      type: "boolean",
      label: "Disabled",
      defaultValue: false
    }
  ]
};

export const textDefinition: ComponentDefinition = {
  type: "text",
  name: "Text",
  category: "content",
  description: "Static text content.",
  allowChildren: false,
  properties: [
    {
      name: "content",
      type: "string",
      label: "Content",
      defaultValue: ""
    },
    {
      name: "color",
      type: "color",
      label: "Color",
      defaultValue: "#000000"
    },
    {
      name: "align",
      type: "select",
      label: "Alignment",
      defaultValue: "left",
      choices: ["left", "center", "right"] as const
    }
  ]
};

export const badgeDefinition: ComponentDefinition = {
  type: "badge",
  name: "Badge",
  category: "content",
  description: "Small status pill such as proposed, confirmed, paid, or overdue.",
  allowChildren: false,
  properties: [
    {
      name: "label",
      type: "string",
      label: "Label",
      defaultValue: ""
    },
    {
      name: "tone",
      type: "select",
      label: "Tone",
      defaultValue: "neutral",
      choices: ["neutral", "success", "warning", "danger", "info"] as const
    },
    {
      name: "variant",
      type: "select",
      label: "Variant",
      defaultValue: "soft",
      choices: ["soft", "solid", "outline"] as const
    }
  ]
};

export const dropdownDefinition: ComponentDefinition = {
  type: "dropdown",
  name: "Dropdown",
  category: "form",
  description: "Selection control with options.",
  allowChildren: false,
  dataBinding: ["options"],
  properties: [
    {
      name: "label",
      type: "string",
      label: "Label",
      defaultValue: ""
    },
    {
      name: "placeholder",
      type: "string",
      label: "Placeholder",
      defaultValue: "Select…"
    },
    {
      name: "name",
      type: "string",
      label: "Name",
      defaultValue: ""
    },
    {
      name: "required",
      type: "boolean",
      label: "Required",
      defaultValue: false
    },
    {
      name: "disabled",
      type: "boolean",
      label: "Disabled",
      defaultValue: false
    },
    {
      name: "staticOptions",
      type: "string",
      label: "Static Options",
      defaultValue: "",
      multiline: true
    },
    {
      name: "dataSourceUrl",
      type: "string",
      label: "Data Source URL",
      defaultValue: ""
    },
    {
      name: "dataSourceResponsePath",
      type: "string",
      label: "Response Path",
      defaultValue: "items"
    },
    {
      name: "dataSourceLabelField",
      type: "string",
      label: "Label Field",
      defaultValue: "label"
    },
    {
      name: "dataSourceValueField",
      type: "string",
      label: "Value Field",
      defaultValue: "value"
    },
    {
      name: "filterTarget",
      type: "string",
      label: "Filter Target",
      defaultValue: ""
    },
    {
      name: "filterField",
      type: "string",
      label: "Filter Field",
      defaultValue: ""
    },
    {
      name: "filterMode",
      type: "select",
      label: "Filter Mode",
      defaultValue: "eq",
      choices: ["eq", "contains"] as const
    }
  ]
};

export const inputDefinition: ComponentDefinition = {
  type: "input",
  name: "Input",
  category: "form",
  description: "Text input for search and filter values.",
  allowChildren: false,
  dataBinding: ["options"],
  events: [
    {
      event: "focus",
      label: "Focus"
    },
    {
      event: "submit",
      label: "Submit"
    }
  ],
  properties: [
    {
      name: "label",
      type: "string",
      label: "Label",
      defaultValue: ""
    },
    {
      name: "placeholder",
      type: "string",
      label: "Placeholder",
      defaultValue: ""
    },
    {
      name: "name",
      type: "string",
      label: "Name",
      defaultValue: ""
    },
    {
      name: "inputType",
      type: "select",
      label: "Input Type",
      defaultValue: "text",
      choices: ["text", "search", "email", "number", "date", "tel", "url"] as const
    },
    {
      name: "required",
      type: "boolean",
      label: "Required",
      defaultValue: false
    },
    {
      name: "disabled",
      type: "boolean",
      label: "Disabled",
      defaultValue: false
    },
    {
      name: "readonly",
      type: "boolean",
      label: "Read Only",
      defaultValue: false
    },
    {
      name: "maxLength",
      type: "number",
      label: "Max Length"
    },
    {
      name: "defaultValue",
      type: "string",
      label: "Default Value",
      defaultValue: ""
    },
    {
      name: "dataSourceUrl",
      type: "string",
      label: "Data Source URL",
      defaultValue: ""
    },
    {
      name: "dataSourceResponsePath",
      type: "string",
      label: "Response Path",
      defaultValue: "items"
    },
    {
      name: "dataSourceLabelField",
      type: "string",
      label: "Label Field",
      defaultValue: "label"
    },
    {
      name: "dataSourceValueField",
      type: "string",
      label: "Value Field",
      defaultValue: "value"
    },
    {
      name: "filterTarget",
      type: "string",
      label: "Filter Target",
      defaultValue: ""
    },
    {
      name: "filterField",
      type: "string",
      label: "Filter Field",
      defaultValue: ""
    },
    {
      name: "filterMode",
      type: "select",
      label: "Filter Mode",
      defaultValue: "eq",
      choices: ["eq", "contains"] as const
    }
  ]
};

export const tableDefinition: ComponentDefinition = {
  type: "table",
  name: "Table",
  category: "data",
  description: "Read-only data table for list pages.",
  allowChildren: false,
  dataBinding: ["rows"],
  properties: [
    {
      name: "columns",
      type: "string",
      label: "Columns",
      defaultValue: "",
      multiline: true
    },
    {
      name: "pageSize",
      type: "number",
      label: "Page Size",
      defaultValue: 25
    },
    {
      name: "sort",
      type: "string",
      label: "Sort",
      defaultValue: ""
    }
  ]
};

export const kpiDefinition: ComponentDefinition = {
  type: "kpi",
  name: "KPI",
  category: "content",
  description: "Single metric value card backed by bound data rows.",
  allowChildren: false,
  dataBinding: ["rows"],
  properties: [
    {
      name: "label",
      type: "string",
      label: "Label",
      defaultValue: ""
    },
    {
      name: "value",
      type: "string",
      label: "Value",
      defaultValue: ""
    },
    {
      name: "valueField",
      type: "string",
      label: "Value Field",
      defaultValue: ""
    },
    {
      name: "format",
      type: "select",
      label: "Format",
      defaultValue: "number",
      choices: ["number", "currency", "percent"] as const
    }
  ]
};

export const barChartDefinition: ComponentDefinition = {
  type: "bar-chart",
  name: "Bar Chart",
  category: "content",
  description: "Vertical bar chart rendered from bound data rows.",
  allowChildren: false,
  dataBinding: ["rows"],
  properties: [
    {
      name: "title",
      type: "string",
      label: "Title",
      defaultValue: ""
    },
    {
      name: "xField",
      type: "string",
      label: "X Field",
      defaultValue: ""
    },
    {
      name: "yField",
      type: "string",
      label: "Y Field",
      defaultValue: ""
    },
    {
      name: "format",
      type: "select",
      label: "Format",
      defaultValue: "number",
      choices: ["number", "currency", "percent"] as const
    },
    {
      name: "color",
      type: "color",
      label: "Bar Color",
      defaultValue: "#2563eb"
    }
  ]
};

export const lineChartDefinition: ComponentDefinition = {
  type: "line-chart",
  name: "Line Chart",
  category: "content",
  description: "Line chart rendered from bound data rows.",
  allowChildren: false,
  dataBinding: ["rows"],
  properties: [
    {
      name: "title",
      type: "string",
      label: "Title",
      defaultValue: ""
    },
    {
      name: "xField",
      type: "string",
      label: "X Field",
      defaultValue: ""
    },
    {
      name: "yFields",
      type: "string",
      label: "Y Fields",
      defaultValue: ""
    },
    {
      name: "format",
      type: "select",
      label: "Format",
      defaultValue: "number",
      choices: ["number", "currency", "percent"] as const
    }
  ]
};

/** All sample component definitions. */
export const sampleDefinitions: readonly ComponentDefinition[] = [
  cardDefinition,
  buttonDefinition,
  textDefinition,
  badgeDefinition,
  dropdownDefinition,
  inputDefinition,
  tableDefinition,
  kpiDefinition,
  barChartDefinition,
  lineChartDefinition
];

/** Registers all sample definitions on the supplied registry. */
export function registerSampleDefinitions(registry: ComponentRegistry): void {
  for (const definition of sampleDefinitions) {
    registry.register(definition);
  }
}
