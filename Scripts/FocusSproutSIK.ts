// FocusSproutSIK.ts
// Connects Spectacles Interaction Kit pinches to FocusSprout.
// Adds a collider + Interactable to the pot, the Reset button and the Demo button.
// In Lens Studio Preview (Interactive Preview on), a mouse click acts as a pinch.
//
// If the import below fails, open the Asset Browser, find the
// SpectaclesInteractionKit package and adjust the path. Older SIK versions use
// "SpectaclesInteractionKit/Components/Interaction/Interactable/Interactable".

import { Interactable } from "SpectaclesInteractionKit.lspkg/Components/Interaction/Interactable/Interactable";

@component
export class FocusSproutSIK extends BaseScriptComponent {
    onAwake() {
        // Tell FocusSprout to ignore TapEvent so one click doesn't count twice.
        (global as any).focusSproutHasSIK = true;
        this.createEvent("OnStartEvent").bind(() => this.wire());
    }

    private wire() {
        const fs = (global as any).focusSprout;
        if (!fs || !fs.potHit) {
            print("FocusSproutSIK: FocusSprout not found. Is FocusSprout.ts on a scene object with a Base Material?");
            (global as any).focusSproutHasSIK = false;
            return;
        }
        this.attach(
            fs.potHit,
            new vec3(11, 22, 11),
            () => fs.onPotPinched(),
            (hover: boolean) => fs.setPotHover(hover)
        );
        this.attach(fs.resetHit, new vec3(7.5, 4.5, 3), () => fs.reset());
        this.attach(fs.demoHit, new vec3(7.5, 4.5, 3), () => fs.toggleDemo());
        print("FocusSproutSIK: pinch input connected.");
    }

    private attach(obj: SceneObject, size: vec3, onPinch: () => void, onHover?: (h: boolean) => void) {
        const collider = obj.createComponent("Physics.ColliderComponent") as ColliderComponent;
        const shape = Shape.createBoxShape();
        shape.size = size;
        collider.shape = shape;

        const interactable = obj.createComponent(Interactable.getTypeName()) as Interactable;
        interactable.onTriggerEnd.add(() => onPinch());
        if (onHover) {
            interactable.onHoverEnter.add(() => onHover(true));
            interactable.onHoverExit.add(() => onHover(false));
        }
    }
}
