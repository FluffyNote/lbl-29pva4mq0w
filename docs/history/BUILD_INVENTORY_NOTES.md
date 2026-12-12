# League Build Lab — Build inventory and audit notes
30 November 2026

## What changed
- Added a small **Build inventory · Optional** entry under Fight Conditions; no new homepage panel.
- Supports up to five shared normal inventory slots plus the current-versus-test decision slot.
- **Mid** role-quest boots reserve one of the six ordinary item slots, never an extra one.
- **Bot** quest completion unlocks a seventh **boots-only** slot; it disappears when the quest is not complete.
- Shared equipped item attributes affect both simulation branches, attack estimates, the counterattack inspector, and post-burst response window.
- The item selection disallows duplicate unique items, more than one pair of boots, or stacking Maw and Hexdrinker Lifeline. Invalid legacy/imported inventories normalize to a safe subset.
- Inventory state persists across ordinary local saves, notebook saves, and share codes.
- Existing default Wit's End vs Maw result remains unchanged when inventory is empty.

## Current patch and completeness
- Live game patch as of Nov 30: **26.23** (Riot schedule: November 18, 2026; next is 26.24 on December 9).
- **Core scenario formulas and 12 focused item profiles are still 26.21.** We deliberately do not claim full 26.23 item coverage or current-passive validity.
- Only the existing modeled attributes, a Kaenic prepared magic shield, a single Maw or Hexdrinker Lifeline, and Wit's End on-hit are calculated where supported.
- **Not modeled**: most item actives/passives, arbitrary items outside the 12 profiles, armor/magic penetration from newly introduced items, unique stacking exceptions, entire enemy inventories, full boot passive effects, detailed combat timings, and all champion abilities.
- The 173 champion choices remain selectable; only supported encounters receive a numeric verdict.

## Audit and tests
- Legacy numerical suite unchanged with an empty inventory.
- Dedicated engine test: standard six slots, Mid boots reserving a slot, Bot quest completed vs pending, shared HP/MR/AS/on-hit/conditional shield effects, invalid/duplicate handling, and no input mutation.
- Dedicated browser test: add/remove items, modal usability on desktop/mobile, Mid and Bot quest controls, state persistence, original combat view.
- Historical browser checks: original page still matches its pre-inventory appearance when the intentional new inventory control is hidden, confirming other layout elements are preserved.

## Next build recommendations
1. Obtain a verified **26.23 Data Dragon item catalog**, retaining patch metadata and separating catalog from simulation support.
2. Implement a plugin registry for item passives and conditional triggers, with tests per item and per patch.
3. Make all six main item slots and the opponent's build independently editable once the items' effects are properly modeled.
