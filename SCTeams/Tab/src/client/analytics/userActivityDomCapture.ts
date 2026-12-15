export type DialogContext = {
  dialogId?: string;
  dialogAriaLabel?: string;
  dialogAriaLabelledBy?: string;
  dialogTitle?: string;
};

/** Selectors for native, Fluent UI, Bootstrap, and ARIA interactive controls. */
export const TRACKABLE_SELECTOR = [
  "button",
  "a",
  "input[type='button']",
  "input[type='submit']",
  "input[type='reset']",
  "input[type='checkbox']",
  "input[type='radio']",
  "select",
  "[role='button']",
  "[role='link']",
  "[role='tab']",
  "[role='menuitem']",
  "[role='menuitemcheckbox']",
  "[role='menuitemradio']",
  "[role='option']",
  "[role='switch']",
  "[role='checkbox']",
  "[role='radio']",
  "[role='combobox']",
  "[role='listbox']",
  ".fui-Button",
  ".btn",
  "a.btn",
  ".nav-link",
  ".dropdown-item",
  ".breadcrumb-item a",
  "[data-track-action]",
].join(", ");

export function isElementDisabled(el: HTMLElement): boolean {
  if (el.hasAttribute("disabled")) {
    return true;
  }
  if (el.getAttribute("aria-disabled") === "true") {
    return true;
  }
  if (el.classList.contains("disabled")) {
    return true;
  }
  return false;
}

export function findTrackableElement(
  target: EventTarget | null,
): HTMLElement | null {
  if (!(target instanceof Element)) {
    return null;
  }
  const el = target.closest(TRACKABLE_SELECTOR) as HTMLElement | null;
  if (!el) {
    return null;
  }
  if (el.closest("[data-track-ignore]")) {
    return null;
  }
  if (isElementDisabled(el)) {
    return null;
  }
  return el;
}

export function getDataAttr(
  el: HTMLElement,
  name: string,
): string | undefined {
  const value = el.getAttribute(name);
  if (value != null && value.trim() !== "") {
    return value.trim();
  }
  let parent: HTMLElement | null = el.parentElement;
  let depth = 0;
  while (parent && depth < 5) {
    const parentValue = parent.getAttribute(name);
    if (parentValue != null && parentValue.trim() !== "") {
      return parentValue.trim();
    }
    parent = parent.parentElement;
    depth += 1;
  }
  return undefined;
}

export function inferActionName(el: HTMLElement): string {
  const explicit = getDataAttr(el, "data-track-action");
  if (explicit) {
    return explicit;
  }
  const ariaLabel = el.getAttribute("aria-label");
  if (ariaLabel && ariaLabel.trim()) {
    return ariaLabel.trim().slice(0, 120);
  }
  const text = (el.textContent || "").replace(/\s+/g, " ").trim();
  if (text) {
    return text.slice(0, 120);
  }
  const title = el.getAttribute("title");
  if (title && title.trim()) {
    return title.trim().slice(0, 120);
  }
  if (el.id) {
    return el.id;
  }
  return "Unknown";
}

export function inferEventName(el: HTMLElement, role: string | null): string {
  const explicit = getDataAttr(el, "data-track-event");
  if (explicit) {
    return explicit;
  }
  if (role === "tab") {
    return "Tab Click";
  }
  if (role === "link") {
    return "Link Click";
  }
  if (role && role.startsWith("menuitem")) {
    return "Menu Click";
  }
  if (role === "option") {
    return "Option Click";
  }
  if (role === "combobox" || role === "listbox") {
    return "Dropdown Click";
  }
  if (role === "checkbox") {
    return "Checkbox Click";
  }
  if (role === "radio") {
    return "Radio Click";
  }
  if (el.classList.contains("dropdown-item")) {
    return "Menu Click";
  }
  if (el.classList.contains("nav-link")) {
    return "Tab Click";
  }
  if (el.tagName === "A" || el.getAttribute("role") === "link") {
    return "Link Click";
  }
  return "Button Click";
}

