# Focus Sprout 🌱

A hands-free AR focus timer (Pomodoro) for Snap Spectacles, built in Lens Studio.
A virtual plant on your desk **grows while you focus**. One pinch starts or pauses the session. The plant droops while paused, blooms with a burst when the session completes, and shows a water drop at break time.

Everything runs in **Lens Studio Preview**, so you don't need the glasses. Demo mode (on by default) shortens a session to 60 s and the break to 15 s.

See [docs/DESIGN.md](docs/DESIGN.md) for the full design spec.

## How it works

The whole scene is built **in code at runtime** from procedural meshes. There are no imported 3D models or prefabs, so the Lens Studio setup only takes a few minutes.

| File | Role |
|---|---|
| `Scripts/FocusSprout.ts` | Builds the pot, plant, text and buttons. Runs the state machine (Idle → Focusing ⇄ Paused → Complete → Break → Idle) and the animations. |
| `Scripts/SproutMeshes.ts` | Generates sphere and cylinder meshes with `MeshBuilder`. |
| `Scripts/FocusSproutSIK.ts` | Adds colliders and Spectacles Interaction Kit `Interactable`s, so a pinch (or a mouse click in Interactive Preview) controls the pot, Reset and Demo. |

Without SIK, a screen tap or mouse click on the preview toggles the pot (the `TapEvent` fallback).

## Setup in Lens Studio (about 5 minutes)

1. Install **Lens Studio 5.x** from https://ar.snap.com/download.
2. **Home → New Project → Spectacles** template. It already includes the Spectacles Interaction Kit (SIK) and a camera.
3. Drag the three files from `Scripts/` into the **Asset Browser**.
4. Create a material: **Asset Browser → + → Material → Unlit** (PBR also works). Leave it white.
5. In the **Scene Hierarchy**: **+ → Scene Object** (empty), and name it `FocusSproutRoot`. Keep it at the root of the scene with the position at 0,0,0.
6. With `FocusSproutRoot` selected, use **Add Component → Script** and choose `FocusSprout`. Set:
   - **Base Material** → the material from step 4.
   - **Camera Object** → the scene's Camera object (optional; it places the garden in front of you).
7. **Add Component → Script** again and choose `FocusSproutSIK`.
8. In the **Preview** panel, choose the **Spectacles** device and turn on **Interactive Preview**. Click the pot.

### Controls
- **Pinch / click the pot:** start → pause → resume. During the break, a pinch skips the rest of the break.
- **Reset button** (right panel): back to the seed, and the session count goes to 0.
- **Demo button:** switch between 60 s / 15 s and 25 min / 5 min.

### Troubleshooting
- **`FocusSproutSIK` import error:** SIK paths vary by version. Find `Interactable` in the Asset Browser and fix the import path at the top of `FocusSproutSIK.ts`. Older versions use `SpectaclesInteractionKit/Components/Interaction/Interactable/Interactable`. You can also remove `FocusSproutSIK` from the object and use the click fallback.
- **Text too big or small:** change `Text Size` or `Text Scale` on the `FocusSprout` component.
- **Garden not visible:** set **Camera Object**, or tweak `Distance` and `Height Offset`.
- **Nothing appears and the Logger says "assign Base Material":** do step 6.

## Acceptance checklist
- [ ] The lens loads with no Logger errors, and the pot and the label "Pinch the pot to start focusing" are visible.
- [ ] Clicking the pot starts the countdown, and the plant grows Seed → Sprout → Leafy → Bloom.
- [ ] Clicking mid-session pauses it: the timer goes grey and the plant droops. Clicking again resumes.
- [ ] At 00:00 the plant blooms with a burst, then "Sessions: N" increments.
- [ ] The break timer runs with a bobbing water drop, then returns to Idle.
- [ ] Reset and Demo work.
