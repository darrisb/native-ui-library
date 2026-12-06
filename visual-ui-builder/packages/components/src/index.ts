export { UIBadge, registerUIBadge } from "./badge/ui-badge.js";
export { UIButton, registerUIButton } from "./button/ui-button.js";
export { UICard, registerUICard } from "./card/ui-card.js";
export { UIText, registerUIText } from "./text/ui-text.js";
export { UIKpi, registerUIKpi } from "./kpi/ui-kpi.js";
export { UIBarChart, registerUIBarChart } from "./bar-chart/ui-bar-chart.js";
export { UILineChart, registerUILineChart } from "./line-chart/ui-line-chart.js";
export {
  UIDialog,
  registerUIDialog,
  confirmDialog,
  type ConfirmDialogOptions,
  type DialogTone,
} from "./dialog/ui-dialog.js";
export { UIDropdown, registerUIDropdown } from "./dropdown/ui-dropdown.js";
export { UIInput, registerUIInput } from "./input/ui-input.js";
export { UITable, registerUITable } from "./table/ui-table.js";
export {
  UIToaster,
  registerUIToaster,
  showToast,
  type ToastTone,
  type ToastOptions,
  type ToastTimerHandle,
  type ToastTimers,
  type ShowToastOptions,
} from "./toast/ui-toaster.js";
export {
  NEUTRAL_THEME_CSS,
  installNeutralTheme,
} from "./theme/neutral-theme.js";
export {
  formatCategory,
  granularityFromField,
  formatValue,
  niceTicks,
  parseRows,
  toNumber,
  type ChartValueFormat,
} from "./chart/chart-data.js";

export {
  getNativeComponentRegistry,
  NativeComponentRegistry,
  registerBadge,
  registerButton,
  registerCard,
  registerDialog,
  registerDropdown,
  registerInput,
  registerKpi,
  registerNativeComponents,
  registerTable,
  registerText,
  registerBarChart,
  registerLineChart,
  registerToaster,
} from "./registry/index.js";

export {
  validateComponentInstance,
  type ValidationError,
} from "./validation/validate-instance.js";

export function initializeComponents(): void {
  // Component registration will be implemented in future tasks.
}
