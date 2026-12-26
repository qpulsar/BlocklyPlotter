/** Tanıtım sayfasının çizimleri. Hepsi uygulamanın kendi sanal plotter'ıyla üretilir. */
import { COLORS } from '../blocks/definitions.js';
import { DEFAULT_MACHINE, toGcode } from '../engine/export.js';
import { textStrokes } from '../engine/font.js';
import { Plotter } from '../engine/plotter.js';
import { cos, sin } from '../engine/runtime.js';

export const INK = { black: '#1a1a1a', blue: '#1f5fd0', red: '#d62828', green: '#1f8a4c' };
const A4 = { width: 297, height: 210 };

async function draw(work, width = 0.7) {
    const p = new Plotter({ paper: A4 });
    p.setWidth(width);
    await work(p);
    return p.strokes;
}

/** Açılış: aynı formülün d değişkeniyle büyüyen yedi hâli. */
const rosette = () => draw(async (p) => {
    p.setColor(INK.blue);
    for (let d = 12; d <= 60; d += 8) {
        if (d === 60) p.setColor(INK.red);
        await p.parametric((t) => 60 * cos(t) + d * cos((5 * t) / 3), (t) => 60 * sin(t) - d * sin((5 * t) / 3), 0, 1080);
    }
}, 0.5);

const spiral = () => draw(async (p) => {
    p.setColor(INK.blue);
    p.down();
    for (let i = 0, side = 5; i < 45; i++, side += 3) {
        await p.forward(side);
        p.left(91);
    }
});

const functions = () => draw(async (p) => {
    await p.setCoordinates(0, 0, 11);
    await p.axes(-12, 12, -4, 4, 1);
    p.setColor(INK.blue);
    await p.plot((x) => 3 * Math.sin(x), -12, 12);
    await p.text('y = 3 sin x', 8, 4, 5);
    p.setColor(INK.red);
    await p.plot((x) => x ** 2 / 4 - 3, -5.2, 5.2);
    await p.text('y = x^2/4 - 3', -8, 4, 5);
}, 0.6);

const projectile = () => draw(async (p) => {
    const v = 20;
    const g = 9.81;
    await p.setCoordinates(-110, -60, 4.5);
    await p.axes(0, 45, 0, 20, 5);
    for (let a = 30; a <= 75; a += 15) {
        p.setColor(a === 45 ? INK.red : INK.blue);
        await p.parametric((t) => v * cos(a) * t, (t) => v * sin(a) * t - (g * t * t) / 2, 0, (2 * v * sin(a)) / g);
    }
    p.setColor(INK.red);
    await p.text('45°', 33, 9, 6);
    p.setColor(INK.black);
    await p.vector(0, 0, 10, 45, 'v');
});

const chemistry = () => draw(async (p) => {
    await p.atom(8, -72, 0, 56);
    p.setColor(INK.red);
    await p.text('O', 62, 22, 14);
    p.setColor(INK.blue);
    await p.text('H', 16, -13, 14);
    await p.text('H', 108, -13, 14);
    p.setColor(INK.black);
    await p.bond(1, 57, 18, 22, -9);
    await p.bond(1, 67, 18, 102, -9);
    await p.text('H_2O', 62, -46, 11);
});

const columns = () => draw(async (p) => {
    const list = [65, 80, 45, 95, 70];
    await p.setCoordinates(-80, -50, 1);
    for (const [i, value] of list.entries()) {
        p.setColor(value === Math.max(...list) ? INK.red : INK.blue);
        await p.rectangle(i * 32, 0, 24, value, true);
        await p.text(value, i * 32 + 12, value + 8, 7);
    }
    p.setColor(INK.black);
    await p.line(-8, 0, 160, 0);
});

