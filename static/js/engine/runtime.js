/** Üretilen programın kullandığı küçük yardımcılar: matematik, karşılaştırma, listeler. */

/** Öğrenciye gösterilecek, anlaşılır program hatası. */
export class ProgramError extends Error {}

export function describe(value) {
    if (value === undefined || value === null) return 'boş';
    if (Array.isArray(value)) return `liste (${value.length} öğe)`;
    if (typeof value === 'boolean') return value ? 'doğru' : 'yanlış';
    if (typeof value === 'string') return `"${value}"`;
    if (Number.isNaN(value)) return 'tanımsız sayı';
    if (value === Infinity || value === -Infinity) return 'sonsuz (sıfıra bölme olabilir)';
    return String(+value.toPrecision(10));
}

export function toNumber(value, label) {
    const n = typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
    if (typeof n !== 'number' || !Number.isFinite(n)) {
        throw new ProgramError(`${label} bir sayı olmalı, ama değeri: ${describe(value)}.`);
    }
    return n;
}

const RAD = Math.PI / 180;
/** Kayan nokta artıklarını temizler: 0.1 + 0.2 → 0.3, cos(90°) → 0 */
const tidy = (v) => (Number.isFinite(v) && Math.abs(v) < 1e15 ? Number(v.toPrecision(14)) : v);
const zeroed = (v) => (Math.abs(v) < 1e-15 ? 0 : v);

export const sin = (deg) => zeroed(Math.sin((deg % 360) * RAD));
export const cos = (deg) => zeroed(Math.cos((deg % 360) * RAD));
export const tan = (deg) => (cos(deg) === 0 ? NaN : zeroed(Math.tan((deg % 360) * RAD)));
export const asin = (v) => Math.asin(v) / RAD;
export const acos = (v) => Math.acos(v) / RAD;
export const atan = (v) => Math.atan(v) / RAD;
export const sqrt = Math.sqrt;
export const abs = Math.abs;
export const ln = Math.log;
export const log = Math.log10;
export const exp = Math.exp;
export const round = Math.round;
export const floor = Math.floor;
export const ceil = Math.ceil;
export const min = Math.min;
export const max = Math.max;
export const rad = (deg) => deg * RAD;
export const deg = (r) => r / RAD;

/** Bölmenin işareti bölenle aynıdır: mod(-1, 5) → 4 */
export const mod = (a, b) => tidy(a - b * Math.floor(a / b));

/** Değişkeni değiştirirken hata birikmesini önler. */
export const add = (a, b) => {
    const sum = toNumber(a, 'Değiştirilen değişken') + toNumber(b, 'Değişim miktarı');
    return tidy(sum);
};

/** Sayıları küçük bir payla karşılaştırır; böylece 0.1 + 0.2 = 0.3 doğrudur. */
export function equal(a, b) {
    if (typeof a === 'number' && typeof b === 'number') {
        return a === b || Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a), Math.abs(b));
    }
    if (Array.isArray(a) && Array.isArray(b)) {
        return a.length === b.length && a.every((v, i) => equal(v, b[i]));
    }
    return a == b; // eslint-disable-line eqeqeq
}

/** Uçlar dahil sayar. Adım sayısı baştan hesaplanır: 0 → 0.3, adım 0.1 tam 4 değer verir. */
export function* range(from, to, step) {
    const a = toNumber(from, 'Sayacın başlangıcı');
    const b = toNumber(to, 'Sayacın bitişi');
    const s = Math.abs(toNumber(step, 'Sayacın adımı'));
    if (s === 0) throw new ProgramError('Sayacın adımı 0 olamaz; döngü hiç bitmezdi.');
    const count = Math.floor(Math.abs(b - a) / s + 1e-9);
    const signed = a <= b ? s : -s;
    for (let i = 0; i <= count; i++) yield tidy(a + i * signed);
}

export const repeatCount = (n) => Math.max(0, Math.round(toNumber(n, 'Tekrar sayısı')));

function asList(list) {
    if (!Array.isArray(list)) throw new ProgramError(`Burada bir liste gerekli, ama değer: ${describe(list)}.`);
    return list;
}

function listIndex(list, position) {
    asList(list);
    const i = toNumber(position, 'Liste sırası');
    if (!Number.isInteger(i) || i < 1 || i > list.length) {
        throw new ProgramError(list.length
            ? `Listede ${list.length} öğe var; ${describe(i)}. öğe yok. (Sıra 1'den başlar.)`
            : 'Liste boş; içinde öğe yok.');
    }
    return i - 1;
}

/** Döngü sırasında liste değişse bile başlangıçtaki öğeler gezilir. */
export const each = (list) => asList(list).slice();
export const size = (value) => (typeof value === 'string' ? value.length : asList(value).length);
export const append = (list, value) => { asList(list).push(value); };
export const item = (list, i) => list[listIndex(list, i)];
export const setItem = (list, i, value) => { list[listIndex(list, i)] = value; };
export const removeItem = (list, i) => { list.splice(listIndex(list, i), 1); };
