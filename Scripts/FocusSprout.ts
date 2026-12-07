// FocusSprout.ts
// AR focus timer: a plant on your desk grows while you focus.
// Builds the whole scene at runtime from procedural meshes, runs the
// IDLE -> FOCUSING <-> PAUSED -> COMPLETE -> BREAK -> IDLE state machine,
// and animates the plant. Input comes from FocusSproutSIK.ts (pinch) or,
// as a fallback, a TapEvent (mouse click in Lens Studio Preview).

import { makeCylinder, makeSphere } from "./SproutMeshes";

enum State {
    Idle,
    Focusing,
    Paused,
    Complete,
    Break,
}

interface Particle {
    obj: SceneObject;
    vel: vec3;
    life: number;
    maxLife: number;
    size: number;
}

const STEM_MAX = 12; // cm
const PLANT_BASE_Y = 7.4; // top of the soil
const LEAF_HEIGHTS = [0.35, 0.5, 0.65, 0.8];
const LEAF_YAW = [0, 180, 90, 270];
const DEG = Math.PI / 180;

function hex(h: string): vec4 {
    const n = parseInt(h.replace("#", ""), 16);
    return new vec4(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255, 1);
}

const COLORS = {
    pot: "#C8643C",
    potRim: "#B5562F",
    soil: "#3B2A1E",
    seed: "#8D6E4A",
    stem: "#3FA34D",
    leaf: "#7BD389",
    petal: "#FF7EB6",
    flowerCenter: "#FFD23F",
    water: "#4FC3F7",
    button: "#455A64",
    buttonOn: "#2E7D32",
};

const WHITE = new vec4(1, 1, 1, 1);
const GREY = hex("#9E9E9E");
const PINK = hex("#FF7EB6");

@component
export class FocusSprout extends BaseScriptComponent {
    @input
    @hint("Any material with a Base Color (e.g. a new Unlit or PBR material). Cloned per colour.")
    baseMaterial: Material;

    @input
    @allowUndefined
    @hint("Optional: the scene camera. If set, the garden is placed in front of it at start.")
    cameraObject: SceneObject;

    @input
    @hint("Distance from the camera, cm")
    distance: number = 60;

    @input
    @hint("Vertical offset from eye level, cm")
    heightOffset: number = -20;

    @input focusMinutes: number = 25;
    @input breakMinutes: number = 5;

    @input
    @hint("Demo mode: short sessions so the full cycle can be seen in Preview")
    demoMode: boolean = true;

    @input demoFocusSeconds: number = 60;
    @input demoBreakSeconds: number = 15;

    @input
    @hint("Text component size")
    textSize: number = 48;

    @input
    @hint("Extra scale for all text objects, if text looks too big/small")
    textScale: number = 1;

    @input
    @hint("Use a screen tap / mouse click as a pinch when the SIK adapter is not present")
    useTapFallback: boolean = true;

    // Public handles used by FocusSproutSIK
    potHit: SceneObject;
    resetHit: SceneObject;
    demoHit: SceneObject;

    private sphere: RenderMesh;
    private cylinder: RenderMesh;
    private materials: { [key: string]: Material } = {};

    private root: SceneObject;
    private potGroup: SceneObject;
    private plant: SceneObject;
    private stem: SceneObject;
    private seed: SceneObject;
    private leafPivots: SceneObject[] = [];
    private flower: SceneObject;
    private drop: SceneObject;
    private timerText: Text;
    private statusText: Text;
    private sessionsText: Text;
    private demoText: Text;
    private demoButtonVisual: RenderMeshVisual;

    private state: State = State.Idle;
    private remaining = 0;
    private completeHold = 0;
    private sessions = 0;
    private time = 0;
    private stage = 0;
    private popTimer = 0;
    private potHover = false;

    // Smoothed animation values
    private stemH = 0;
    private seedS = 1;
    private leafS = [0, 0, 0, 0];
    private flowerS = 0;
    private droop = 0;
    private potHoverS = 1;

    private particles: Particle[] = [];
    private ready = false;

    onAwake() {
        if (!this.baseMaterial) {
            print("FocusSprout: please assign 'Base Material' in the Inspector.");
            return;
        }
        this.sphere = makeSphere(14, 20);
        this.cylinder = makeCylinder(24);
        this.buildScene();
        (global as any).focusSprout = this;

        this.createEvent("OnStartEvent").bind(() => this.placeInFrontOfCamera());
        this.createEvent("UpdateEvent").bind(() => this.onUpdate());
        if (this.useTapFallback) {
            this.createEvent("TapEvent").bind(() => {
                if (!(global as any).focusSproutHasSIK) this.onPotPinched();
            });
        }
        this.ready = true;
        this.enterIdle();
        print("FocusSprout: ready. Pinch / click the pot to start.");
    }

