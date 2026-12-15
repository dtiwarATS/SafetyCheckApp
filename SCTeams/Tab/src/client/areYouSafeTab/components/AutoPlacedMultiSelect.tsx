import React, { useCallback, useEffect, useRef } from "react";
import { MultiSelect } from "react-multi-select-component";

type AutoPlacedMultiSelectProps = React.ComponentProps<typeof MultiSelect> & {
  /** Applied to the wrapper element; `MultiSelect` itself ignores `style`. */
  style?: React.CSSProperties;
  wrapperClassName?: string;
  /** Render the dropdown menu with fixed viewport positioning so scroll/hidden ancestors do not clip it. */
  fixedMenu?: boolean;
};

const MENU_GAP = 8;
/** Below this much free space the menu is flipped above the field. */
const MIN_MENU_HEIGHT = 180;
const MIN_OPTIONS_HEIGHT = 120;
const MAX_OPTIONS_HEIGHT = 320;

/**
 * Vertical bounds of the closest scrolling/clipping ancestors, so the menu can
 * be kept inside whatever container would otherwise cut it off. Measured on the
 * padding box, because a container's own horizontal scrollbar sits inside its
 * border box and would otherwise overlap the bottom of the menu.
 */
function getClipBounds(el: HTMLElement): { top: number; bottom: number } {
  let top = 0;
  let bottom = document.documentElement.clientHeight;
  let node: HTMLElement | null = el.parentElement;
  while (node != null && node !== document.body) {
    const style = window.getComputedStyle(node);
    const overflowY = style.overflowY;
    if (overflowY === "auto" || overflowY === "scroll" || overflowY === "hidden") {
      const rect = node.getBoundingClientRect();
      const nodeTop = rect.top + (parseFloat(style.borderTopWidth) || 0);
      top = Math.max(top, nodeTop);
      bottom = Math.min(bottom, nodeTop + node.clientHeight);
    }
    node = node.parentElement;
  }
  return { top, bottom };
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

/**
 * Trims the option list down to a whole number of rows. A half-visible row at
 * the bottom edge reads as "the menu is cut off" even when it scrolls fine.
 */
function snapToWholeRows(options: HTMLElement, maxHeight: number): number {
  const row = options.querySelector("li, .select-item") as HTMLElement | null;
  const rowHeight = row != null ? row.offsetHeight : 0;
  if (rowHeight <= 0) return maxHeight;

  const style = window.getComputedStyle(options);
  const paddingY =
    (parseFloat(style.paddingTop) || 0) + (parseFloat(style.paddingBottom) || 0);
  const rows = Math.floor((maxHeight - paddingY) / rowHeight);
  if (rows < 1) return maxHeight;
  return rows * rowHeight + paddingY;
}

/**
 * `react-multi-select-component` always drops its menu below the field, so in a
 * scrollable dialog the option list is clipped. This wrapper measures the free
 * space, flips the menu above the field when needed and caps the option list to
 * what actually fits.
 */
const AutoPlacedMultiSelect = (props: AutoPlacedMultiSelectProps) => {
  const { style, wrapperClassName, fixedMenu, onMenuToggle, ...multiSelectProps } = props;
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const isOpenRef = useRef(false);
  const frameRef = useRef<number | null>(null);

  const positionMenu = useCallback(() => {
    const wrapper = wrapperRef.current;
    if (wrapper == null) return;
    const container = wrapper.querySelector(
      ".dropdown-container",
    ) as HTMLElement | null;
    const content = wrapper.querySelector(
      ".dropdown-content",
    ) as HTMLElement | null;
    if (container == null || content == null) return;

    const containerRect = container.getBoundingClientRect();
    const viewportHeight = document.documentElement.clientHeight;
    let cbOriginLeft = 0;
    let cbOriginTop = 0;
    let clip: { top: number; bottom: number };

    if (fixedMenu) {
      content.style.position = "fixed";
      content.style.left = "0px";
      content.style.top = "0px";
      content.style.right = "auto";
      content.style.bottom = "auto";
      content.style.margin = "0";
      content.style.width = `${Math.round(containerRect.width)}px`;
      content.style.maxWidth = `${Math.round(containerRect.width)}px`;
      content.style.zIndex = "2100";

      const cbOrigin = content.getBoundingClientRect();
      cbOriginLeft = cbOrigin.left;
      cbOriginTop = cbOrigin.top;

      let topBound = MENU_GAP;
      let bottomBound = viewportHeight - MENU_GAP;
      // If an ancestor (e.g. DialogSurface with transform/filter/contain) forms the
      // containing block for `position: fixed`, only ancestors at or above it clip `content`.
      if (Math.abs(cbOriginLeft) > 1 || Math.abs(cbOriginTop) > 1) {
        let node: HTMLElement | null = container.parentElement;
        while (node != null && node !== document.body) {
          const st = window.getComputedStyle(node);
          const rect = node.getBoundingClientRect();
          if (
            rect.top <= cbOriginTop + 2 &&
            rect.left <= cbOriginLeft + 2 &&
            (st.overflowY === "auto" ||
              st.overflowY === "scroll" ||
              st.overflowY === "hidden")
          ) {
            topBound = Math.max(topBound, rect.top + MENU_GAP);
            bottomBound = Math.min(bottomBound, rect.bottom - MENU_GAP);
          }
          node = node.parentElement;
        }
      }
      clip = { top: topBound, bottom: bottomBound };
    } else {
      clip = getClipBounds(container);
    }

    const spaceBelow = clip.bottom - containerRect.bottom - MENU_GAP;
    const spaceAbove = containerRect.top - clip.top - MENU_GAP;
    const openUpwards = spaceBelow < MIN_MENU_HEIGHT && spaceAbove > spaceBelow;
    const available = openUpwards ? spaceAbove : spaceBelow;

    // Flipping itself is done in CSS so per-field menu styling keeps working.
    wrapper.setAttribute("data-menu-placement", openUpwards ? "top" : "bottom");

    const panel = content.querySelector(".panel-content") as HTMLElement | null;
    const options = content.querySelector(".options") as HTMLElement | null;
    if (panel == null || options == null) return;

    // Everything in the panel that is not the scrollable option list (search box).
    const chromeHeight = panel.offsetHeight - options.offsetHeight;
    const maxHeight = clamp(
      available - chromeHeight,
      MIN_OPTIONS_HEIGHT,
      MAX_OPTIONS_HEIGHT,
    );
    options.style.maxHeight = `${snapToWholeRows(options, maxHeight)}px`;

    if (fixedMenu) {
      const menuHeight = content.offsetHeight;
      content.style.left = `${Math.round(containerRect.left - cbOriginLeft)}px`;
      content.style.top = openUpwards
        ? `${Math.round(containerRect.top - 4 - menuHeight - cbOriginTop)}px`
        : `${Math.round(containerRect.bottom + 4 - cbOriginTop)}px`;
    }
  }, [fixedMenu]);

  const schedulePositionMenu = useCallback(() => {
    if (frameRef.current != null) return;
    frameRef.current = window.requestAnimationFrame(() => {
      frameRef.current = null;
      if (isOpenRef.current) positionMenu();
    });
  }, [positionMenu]);

  // Size the menu in the same task it is inserted. `onMenuToggle` only runs
  // after the browser has already painted the menu at its natural height, which
  // briefly overflows the scroll container and makes its scrollbar flicker.
  useEffect(() => {
    const wrapper = wrapperRef.current;
    if (wrapper == null || typeof MutationObserver === "undefined") return;
    const observer = new MutationObserver(() => {
      if (wrapper.querySelector(".dropdown-content") != null) positionMenu();
    });
    observer.observe(wrapper, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, [positionMenu]);

  useEffect(() => {
    const onViewportChange = () => schedulePositionMenu();
    window.addEventListener("scroll", onViewportChange, true);
    window.addEventListener("resize", onViewportChange);
    return () => {
      window.removeEventListener("scroll", onViewportChange, true);
      window.removeEventListener("resize", onViewportChange);
      if (frameRef.current != null) {
        window.cancelAnimationFrame(frameRef.current);
        frameRef.current = null;
      }
    };
  }, [schedulePositionMenu]);

  // Options can change while the menu is open (e.g. members finish loading).
  useEffect(() => {
    if (isOpenRef.current) schedulePositionMenu();
  });

  const handleMenuToggle = useCallback(
    (isOpen: boolean) => {
      isOpenRef.current = !!isOpen;
      if (isOpen) {
        schedulePositionMenu();
      } else {
        wrapperRef.current?.removeAttribute("data-menu-placement");
      }
      if (typeof onMenuToggle === "function") onMenuToggle(isOpen);
    },
    [onMenuToggle, schedulePositionMenu],
  );

  return (
    <div
      ref={wrapperRef}
      className={
        wrapperClassName
          ? `auto-placed-multiselect ${wrapperClassName}`
          : "auto-placed-multiselect"
      }
      style={style}
    >
      <MultiSelect {...multiSelectProps} onMenuToggle={handleMenuToggle} />
    </div>
  );
};

export default AutoPlacedMultiSelect;
