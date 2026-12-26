/** Çizgileri SVG ve G-code'a dönüştürür. */
import { clipStrokes, planStrokes } from './geometry.js';

const f = (n) => String(+n.toFixed(3));

export function toSvg(strokes, paper) {
    const { width, height } = paper;
    const paths = clipStrokes(strokes, paper).strokes.map(({ points, color, width: w }) => {
        const d = points.map(([x, y], i) => `${i ? 'L' : 'M'}${f(x + width / 2)} ${f(height / 2 - y)}`).join('');
        return `<path d="${d}" stroke="${color}" stroke-width="${w}"/>`;
    });
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}mm" height="${height}mm" viewBox="0 0 ${width} ${height}" `
        + `fill="none" stroke-linecap="round" stroke-linejoin="round">\n${paths.join('\n')}\n</svg>\n`;
}

export const DEFAULT_MACHINE = {
    penUp: 'M3 S0',
    penDown: 'M3 S90',
    penDelay: 0.25,
    drawFeed: 1500,
    travelFeed: 3000,
    margin: 5,
};

/**
 * Makine programı: kalem (renk) başına bir bölüm. Başlangıçta kalemin durduğu yer (kâğıdın sol alt köşesi) sıfır kabul edilir.
 * @returns {{sections: {color: string, lines: string[]}[], header: string[], footer: string[], clipped: boolean, drawLength: number}}
 */
export function toMachineProgram(strokes, paper, machine = DEFAULT_MACHINE) {
    const { strokes: visible, clipped } = clipStrokes(strokes, paper, machine.margin);
    const ox = paper.width / 2;
    const oy = paper.height / 2;
    const split = (command) => command.split('|').map((c) => c.trim()).filter(Boolean);
    const dwell = machine.penDelay > 0 ? [`G4 P${f(machine.penDelay)}`] : [];
    const up = [...split(machine.penUp), ...dwell];
    const down = [...split(machine.penDown), ...dwell];
    const at = ([x, y]) => `X${f(x + ox)} Y${f(y + oy)}`;
    let drawLength = 0;
    const sections = planStrokes(visible, [-ox, -oy]).map(({ color, paths }) => {
        const lines = [];
        for (const path of paths) {
            lines.push(`G0 ${at(path[0])} F${machine.travelFeed}`, ...down);
            for (let i = 1; i < path.length; i++) {
                drawLength += Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]);
                lines.push(`G1 ${at(path[i])}${i === 1 ? ` F${machine.drawFeed}` : ''}`);
            }
            lines.push(...up);
        }
        return { color, lines };
    });
    return {
        header: ['G21', 'G90', 'G92 X0 Y0', ...up],
        sections,
        footer: [`G0 X0 Y0 F${machine.travelFeed}`],
        clipped,
        drawLength,
    };
}

export function toGcode(strokes, paper, machine, penName = (c) => c) {
    const program = toMachineProgram(strokes, paper, machine);
    const out = [`; BlocklyPlotter - ${paper.width}x${paper.height} mm`, '; Orijin: kagidin sol alt kosesi', ...program.header];
    program.sections.forEach(({ color, lines }, i) => {
        out.push(`; Kalem: ${penName(color)}`);
        if (i > 0) out.push('M0');
        out.push(...lines);
    });
    return `${[...out, ...program.footer].join('\n')}\n`;
}