    // ---------------------------------------------------------------- public API

    onPotPinched() {
        if (!this.ready) return;
        switch (this.state) {
            case State.Idle:
                this.state = State.Focusing;
                this.remaining = this.focusDuration();
                break;
            case State.Focusing:
                this.state = State.Paused;
                break;
            case State.Paused:
                this.state = State.Focusing;
                break;
            case State.Break:
                this.enterIdle(); // pinch skips the rest of the break
                break;
            case State.Complete:
                break;
        }
        this.refreshTexts();
    }

    reset() {
        if (!this.ready) return;
        this.sessions = 0;
        this.clearParticles();
        this.enterIdle();
    }

    toggleDemo() {
        if (!this.ready) return;
        const oldFocus = this.focusDuration();
        const oldBreak = this.breakDuration();
        this.demoMode = !this.demoMode;
        if (this.state === State.Focusing || this.state === State.Paused) {
            this.remaining = (this.remaining / oldFocus) * this.focusDuration();
        } else if (this.state === State.Break) {
            this.remaining = (this.remaining / oldBreak) * this.breakDuration();
        }
        this.refreshTexts();
    }

    setPotHover(hover: boolean) {
        this.potHover = hover;
    }

    // ---------------------------------------------------------------- state

    private focusDuration(): number {
        return this.demoMode ? this.demoFocusSeconds : this.focusMinutes * 60;
    }

    private breakDuration(): number {
        return this.demoMode ? this.demoBreakSeconds : this.breakMinutes * 60;
    }

    private enterIdle() {
        this.state = State.Idle;
        this.remaining = this.focusDuration();
        this.stage = 0;
        this.refreshTexts();
    }

    private enterComplete() {
        this.state = State.Complete;
        this.remaining = 0;
        this.completeHold = 2;
        this.sessions++;
        this.spawnBurst();
        this.refreshTexts();
    }

    private enterBreak() {
        this.state = State.Break;
        this.remaining = this.breakDuration();
        this.refreshTexts();
    }

    private progress(): number {
        switch (this.state) {
            case State.Focusing:
            case State.Paused:
                return Math.min(1, Math.max(0, 1 - this.remaining / this.focusDuration()));
            case State.Complete:
            case State.Break:
                return 1;
            default:
                return 0;
        }
    }

    private onUpdate() {
        if (!this.ready) return;
        const dt = Math.min(getDeltaTime(), 0.1);
        this.time += dt;

        if (this.state === State.Focusing) {
            this.remaining -= dt;
            if (this.remaining <= 0) this.enterComplete();
        } else if (this.state === State.Complete) {
            this.completeHold -= dt;
            if (this.completeHold <= 0) this.enterBreak();
        } else if (this.state === State.Break) {
            this.remaining -= dt;
            if (this.remaining <= 0) this.enterIdle();
        }

        if (this.state === State.Focusing || this.state === State.Break) {
            this.timerText.text = this.formatTime(this.remaining);
        }

        this.animatePlant(dt);
        this.animateParticles(dt);
        this.animateDrop();
    }

    // ---------------------------------------------------------------- animation

