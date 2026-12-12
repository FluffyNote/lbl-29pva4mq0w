# League Build Lab — Sequence Reliability milestone

Date: November 4, 2026. Based on the **Trade-off Lens** ZIP. The *default homepage and default numbers* are preserved pixel-for-pixel. No champion or item numerical data was changed and no new game mechanic is claimed to be independently validated by this update.

## The question it answers

An item can save a burst only while its conditional magic shield is ready. Players can now replay the same selected hit sequence with that shield **prepared** versus **unavailable**, and examine a deliberately hypothetical physical follow-up that magic-only shielding does not block. This helps clarify a defensive trade-off without adding a large new homepage panel.

## Try it

1. Open the standalone demo. Leave Master Yi versus Veigar at 610 AP and Wit's End against Maw.
2. Click the gold insight banner and choose **Check shield reliability**. The prepared Lifeline version of Maw survives with about **121 HP**; the version without its Lifeline shield falls with about **169 HP overkill** under this focused static model. Wit's End has no modeled conditional shield, so its result does not change.
3. Choose **Test shields unavailable** to apply the condition to the **main** timeline and item comparisons. Restore with **Test shields ready**.
4. Open **Advanced assumptions**. Choose **Physical hit after the spell burst** of 150, 300 or 500 **raw** physical damage. A new **P** event appears on the timeline at 2.8s. Click it for the armor-mitigated damage. Magic-only shields do not absorb this hit. If the champion was already down before the hypothetical follow-up, the P event is marked skipped for that build.
5. Save, share, and load the exact experiment. Both added condition values are included in notebook saves and share codes. Reset returns to the original condition: shields prepared, no follow-up.

## Files and architecture

- `sequence_conditions.js`: narrowly scoped scenario conditions, allowed input presets, new hypothetical typed hit event.
- `engine.js`: generic incoming event loop now optionally consumes the typed physical event and respects the shield-readiness condition. Explicit `simulate(s,itemId,{shields:true|false})` remains available for independent counterfactual replay. Old defaults are untouched.
- `reliability_models.js`: side-effect-free comparison of prepared/unavailable shield conditions for both selected items; net HP benefit is computed by replaying the full sequence (and can differ from shield absorption because subsequent damage can depend on current HP).
- `app.js`, `index.html`: only add two choices in collapsed **Advanced assumptions** and an optional **Check shield reliability** view from the existing gold explanation modal. No homepage layout changes.
- PWA cache version advanced and new modules included in the offline shell. Standalone demo generated from the same sources.

## Model scope (important)

- The additional physical event is **not** an automatically calculated opponent auto attack. The user chooses 150, 300 or 500 **raw** damage, reduced by the target's modeled armor. This hit does not invoke enemy champion passive attacks, item on-hit, crits, attack-speed sequencing, crowd control, or hit probability.
- Only **Maw, Hexdrinker, and Kaenic** conditional magic shield availability is changed by the readiness selection. No cooldown timer, Kaenic recharge, repeated Lifeline proc, active invulnerability, or partial shield availability is modeled.
- At the engine's original 26.21 snapshot, Veigar, Annie, Lux, and Ahri are focused enemy models. Player champion base stats and outgoing models have their previous limits; all 173 champions are selectable but *not* universally simulated. These are deterministic scenarios, **not** full duels or guaranteed in-game outcomes.
- The hypothetical hit is processed **after** the selected spell events. When earlier events already reduce the player to 0 HP or below, that late hypothetical packet is marked skipped; historical spell simulation semantics are otherwise unchanged for regression compatibility.
- This milestone does not certify the older model's patch-specific formulas, ability timing, item catalog or actual life-cycle effects against the live game. A real patch audit and wider spell/item coverage are separate engineering tasks.

## Tests

```bash
node test_sequence_conditions.js
python test_sequence_ui.py
```

The new numerical test includes 256 combined player/opponent/AP/follow-up/shield-readiness sweeps, plus independent targeted unit tests. Existing numerical suites remain unchanged and pass. The browser test covers a pixel-identical original home screen, shield readiness toggles, one-click scenario replay, physical timeline details, no extra miss-spell controls, saving, importing via share encoding, resetting, Trade-off Lens, mobile layout and the standalone build. Existing UI browser regression scripts were updated only to load the new modules and were run again.
