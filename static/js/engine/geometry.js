/** Saf geometri yardımcıları. Tüm ölçüler milimetre, orijin kâğıdın merkezi, y yukarı doğru. */

export const PAPERS = {
    A5: [148, 210],
    A4: [210, 297],
    A3: [297, 420],
};

export function paperSize(name, landscape) {
    const [short, long] = PAPERS[name] || PAPERS.A4;
    return landscape ? { width: long, height: short } : { width: short, height: long };
}

const EPS = 1e-9;
const samePoint = (a, b) => Math.abs(a[0] - b[0]) < EPS && Math.abs(a[1] - b[1]) < EPS;

/** Doğru parçasını merkezdeki dikdörtgene kırpar (Liang–Barsky). Dışarıdaysa null döner. */
export function clipSegment([x0, y0], [x1, y1], halfW, halfH) {
    const dx = x1 - x0;
    const dy = y1 - y0;
    let t0 = 0;
    let t1 = 1;
    for (const [p, q] of [[-dx, x0 + halfW], [dx, halfW - x0], [-dy, y0 + halfH], [dy, halfH - y0]]) {
        if (p === 0) {
            if (q < 0) return null;
        } else {
            const r = q / p;
            if (p < 0) {
                if (r > t1) return null;
                if (r > t0) t0 = r;
            } else {
                if (r < t0) return null;
                if (r < t1) t1 = r;
            }
        }
    }
    return [
        t0 === 0 ? [x0, y0] : [x0 + t0 * dx, y0 + t0 * dy],
        t1 === 1 ? [x1, y1] : [x0 + t1 * dx, y0 + t1 * dy],
    ];
}

/** Çizgileri kâğıda kırpar; plotter'ın sınır dışına çıkmasını engeller. */
export function clipStrokes(strokes, { width, height }, margin = 0) {
    const halfW = width / 2 - margin;
    const halfH = height / 2 - margin;
    const result = [];
    let clipped = false;
    for (const stroke of strokes) {
        let current = null;
        for (let i = 1; i < stroke.points.length; i++) {
            const a = stroke.points[i - 1];
            const b = stroke.points[i];
            const seg = clipSegment(a, b, halfW, halfH);
            if (!seg) {
                clipped = true;
                current = null;
                continue;
            }
            if (!samePoint(seg[0], a) || !samePoint(seg[1], b)) clipped = true;
            if (current && samePoint(current.points[current.points.length - 1], seg[0])) {
                current.points.push(seg[1]);
            } else {
                current = { ...stroke, points: seg };
                result.push(current);
            }
        }
    }
    return { strokes: result, clipped };
}

/** Kapalı bir çokgenin içini 45° paralel çizgilerle tarar (plotter'da "doldurma" budur). */
export function hatch(polygon, spacing) {
    const c = Math.SQRT1_2;
    const rotated = polygon.map(([x, y]) => [(x + y) * c, (y - x) * c]);
    let min = Infinity;
    let max = -Infinity;
    for (const [, y] of rotated) {
        min = Math.min(min, y);
        max = Math.max(max, y);
    }
    const lines = [];
    let flip = false;
    for (let y = min + spacing / 2; y < max; y += spacing) {
        const xs = [];
        for (let i = 0; i < rotated.length; i++) {
            const [ax, ay] = rotated[i];
            const [bx, by] = rotated[(i + 1) % rotated.length];
            if ((ay <= y) !== (by <= y)) xs.push(ax + ((y - ay) / (by - ay)) * (bx - ax));
        }
        xs.sort((a, b) => a - b);
        for (let i = 0; i + 1 < xs.length; i += 2) {
            const line = [xs[i], xs[i + 1]].map((x) => [(x - y) * c, (x + y) * c]);
            lines.push(flip ? line.reverse() : line);
            flip = !flip;
        }
    }
    return lines;
}

/**
 * Kalem değişimini ve kalem havadayken gidilen yolu azaltır:
 * renklere göre gruplar, her grupta en yakın uca giderek sıralar.
 */
export function planStrokes(strokes, start = [0, 0]) {
    const groups = new Map();
    for (const s of strokes) {
        if (!groups.has(s.color)) groups.set(s.color, []);
        groups.get(s.color).push(s.points);
    }
    let pos = start;
    const plan = [];
    for (const [color, paths] of groups) {
        // En yakın komşu O(n²); çok büyük çizimlerde öğrencinin sırası korunur.
        const ordered = paths.length > 6000 ? paths : [];
        if (!ordered.length) {
            const left = paths.slice();
            while (left.length) {
                let best = 0;
                let bestD = Infinity;
                let reverse = false;
                for (let i = 0; i < left.length; i++) {
                    const a = left[i][0];
                    const b = left[i][left[i].length - 1];
                    const da = (a[0] - pos[0]) ** 2 + (a[1] - pos[1]) ** 2;
                    const db = (b[0] - pos[0]) ** 2 + (b[1] - pos[1]) ** 2;
                    if (da < bestD) { best = i; bestD = da; reverse = false; }
                    if (db < bestD) { best = i; bestD = db; reverse = true; }
                }
                let path = left[best];
                left[best] = left[left.length - 1];
                left.pop();
                if (reverse) path = path.slice().reverse();
                ordered.push(path);
                pos = path[path.length - 1];
            }
        }
        plan.push({ color, paths: ordered });
    }
    return plan;
}
