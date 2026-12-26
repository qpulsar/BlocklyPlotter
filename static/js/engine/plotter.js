/**
 * Sanal plotter. Kalemin durumunu tutar ve çizilen her şeyi milimetre cinsinden
 * çizgilere ("strokes") dönüştürür. Ekran, SVG, yazıcı ve G-code aynı çizgileri kullanır;
 * bu yüzden ekranda görülen ile kâğıda çıkan aynıdır.
 */
import { hatch, paperSize } from './geometry.js';
import { textStrokes } from './font.js';
import { ProgramError, cos, sin, toNumber } from './runtime.js';

const MAX_POINTS = 400000;
const HATCH_SPACING = 1.2;
const LABEL_SIZE = 3;

const ELEMENTS = ('H He Li Be B C N O F Ne Na Mg Al Si P S Cl Ar K Ca Sc Ti V Cr Mn Fe Co Ni Cu Zn '
    + 'Ga Ge As Se Br Kr').split(' ');

/** Katman elektron dizilimi (Z = 1..36). */
export function electronShells(z) {
    if (z <= 2) return [z];
    if (z <= 10) return [2, z - 2];
    if (z <= 18) return [2, 8, z - 10];
    if (z <= 20) return [2, 8, 8, z - 18];
    if (z === 24 || z === 29) return [2, 8, z - 11, 1];
    if (z <= 30) return [2, 8, z - 12, 2];
    return [2, 8, 18, z - 28];
}

export class Plotter {
    /**
     * @param {object} options
     * @param {{width:number,height:number}} [options.paper] kâğıt boyutu (mm)
     * @param {(from:number[], to:number[], pen:object|null) => (Promise|void)} [options.onMove]
     *        her kalem hareketinde çağrılır; pen null ise kalem havadadır
     */
    constructor({ paper = paperSize('A4', true), onMove = null } = {}) {
        this.paper = paper;
        this.onMove = onMove;
        this.strokes = [];
        this.pointCount = 0;
        this.pos = [0, 0];
        this.heading = 0;
        this.isDown = false;
        this.color = '#1a1a1a';
        this.width = 0.5;
        this.origin = [0, 0];
        this.scale = 1;
        this.current = null;
        this.moved = false;
    }

    // --- koordinatlar ---

