# VPAT/ACR (Draft) — AreYouSafe? Microsoft Teams App

**Product**: AreYouSafe? Microsoft Teams App (Teams Tab)  
**Version**: 1.1.1 (repo `package.json`)  
**Report date**: 2026-04-23  
**Report type**: Draft (engineering self-assessment; pending verification)  

## 1) Executive summary
This document is a **draft Accessibility Conformance Report (ACR)** in a VPAT-style format intended to support customer procurement and accessibility review. It is based on:

- Review of the current Teams tab UI code in this repository
- Targeted remediation work to improve keyboard-only operation and screen reader announcements for “alerts and dashboards”

For a procurement-grade ACR/VPAT, customers often require:

- A specific VPAT template version (e.g., ITI VPAT)
- Verified results against agreed test platforms and assistive technologies

## 2) Applicable standards requested
This draft addresses the standards requested by the customer:

- **WCAG 2.1 AA** (target baseline)
- **WCAG 2.2 AA** (delta review planned; final report will document applicable deltas)
- **Section 508** (mapping supported via WCAG 2.x AA criteria)
- **EN 301 549** (if applicable): mapping can be provided once scope is confirmed

## 3) Product scope
In scope:

- Teams tab UI: dashboards, incidents lists, SOS/assistance views, alerts dashboards, dialogs, popovers, and in-tab toast notifications.

Out of scope (unless customer requests otherwise):

- Microsoft Teams host application accessibility (Microsoft-provided)
- External websites opened via `window.open()` from within the tab

## 4) Testing / verification coverage (current)
### 4.1 Primary target (current)
- **Host**: Microsoft Teams desktop (Windows)
- **Screen reader**: NVDA
- **Input**: Keyboard-only operation (no mouse)

### 4.2 Additional environments (not yet verified)
Not yet represented as verified coverage in this draft:

- Teams web (Edge/Chrome) + screen reader combinations
- JAWS (Windows), VoiceOver (macOS), Narrator (Windows), mobile screen readers

## 5) Teams-specific disclosures (requested)
### 5.1 Desktop + Web
- Intended to support Teams desktop and Teams web, with current verification focus on **Teams desktop (Windows)**.

### 5.2 Keyboard-only operation
- Target: all controls and workflows operable via keyboard.
- Remediation includes ensuring icon-only “send” affordances are operable as a real button control.

### 5.3 Screen reader behavior for alerts and dashboards
Focus areas:

- Announce toast/status notifications consistently (polite live regions)
- Provide a main landmark for dashboard content
- Ensure dynamic updates (loading/success/error) are perceivable by screen reader users

## 6) Implemented remediation notes (high-signal)
The following improvements were implemented to support screen reader announcements and keyboard interaction:

- **Live region for toasts/notifications**: React-Bootstrap toast containers were updated to include `role="status"`, `aria-live="polite"`, and `aria-atomic="true"` in:
  - `src/client/areYouSafeTab/components/Notification.tsx`
  - `src/client/areYouSafeTab/components/NeedAssistance.tsx`
  - `src/client/areYouSafeTab/components/NeedAssistanceGrid.tsx`
  - `src/client/areYouSafeTab/components/ExportIncComp.tsx`
- **Keyboard operability (send icon)**: The send icon in `NeedAssistance.tsx` was converted to a focusable `<button type="button">` with an accessible name (`aria-label="Send"`), ensuring keyboard and screen reader operability.
- **Dashboard landmark**: The primary content region was wrapped in a `<main aria-label="Dashboard content">` landmark in `src/client/areYouSafeTab/DashboardNew.tsx`.

## 7) Known limitations (to be verified and tracked)
Until verification is complete across the agreed scope, the following should be treated as **potential limitations** requiring validation:

- Tab semantics and keyboard behavior inside embedded Teams webviews (depending on host engine)
- Completeness of status announcements for all async operations (loading, saving, errors) across all dashboards
- Heading/landmark structure consistency across all screens

## 8) Planned next steps to finalize a VPAT/ACR
- Confirm customer-required scope: Teams desktop vs Teams web, required browsers, required screen readers.
- Run verification testing in the agreed environments and capture results.
- Produce the final VPAT/ACR in the customer’s preferred template with per-criterion notes and exceptions.

## 9) Reference documents
- `docs/accessibility/ACCESSIBILITY_COMPLIANCE_STATEMENT.md`

