import { Plotter, electronShells } from '../engine/plotter.js';
import { clipStrokes, hatch, paperSize, planStrokes } from '../engine/geometry.js';
import { DEFAULT_MACHINE, toGcode, toSvg } from '../engine/export.js';
import { compileFormula } from '../engine/formula.js';
import * as runtime from '../engine/runtime.js';
import { b, change, formula, get, run, runState, set } from './helpers.js';
import { EXAMPLES, STARTER } from '../examples.js';
import { toolbox } from '../blocks/toolbox.js';
import { isKnown } from './helpers.js';

const near = (p, q) => {
    expect(p[0]).toBeCloseTo(q[0], 6);
    expect(p[1]).toBeCloseTo(q[1], 6);
};

describe('formül', () => {
    const calc = (text, x = 0) => new Function(...Object.keys(runtime), 'x', `return ${compileFormula(text, (n) => (n === 'x' ? 'x' : null))}`)(...Object.values(runtime), x);
    test.each([
        ['1+2*3', 0, 7], ['-x^2', 3, -9], ['2^3^2', 0, 512], ['2^-1', 0, 0.5], ['(-2)^2', 0, 4], ['8-3-2', 0, 3], ['8-(3-2)', 0, 7],
        ['12/2/3', 0, 2], ['12/(2*3)', 0, 2], ['2x(x+1)', 3, 24], ['3sin(30)', 0, 1.5], ['sqrt(x)', 16, 4], ['cos(90)', 0, 0], ['x²', 5, 25],
        ['max(x, 4)', 3, 4], ['mod(-1, 5)', 0, 4], ['2pi', 0, 2 * Math.PI], ['--x', 2, 2], ['.5x', 4, 2],
    ])('%s (x=%p) = %p', (text, x, expected) => expect(calc(text, x)).toBeCloseTo(expected, 10));

    test.each(['', '2+', '(1', '1)', 'foo', 'sin x', 'alert(1)', 'x;y"', 'constructor', 'sin(1,5)', 'x[0]', '*2'])('hatalı: %p', (text) => {
        expect(() => compileFormula(text, (n) => (n === 'x' ? 'x' : null))).toThrow(runtime.ProgramError);
    });
});

describe('kalem', () => {
    test('kare başladığı yere döner, tek çizgidir', async () => {
        const { strokes, plotter } = await runState(STARTER);
        expect(strokes).toHaveLength(1);
        expect(strokes[0].points.map((p) => p.map((v) => Math.round(v)))).toEqual([[0, 0], [50, 0], [50, 50], [0, 50], [0, 0]]);
        near(plotter.pos, [0, 0]);
    });

    test('sağa dönüş saat yönündedir; 90 derece yukarıdır', async () => {
        const p = new Plotter();
        p.setHeading(90);
        await p.forward(10);
        p.right(90);
        await p.forward(5);
        near(p.pos, [5, 10]);
        expect(p.strokes).toHaveLength(0);
    });

    test('ölçek ve merkez', async () => {
        const { strokes, plotter } = await run([], [
            b('set_coords', { X: 10, Y: 20, SCALE: 5 }), b('pen', {}, { STATE: 'DOWN' }), b('change_xy', { DX: 2, DY: -1 }),
        ]);
        expect(strokes[0].points).toEqual([[10, 20], [20, 15]]);
        expect([plotter.x, plotter.y]).toEqual([2, -1]);
    });

    test('şekiller kalemin yerini değiştirmez', async () => {
        const p = new Plotter();
        await p.goTo(7, 8);
        await p.circle(0, 0, 10, true);
        await p.polygon(5, 0, 0, 10);
        expect(p.pos).toEqual([7, 8]);
    });

    test('sayı olmayan değer hangi alanda olduğunu söyler', async () => {
        const r = await run(['x'], [b('move_steps', { STEPS: b('math_arithmetic', { A: 1, B: get('x') }, { OP: 'DIVIDE' }) })]);
        expect(r).toMatchObject({ status: 'error', message: expect.stringContaining('İlerleme miktarı') });
    });
});

describe('grafik', () => {
    const plot = (text, from, to) => run(['a'], [set('a', 2), b('plot_function', { EXPR: formula(text), FROM: from, TO: to })]);

    test('değişken ve x birlikte', async () => {
        const { strokes } = await plot('a*x+1', 0, 10);
        near(strokes[0].points[0], [0, 1]);
        near(strokes[0].points.at(-1), [10, 21]);
    });

    test('x adlı değişken grafiğin içinde eksen değeridir', async () => {
        const { strokes } = await run(['x'], [set('x', 50), b('plot_function', { EXPR: get('x'), FROM: 0, TO: 10 })]);
        near(strokes[0].points.at(-1), [10, 10]);
    });

    test('tanımsız bölge ve asimptotlar çizilmez', async () => {
        const root = await plot('10*sqrt(x)', -50, 50);
        expect(root.strokes).toHaveLength(1);
        expect(root.strokes[0].points[0][0]).toBeCloseTo(0, 1);
        const tan = await plot('10*tan(x)', -80, 260);
        expect(tan.strokes.length).toBe(2);
        const inverse = await plot('100/x', -50, 50);
        expect(inverse.strokes.length).toBe(2);
    });

    test('hiç nokta yoksa söyler', async () => {
        expect((await plot('sqrt(-1-x^2)', 0, 5)).message).toContain('nokta bulunamadı');
    });

    test('formül hatası bloğunu gösterir', async () => {
        await expect(plot('b*x', 0, 5)).rejects.toMatchObject({ message: expect.stringContaining('“b”'), blockId: expect.any(String) });
    });
});