    private animatePlant(dt: number) {
        const p = this.progress();

        let newStage = 0;
        if (p > 0 || this.state === State.Focusing) newStage = 1;
        if (p >= 1 / 3) newStage = 2;
        if (p >= 0.8) newStage = 3;
        if (newStage > this.stage) this.popTimer = 0.3;
        this.stage = newStage;

        // Targets
        let stemT = 0;
        if (newStage === 1) stemT = 0.3 + (p / (1 / 3)) * 0.3;
        else if (newStage === 2) stemT = 0.6 + ((p - 1 / 3) / (0.8 - 1 / 3)) * 0.4;
        else if (newStage === 3) stemT = 1;
        const leafT = [
            newStage >= 1 ? 1 : 0,
            newStage >= 1 ? 1 : 0,
            newStage >= 2 ? 1 : 0,
            newStage >= 2 ? 1 : 0,
        ];
        let flowerT = 0;
        if (newStage === 3) flowerT = 0.3 + 0.7 * Math.min(1, (p - 0.8) / 0.2);
        if (this.state === State.Complete || this.state === State.Break) flowerT = 1;
        const seedT = newStage === 0 ? 1 : 0;
        const droopT = this.state === State.Paused ? 14 : 0;

        // Smooth toward targets
        const k = Math.min(1, dt * 6);
        this.stemH += (stemT - this.stemH) * k;
        this.seedS += (seedT - this.seedS) * k;
        for (let i = 0; i < 4; i++) this.leafS[i] += (leafT[i] - this.leafS[i]) * k;
        this.flowerS += (flowerT - this.flowerS) * k;
        this.droop += (droopT - this.droop) * k;
        this.potHoverS += ((this.potHover ? 1.06 : 1) - this.potHoverS) * Math.min(1, dt * 10);

        // Apply
        const h = STEM_MAX * this.stemH;
        this.stem.getTransform().setLocalScale(new vec3(0.35, Math.max(0.001, h), 0.35));
        this.seed.getTransform().setLocalScale(
            new vec3(0.6, 0.45, 0.6).uniformScale(Math.max(0.0001, this.seedS))
        );
        for (let i = 0; i < 4; i++) {
            const t = this.leafPivots[i].getTransform();
            t.setLocalPosition(new vec3(0, h * LEAF_HEIGHTS[i], 0));
            t.setLocalScale(vec3.one().uniformScale(Math.max(0.0001, this.leafS[i])));
        }
        const ft = this.flower.getTransform();
        ft.setLocalPosition(new vec3(0, h + 0.3, 0));
        ft.setLocalScale(vec3.one().uniformScale(Math.max(0.0001, this.flowerS)));

        // Pop on stage change
        let pop = 1;
        if (this.popTimer > 0) {
            this.popTimer -= dt;
            const u = 1 - Math.max(0, this.popTimer) / 0.3;
            pop = 1 + 0.15 * Math.sin(Math.PI * u);
        }
        const sway = this.state === State.Focusing ? 2 * Math.sin(this.time * 1.5) : 0;
        const pt = this.plant.getTransform();
        pt.setLocalScale(vec3.one().uniformScale(pop));
        pt.setLocalRotation(quat.fromEulerAngles(this.droop * DEG, 0, sway * DEG));

        this.potGroup.getTransform().setLocalScale(vec3.one().uniformScale(this.potHoverS));
    }

    private animateDrop() {
        const show = this.state === State.Break;
        this.drop.enabled = show;
        if (show) {
            const y = PLANT_BASE_Y + STEM_MAX + 5 + Math.sin(this.time * 3) * 0.8;
            this.drop.getTransform().setLocalPosition(new vec3(0, y, 0));
        }
    }

    private spawnBurst() {
        const origin = new vec3(0, PLANT_BASE_Y + STEM_MAX + 0.3, 0);
        const palette = [COLORS.petal, COLORS.flowerCenter, COLORS.water, COLORS.leaf];
        for (let i = 0; i < 18; i++) {
            const size = 0.35 + Math.random() * 0.35;
            const obj = this.part(
                "Burst" + i,
                this.root,
                this.sphere,
                palette[i % palette.length],
                origin,
                vec3.one().uniformScale(size)
            );
            const a = Math.random() * Math.PI * 2;
            const speed = 12 + Math.random() * 14;
            const vel = new vec3(Math.cos(a) * speed, 14 + Math.random() * 16, Math.sin(a) * speed);
            const life = 1.2 + Math.random() * 0.4;
            this.particles.push({ obj, vel, life, maxLife: life, size });
        }
    }

    private animateParticles(dt: number) {
        for (let i = this.particles.length - 1; i >= 0; i--) {
            const p = this.particles[i];
            p.life -= dt;
            if (p.life <= 0) {
                p.obj.destroy();
                this.particles.splice(i, 1);
                continue;
            }
            p.vel = new vec3(p.vel.x, p.vel.y - 35 * dt, p.vel.z);
            const t = p.obj.getTransform();
            t.setLocalPosition(t.getLocalPosition().add(p.vel.uniformScale(dt)));
            t.setLocalScale(vec3.one().uniformScale(p.size * (p.life / p.maxLife)));
        }
    }

    private clearParticles() {
        for (const p of this.particles) p.obj.destroy();
        this.particles = [];
    }

    // ---------------------------------------------------------------- text