/** Gerçek blokların kalemle çizilmiş hâli; (…) içindekiler değer yuvasıdır. */
function blocks() {
    const strokes = [];
    const H = 11;
    const SIZE = 3.6;
    const add = (color, points, width = 0.7) => strokes.push({ color, width, points });
    const label = (color, text, x, y) => {
        let cx = x;
        for (const part of text.split(/(\([^)]*\))/).filter((s) => s.trim())) {
            const slot = part.startsWith('(');
            const lines = textStrokes(slot ? part.slice(1, -1) : part.trim(), cx + (slot ? 3 : 0), y, SIZE, { h: 'left' });
            const right = Math.max(...lines.flat().map((p) => p[0]));
            if (slot) {
                const [l, r, b, t] = [cx, right + 3, y - 3.6, y + 3.6];
                add(color, [[l + 2, b], [r - 2, b], [r, b + 2], [r, t - 2], [r - 2, t], [l + 2, t], [l, t - 2], [l, b + 2], [l + 2, b]], 0.45);
            }
            lines.forEach((l) => add(INK.black, l, 0.5));
            cx = right + (slot ? 6 : 3);
        }
        return cx + 1;
    };
    const top = (x, y) => [[x, y], [x + 6, y], [x + 8, y - 2], [x + 12, y - 2], [x + 14, y]];
    const bottom = (x, y) => top(x, y).reverse();
    const simple = (color, text, x, y) => {
        const right = label(color, text, x + 5, y - H / 2 - 0.8);
        add(color, [...top(x, y), [right, y], [right, y - H], ...bottom(x, y - H), [x, y]]);
    };

    add(COLORS.start, [[0, 0], [2, 4], [8, 6.5], [20, 6.5], [26, 4], [28, 0], [48, 0], [48, -H], ...bottom(0, -H), [0, 0]]);
    add(COLORS.start, [[5, -3.5], [5, -8.5], [9, -6], [5, -3.5]], 0.5);
    label(COLORS.start, 'başlayınca', 12, -H / 2 - 0.6);
    simple(COLORS.variable, 'kenar değişkenini (5) yap', 0, -H);
    simple(COLORS.pen, 'kalemi indir', 0, -2 * H);

    const y = -3 * H;
    const right = label(COLORS.control, '(45) kez tekrarla', 5, y - H / 2 - 0.8);
    const inner = [
        [COLORS.motion, '(kenar) birim ilerle'],
        [COLORS.motion, 'sola (91) derece dön'],
        [COLORS.variable, 'kenar değişkenini (3) artır'],
    ];
    const end = y - H * (inner.length + 1);
    add(COLORS.control, [...top(0, y), [right, y], [right, y - H], ...bottom(8, y - H), [8, end], [right, end], [right, end - 7], ...bottom(0, end - 7), [0, y]]);
    inner.forEach(([color, text], i) => simple(color, text, 8, y - H * (i + 1)));
    return strokes;
}

/** Koch kar tanesi, plotter'a gidecek G-code olarak. */
export async function snowflakeGcode() {
    const strokes = await draw(async (p) => {
        const koch = async (length, depth) => {
            if (depth === 0) return p.forward(length);
            for (const turn of [60, -120, 60, 0]) {
                await koch(length / 3, depth - 1);
                p.left(turn);
            }
            return undefined;
        };
        await p.goTo(-80, 46);
        p.setColor(INK.blue);
        p.down();
        for (let i = 0; i < 3; i++) {
            await koch(160, 4);
            p.right(120);
        }
    });
    return toGcode(strokes, A4, DEFAULT_MACHINE).trim().split('\n');
}

/** G-code satırlarını yeniden çizgiye çevirir; sayfadaki çizim plotter'ın okuduğu satırlardan oluşur. */
export function readGcode(lines, color = INK.blue) {
    const strokes = [];
    lines.forEach((line, n) => {
        const m = /^G([01]) X([-\d.]+) Y([-\d.]+)/.exec(line);
        if (!m) return;
        const point = [+m[2], +m[3]];
        if (m[1] === '0') strokes.push({ color, width: 0.7, points: [point], lines: [n] });
        else {
            strokes.at(-1).points.push(point);
            strokes.at(-1).lines.push(n);
        }
    });
    return strokes.filter((s) => s.points.length > 1);
}

export const FIGURES = { rosette, blocks, spiral, functions, projectile, chemistry, columns };
