# League Build Lab — Trade-off Lens milestone

Date: November 4, 2026. Extends the previously approved **Counterattack Inspector** release. **The homepage UI is unchanged**; all new interaction lives inside the existing gold-banner item explanation modal.

## Why this feature exists

The existing model answers whether the selected item survives and how individual offensive hits change. This milestone connects both questions with a short, *scenario-bounded* set of alternatives. It never promotes a generic global "best item" and never turns listed item prices into a gold-budget system.

## How to try it

1. Open `Standalone_Demo.html` or run the full website on localhost/HTTPS.
2. In the default Master Yi vs Veigar experiment, click the gold result insight banner.
3. Click **Compare my trade-offs**.
4. At the default 610 AP with Q/W/R, exactly **3 of 11** non-empty modeled items survive: Kaenic Rookern, Maw of Malmortius, and Force of Nature.
   - **Most protection:** Kaenic Rookern, about **843 HP** remaining.
   - **Most modeled offense:** Maw of Malmortius, about **638** in the illustrative four-second auto sample.
   - **Lower item cost:** Force of Nature, listed at **2,800 gold** within the modeled survivors.
5. Choose **Keep 100 HP** or **Keep 300 HP** to require a larger remaining-health buffer. At 300 HP, Maw drops out of the eligible set.
6. Click **Test this item** to apply that candidate as the experiment item and return to the same original comparison timeline.
7. Raise Veigar AP enough that no item survives: the lens says none satisfy the chosen safety requirement and labels its closest examples as *still falling*. It does not promote them as survival recommendations.

## Implementation

- New `tradeoff_models.js` is a pure calculation adapter above the existing `engine.js` and `offense_models.js`. It replays each of the **11 non-empty focused item options** with the same scenario: one item per comparison, all other conditions unchanged.
- The three named priorities are (1) highest final HP, (2) highest indicative continuous four-second basic-attack damage among survivors, and (3) lowest listed item cost among survivors.
- Choices have a minimum remaining HP control of **any survival**, **100**, or **300** HP. Multi-purpose winners are combined into one card to avoid repeated recommendations.
- A single ordinary basic attack is displayed for additional context, separately from the continuous four-second sample. Individual spell hits remain in the pre-existing Counterattack Inspector.
- Trade-off control state is intentionally temporary; it changes no saved experiment until an item is selected. Selection reuses `s.test` and existing save/share logic.
- The standalone HTML has the same model as the website. PWA cache version bumped and `tradeoff_models.js` added to the pre-cache.

## Scope & limitations

The modeled data and formulas remain at the **static patch 26.21 focused snapshot**, not live-patch verified. It does not support a six-item inventory, full enemy passives, rune effects, real animation timing, full champion combos, or generalized purchase recommendations. Force of Nature is modeled at zero Steadfast stacks; other unmodeled effects are disclosed in the item descriptions and the Method view. The trade-off lens is restricted to Master Yi/Garen against Veigar/Annie/Lux/Ahri because these are the currently modeled outgoing and incoming encounters. The champion selector still includes the full 173 names, but unsupported scenarios are not assigned invented results.

## Tests

Run:

```bash
node test_tradeoff_models.js
python test_tradeoff_ui.py
```

The model test exercises 384 player/opponent/level/AP/margin combinations, plus default priorities, no-survivor cases, model gating and state non-mutation. The UI test verifies the homepage is pixel-identical to the Counterattack ZIP at 1366×900, safety filters, item replay, 10,000 AP, Garen/Annie, notebook, mobile layout, and the standalone demo. Earlier numerical and browser suites are preserved.
