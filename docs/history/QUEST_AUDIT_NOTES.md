# League Build Lab — Role Quest Audit (7 November 2026)

## UX fix

Only **Mid** asks which Tier 2 boots are equipped, because this form models the **Mid role-quest upgrade to Tier 3 boots**. Top, Jungle, Bot, Support, and Not specified do not show the question. Other roles' ordinary footwear belongs in the future complete-inventory model; it is not silently inferred here.

Mid retains the optional Tier 2 boots selector when the quest is pending, because base boots can be equipped before the upgrade; completing the quest changes the selected boot's modeled stats to Tier 3. Selecting `No equipped boots` gives no invented upgrade.

## Additional correctness fixes

1. **No cross-role reward leakage.** Changing an assigned role resets its completed flag, previous Mid boots, and any Top Teleport shield. Old share/notebook states with hidden boots for non-Mid roles are normalized before calculations.
2. **Consistent Mid magic penetration.** Completed Mid Sorcerer's → Spellslinger's magic penetration now applies to the modeled Wit's End on-hit portion of the 4-second attack sample, Counterattack Inspector, and post-burst Response Window, not only to inbound spells where the enemy wears those boots.
3. **Better keyboard/mobile behavior.** The role-quest popup attempts to retain input focus and scroll position when controls rerender.
4. **Transparency.** The popup explicitly states when no Mid boots are selected, when a quest is pending, and which rewards are not modeled.

## Remaining model limits (not errors disguised as completed features)

- Combat formulas and item stats remain pinned to **patch 26.21**; the live game is on patch 26.22. There is no live patch-updating guarantee.
- Only two player combat profiles and four enemy spell profiles are modeled. Other champions are selectable but flagged as lacking a complete combat model.
- Top XP, Jungle Smite/movement, Bot gold/seventh slot, and Support item effects are described but not fully simulated. Full inventory, other roles' base footwear, and item passives still need implementation.
- Enemy AP input while a completed Mid quest is active represents **AP before the 8% quest bonus**. Entering the post-buff in-game total would double-count it. The label shows this convention.
- Selected Mid boots effects are partial. Advanced boots effects not represented in combat are labeled in the selector.

## Verification

`node test_role_quest_audit.js` and `python test_role_quest_audit_ui.py`, plus the existing numerical and browser suites. The standalone HTML is rebuilt directly from the same CSS and JS as the installable version.
