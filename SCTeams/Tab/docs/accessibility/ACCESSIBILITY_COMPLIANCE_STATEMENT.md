# Accessibility Compliance Statement (AreYouSafe? Microsoft Teams App)

**Product**: AreYouSafe? Microsoft Teams App (Teams Tab experience)  
**Document owner**: Vendor / Engineering  
**Last updated**: 2026-04-23  
**Status**: Draft (to be replaced/augmented by VPAT/ACR after verification)

## 1) Scope
This statement covers the **Microsoft Teams Tab** user interface delivered by this repository (the “AreYouSafe?” tab experience), including:

- **Dashboards**: incident lists, SOS/assistance views, reports dashboards, and related UI
- **Alerts**: travel and weather alerts dashboards (admin views)
- **In-app notifications**: toast-style status/confirmation messaging shown inside the tab

Out of scope for this statement unless explicitly stated otherwise:

- Microsoft Teams host application accessibility (Microsoft-provided)
- Third-party web content opened in a browser window (e.g., external advisory links)
- Back-end services and APIs except where they affect the UI’s ability to present accessible status/error messaging

## 2) Conformance targets
The vendor’s accessibility objective is to conform to:

- **WCAG 2.1 AA** (target baseline)
- **WCAG 2.2 AA** (best-effort delta review; we will document any applicable deltas and remediation)
- **Section 508** (U.S.) alignment, primarily via conformance to WCAG 2.x AA criteria
- **EN 301 549** (EU) applicability: **available upon request** (we can provide an EN 301 549 mapping / ACR once verification is complete and scope is confirmed by the customer)

## 3) Teams-specific disclosures
### 3.1 Desktop + Web coverage
The tab is intended to run inside Microsoft Teams as:

- **Teams desktop** (Windows) and
- **Teams web**

This statement’s **verified assistive technology testing** (Section 4) is currently focused on **Teams desktop on Windows**.

### 3.2 Keyboard-only operation
Goal: all user-facing functionality is operable using **keyboard-only** navigation (Tab/Shift+Tab, arrow keys where applicable, Enter/Space for activation), including:

- Switching tabs and reaching all controls
- Opening and closing dialogs/popovers
- Submitting forms and selections
- Dismissing notifications when dismiss controls exist

Any exceptions and their remediation status are documented in **Known limitations** (Section 6).

### 3.3 Screen reader behavior for alerts and dashboards
Goal: when using a screen reader, the UI provides:

- Clear **structure** (headings/landmarks) for dashboards and major sections
- Correct **names/roles/states** for controls (including icon buttons)
- Announcements for important **status changes** (loading complete, save confirmation, and errors), using appropriate live regions

## 4) Assistive Technology (AT) coverage and testing
### 4.1 Tested configurations (current)
The following configuration is the current primary verification target:

- **Platform**: Windows
- **Host**: Microsoft Teams desktop
- **Screen reader**: **NVDA**

We will record versions (Teams + NVDA + browser engine) during verification and include them in a final VPAT/ACR.

### 4.2 Not yet tested (current)
Unless explicitly documented in a VPAT/ACR, the following are not yet represented as verified test coverage:

- JAWS on Windows
- VoiceOver on macOS (Teams desktop) or iOS
- Narrator on Windows
- TalkBack on Android
- Teams web in specific browsers (Edge/Chrome/Safari) with screen readers

## 5) Standards coverage (summary)
This statement is an overview. A formal **VPAT/ACR** can be provided after verification, typically including per-criterion notes.

- **WCAG 2.1 AA**: Targeted; verification and remediation in progress
- **WCAG 2.2 AA**: Delta review planned; any applicable issues will be recorded and remediated or documented
- **Section 508**: Supported via WCAG 2.x AA conformance mapping
- **EN 301 549**: Mapping can be provided if required by the customer (post-verification)

## 6) Known limitations and planned remediation
The items below reflect areas we are actively validating and improving for keyboard-only and NVDA use, with emphasis on “alerts and dashboards”:

- **Status/Toast announcements**: toast-style notifications and async “loading/saved/error” states may not always be announced consistently by screen readers without explicit live-region support.
  - **Planned remediation**: add explicit `aria-live` / `role="status"` (polite) and `role="alert"` (assertive) patterns where appropriate.
- **Dashboard navigation structure**: dashboards may benefit from explicit headings and/or landmarks to improve screen reader navigation.
  - **Planned remediation**: introduce consistent semantic structure for main sections.
- **Tabs semantics in embedded webviews**: tab components must provide correct roles/states and keyboard behavior across Teams host environments.
  - **Planned remediation**: validate current implementation; switch to Fluent UI tabs if needed for consistent accessibility.

Remediation timeline: **in progress**; a dated remediation schedule will be published once verification results are captured and prioritized.

## 7) Requesting a VPAT/ACR
We can provide one of the following (based on customer preference):

- **VPAT/ACR** (e.g., ITI VPAT format), post-verification; or
- A customer-provided accessibility questionnaire populated with verified results

To proceed, please provide:

- Preferred template (VPAT version) and any customer-specific scope constraints
- Required platforms (Teams desktop vs web, and OS/browser requirements)
- Required screen readers and versions

