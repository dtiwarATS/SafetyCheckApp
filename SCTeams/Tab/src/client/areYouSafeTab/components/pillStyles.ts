import type { CSSProperties } from "react";

/**
 * Shared pill/badge styles so status pills (e.g. "In Progress") and
 * travel advisory pills (e.g. "Level 2: Exercise Increased Caution")
 * have identical height, width, font size, font weight, padding, and shape.
 */

export const PILL_STYLES: CSSProperties = {
  fontSize: "14px",
  fontWeight: 600,
  padding: "4px 12px",
  borderRadius: "9999px",
  display: "inline-block",
};
