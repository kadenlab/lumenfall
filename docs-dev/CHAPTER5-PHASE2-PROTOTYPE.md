# Chapter 5 second half — Phase 2 (MAP 5–7)

Approved 2027-01-01 (「進めていいよ全部」). Read furnace heat → defeat
灰燼の炉心王 → see the city's conclusion, across three maps: MAP 5 旧分灯塔
(tutorial), MAP 6 冷却回廊 (optional detour: coolant-warden + 耐熱の外套),
MAP 7 炉心の間 (king + switchover device). Chapter 6 itself is out of scope
and appears only as the named destination in the ending.

## Flow

- Entrance: lower city (MAP 1) north exit `tower` → MAP 5, gated on
  `part1Complete` (MAP 6/7 share the gate). Return exits stay open; free rest
  points in MAP 5 and MAP 7; chests `tower-cache` (MAP 5) and
  `cooling-cache` (MAP 6, 耐熱の外套: armor −7, halves the heat bonus only).
  MAP 5 exits north-west to MAP 6 and north to MAP 7; MAP 6 also leads to
  MAP 7, so the corridor is a true optional detour — the king is beatable at
  Lv14 without its gear or XP (tested).
- Tutorial: 炉熱の番犬 (`heat-sentry`, HP360/ATK26/XP225) plus a maintenance
  record teach furnace heat before the boss. It is not a hard gate.
- Boss: 灰燼の炉心王 (`furnace-king`, HP1050/ATK28/XP480/G300, scripted).
  4-action cycle normal 28 / telegraph 16 / big 88 / normal 28; phase 2
  (HP ≤ 50%) adds +4 (+8 on the big hit).
- Furnace heat (`combat.ts`, battle-local, never saved): +1 after every enemy
  action, cap 5, adds heat×3 raw damage. `分灯弁を開く` (vent) resets heat
  and halves that turn's enemy raw damage. Venting at low heat (1–2) exposes
  the core for +25% on the next damaging attack; venting at high heat
  (≥3, 高炉熱) is the rewarding play: +75% on the next damaging attack plus a
  distribution membrane that halves the next big hit after the vent turn
  (consumed once). Halving applies only once per hit: the vent's own halving
  and the membrane's halving never stack, so opening the vent again while a
  membrane is up halves that hit via the vent only (big hit 88 → 44, not 22)
  and leaves the membrane up for a later big hit. Guard
  quarters incoming damage as usual. The maintenance record, enemy intros,
  command label and battle status all teach the high-heat timing.
- Healing is unchanged (灯の癒し 58 / 薬草 65). At Lv14 with ordinary Chapter 4
  gear (ring sword +11 / ring cloak −6, no trial accessories) and no grinding,
  deterministic simulation (tested): guard + high-heat vent + starfire wins in
  13 turns with 0 heals (HP 213 left); guard + starfire without venting wins
  in 14 turns with 2 heals (HP 134); vent spam (venting at heat 1) never
  reaches the payoff and does not win within 60 turns; sword + vent wins in
  21 turns with 1 heal. The sentry tutorial clears in 5 turns, no heals.
- Ending: after the king falls, the 分灯装置 (`switchover`) runs the
  switchover dialogue — including Baldo's conditions and consent over the
  pipe communication before his order (or a short confirmation if he already
  consented in person) — then sets `switchoverDone`/`baldoConsent` and calls
  the shared `finish()` (completeChapter → return to MAP 1 → ending UI →
  free exploration). There is no intermediate save: the flags, quest update
  and chapter completion are written together by `finish()`'s own save, so a
  reload cannot observe "switched over but chapter not complete" from this
  sequence. A save already left in that state (older two-save sequence)
  resumes by re-operating the device and finishes exactly once. Re-using the
  device after completion or re-firing boss victory does not re-finish.
  `unlockNext` stays `[]`; no `chapter-6` ID is registered or unlocked.

## Story resolution

- Baldo: shown the switchover procedure and current flow figures, he consents
  (`baldoConsent`) — either in person at the office (optional, never a gate)
  or, if that conversation was skipped, over the pipe communication at the
  switchover device, where his conditions are heard before his order. He
  takes responsibility for lowering the upper district's allocation and
  orders that no district's lamp be extinguished. Post-ending lines confirm
  he kept that bargain.
- Elna: leads the district-by-district intake during the switchover; after the
  ending the lower city's lamps are stable and Touma's lamp is vindicated.
- Van: purpose remains undisclosed. The bypass line's far end surfaces as the
  Chapter 6 destination (環海を逆流する灯路の先) in the ending UI and notebook.

## Save compatibility (additive only)

Schema v2 and all Phase 1 flag/quest/enemy/chest IDs and meanings unchanged.
New flags: `towerEntered`, `corridorEntered`, `heartEntered`, `baldoConsent`, `switchoverDone`. New quest values
append after `old-tower`: `switchover` → `complete` (derived by `syncQuest`,
never regressing). New enemy IDs `heat-sentry`/`coolant-warden`/`furnace-king`, chests
`tower-cache`/`cooling-cache`, gear `ashguard-cloak`, areas 5–7 in
`unlockedAreas` on entry. A `part1Complete` Phase 1
save round-trips and can finish the chapter (tested). Defeat inside MAP 5–7
respawns at the tower entrance with progress/chests intact; `normalize` sends
a gated MAP 5 save to MAP 1 instead of the road. DEBUG `Cleared` remains an
artificial fixture (`debugArtificialClear`); the real ending never sets it.

## DEBUG entry points

Presets `Tower` (MAP 5 entrance, tutorial intact), `Cooling Corridor`
(MAP 6) and `Before Boss` (MAP 7, sentry defeated, king ahead) set Lv14, ring sword/cloak, full HP/MP, 6 herbs /
4 ethers, so the prototype is playable immediately in DEBUG storage.

## Unverified

Real-device touch feel, iPhone/Safari rendering, and FPS are NOT verified.
Balance figures are from deterministic tests at Lv14; actual arrival level in
real play may differ.
