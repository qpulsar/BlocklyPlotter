/** Kâğıdı, çizgileri ve kalem imlecini ekrana çizer. Yeni çizgi eklenirken eskiler yeniden çizilmez. */
import { clipSegment } from '../engine/geometry.js';

const PADDING = 14;

export class Renderer {
    constructor(stage) {
        this.stage = stage;
        this.base = stage.querySelector('.paper-canvas');
        this.overlay = stage.querySelector('.cursor-canvas');
        this.ctx = this.base.getContext('2d');
        this.top = this.overlay.getContext('2d');
        this.paper = { width: 297, height: 210 };
        this.strokes = [];
        this.showGrid = true;
        this.cursor = { pos: [0, 0], heading: 0 };
        new ResizeObserver(() => this.resize()).observe(stage);
    }

    setPaper(paper) {
        this.paper = paper;
        this.resize();
    }

    reset(strokes = []) {
        this.strokes = strokes;
        this.cursor = { pos: [0, 0], heading: 0 };
        this.redraw();
        this.drawCursor();
    }

    resize() {
        const { clientWidth, clientHeight } = this.stage;
        const k = Math.min((clientWidth - 2 * PADDING) / this.paper.width, (clientHeight - 2 * PADDING) / this.paper.height);
        if (!(k > 0)) return;
        const dpr = window.devicePixelRatio || 1;
        this.k = k * dpr;
        for (const canvas of [this.base, this.overlay]) {
            canvas.width = Math.round(this.paper.width * this.k);
            canvas.height = Math.round(this.paper.height * this.k);
            canvas.style.width = `${canvas.width / dpr}px`;
            canvas.style.height = `${canvas.height / dpr}px`;
        }
        this.redraw();
        this.drawCursor();
    }

    /** Milimetre koordinatlarını (merkez orijinli, y yukarı) piksele bağlar. */
    #transform(ctx, k = this.k) {
        ctx.setTransform(k, 0, 0, -k, (this.paper.width / 2) * k, (this.paper.height / 2) * k);
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
    }

    #drawPaper(ctx, grid) {
        const { width, height } = this.paper;
        ctx.fillStyle = '#fff';
        ctx.fillRect(-width / 2, -height / 2, width, height);
        if (!grid) return;
        for (let mm = -Math.floor(Math.max(width, height) / 20) * 10; mm <= Math.max(width, height) / 2; mm += 10) {
            ctx.beginPath();
            ctx.strokeStyle = mm === 0 ? '#9fb0c3' : mm % 50 === 0 ? '#d5dde6' : '#eef2f6';
            ctx.lineWidth = 0.25;
            if (Math.abs(mm) < width / 2) { ctx.moveTo(mm, -height / 2); ctx.lineTo(mm, height / 2); }
            if (Math.abs(mm) < height / 2) { ctx.moveTo(-width / 2, mm); ctx.lineTo(width / 2, mm); }
            ctx.stroke();
        }
        ctx.save();
        ctx.scale(1, -1);
        ctx.fillStyle = '#7a8a9b';
        ctx.font = '3.6px system-ui, sans-serif';
        for (let mm = -200; mm <= 200; mm += 50) {
            if (!mm) continue;
            if (Math.abs(mm) < width / 2 - 5) ctx.fillText(mm, mm + 0.8, 4);
            if (Math.abs(mm) < height / 2 - 5) ctx.fillText(mm, 0.8, -mm - 0.8);
        }
        ctx.restore();
    }

    #drawStrokes(ctx) {
        for (const s of this.strokes) {
            ctx.strokeStyle = s.color;
            ctx.lineWidth = s.width;
            ctx.beginPath();
            s.points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
            ctx.stroke();
        }
    }

    redraw() {
        this.#transform(this.ctx);
        this.#drawPaper(this.ctx, this.showGrid);
        this.#drawStrokes(this.ctx);
    }

    /** Çizilen son parçayı ekler. */
    segment(from, to, pen, ctx = this.ctx) {
        ctx.strokeStyle = pen.color;
        ctx.lineWidth = pen.width;
        ctx.beginPath();
        ctx.moveTo(from[0], from[1]);
        ctx.lineTo(to[0], to[1]);
        ctx.stroke();
    }

    /** İmleç; from ve pen verilirse yarım kalan parça da gösterilir. */
    drawCursor(from = null, pen = null) {
        const ctx = this.top;
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, this.overlay.width, this.overlay.height);
        this.#transform(ctx);
        const { pos, heading, down } = this.cursor;
        if (from && pen) this.segment(from, pos, pen, ctx);
        ctx.translate(pos[0], pos[1]);
        ctx.rotate((heading * Math.PI) / 180);
        ctx.beginPath();
        ctx.moveTo(5, 0);
        ctx.lineTo(-3.5, 3);
        ctx.lineTo(-2, 0);
        ctx.lineTo(-3.5, -3);
        ctx.closePath();
        ctx.fillStyle = down ? 'rgba(15,138,107,.9)' : 'rgba(255,255,255,.9)';
        ctx.strokeStyle = '#0f8a6b';
        ctx.lineWidth = 0.6;
        ctx.fill();
        ctx.stroke();
    }

    isOutside(from, to) {
        const { width, height } = this.paper;
        const seg = clipSegment(from, to, width / 2, height / 2);
        return !seg || seg[1][0] !== to[0] || seg[1][1] !== to[1];
    }

    thumbnail(width = 600) {
        const canvas = document.createElement('canvas');
        const k = width / this.paper.width;
        canvas.width = width;
        canvas.height = Math.round(this.paper.height * k);
        const ctx = canvas.getContext('2d');
        this.#transform(ctx, k);
        this.#drawPaper(ctx, false);
        this.#drawStrokes(ctx);
        return canvas.toDataURL('image/png');
    }
}
