/**
 * Plotter için tek çizgili yazı tipi.
 * Her karakter boşlukla ayrılmış çizgilerden oluşur; her çizgi iki haneli (x, y) noktalardır (36 tabanı).
 * Taban çizgisi y=2, büyük harf tepesi y=8, küçük harf tepesi y=6.
 */
const BOWL = '3526160503122233';
const RING = '160503122233352616';

const GLYPHS = {
    A: '0206284642 0444', B: '02083847463505 3544433202', C: '4738180703123243', Ç: '4738180703123243 222110',
    D: '02082846442202', E: '48080242 0535', F: '480802 0535', G: '47381807031232434525',
    Ğ: '47381807031232434525 0a19394a', H: '0802 4842 0545', I: '1838 2822 1232', İ: '1838 2822 1232 2a2a',
    J: '4843321203', K: '0802 4804 1542', L: '080242', M: '0208254842', N: '02084248',
    O: '180703123243473818', Ö: '180703123243473818 1a1a 3a3a', P: '02083847453404', Q: '180703123243473818 2442',
    R: '02083847453404 2442', S: '473818070615354443321203', Ş: '473818070615354443321203 222110',
    T: '0848 2822', U: '080312324348', Ü: '080312324348 1a1a 3a3a', V: '082248', W: '0812263248',
    X: '0248 0842', Y: '082548 2522', Z: '08480242',
    a: `3632 ${BOWL}`, b: '0802 0516263533221203', c: BOWL, ç: `${BOWL} 222110`, d: `3832 ${BOWL}`,
    e: '043435261605031232', f: '38281712 0626', g: `3631201001 ${BOWL}`, ğ: `3631201001 ${BOWL} 08172738`,
    h: '0802 0516263532', ı: '0602', i: '0602 0808', j: '161100 1818', k: '0802 3603 1432', l: '080312',
    m: '0602 05162522 25364542', n: '0602 0516263532', o: RING, ö: `${RING} 0808 3838`, p: '0600 0516263533221203',
    q: `3630 ${BOWL}`, r: '0602 04162636', s: '3616051424332202', ş: '3616051424332202 222110', t: '18132232 0626',
    u: '0603122233 3632', ü: '0603122233 3632 0808 3838', v: '062246', w: '0612243246', x: '0632 3602',
    y: '0603122233 3631201000', z: '06360232',
    0: '180703123243473818', 1: '172822 1232', 2: '07183847460242', 3: '07183847463515 354443321203', 4: '32380444',
    5: '480805354443321203', 6: '4738180703123243443505', 7: '084812', 8: '15060718384746351504031232434435',
    9: '0312324347381807061545',
    '.': '0202', ',': '1201', ':': '0505 0303', ';': '1505 1201', '!': '0804 0202', '?': '07183847462524 2222',
    '+': '0545 2723', '-': '1535', '−': '1535', '*': '2723 0644 0446', '/': '0248', '=': '0444 0646',
    '(': '28161422', ')': '08161402', '[': '28080222', ']': '08282202', '<': '470543', '>': '074503', '|': '0901',
    _: '0242', '%': '0248 0717 3343', "'": '0807', '"': '0807 1817', '°': '1827160718', '·': '1515',
    '×': '0347 0743', '÷': '0545 2727 2323', '→': '0545 364534', '√': '05142248', '#': '1218 3238 0444 0646',
    â: `3632 ${BOWL} 081a28`, î: '0602 081a28', û: '0603122233 3632 081a28',
    Â: '0206284642 0444 192b39', Î: '1838 2822 1232 192b39', Û: '080312324348 192b39',
    α: '4622120305162642', β: '00071828372505 2534332202', π: '0646 1612 3632', θ: '180703122233372818 0535',
    λ: '081832 2502', μ: '0600 03122233 3632', φ: '160503123243453616 2820', ω: '160503122324 2332434536',
    Δ: '02284202', Σ: '4808250242', Ω: '02120507183847453242',
};
const UNKNOWN = '0208484202';

const cache = new Map();
function glyph(char) {
    if (!cache.has(char)) {
        const strokes = (GLYPHS[char] || UNKNOWN).split(' ').map((s) => {
            const points = [];
            for (let i = 0; i < s.length; i += 2) points.push([parseInt(s[i], 36), parseInt(s[i + 1], 36) - 2]);
            // Noktalar: sıfır uzunluklu çizgi ekranda görünmediği için küçük bir çizgi
            if (points.length === 2 && points[0].join() === points[1].join()) points[1][1] += 0.4;
            return points;
        });
        const width = Math.max(...strokes.flat().map((p) => p[0]));
        cache.set(char, { strokes, width });
    }
    return cache.get(char);
}

/** `x^2`, `H_2O`, `Ca^{2+}` yazımlarını üst/alt simge parçalarına ayırır. */
function parseRuns(text) {
    const runs = [];
    const re = /([\^_])(?:\{([^}]*)\}|(.))|([\s\S])/gu;
    for (const m of text.matchAll(re)) {
        if (m[1]) runs.push({ text: m[2] ?? m[3], script: m[1] === '^' ? 1 : -1 });
        else runs.push({ text: m[4], script: 0 });
    }
    return runs;
}

/**
 * Metni (x, y) noktasına göre yerleştirir. size: büyük harf yüksekliği (mm).
 * align: yatay/dikey hizalama, varsayılan tam orta.
 */
export function textStrokes(text, x, y, size, { h = 'center', v = 'middle' } = {}) {
    const unit = size / 6;
    const result = [];
    let cursor = 0;
    for (const run of parseRuns(text)) {
        const k = run.script ? 0.6 : 1;
        const lift = run.script === 1 ? 3.6 : run.script === -1 ? -1.4 : 0;
        for (const char of run.text) {
            if (/\s/.test(char)) {
                cursor += 3 * k;
                continue;
            }
            const { strokes, width } = glyph(char);
            for (const s of strokes) result.push(s.map(([px, py]) => [cursor + px * k, lift + py * k]));
            cursor += (width + 1.6) * k;
        }
    }
    const total = Math.max(0, cursor - 1.6);
    const ox = h === 'center' ? -total / 2 : h === 'right' ? -total : 0;
    const oy = v === 'middle' ? -3 : v === 'top' ? -6 : 0;
    return result.map((s) => s.map(([px, py]) => [x + (px + ox) * unit, y + (py + oy) * unit]));
}
