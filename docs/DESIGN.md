# Focus Sprout — AR Focus Timer for Smart Glasses

**Platform:** Snap Spectacles · Lens Studio 5.x (TypeScript) · Spectacles Interaction Kit (SIK)
**Runs in:** Lens Studio Preview (Spectacles device mode, Interactive Preview). No glasses needed.
**Build time target:** about 1–2 hours for an AI coding agent

---

## 1. One-liner

A small virtual plant sits on your desk and **grows while you focus**. Pinch it to start a focus session. Stay on task and it blooms. Stop early and it wilts a little. It's a Pomodoro timer you can see out of the corner of your eye, without picking up your phone.

## 2. Problem → Solution

| Problem | Focus Sprout |
|---|---|
| Phone timers pull you into your phone | The timer lives in your space, hands-free |
| Timers are abstract and easy to ignore | Progress shows up as a living, growing plant |
| Breaks get skipped | The plant "asks for water" when it's break time |

## 3. Target user & context

Students and knowledge workers at a desk wearing glasses. Sessions are 25 minutes. Interaction is glanceable and needs little input: **one pinch starts, one pinch pauses.**

## 4. Core experience (user flow)

1. **Spawn:** On launch, a pot appears about 60 cm in front of the user, slightly below eye level, with a floating label: *"Pinch the pot to start focusing."*
2. **Start:** Pinch or tap the pot. A 25:00 countdown appears above it and the seed sprouts.
3. **Grow:** The plant grows through **4 stages** as time passes (Seed → Sprout → Leafy → Bloom), animated with a smooth scale and pop.
4. **Pause/Resume:** Pinch the pot again. While paused, the plant gently droops and the timer text turns grey.
5. **Complete:** At 00:00 the flower blooms, a particle or confetti burst plays, and the text reads *"Session complete! 🌸 Take a 5-min break."* The session counter goes up (🌸 × N).
6. **Break:** A 5:00 break timer runs, and a water-drop icon bobs above the plant. After the break: *"Pinch to start next session."*
7. **Reset:** A small "Reset" button on the side panel returns everything to the seed.

**Demo mode (important for judging):** A `demoMode` toggle (default **ON**) shrinks the session to **60 s** and the break to **15 s**, so judges see the full cycle in preview.

## 5. Scene layout (world space, cm; camera at origin looking −Z)

```
            [ 24:13 ]          ← Timer Text (y = +18 above pot)
           Focusing…           ← Status Text (y = +13)
              🌸
             \|/               ← Plant (stem + leaves + flower)
            [___]              ← Pot  (position: 0, -15, -60)

   [Side panel, x = +20]: Sessions: 🌸×2 | [Reset] | [Demo: ON]
```

- Everything is parented to a root `FocusSprout` SceneObject so it can be moved as a unit.
- Optional: attach the root to SIK's world-placement / surface detection when it's available. Otherwise use a fixed position (this works in preview).

## 6. Visual design (built-in primitives only, no imported assets)

| Element | Build from | Material / color |
|---|---|---|
| Pot | Cylinder, scale (8, 7, 8) | Terracotta `#C8643C` |
| Soil | Flattened cylinder on top of the pot | Dark brown `#3B2A1E` |
| Stem | Thin cylinder, pivot at its base | Green `#3FA34D` |
| Leaves (×4) | Flattened spheres, rotated outward | Light green `#7BD389` |
| Flower | Sphere center + 5 flattened-sphere petals | Pink `#FF7EB6`, yellow center `#FFD23F` |
| Water drop | Small sphere, stretched on Y | Blue `#4FC3F7`, bobbing animation |
| Text | Lens Studio Text component (world space) | White; grey `#9E9E9E` when paused |

Use the default **Unlit** or **PBR** material with base color set per object. Keep the total under 30 SceneObjects.

### Growth stages (driven by `progress = elapsed / duration`)

| Stage | Progress | Visible | Stem scale Y |
|---|---|---|---|
| 0 Seed | 0% | Soil only | 0 |
| 1 Sprout | 0–33% | Stem + 2 leaves | 0.3 → 0.6 |
| 2 Leafy | 33–80% | Stem + 4 leaves | 0.6 → 1.0 |
| 3 Bloom | 80–100% | + Flower (scales 0 → 1) | 1.0 |

When a new stage starts, play a quick "pop": scale overshoots 1.15× and eases back over 0.25 s.

## 7. State machine

```
IDLE --pinch--> FOCUSING --pinch--> PAUSED --pinch--> FOCUSING
FOCUSING --timer=0--> COMPLETE --(2 s)--> BREAK --timer=0--> IDLE (sessions+1 kept)
any --Reset--> IDLE (sessions = 0, plant = seed)
```