    #mm(x, y, label = '') {
        return [
            this.origin[0] + toNumber(x, `${label}x`) * this.scale,
            this.origin[1] + toNumber(y, `${label}y`) * this.scale,
        ];
    }

    get x() { return +((this.pos[0] - this.origin[0]) / this.scale).toFixed(9); }
    get y() { return +((this.pos[1] - this.origin[1]) / this.scale).toFixed(9); }

    // --- temel hareket ---

    async #moveTo(target, draw) {
        const from = this.pos;
        if (draw) {
            if (++this.pointCount > MAX_POINTS) {
                throw new ProgramError('Çizim çok fazla noktadan oluşuyor. Döngüyü veya adım sayısını küçült.');
            }
            if (!this.current) {
                this.current = { color: this.color, width: this.width, points: [from] };
                this.strokes.push(this.current);
            }
            this.current.points.push(target);
        } else {
            this.current = null;
        }
        this.pos = target;
        const wait = this.onMove?.(from, target, draw ? this.current : null);
        if (wait) await wait;
    }

    /** Kalem durumundan bağımsız çizer, sonra kalemi eski yerine döndürür. */
    async #shape(lines) {
        const home = this.pos;
        for (const line of lines) {
            if (line.length < 2) continue;
            await this.#moveTo(line[0], false);
            for (let i = 1; i < line.length; i++) await this.#moveTo(line[i], true);
        }
        await this.#moveTo(home, false);
    }

    async #closed(points, fill) {
        const lines = [[...points, points[0]]];
        if (fill) lines.push(...hatch(points, HATCH_SPACING));
        await this.#shape(lines);
    }

    // --- kalem ---

    down() { this.isDown = true; }
    up() { this.isDown = false; this.current = null; }

    setColor(color) {
        this.color = color;
        this.current = null;
    }

    setWidth(width) {
        this.width = Math.min(20, Math.max(0.1, toNumber(width, 'Kalem kalınlığı')));
        this.current = null;
    }

    // --- hareket ---

    async forward(distance) {
        const d = toNumber(distance, 'İlerleme miktarı') * this.scale;
        this.moved = true;
        await this.#moveTo([this.pos[0] + d * cos(this.heading), this.pos[1] + d * sin(this.heading)], this.isDown);
    }

    left(angle) { this.setHeading(this.heading + toNumber(angle, 'Dönme açısı')); }
    right(angle) { this.setHeading(this.heading - toNumber(angle, 'Dönme açısı')); }
    setHeading(angle) { this.heading = +((((toNumber(angle, 'Yön') % 360) + 360) % 360).toFixed(9)); }

    async goTo(x, y) {
        this.moved = true;
        await this.#moveTo(this.#mm(x, y), this.isDown);
    }

    async moveBy(dx, dy) {
        this.moved = true;
        const d = [toNumber(dx, 'x değişimi') * this.scale, toNumber(dy, 'y değişimi') * this.scale];
        await this.#moveTo([this.pos[0] + d[0], this.pos[1] + d[1]], this.isDown);
    }

    // --- şekiller ---

    async line(x1, y1, x2, y2) {
        await this.#shape([[this.#mm(x1, y1, 'Çizginin '), this.#mm(x2, y2, 'Çizginin ')]]);
    }

    #arcPoints([cx, cy], r, start, end) {
        // Kirişin yaydan sapması ~0.02 mm'yi geçmeyecek kadar nokta
        const step = Math.min(15, Math.max(0.5, (2 * Math.acos(Math.max(0, 1 - 0.02 / Math.max(r, 0.03))) * 180) / Math.PI));
        const n = Math.max(2, Math.ceil(Math.abs(end - start) / step));
        return Array.from({ length: n + 1 }, (_, i) => {
            const a = start + ((end - start) * i) / n;
            return [cx + r * cos(a), cy + r * sin(a)];
        });
    }

    async circle(x, y, radius, fill = false) {
        const r = Math.abs(toNumber(radius, 'Yarıçap')) * this.scale;
        const center = this.#mm(x, y, 'Merkez ');
        if (r > 0) await this.#closed(this.#arcPoints(center, r, 0, 360).slice(0, -1), fill);
    }

    async arc(x, y, radius, start, end) {
        const r = Math.abs(toNumber(radius, 'Yarıçap')) * this.scale;
        const a = toNumber(start, 'Başlangıç açısı');
        const b = toNumber(end, 'Bitiş açısı');
        if (Math.abs(b - a) > 36000) throw new ProgramError('Yay açısı çok büyük.');
        if (r > 0 && a !== b) await this.#shape([this.#arcPoints(this.#mm(x, y, 'Merkez '), r, a, b)]);
    }

    /** (x, y) dikdörtgenin sol alt köşesidir. */
    async rectangle(x, y, width, height, fill = false) {
        const [x0, y0] = this.#mm(x, y, 'Köşe ');
        const w = toNumber(width, 'Genişlik') * this.scale;
        const h = toNumber(height, 'Yükseklik') * this.scale;
        await this.#closed([[x0, y0], [x0 + w, y0], [x0 + w, y0 + h], [x0, y0 + h]], fill);
    }

    async polygon(sides, x, y, radius, fill = false) {
        const n = Math.round(toNumber(sides, 'Kenar sayısı'));
        if (n < 3 || n > 360) throw new ProgramError('Çokgenin kenar sayısı 3 ile 360 arasında olmalı.');
        const r = toNumber(radius, 'Yarıçap') * this.scale;
        const [cx, cy] = this.#mm(x, y, 'Merkez ');
        // Tabanı yatay duracak şekilde döndürülür
        const first = -90 + 180 / n;
        await this.#closed(Array.from({ length: n }, (_, i) => {
            const a = first + (360 * i) / n;
            return [cx + r * cos(a), cy + r * sin(a)];
        }), fill);
    }

    async text(value, x, y, size) {
        const [px, py] = this.#mm(x, y, 'Yazının ');
        const mm = toNumber(size, 'Yazı boyu');
        const label = typeof value === 'number' ? String(+value.toPrecision(10)) : Array.isArray(value) ? value.join(' ') : String(value ?? '');
        if (label.length > 500) throw new ProgramError('Yazı çok uzun.');
        await this.#shape(textStrokes(label, px, py, mm));
    }

    // --- grafik ---

    /** Merkezi ve ölçeği değiştirir; kalem yeni (0, 0) noktasına çizmeden gider. */
    async setCoordinates(x, y, scale) {
        const s = toNumber(scale, 'Ölçek');
        if (s <= 0) throw new ProgramError('Ölçek 0’dan büyük olmalı.');
        this.origin = [toNumber(x, 'Merkez x'), toNumber(y, 'Merkez y')];
        this.scale = s;
        await this.#moveTo(this.origin, false);
    }

    async axes(xMin, xMax, yMin, yMax, step) {
        const v = [toNumber(xMin, 'x başlangıcı'), toNumber(xMax, 'x bitişi'), toNumber(yMin, 'y başlangıcı'), toNumber(yMax, 'y bitişi')];
        const [x0, x1] = [Math.min(v[0], v[1]), Math.max(v[0], v[1])];
        const [y0, y1] = [Math.min(v[2], v[3]), Math.max(v[2], v[3])];
        const gap = Math.abs(toNumber(step, 'Eksen aralığı'));
        if (gap > 0 && (x1 - x0 + y1 - y0) / gap > 400) throw new ProgramError('Eksende çok fazla işaret var. Aralığı büyüt.');
        const lines = [];
        const arrow = (from, to) => {
            if (from[0] === to[0] && from[1] === to[1]) return;
            lines.push([from, to], arrowHead(from, to, 2.5));
        };
        // Sıfır aralıkta değilse eksen en yakın kenarda durur
        const ax = Math.min(Math.max(0, x0), x1);
        const ay = Math.min(Math.max(0, y0), y1);
        const [left, right] = [this.#mm(x0, ay), this.#mm(x1, ay)];
        const [bottom, top] = [this.#mm(ax, y0), this.#mm(ax, y1)];
        arrow(left, [right[0] + 4, right[1]]);
        arrow(bottom, [top[0], top[1] + 4]);
        lines.push(...textStrokes('x', right[0] + 7, right[1], LABEL_SIZE));
        lines.push(...textStrokes('y', top[0], top[1] + 7, LABEL_SIZE));
        if (gap > 0) {
            // Rakamlar üst üste binmesin diye yalnızca sığan işaretler numaralanır
            const label = (n) => String(+(n * gap).toPrecision(8));
            const widest = Math.max(label(Math.ceil(x0 / gap)).length, label(Math.floor(x1 / gap)).length);
            const everyX = Math.max(1, Math.ceil((widest * 2.2 + 2) / (gap * this.scale)));
            const everyY = Math.max(1, Math.ceil(4 / (gap * this.scale)));
            for (let n = Math.ceil(x0 / gap - 1e-9); n <= x1 / gap + 1e-9; n++) {
                if (n * gap === ax) continue;
                const [px, py] = this.#mm(n * gap, ay);
                lines.push([[px, py - 1], [px, py + 1]]);
                if (n % everyX === 0) lines.push(...textStrokes(label(n), px, py - 2, 2.2, { v: 'top' }));
            }
            for (let n = Math.ceil(y0 / gap - 1e-9); n <= y1 / gap + 1e-9; n++) {
                if (n * gap === ay) continue;
                const [px, py] = this.#mm(ax, n * gap);
                lines.push([[px - 1, py], [px + 1, py]]);
                if (n % everyY === 0) lines.push(...textStrokes(label(n), px - 2, py, 2.2, { h: 'right' }));
            }
        }
        await this.#shape(lines);
    }

    /** fn(t) → [x, y] eğrisini örnekler; tanımsız noktalarda ve kopmalarda çizgiyi keser. */
    async #curve(fn, from, to) {
        const a = toNumber(from, 'Başlangıç değeri');
        const b = toNumber(to, 'Bitiş değeri');
        const { height, width } = this.paper;
        const far = Math.max(width, height);
        const sample = async (t) => {
            const [x, y] = await fn(t);
            if (typeof x !== 'number' || typeof y !== 'number') {
                throw new ProgramError('Grafiğin formülü bir sayı üretmeli.');
            }
            const p = [this.origin[0] + x * this.scale, this.origin[1] + y * this.scale];
            return Number.isFinite(p[0]) && Number.isFinite(p[1]) ? p : null;
        };
        const n = 720;
        const lines = [];
        let line = [];
        const cut = () => {
            if (line.length > 1) lines.push(line);
            line = [];
        };
        const outside = (p, q, axis, half) => (p[axis] > half && q[axis] < -half) || (p[axis] < -half && q[axis] > half);
        const add = (p) => {
            const last = line[line.length - 1];
            // tan(x) gibi eğrilerde asimptotu çizgi olarak çizme
            if (last && (outside(last, p, 1, height / 2) || outside(last, p, 0, width / 2))) cut();
            line.push(p);
        };
        /** Uzun parçaları ikiye bölerek keskin dönüşlerde ayrıntıyı artırır. */
        const refine = async (t0, p0, t1, p1, depth) => {
            const near = p0 && p1 && Math.min(Math.abs(p0[0]), Math.abs(p1[0])) < far && Math.min(Math.abs(p0[1]), Math.abs(p1[1])) < far;
            const edge = !p0 !== !p1;
            if (depth > 0 && (edge || (near && Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) > 1))) {
                const tm = (t0 + t1) / 2;
                const pm = await sample(tm);
                await refine(t0, p0, tm, pm, depth - 1);
                await refine(tm, pm, t1, p1, depth - 1);
            } else if (p1) add(p1);
            else cut();
        };
        let t = a;
        let p = await sample(a);
        if (p) line.push(p);
        for (let i = 1; i <= n && a !== b; i++) {
            const next = i === n ? b : a + ((b - a) * i) / n;
            const q = await sample(next);
            await refine(t, p, next, q, 6);
            t = next;
            p = q;
        }
        cut();
        if (!lines.length) throw new ProgramError('Bu aralıkta çizilecek bir nokta bulunamadı. Formülü ve aralığı kontrol et.');
        await this.#shape(lines);
    }

    plot(fn, from, to) { return this.#curve(async (x) => [x, await fn(x)], from, to); }

    parametric(fx, fy, from, to) { return this.#curve(async (t) => [await fx(t), await fy(t)], from, to); }

    // --- fizik ve kimya ---

    async vector(x, y, length, angle, label = '') {
        const from = this.#mm(x, y, 'Vektörün ');
        const d = toNumber(length, 'Vektör büyüklüğü') * this.scale;
        const a = toNumber(angle, 'Vektör açısı');
        if (d === 0) return;
        const to = [from[0] + d * cos(a), from[1] + d * sin(a)];
        const lines = [[from, to], arrowHead(from, to, Math.min(4, Math.abs(d) / 2))];
        if (label) {
            const s = Math.sign(d);
            lines.push(...textStrokes(label, to[0] + s * 4.5 * cos(a), to[1] + s * 4.5 * sin(a), 3.5));
        }
        await this.#shape(lines);
    }

    /** Bohr modeli: çekirdekte sembol, katmanlarda elektronlar. */
    async atom(number, x, y, radius) {
        const z = toNumber(number, 'Atom numarası');
        if (!Number.isInteger(z) || z < 1 || z > ELEMENTS.length) {
            throw new ProgramError(`Atom numarası 1 ile ${ELEMENTS.length} arasında bir tam sayı olmalı.`);
        }
        const center = this.#mm(x, y, 'Atomun ');
        const outer = Math.abs(toNumber(radius, 'Atom yarıçapı')) * this.scale;
        const shells = electronShells(z);
        const core = outer * 0.28;
        const ring = (c, r) => this.#arcPoints(c, r, 0, 360);
        const lines = [ring(center, core), ...textStrokes(ELEMENTS[z - 1], center[0], center[1], core * 0.8)];
        const dot = Math.min(1.6, outer * 0.05);
        shells.forEach((count, i) => {
            const r = core + ((outer - core) * (i + 1)) / shells.length;
            lines.push(ring(center, r));
            for (let k = 0; k < count; k++) {
                const a = 90 + (360 * k) / count;
                const c = [center[0] + r * cos(a), center[1] + r * sin(a)];
                lines.push(ring(c, dot), ring(c, dot / 2));
            }
        });
        await this.#shape(lines);
    }

    /** Kimyasal bağ: 1, 2 veya 3 paralel çizgi. gap: uçlarda atom harfi için boşluk bırakır. */
    async bond(kind, x1, y1, x2, y2, gap = true) {
        const a = this.#mm(x1, y1, 'Bağın ');
        const b = this.#mm(x2, y2, 'Bağın ');
        const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
        const trim = gap ? 4 : 0;
        if (length <= 2 * trim) throw new ProgramError('Bağın iki ucu birbirine çok yakın.');
        const u = [(b[0] - a[0]) / length, (b[1] - a[1]) / length];
        const lines = [];
        for (let i = 0; i < kind; i++) {
            const off = (i - (kind - 1) / 2) * 1.6;
            const at = (p, s) => [p[0] + s * trim * u[0] - off * u[1], p[1] + s * trim * u[1] + off * u[0]];
            lines.push([at(a, 1), at(b, -1)]);
        }
        await this.#shape(lines);
    }
}

function arrowHead(from, to, size) {
    const a = Math.atan2(to[1] - from[1], to[0] - from[0]);
    const wing = (s) => [to[0] - size * Math.cos(a + s * 0.42), to[1] - size * Math.sin(a + s * 0.42)];
    return [wing(1), to, wing(-1)];
}
