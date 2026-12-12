# League Build Lab — Uncapped AP & Second Encounter milestone (November 3, 2026)

## Preservation rules
- Source baseline: **League_Build_Lab_Decision_Evidence_Website.zip**, not an older demo or Atlas.
- Same approved layout and CSS byte-for-byte. The only `index.html` changes are removing AP `max=2000` and changing AP slider step from 10 to 1. The idle desktop screenshot is pixel-identical to Decision Evidence at 1366×900.
- Threat Window, the 'Why this item?' Decision Evidence popup, notebook, sharing, PWA files, and Windows launcher remain intact.

## New experience
- Veigar can have any nonnegative finite numeric AP input—no in-game AP ceiling. Type 2,500, 10,000 or greater. Slider range grows based on current AP (with remaining headroom); the number field is the precision control.
- Threat Window expands beyond currently entered AP, with adaptive sample spacing to avoid thousands of simulations. All band boundaries are **sample approximations**, and at very high AP they are coarser.
- Click the **existing enemy portrait/name** to choose between Veigar and Annie in a modal. The homepage is not redesigned.
- Annie's selected Q/W/R direct-hit damage and R's learned 10/15/20% magic penetration are modeled. Excluded: Tibbers follow-up attacks/burn, stun, item and rune procs. Annie targets use her own armor/MR in the illustrative auto-attack sample.
- Champion choice and uncapped AP persist in local saves, imported/shared experiments, and notebook entries.
- MR breakpoint now searches beyond 1200 and retains item identity (fixes lost Lifeline). For Lifeline scenarios with the first survival bracket <=10,000 MR, an integer scan finds the earliest survival pocket; higher values use a faster approximate monotonic bracket search and should not be interpreted as clinically/gameplay exact.

## Test coverage
- `node test_engine.js`: original 18
- `node test_discovery.js`: original threat-window consistency checks (updated expected extension beyond 2,000 AP)
- `node test_decision.js`: 225 baseline evidence checks
- `node test_encounters.js`: 170 new checks, including Veigar baseline, Annie Q/W/R, AP to 1,000,000, and Lifeline non-monotonic breakpoint
- `python test_discovery_ui.py`: original UI comparison and popup interactions
- `python test_encounter_ui.py`: exact baseline layout screenshot, high AP, Annie encounter, notebook, keyboard and mobile

## Limitations
- Still a **focused deterministic prototype** with only 2 opponent champions and 12 modeled items, not a universal live-match predictor.
- Fixed mechanics snapshot 26.21, not automatic synchronization. Verify patches before relying on values in current games.
- `veigarLevel` is retained as a legacy saved-state field and is used as target-level for both foes; no new opponent-level UI has been added.
- An advanced realistic fight simulation remains out of scope. Save and share files include no personal account or backend.
