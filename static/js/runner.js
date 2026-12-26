/** Üretilen programı çalıştırır: durdurma, arayüzü dondurmama, hata yeri ve değişken izleme. */
import { PROGRAM_SCOPE, programHelpers } from './blocks/generators.js';
import { Plotter } from './engine/plotter.js';
import { ProgramError } from './engine/runtime.js';

const MAX_DEPTH = 500;
const SLICE_MS = 12;
class StopSignal extends Error {}

const AsyncFunction = (async () => {}).constructor;
const now = () => performance.now();

export class Runner {
    /**
     * @param {object} options
     * @param {() => Promise<void>} options.nextFrame tarayıcıya nefes aldırır
     * @param {(from, to, pen, frame: () => Promise<void>) => (Promise|void)} [options.onMove]
     * @param {(text: string) => void} [options.onPrint]
     */
    constructor({ nextFrame, onMove, onPrint }) {
        this.nextFrame = nextFrame;
        this.onMove = onMove;
        this.onPrint = onPrint;
        this.running = false;
        this.blockId = null;
        this.readVariables = () => ({});
    }

    stop() { this.stopRequested = true; }

    /** @returns {Promise<{status: 'done'|'stopped'|'error', message?: string, blockId?: string, plotter: Plotter}>} */
    async run(code, paper) {
        this.running = true;
        this.stopRequested = false;
        this.blockId = null;
        this.readVariables = () => ({});
        let depth = 0;
        let sliceStart = now();

        const frame = async () => {
            await this.nextFrame();
            if (this.stopRequested) throw new StopSignal();
            sliceStart = now();
        };
        const plotter = new Plotter({
            paper,
            onMove: (from, to, pen) => this.onMove?.(from, to, pen, frame),
        });
        this.plotter = plotter;

        const scope = {
            ...programHelpers,
            plotter,
            step: (id) => {
                if (id) this.blockId = id;
                if (this.stopRequested) throw new StopSignal();
                return now() - sliceStart > SLICE_MS ? frame() : undefined;
            },
            watch: (read) => { this.readVariables = read; },
            enter: () => {
                if (++depth > MAX_DEPTH) throw new ProgramError('İşlev kendini çok fazla kez çağırdı. Bir bitiş koşulu ekle.');
            },
            leave: () => { depth--; },
            print: (value) => this.onPrint?.(String(value)),
            stop: () => { throw new StopSignal('program'); },
        };

        try {
            const program = new AsyncFunction(...PROGRAM_SCOPE, `"use strict";\n${code}`);
            await program(...PROGRAM_SCOPE.map((name) => scope[name]));
            return { status: 'done', plotter };
        } catch (e) {
            if (e instanceof StopSignal) return { status: e.message === 'program' ? 'done' : 'stopped', plotter };
            if (!(e instanceof ProgramError)) console.error(e);
            const message = e instanceof ProgramError ? e.message : `Program çalışırken hata oluştu: ${e.message}`;
            return { status: 'error', message, blockId: this.blockId, plotter };
        } finally {
            this.running = false;
        }
    }
}
