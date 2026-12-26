/** Kalem hareketlerini seçilen hızda canlandırır (mm/sn). */
export const SPEEDS = { slow: 80, normal: 400, fast: 2000, instant: Infinity };
const TRAVEL_FACTOR = 3;
const MAX_FRAME_MS = 50;

export function nextFrame() {
    // Sekme gizliyken requestAnimationFrame durur; zamanlayıcı programın takılmasını önler.
    return new Promise((resolve) => {
        let done = false;
        const finish = () => {
            if (done) return;
            done = true;
            resolve();
        };
        requestAnimationFrame(finish);
        setTimeout(finish, 100);
    });
}

export class Animator {
    constructor(renderer, { onFrame } = {}) {
        this.renderer = renderer;
        this.onFrame = onFrame;
        this.speed = SPEEDS.normal;
        this.budget = 0;
    }

    start(getPlotter) {
        this.getPlotter = getPlotter;
        this.budget = 0;
    }

    #sync(pos) {
        const plotter = this.getPlotter();
        this.renderer.cursor = { pos, heading: plotter.heading, down: plotter.isDown };
    }

    /** Kare hakkı yetiyorsa hemen döner, yetmiyorsa bekler. */
    move(from, to, pen, frame) {
        const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
        const cost = this.#cost(length, pen);
        if (cost <= this.budget) {
            this.budget -= cost;
            if (pen) this.renderer.segment(from, to, pen);
            this.#sync(to);
            return undefined;
        }
        return this.#animate(from, to, pen, frame, length);
    }

    #cost(length, pen) {
        return Number.isFinite(this.speed) ? (length / (this.speed * (pen ? 1 : TRAVEL_FACTOR))) * 1000 : 0;
    }

    async #animate(from, to, pen, frame, length) {
        let done = 0; // 0..1
        for (;;) {
            // Hız çizim sırasında değişebilir
            const left = this.#cost(length * (1 - done), pen);
            if (left <= this.budget) {
                this.budget -= left;
                break;
            }
            done += (1 - done) * (this.budget / left);
            const pos = [from[0] + (to[0] - from[0]) * done, from[1] + (to[1] - from[1]) * done];
            this.#sync(pos);
            this.renderer.drawCursor(from, pen);
            this.onFrame?.();
            const t = performance.now();
            await frame();
            this.budget = Math.min(MAX_FRAME_MS, performance.now() - t);
        }
        if (pen) this.renderer.segment(from, to, pen);
        this.#sync(to);
    }
}