| State | Timer text | Status text | Plant |
|---|---|---|---|
| IDLE | `25:00` | "Pinch the pot to start focusing" | Seed |
| FOCUSING | Countdown | "Focusing…" | Grows by progress |
| PAUSED | Frozen, grey | "Paused: pinch to resume" | Droops (rotate stem 10° on X) |
| COMPLETE | `00:00` | "Session complete! 🌸" | Bloom + burst |
| BREAK | Countdown | "Break time 💧 stretch & hydrate" | Bloom + bobbing drop |

## 8. Technical architecture (for the coding agent)

**Scripts (TypeScript, `@component` classes extending `BaseScriptComponent`):**

1. `FocusController.ts`: owns the state machine and timer.
   - Inputs: `@input focusMinutes = 25`, `@input breakMinutes = 5`, `@input demoMode = true`, references to `PlantGrowth`, `UIController`.
   - Uses `this.createEvent("UpdateEvent")` and `getDeltaTime()` to count down. It does not use wall-clock time, so pause works naturally.
   - Exposes `onPotPinched()` and `reset()`.
2. `PlantGrowth.ts`: `setProgress(p: number)`, `setPaused(b: boolean)`, `bloomBurst()`, `resetPlant()`. Handles stage logic, lerped scales and the pop animation.
3. `UIController.ts`: updates the timer and status Text components, the session counter, and the water-drop visibility and bob.
4. `PinchTarget.ts`: input adapter.
   - **Primary:** SIK `Interactable` on the pot plus a `ColliderComponent`; subscribe to `interactable.onTriggerEnd` and call `FocusController.onPotPinched()`.
   - **Fallback:** if SIK isn't installed, use `this.createEvent("TapEvent")` so a mouse click in preview still works.
   - Reset and Demo buttons on the side panel use SIK `PinchButton` (or the same Interactable pattern).

**Setup steps:**
1. New project from the **Spectacles** template (or add *Spectacles Interaction Kit* from the Asset Library).
2. Build the primitives hierarchy under `FocusSprout` (section 6).
3. Add colliders and Interactable to the Pot, Reset button and Demo button.
4. Attach the scripts and wire the inputs in the Inspector.
5. Preview: set the Preview panel to the **Spectacles** device, enable **Interactive Preview**, and click or pinch the pot.

> Agent note: SIK import paths differ between versions (e.g. `SpectaclesInteractionKit.lspkg/Components/Interaction/Interactable/Interactable`). Check the path in the project's Asset Browser before importing.

## 9. Acceptance criteria (what "done" looks like in preview)

- [ ] The lens loads in Spectacles preview with no script errors in the Logger.
- [ ] The pot, soil and "Pinch the pot to start focusing" label are visible on launch.
- [ ] Clicking or pinching the pot starts the countdown, which is visible and decreasing.
- [ ] The plant visibly passes through all 4 stages within a demo session (60 s).
- [ ] Pinching mid-session pauses: the timer freezes, the text turns grey and the plant droops. Pinching again resumes.
- [ ] At 00:00 the flower blooms with a burst and the session counter increments.
- [ ] The break timer runs with the bobbing water drop, then returns to IDLE.
- [ ] Reset returns everything to the seed with the counter at 0.
- [ ] The Demo toggle switches between 60 s / 15 s and 25 min / 5 min.

## 10. Stretch goals (only if time remains)

- **Voice:** "Start focus" or "Pause" through the Spectacles ASR module.
- **Spatial audio:** a soft chime when the session completes.
- **Persistence:** save `sessions` with `global.persistentStorageSystem` so the garden grows across days (one extra pot per day).
- **Gaze-aware:** if the user looks away from the desk for more than 30 s during focus, the plant leans toward them as a gentle nudge.

## 11. Why it fits glasses

- **Glanceable:** you get information without taking out a device, which is what head-worn AR does best.
- **Low input:** one gesture does everything, so it's comfortable for long wear.
- **Spatially anchored:** the plant "lives" on your desk, so the habit becomes part of your space.
- **Emotional feedback:** a living reward feels better than a beeping number, and it encourages streaks.

---

### Submission blurb (copy/paste)

> **Focus Sprout** is a hands-free AR Pomodoro timer for Spectacles. A virtual plant on your desk grows through four stages as you focus. One pinch starts or pauses, it droops when paused, blooms when you finish, and asks for water at break time. It's built in Lens Studio with TypeScript and the Spectacles Interaction Kit, using only built-in primitives, and a demo mode compresses a full session into 60 seconds so it can be reviewed in Lens Studio Preview.
