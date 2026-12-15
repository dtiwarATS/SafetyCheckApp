# Settings SOS Keyboard Regression Test

Last updated: 2026-04-27

## Scope
This test covers keyboard-only navigation in the Settings dialog SOS tab, including the follow-up rows:
- `Send follow-ups after SOS is requested`
- `Send follow-ups after SOS is acknowledged`

## Preconditions
- Open the app in Teams tab context.
- User has access to Settings.
- At least one team is available so SOS controls render.

## Test Case 1: Forward Tab Sequence Stays Stable
1. Open `Settings`.
2. Move to `SOS` section.
3. Use `Tab` to focus the first follow-up row `Switch`.
4. Press `Space` to toggle it on.
5. Press `Tab` once.

Expected:
- Focus moves to that row's `Configure` button.
- Focus does not jump to the first contacts multiselect/dropdown.

## Test Case 2: Shift+Tab Sequence Stays Stable
1. From the first follow-up row `Configure` button, press `Shift+Tab`.
2. Press `Shift+Tab` again.

Expected:
- Focus returns to the first row `Switch`, then to the previous SOS control in sequence.
- Focus does not reset to top-of-tab controls.

## Test Case 3: Configure Panel Focus Placement
1. Focus the first row `Configure` button and press `Enter`.
2. Wait for the follow-up side panel to open.

Expected:
- Focus lands on the first numeric input (`Follow-ups`) once on panel open.
- Focus does not repeatedly jump while typing in that input.

## Test Case 4: Escape Closes Panel Only
1. In the open follow-up panel, press `Escape`.

Expected:
- Follow-up panel closes cleanly.
- Main `Settings` dialog remains open.
- Focus returns to the same row `Configure` button that opened the panel.

## Test Case 5: Close Icon and Save Keep Focus In Settings
1. Open the first row follow-up panel via keyboard on `Configure`.
2. Close using the panel close icon.
3. Re-open and close using `Save`.

Expected:
- For both close methods, focus stays within `Settings`.
- Focus returns to the originating row `Configure` button.
- Focus does not jump to dashboard content.

## Test Case 6: Section 2 Row Behavior
1. Repeat Test Case 1 and Test Case 3 for `Send follow-ups after SOS is acknowledged`.

Expected:
- Same stable focus behavior as section 1.

## Pass Criteria
- All expected outcomes are met in Teams desktop with keyboard-only navigation.
- No unexpected focus jump to the first SOS multiselect/dropdown after toggling follow-up switches.
