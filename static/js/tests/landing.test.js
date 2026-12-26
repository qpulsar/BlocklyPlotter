import { readFileSync } from 'node:fs';
import { textStrokes } from '../engine/font.js';
import { FIGURES, readGcode, snowflakeGcode } from '../landing/figures.js';

const finite = (strokes) => strokes.every((s) => s.points.length > 1 && s.color && s.points.flat().every(Number.isFinite));

test('sayfadaki başlıkların bütün harfleri yazı tipinde var', () => {
    const html = readFileSync('templates/landing.html', 'utf8');
    const unknown = JSON.stringify(textStrokes('\u4e00', 0, 0, 6, { h: 'left' }));
    const titles = [...html.matchAll(/data-write>([^<]+)</g)].map((m) => m[1]);
    expect(titles.length).toBeGreaterThan(5);
    for (const char of titles.join('').replace(/\s/g, '')) {
        expect([char, JSON.stringify(textStrokes(char, 0, 0, 6, { h: 'left' })) === unknown]).toEqual([char, false]);
    }
});

describe('tanıtım sayfası çizimleri', () => {
    test.each(Object.keys(FIGURES))('%s çizilebilir çizgiler üretir', async (name) => {
        const strokes = await FIGURES[name]();
        expect(strokes.length).toBeGreaterThan(0);
        expect(finite(strokes)).toBe(true);
    });

    test('kar tanesi G-code satırlarından eksiksiz geri okunur', async () => {
        const code = await snowflakeGcode();
        const strokes = readGcode(code);
        expect(strokes).toHaveLength(1);
        expect(strokes[0].points).toHaveLength(3 * 4 ** 4 + 1);
        expect(code[strokes[0].lines[5]]).toMatch(/^G1 X/);
        const [first, last] = [strokes[0].points[0], strokes[0].points.at(-1)];
        expect(Math.hypot(first[0] - last[0], first[1] - last[1])).toBeLessThan(0.01);
        for (const [x, y] of strokes[0].points) expect(x > 0 && x < 297 && y > 0 && y < 210).toBe(true);
    });
});