describe('kâğıt', () => {
    const paper = { width: 100, height: 60 };
    const stroke = (points, color = '#000') => ({ points, color, width: 0.5 });

    test('boyutlar', () => expect(paperSize('A4', true)).toEqual({ width: 297, height: 210 }));

    test('taşan çizgi kâğıtta kesilir', () => {
        const { strokes, clipped } = clipStrokes([stroke([[0, 0], [100, 0], [100, 100], [0, 100], [0, 0]])], paper);
        expect(clipped).toBe(true);
        expect(strokes.map((s) => s.points)).toEqual([[[0, 0], [50, 0]], [[0, 30], [0, 0]]]);
        expect(clipStrokes([stroke([[0, 0], [10, 0]])], paper).clipped).toBe(false);
    });

    test('SVG gerçek milimetre ölçüsündedir', () => {
        const svg = toSvg([stroke([[-50, 30], [0, 0]])], paper);
        expect(svg).toContain('width="100mm" height="60mm"');
        expect(svg).toContain('M0 0L50 30');
    });

    test('G-code sınırların içinde kalır; kalem değişiminde bekler; kalem hep inip kalkar', () => {
        const strokes = [stroke([[-500, 0], [500, 0]]), stroke([[0, -500], [0, 500]], '#f00'), stroke([[0, 0], [10, 10]])];
        const lines = toGcode(strokes, paper, DEFAULT_MACHINE).split('\n');
        for (const l of lines) {
            const m = l.match(/X([-\d.]+) Y([-\d.]+)/);
            if (!m || l.startsWith('G0 X0 Y0') || l.startsWith('G92')) continue;
            expect(+m[1]).toBeGreaterThanOrEqual(5);
            expect(+m[1]).toBeLessThanOrEqual(95);
            expect(+m[2]).toBeGreaterThanOrEqual(5);
            expect(+m[2]).toBeLessThanOrEqual(55);
        }
        expect(lines.filter((l) => l === 'M0')).toHaveLength(1);
        let down = false;
        for (const l of lines) {
            if (l === DEFAULT_MACHINE.penDown) down = true;
            if (l === DEFAULT_MACHINE.penUp) down = false;
            if (l.startsWith('G0')) expect(down).toBe(false);
            if (l.startsWith('G1')) expect(down).toBe(true);
        }
    });

    test('sıralama boşta gidilen yolu kısaltır, çizgi kaybetmez', () => {
        const paths = Array.from({ length: 40 }, (_, i) => [[(i * 37) % 90, 0], [(i * 37) % 90, 5]]);
        const travel = (list) => list.slice(1).reduce((s, p, i) => s + Math.hypot(p[0][0] - list[i][1][0], p[0][1] - list[i][1][1]), 0);
        const [{ paths: ordered }] = planStrokes(paths.map((p) => stroke(p)));
        expect(ordered).toHaveLength(40);
        expect(travel(ordered)).toBeLessThan(travel(paths) / 5);
    });

    test('tarama şeklin içinde kalır', () => {
        const lines = hatch([[0, 0], [10, 0], [10, 10], [0, 10]], 1);
        expect(lines.length).toBeGreaterThan(10);
        for (const [x, y] of lines.flat()) {
            expect(x).toBeGreaterThan(-1e-9);
            expect(y).toBeLessThan(10 + 1e-9);
        }
    });
});

test('elektron dizilimi', () => {
    expect(electronShells(11)).toEqual([2, 8, 1]);
    expect(electronShells(26)).toEqual([2, 8, 14, 2]);
    expect(electronShells(29)).toEqual([2, 8, 18, 1]);
    for (let z = 1; z <= 36; z++) expect(electronShells(z).reduce((a, c) => a + c)).toBe(z);
});

describe('hazır içerik', () => {
    test.each(EXAMPLES.map((e) => [e.name, e]))('örnek çalışır ve kâğıda sığar: %s', async (_, { state }) => {
        const r = await runState(state);
        expect(r.message).toBeUndefined();
        expect(r.strokes.length).toBeGreaterThan(0);
        expect(clipStrokes(r.strokes, { width: 297, height: 210 }, 5).clipped).toBe(false);
    });

    test('araç kutusundaki her blok tanımlı ve tek başına çalışır', async () => {
        const blocks = toolbox.contents.flatMap((c) => c.contents ?? []);
        for (const { type } of blocks) expect(isKnown(type)).toBe(true);
        expect(blocks.length).toBeLessThanOrEqual(55);
        const { kind, ...circle } = blocks.find((x) => x.type === 'draw_vector');
        expect((await run([], [circle, change('n', 1)].slice(0, 1))).status).toBe('done');
    });
});
