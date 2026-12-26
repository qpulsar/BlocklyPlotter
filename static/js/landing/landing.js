/**
 * Tanıtım sayfası: kaydırma, kalemi ilerletir. Sayfadaki her öğe (başlık, metin, çizim) sırayla
 * tek bir kalemin işidir; ray ve taşıyıcı kalemin gerçek konumunu izler.
 */
import { textStrokes } from '../engine/font.js';
import { FIGURES, readGcode, snowflakeGcode } from './figures.js';

const SVG = 'http://www.w3.org/2000/svg';
const TRAVEL = 0.12; // kalem havadayken geçen yolun ağırlığı
const APPROACH = 0.08; // her öğenin başında, öncekinden buraya gelme payı
const WEIGHT = { write: 1, ink: 0.4, plot: 5 };
const LEAD = 0.55; // bölüm ekrana girerken çizime başlama payı (ekran yüksekliği)
const HERO_MS = 4200;

const root = document.documentElement;
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const pinned = matchMedia('(min-width: 960px) and (min-height: 640px)');
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const mix = (a, b, t) => a + (b - a) * t;

// --- çizgiler → SVG ---

/** Çizgileri SVG'ye koyar; ilerleme oranına göre çizen ve kalemin yerini söyleyen nesne döndürür. */
function strokeDrawing(svg, strokes) {
    svg.replaceChildren();
    let total = 0;
    let last = strokes[0].points[0];
    const steps = strokes.map(({ points, color, width, lines }) => {
        const at = [0];
        for (let i = 1; i < points.length; i++) {
            at.push(at[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]));
        }
        const length = at.at(-1);
        const path = document.createElementNS(SVG, 'path');
        path.setAttribute('d', points.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(2)} ${y.toFixed(2)}`).join(''));
        path.setAttribute('stroke', color);
        path.setAttribute('stroke-width', width);
        path.style.visibility = 'hidden';
        svg.append(path);
        const from = last;
        last = points.at(-1);
        const travel = Math.hypot(points[0][0] - from[0], points[0][1] - from[1]) * TRAVEL;
        const step = { start: total, travel, length, at, points, path, color, from, lines };
        total += travel + length;
        return step;
    });
    let next = 0;

    return {
        /** @returns {{x:number, y:number, down:boolean, color:string, line?:number}} */
        advance(progress) {
            const d = progress >= 1 ? Infinity : progress * total;
            while (next < steps.length && d >= steps[next].start + steps[next].travel + steps[next].length) {
                steps[next].path.style.visibility = '';
                steps[next].path.removeAttribute('stroke-dasharray');
                steps[next].path.removeAttribute('stroke-dashoffset');
                next++;
            }
            if (next === steps.length) {
                const s = steps[next - 1];
                return { x: last[0], y: last[1], down: false, color: s.color, line: s.lines?.at(-1) };
            }
            const s = steps[next];
            const done = d - s.start - s.travel;
            if (done <= 0) {
                const t = s.travel ? clamp((d - s.start) / s.travel) : 1;
                return { x: mix(s.from[0], s.points[0][0], t), y: mix(s.from[1], s.points[0][1], t), down: false, color: s.color, line: s.lines?.[0] };
            }
            s.path.style.visibility = '';
            s.path.setAttribute('stroke-dasharray', `${s.length} ${s.length + 1}`);
            s.path.setAttribute('stroke-dashoffset', s.length - done);
            let lo = 1;
            let hi = s.at.length - 1;
            while (lo < hi) {
                const mid = (lo + hi) >> 1;
                if (s.at[mid] < done) lo = mid + 1;
                else hi = mid;
            }
            const t = (done - s.at[lo - 1]) / (s.at[lo] - s.at[lo - 1] || 1);
            const [a, b] = [s.points[lo - 1], s.points[lo]];
            return { x: mix(a[0], b[0], t), y: mix(a[1], b[1], t), down: true, color: s.color, line: s.lines?.[lo] };
        },
    };
}

/** SVG birimindeki noktayı ekran konumuna çevirir. */
function toScreen(svg, view, p) {
    const r = svg.getBoundingClientRect();
    return { ...p, x: r.left + ((p.x - view[0]) / view[2]) * r.width, y: r.top + ((p.y - view[1]) / view[3]) * r.height };
}

// --- üç tür öğe ---

function plotItem(el, strokes, box) {
    const flipped = strokes.map((s) => ({ ...s, points: s.points.map(([x, y]) => [x, -y]) }));
    let view = box;
    if (!view) {
        const all = flipped.flatMap((s) => s.points);
        const [xs, ys] = [all.map((p) => p[0]), all.map((p) => p[1])];
        const lo = (v) => v.reduce((a, b) => Math.min(a, b)) - 2;
        const hi = (v) => v.reduce((a, b) => Math.max(a, b)) + 2;
        view = [lo(xs), lo(ys), hi(xs) - lo(xs), hi(ys) - lo(ys)];
    }
    const svg = document.createElementNS(SVG, 'svg');
    svg.setAttribute('viewBox', view.join(' '));
    svg.setAttribute('aria-hidden', 'true');
    el.setAttribute('role', 'img');
    el.style.setProperty('--ratio', view[2] / view[3]);
    el.append(svg);
    const drawing = strokeDrawing(svg, flipped);
    return { el, kind: 'plot', advance: (t) => toScreen(svg, view, drawing.advance(t)) };
}

/** Başlığı tek çizgili plotter yazısıyla yazar; gerçek metin ekran okuyucular için yerinde kalır. */
function writeItem(el) {
    const text = el.textContent.trim().replace(/\s+/g, ' ');
    const label = document.createElement('span');
    label.className = 'visually-hidden';
    label.textContent = text;
    const svg = document.createElementNS(SVG, 'svg');
    svg.setAttribute('aria-hidden', 'true');
    el.replaceChildren(label, svg);
    let view;
    let drawing;
    let progress = 0;
    return {
        el,
        kind: 'write',
        layout() {
            const style = getComputedStyle(el);
            const em = parseFloat(style.fontSize);
            const width = el.clientWidth;
            const pen = em * 0.075;
            const cap = em * 0.74;
            const lineHeight = em * 1.22;
            const right = (s) => Math.max(...textStrokes(s, 0, 0, cap, { h: 'left' }).flat().map((p) => p[0]));
            const lines = [];
            for (const word of text.split(' ')) {
                const joined = lines.length ? `${lines.at(-1)} ${word}` : word;
                if (lines.length && right(joined) + pen * 2 <= width) lines[lines.length - 1] = joined;
                else lines.push(word);
            }
            const center = style.textAlign === 'center';
            const strokes = lines.flatMap((line, i) => textStrokes(line, center ? width / 2 : pen, -(i + 0.5) * lineHeight, cap, { h: center ? 'center' : 'left' })
                .map((points) => ({ color: style.color, width: pen, points: points.map(([x, y]) => [x, -y]) })));
            view = [0, 0, width, lines.length * lineHeight];
            svg.setAttribute('viewBox', view.join(' '));
            svg.style.height = `${view[3]}px`;
            drawing = strokeDrawing(svg, strokes);
            drawing.advance(progress);
        },
        advance(t) {
            progress = t;
            return toScreen(svg, view, drawing.advance(t));
        },
    };
}

/** Normal metni satır satır, kalemin geçtiği yere kadar açar. */
function inkItem(el) {
    const color = getComputedStyle(el).color;
    let lines = [];
    return {
        el,
        kind: 'ink',
        get lines() { return Math.max(1, lines.length); },
        layout() {
            const box = el.getBoundingClientRect();
            lines = [];
            if (el.dataset.ink !== 'box') {
                const range = document.createRange();
                range.selectNodeContents(el);
                for (const r of range.getClientRects()) {
                    if (!r.width) continue;
                    const line = lines.at(-1);
                    const [left, right, bottom] = [r.left - box.left, r.right - box.left, r.bottom - box.top];
                    if (line && r.top - box.top < line.bottom - r.height / 2) {
                        line.left = Math.min(line.left, left);
                        line.right = Math.max(line.right, right);
                        line.bottom = Math.max(line.bottom, bottom);
                    } else lines.push({ left, right, bottom });
                }
            }
            if (!lines.length) lines = [{ left: 0, right: box.width, bottom: box.height }];
        },
        advance(t) {
            const box = el.getBoundingClientRect();
            const n = Math.min(lines.length - 1, Math.floor(t * lines.length));
            const line = lines[n];
            const x = mix(line.left, line.right, clamp(t * lines.length - n));
            el.style.opacity = t > 0 ? '' : '0';
            if (t >= 1) el.style.clipPath = '';
            else {
                const top = n ? lines[n - 1].bottom + 2 : -4;
                const bottom = line.bottom + 2;
                el.style.clipPath = `polygon(-4px -4px, ${box.width + 4}px -4px, ${box.width + 4}px ${top}px, ${x}px ${top}px, ${x}px ${bottom}px, -4px ${bottom}px)`;
            }
            return { x: box.left + x, y: box.top + line.bottom - 4, down: t < 1, color };
        },
    };
}

// --- G-code listesi ---

function gcodeView(list, lines) {
    const VISIBLE = 13;
    const rows = Array.from({ length: VISIBLE }, () => list.appendChild(document.createElement('li')));
    return (current) => {
        const first = clamp(current - 6, 0, lines.length - VISIBLE);
        rows.forEach((row, i) => {
            row.textContent = lines[first + i];
            row.dataset.n = first + i + 1;
            row.classList.toggle('now', first + i === current);
        });
    };
}

// --- sayfa ---

async function buildItems() {
    const code = await snowflakeGcode();
    const showLine = gcodeView(document.querySelector('[data-gcode]'), code);
    showLine(0);
    const items = [];
    for (const el of document.querySelectorAll('[data-write], [data-ink], [data-plot]')) {
        if (el.matches('[data-write]')) items.push(writeItem(el));
        else if (el.matches('[data-ink]')) items.push(inkItem(el));
        else if (el.dataset.plot === 'gcode') {
            const item = plotItem(el, readGcode(code), [0, -210, 297, 210]);
            const { advance } = item;
            item.advance = (t) => {
                const p = advance(t);
                showLine(t <= 0 ? 0 : t >= 1 ? code.length - 1 : p.line);
                return p;
            };
            items.push(item);
        } else items.push(plotItem(el, await FIGURES[el.dataset.plot]()));
    }
    for (const item of items) item.sheet = item.el.closest('.sheet');
    return items;
}

/** Her öğenin hangi kaydırma aralığında çizileceğini hesaplar. */
function schedule(items) {
    const vh = innerHeight;
    const max = Math.max(1, root.scrollHeight - vh);
    const top = (el) => el.getBoundingClientRect().top + scrollY;
    const weight = (item) => WEIGHT[item.kind] * (item.lines ?? 1);
    let previous = 0;
    for (const sheet of new Set(items.map((i) => i.sheet))) {
        const own = items.filter((i) => i.sheet === sheet);
        const isLast = own.at(-1) === items.at(-1);
        if (isLast || (pinned.matches && sheet.classList.contains('pin'))) {
            const from = Math.max(previous, Math.min(top(sheet) - LEAD * vh, max - 0.3 * vh));
            const to = isLast ? max - 4 : top(sheet) + (sheet.offsetHeight - vh) * 0.85;
            const total = own.reduce((s, i) => s + weight(i), 0);
            let at = from;
            for (const item of own) {
                item.from = at;
                at += ((to - from) * weight(item)) / total;
                item.to = at;
            }
        } else {
            for (const item of own) {
                const y = top(item.el);
                const text = item.kind !== 'plot';
                item.from = Math.max(previous, y - (text ? 0.9 : 0.8) * vh);
                item.to = Math.max(item.from + (text ? 0.05 : 0.3) * vh, text ? 0 : y + item.el.offsetHeight - 0.6 * vh);
                previous = item.to;
            }
        }
        previous = own.at(-1).to;
    }
}

function positionAt(items, value, from, to) {
    let i = 0;
    while (i < items.length && value >= to(items[i])) i++;
    if (i === items.length) return i;
    return i + clamp((value - from(items[i])) / (to(items[i]) - from(items[i]) || 1));
}

function finishAll(items) {
    items.forEach((item) => { item.advance(1); });
    document.querySelector('.gantry').hidden = true;
}

async function start() {
    await document.fonts?.ready;
    const items = await buildItems();
    const layout = () => {
        items.forEach((item) => item.layout?.());
        schedule(items);
    };
    layout();
    items.forEach((item) => item.advance(0));
    root.classList.add('ready');

    if (reduced.matches) {
        finishAll(items);
        addEventListener('resize', layout);
        return;
    }

    const gantry = document.querySelector('.gantry');
    const carriage = gantry.querySelector('.carriage');
    const readout = gantry.querySelector('.readout');
    const hero = items.filter((i) => i.sheet === items[0].sheet);
    const heroWeight = hero.reduce((s, i) => s + WEIGHT[i.kind] ** 0.6, 0);
    let clock = 0;
    for (const item of hero) {
        item.t0 = clock;
        clock += (HERO_MS * WEIGHT[item.kind] ** 0.6) / heroWeight;
        item.t1 = clock;
    }

    let position = 0; // kaçıncı öğenin ne kadarı çizildi; mürekkep silinmediği için yalnızca artar
    let floor = 0;
    let began = null;
    let before = null;
    let index = 0;
    let point = null;
    let still = 0;

    const render = () => {
        const target = Math.min(items.length, position);
        while (index < Math.floor(target)) items[index++].advance(1);
        if (index >= items.length) {
            point = items.at(-1).advance(1);
            return;
        }
        const t = target - index;
        const drawn = clamp((t - APPROACH) / (1 - APPROACH));
        const here = items[index].advance(drawn);
        if (t < APPROACH && index > 0) {
            const last = items[index - 1].advance(1);
            const k = t / APPROACH;
            point = { ...here, x: mix(last.x, here.x, k), y: mix(last.y, here.y, k), down: false };
        } else point = here;
    };

    const frame = (now) => {
        began ??= now;
        const dt = Math.min(250, now - (before ?? now));
        before = now;
        const byScroll = positionAt(items, scrollY, (i) => i.from, (i) => i.to);
        const byTime = positionAt(hero, now - began, (i) => i.t0, (i) => i.t1);
        // Açılış sahnesi süreyle, gerisi kaydırmayla çizilir
        const target = Math.max(byTime, byScroll > hero.length ? byScroll : 0, floor);
        const step = (target - position) * (1 - Math.exp(-dt / 110));
        const moving = step > 1e-5;
        if (moving) position = target - position < 0.0005 ? target : position + step;
        still = moving ? 0 : still + dt;
        render();
        gantry.classList.toggle('idle', still > 700);
        gantry.classList.toggle('down', moving && point.down);
        gantry.style.transform = `translate3d(0, ${point.y}px, 0)`;
        gantry.style.setProperty('--pen', point.color);
        carriage.style.transform = `translate3d(${point.x}px, 0, 0)`;
        const mm = (px) => ((px * 25.4) / 96).toFixed(1);
        readout.textContent = `X${mm(point.x)} Y${mm(point.y + scrollY)}`;
        requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);

    let width = innerWidth;
    let height = innerHeight;
    addEventListener('resize', () => {
        // Mobilde adres çubuğunun açılıp kapanması yeniden düzen gerektirmez
        if (innerWidth === width && Math.abs(innerHeight - height) < 120) return;
        width = innerWidth;
        height = innerHeight;
        layout();
    });
    addEventListener('load', layout);
    // Klavyeyle ulaşılan öğe henüz çizilmemişse hemen tamamlanır
    document.addEventListener('focusin', (e) => {
        const n = items.findIndex((i) => i.el.contains(e.target));
        if (n >= 0) floor = Math.max(floor, n + 1);
    });
    addEventListener('beforeprint', () => { position = items.length; render(); });
}

start().catch((error) => {
    console.error(error);
    root.classList.remove('js'); // çizim kurulamazsa sayfa düz metin olarak görünür
});
