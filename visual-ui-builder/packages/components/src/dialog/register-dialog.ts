import { registerUIDialog } from "./ui-dialog.js";

/**
 * Defines the ui-dialog custom element.
 *
 * Unlike the other register helpers, this one takes no registries: core has no
 * dialog component definition yet, so there is nothing to register in the
 * metadata or native registries. Calling this function multiple times is safe;
 * the custom element definition itself is guarded against re-definition.
 */
export function registerDialog(): void {
  registerUIDialog();
}