    private formatTime(seconds: number): string {
        const s = Math.max(0, Math.ceil(seconds));
        const m = Math.floor(s / 60);
        const r = s % 60;
        return (m < 10 ? "0" : "") + m + ":" + (r < 10 ? "0" : "") + r;
    }

    private refreshTexts() {
        let timer = this.formatTime(this.remaining);
        let status = "";
        let color = WHITE;
        switch (this.state) {
            case State.Idle:
                timer = this.formatTime(this.focusDuration());
                status = this.sessions > 0 ? "Pinch to start next session" : "Pinch the pot to start focusing";
                break;
            case State.Focusing:
                status = "Focusing...";
                break;
            case State.Paused:
                status = "Paused - pinch to resume";
                color = GREY;
                break;
            case State.Complete:
                timer = "00:00";
                status = "Session complete!";
                color = PINK;
                break;
            case State.Break:
                status = "Break time - stretch & hydrate";
                break;
        }
        this.timerText.text = timer;
        this.timerText.textFill.color = color;
        this.statusText.text = status;
        this.sessionsText.text = "Sessions: " + this.sessions;
        this.demoText.text = this.demoMode ? "Demo: ON" : "Demo: OFF";
        this.demoButtonVisual.mainMaterial = this.material(this.demoMode ? COLORS.buttonOn : COLORS.button);
    }

    // ---------------------------------------------------------------- scene building

    private placeInFrontOfCamera() {
        if (!this.cameraObject) return;
        const cam = this.cameraObject.getTransform();
        const camPos = cam.getWorldPosition();
        let fwd = cam.forward.uniformScale(-1); // cameras look down -Z
        fwd = new vec3(fwd.x, 0, fwd.z);
        if (fwd.length < 0.001) fwd = new vec3(0, 0, -1);
        fwd = fwd.normalize();
        const pos = camPos.add(fwd.uniformScale(this.distance)).add(new vec3(0, this.heightOffset, 0));
        const rt = this.root.getTransform();
        rt.setWorldPosition(pos);
        // Face the camera: local +Z points back toward the viewer
        rt.setWorldRotation(quat.fromEulerAngles(0, Math.atan2(-fwd.x, -fwd.z), 0));
    }

    private buildScene() {
        const host = this.getSceneObject();
        this.root = this.obj("FocusSprout", host);
        this.root.getTransform().setLocalPosition(new vec3(0, this.heightOffset, -this.distance));

        // Pot
        this.potGroup = this.obj("Pot", this.root);
        this.part("PotBody", this.potGroup, this.cylinder, COLORS.pot, new vec3(0, 0, 0), new vec3(4, 7, 4));
        this.part("PotRim", this.potGroup, this.cylinder, COLORS.potRim, new vec3(0, 6.2, 0), new vec3(4.6, 1.2, 4.6));
        this.part("Soil", this.potGroup, this.cylinder, COLORS.soil, new vec3(0, 6.6, 0), new vec3(4.1, 0.8, 4.1));

        // Plant
        this.plant = this.obj("Plant", this.root);
        this.plant.getTransform().setLocalPosition(new vec3(0, PLANT_BASE_Y, 0));
        this.stem = this.part("Stem", this.plant, this.cylinder, COLORS.stem, vec3.zero(), new vec3(0.35, 0.001, 0.35));
        this.seed = this.part("Seed", this.plant, this.sphere, COLORS.seed, new vec3(0, 0.3, 0), new vec3(0.6, 0.45, 0.6));

        for (let i = 0; i < 4; i++) {
            const pivot = this.obj("LeafPivot" + i, this.plant);
            pivot.getTransform().setLocalRotation(quat.fromEulerAngles(0, LEAF_YAW[i] * DEG, 0));
            const leaf = this.part("Leaf" + i, pivot, this.sphere, COLORS.leaf, new vec3(1.9, 0, 0), new vec3(1.9, 0.35, 0.85));
            leaf.getTransform().setLocalRotation(quat.fromEulerAngles(0, 0, 25 * DEG));
            this.leafPivots.push(pivot);
        }

        this.flower = this.obj("Flower", this.plant);
        this.part("FlowerCenter", this.flower, this.sphere, COLORS.flowerCenter, vec3.zero(), new vec3(1, 0.8, 1));
        for (let i = 0; i < 5; i++) {
            const pivot = this.obj("PetalPivot" + i, this.flower);
            pivot.getTransform().setLocalRotation(quat.fromEulerAngles(0, i * 72 * DEG, 0));
            const petal = this.part("Petal" + i, pivot, this.sphere, COLORS.petal, new vec3(1.7, 0, 0), new vec3(1.3, 0.3, 0.85));
            petal.getTransform().setLocalRotation(quat.fromEulerAngles(0, 0, 20 * DEG));
        }

        this.drop = this.part("WaterDrop", this.root, this.sphere, COLORS.water, new vec3(0, 24, 0), new vec3(0.9, 1.3, 0.9));
        this.drop.enabled = false;

        // Text above the plant
        this.timerText = this.text("TimerText", this.root, new vec3(0, 33, 0), this.textSize * 1.6, "25:00");
        this.statusText = this.text("StatusText", this.root, new vec3(0, 28.5, 0), this.textSize * 0.7, "");

        // Side panel
        const panel = this.obj("SidePanel", this.root);
        panel.getTransform().setLocalPosition(new vec3(17, 0, 0));
        this.sessionsText = this.text("SessionsText", panel, new vec3(0, 16, 0), this.textSize * 0.7, "Sessions: 0");

        this.resetHit = this.obj("ResetButton", panel);
        this.resetHit.getTransform().setLocalPosition(new vec3(0, 10, 0));
        this.buttonDisc(this.resetHit, COLORS.button);
        this.text("ResetLabel", this.resetHit, new vec3(0, 0, 0.8), this.textSize * 0.6, "Reset");

        this.demoHit = this.obj("DemoButton", panel);
        this.demoHit.getTransform().setLocalPosition(new vec3(0, 4, 0));
        this.demoButtonVisual = this.buttonDisc(this.demoHit, COLORS.buttonOn);
        this.demoText = this.text("DemoLabel", this.demoHit, new vec3(0, 0, 0.8), this.textSize * 0.6, "Demo: ON");

        // Unscaled hit target covering the pot and plant (for SIK collider)
        this.potHit = this.obj("PotHit", this.root);
        this.potHit.getTransform().setLocalPosition(new vec3(0, 10, 0));
    }