export function inferModuleName(
  el: HTMLElement,
  explicit?: string,
): string | undefined {
  if (explicit) {
    return explicit;
  }
  if (el.classList.contains("nav-link") || el.getAttribute("role") === "tab") {
    return "Navigation";
  }
  if (
    el.classList.contains("dropdown-item") ||
    el.closest(".dropdown-menu, .help-menu")
  ) {
    return "Header";
  }
  if (el.classList.contains("locationDropdownTrigger")) {
    return "Header";
  }
  if (el.closest(".dashboard-header-actions, .dashboard-header")) {
    return "Header";
  }
  return undefined;
}

export function inferChangeEventName(el: HTMLElement): string {
  const explicit = getDataAttr(el, "data-track-event");
  if (explicit) {
    return explicit;
  }
  const role = el.getAttribute("role");
  if (role === "combobox" || role === "listbox") {
    return "Dropdown Change";
  }
  if (el.tagName === "SELECT") {
    return "Dropdown Change";
  }
  if (role === "checkbox" || (el instanceof HTMLInputElement && el.type === "checkbox")) {
    return "Checkbox Change";
  }
  if (role === "radio" || (el instanceof HTMLInputElement && el.type === "radio")) {
    return "Radio Change";
  }
  if (el.tagName === "INPUT" || el.tagName === "TEXTAREA") {
    return "Input Change";
  }
  return "Value Change";
}

export function getDialogContext(el: HTMLElement): DialogContext {
  const dialogEl = el.closest(
    "[role='dialog'], .modal, .fui-DialogSurface, .ms-Dialog, .ms-Panel",
  ) as HTMLElement | null;
  if (!dialogEl) {
    return {};
  }

  const dialogId = dialogEl.id || undefined;
  const dialogAriaLabel = dialogEl.getAttribute("aria-label") || undefined;
  const dialogAriaLabelledBy =
    dialogEl.getAttribute("aria-labelledby") || undefined;

  const resolveTitleFromLabelledBy = (): string | undefined => {
    if (!dialogAriaLabelledBy) return undefined;
    const titleEl = document.getElementById(dialogAriaLabelledBy);
    const txt = (titleEl?.textContent || "").replace(/\s+/g, " ").trim();
    return txt ? txt.slice(0, 160) : undefined;
  };

  const resolveTitleFromHeading = (): string | undefined => {
    const candidate = dialogEl.querySelector(
      "[data-testid='dialog-title'], .ms-Dialog-title, .ms-Panel-headerText, h1, h2, h3, [role='heading']",
    ) as HTMLElement | null;
    const txt = (candidate?.textContent || "").replace(/\s+/g, " ").trim();
    return txt ? txt.slice(0, 160) : undefined;
  };

  const dialogTitle =
    resolveTitleFromLabelledBy() || resolveTitleFromHeading() || undefined;

  return {
    dialogId,
    dialogAriaLabel,
    dialogAriaLabelledBy,
    dialogTitle,
  };
}

export function buildCommonMetadata(
  el: HTMLElement,
): Record<string, unknown> {
  return {
    elementId: el.id || undefined,
    className: typeof el.className === "string" ? el.className : undefined,
    tagName: el.tagName,
    role: el.getAttribute("role") || undefined,
    trackModule: getDataAttr(el, "data-track-module"),
    trackAction: getDataAttr(el, "data-track-action"),
    trackStep: getDataAttr(el, "data-track-step"),
  };
}

export function inferFieldIdentity(el: HTMLElement): {
  fieldName?: string;
  fieldTag?: string;
  fieldInputType?: string;
} {
  const explicit = getDataAttr(el, "data-track-action");
  const ariaLabel = el.getAttribute("aria-label");
  const nameAttr = el.getAttribute("name");
  const id = el.id;
  const fieldName =
    explicit ||
    (ariaLabel && ariaLabel.trim() ? ariaLabel.trim().slice(0, 160) : undefined) ||
    (nameAttr && nameAttr.trim() ? nameAttr.trim().slice(0, 160) : undefined) ||
    (id ? id.slice(0, 160) : undefined);

  const fieldTag = el.tagName;
  const fieldInputType =
    el instanceof HTMLInputElement ? el.type : undefined;

  return { fieldName, fieldTag, fieldInputType };
}
