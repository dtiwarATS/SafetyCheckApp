import React from "react";

const stroke = { fill: "none", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true };

export const CheckIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" strokeWidth="2" {...stroke}>
    <circle cx="12" cy="12" r="10" />
    <path d="M8 12.5l3 3 5-6" />
  </svg>
);

export const MinusIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" strokeWidth="2.4" {...stroke}>
    <path d="M5 12h14" />
  </svg>
);

export const PlusIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" strokeWidth="2.4" {...stroke}>
    <path d="M12 5v14M5 12h14" />
  </svg>
);

export const WarnIcon = ({ size = 18 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" strokeWidth="2" style={{ flex: "none", marginTop: size === 18 ? 1 : 0 }} {...stroke}>
    <path d="M12 3l10 18H2L12 3z" />
    <path d="M12 10v5M12 18h.01" />
  </svg>
);

export const InfoIcon = ({ size = 18 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" strokeWidth="2" style={{ flex: "none" }} {...stroke}>
    <circle cx="12" cy="12" r="10" />
    <path d="M12 11v6M12 7.5h.01" />
  </svg>
);

export const SearchIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" strokeWidth="2" {...stroke} stroke="#596070">
    <circle cx="11" cy="11" r="7" />
    <path d="M20 20l-3.5-3.5" />
  </svg>
);

export const ChevronLeftIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" strokeWidth="2" {...stroke}>
    <path d="M15 6l-6 6 6 6" />
  </svg>
);

export const ChevronRightIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" strokeWidth="2" {...stroke}>
    <path d="M9 6l6 6-6 6" />
  </svg>
);