    private buttonDisc(parent: SceneObject, color: string): RenderMeshVisual {
        const disc = this.part("Disc", parent, this.cylinder, color, new vec3(0, 0, -0.3), new vec3(3.4, 0.6, 1.8));
        disc.getTransform().setLocalRotation(quat.fromEulerAngles(90 * DEG, 0, 0));
        return disc.getComponent("Component.RenderMeshVisual") as RenderMeshVisual;
    }

    private obj(name: string, parent: SceneObject): SceneObject {
        const o = global.scene.createSceneObject(name);
        o.setParent(parent);
        o.layer = parent.layer;
        return o;
    }

    private part(name: string, parent: SceneObject, mesh: RenderMesh, color: string, pos: vec3, scale: vec3): SceneObject {
        const o = this.obj(name, parent);
        const t = o.getTransform();
        t.setLocalPosition(pos);
        t.setLocalScale(scale);
        const v = o.createComponent("Component.RenderMeshVisual") as RenderMeshVisual;
        v.mesh = mesh;
        v.mainMaterial = this.material(color);
        return o;
    }

    private text(name: string, parent: SceneObject, pos: vec3, size: number, value: string): Text {
        const o = this.obj(name, parent);
        const t = o.getTransform();
        t.setLocalPosition(pos);
        t.setLocalScale(vec3.one().uniformScale(this.textScale));
        const txt = o.createComponent("Component.Text") as Text;
        txt.size = Math.round(size);
        txt.text = value;
        try {
            txt.horizontalAlignment = HorizontalAlignment.Center;
            txt.verticalAlignment = VerticalAlignment.Center;
            txt.horizontalOverflow = HorizontalOverflow.Overflow;
            txt.verticalOverflow = VerticalOverflow.Overflow;
            txt.worldSpaceRect = Rect.create(-15, 15, -2, 2);
        } catch (e) {
            print("FocusSprout: text layout option not supported: " + e);
        }
        txt.textFill.color = WHITE;
        return txt;
    }

    private material(color: string): Material {
        if (!this.materials[color]) {
            const m = this.baseMaterial.clone();
            m.mainPass.baseColor = hex(color);
            try {
                m.mainPass.twoSided = true;
            } catch (e) {
                // Not every material exposes twoSided; front faces are already outward.
            }
            this.materials[color] = m;
        }
        return this.materials[color];
    }
}
