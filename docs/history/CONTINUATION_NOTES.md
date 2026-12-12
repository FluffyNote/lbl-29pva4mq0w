# Original-UI continuation — November 2, 2026

## Source of truth
Original `League_Build_Lab_Experiment_Website.zip` from the user. The continued version that inserted a large Threat Window panel is **not** the UI baseline.

## Preserved (not redesigned)
- `index.html` is byte-for-byte identical to the user-supplied original.
- All original style rules are intact; only modal-specific CSS is appended.
- All original combat formulas, item definitions, UI panels, notebook/sharing, PWA, and Windows launcher remain in place.

## Added
1. `exploreThreatAP` (imported and checked from the previously approved Threat Window), sampling AP in 5-AP steps without mutating state.
2. Threat Window moved into existing breakpoint explanation modal, where bands and rows are clickable and rerun the original calculation.
3. Item-comparison explanation accessible by clicking the existing gold insight. Shows modeled shield absorption, per-event damage comparison, starting HP, MR, gold and approximate damage tradeoff.
4. New regression tests for threat-band classification and UI interactions.
5. Service-worker cache version bumped so updates deploy correctly on a previously installed PWA.

## Known issue preserved
The original MR breakpoint search loses Lifeline when Maw/Hexdrinker is chosen as the *base* item. This is a pre-existing engine bug; the user requested feature continuation, not that repair.

## Visual verification
Playwright desktop 1366x900 rendering was pixel-identical to the user-supplied original before opening any popup.
