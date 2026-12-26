/** Çizimi kâğıda aktarma: yazdırma, SVG/G-code indirme ve plotter'a gönderme. */
import { DEFAULT_MACHINE, toGcode, toMachineProgram, toSvg } from '../engine/export.js';
import { penName } from '../blocks/definitions.js';
import { SerialPlotter, isSerialSupported } from './serial.js';
import { toast } from './dialogs.js';

const STORAGE_KEY = 'blocklyplotter.machine';
const PRESETS = {
    servo: { penUp: 'M3 S0', penDown: 'M3 S90' },
    zaxis: { penUp: 'G0 Z5', penDown: 'G1 Z0 F500' },
};
const NUMERIC = ['penDelay', 'drawFeed', 'travelFeed', 'margin'];

export function download(name, content, type) {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([content], { type }));
    link.download = name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

export function printDrawing(strokes, paper) {
    const frame = document.createElement('iframe');
    frame.className = 'print-frame';
    frame.srcdoc = `<!DOCTYPE html><style>@page{size:${paper.width}mm ${paper.height}mm;margin:0}`
        + `html,body{margin:0}svg{display:block;page-break-after:avoid}</style>${toSvg(strokes, paper)}`;
    frame.addEventListener('load', () => {
        frame.contentWindow.addEventListener('afterprint', () => frame.remove());
        frame.contentWindow.print();
    });
    document.body.append(frame);
}

export function setupMachineDialog({ getDrawing, getFileName }) {
    const element = document.getElementById('machineDialog');
    const $ = (id) => element.querySelector(`#${id}`);
    const fields = Object.keys(DEFAULT_MACHINE).map((key) => element.querySelector(`[name=${key}]`));
    const status = $('machineStatus');
    const progress = $('machineProgress');
    const buttons = { send: $('machineSend'), pause: $('machinePause'), cancel: $('machineCancel'), next: $('machineNext') };
    let device = null;
    let answerPen = null;

    let saved = {};
    try { saved = JSON.parse(localStorage.getItem(STORAGE_KEY)) ?? {}; } catch { /* bozuk ayar yok sayılır */ }
    const fill = (values) => fields.forEach((f) => { if (values[f.name] !== undefined) f.value = values[f.name]; });
    fill({ ...DEFAULT_MACHINE, ...saved });

    const settings = () => {
        const values = {};
        for (const f of fields) values[f.name] = NUMERIC.includes(f.name) ? Math.max(0, Number(f.value) || 0) : f.value.trim();
        for (const key of ['drawFeed', 'travelFeed']) values[key] ||= DEFAULT_MACHINE[key];
        localStorage.setItem(STORAGE_KEY, JSON.stringify(values));
        return values;
    };

    $('machinePreset').addEventListener('change', (e) => {
        if (PRESETS[e.target.value]) fill(PRESETS[e.target.value]);
        describe();
    });

    const say = (text, isError = false) => {
        status.textContent = text;
        status.classList.toggle('text-danger', isError);
    };
    const setBusy = (busy) => {
        buttons.send.hidden = busy;
        buttons.pause.hidden = buttons.cancel.hidden = !busy;
        buttons.next.hidden = true;
        progress.parentElement.hidden = !busy;
        progress.style.width = '0%';
        $('machineFields').disabled = busy;
        $('machineClose').hidden = busy;
    };

    function describe() {
        const { strokes, paper } = getDrawing();
        const machine = settings();
        const program = toMachineProgram(strokes, paper, machine);
        const minutes = program.drawLength / machine.drawFeed;
        const empty = !program.sections.length;
        buttons.send.disabled = empty || !isSerialSupported();
        $('machineGcode').disabled = empty;
        const parts = empty ? ['Önce çizimi ekranda çalıştır.'] : [
            `${paper.width} × ${paper.height} mm`,
            `${(program.drawLength / 1000).toFixed(2)} m çizgi`,
            `en az ${Math.max(1, Math.round(minutes))} dk`,
            `kalemler: ${program.sections.map((s) => penName(s.color)).join(', ')}`,
        ];
        say(`${parts.join(' · ')}${program.clipped ? '. Kenar payına taşan kısımlar çizilmez.' : ''}`);
        $('serialHint').hidden = isSerialSupported();
    }
    fields.forEach((f) => f.addEventListener('change', describe));

    $('machineGcode').addEventListener('click', () => {
        const { strokes, paper } = getDrawing();
        download(`${getFileName()}.gcode`, toGcode(strokes, paper, settings(), penName), 'text/plain');
    });

    const askPen = (color) => {
        say(`“${penName(color)}” kalemi tak, sonra Devam’a bas.`);
        buttons.next.hidden = false;
        buttons.pause.hidden = true;
        return new Promise((resolve) => { answerPen = resolve; }).then((ok) => {
            buttons.next.hidden = true;
            buttons.pause.hidden = false;
            if (ok) say(`Çiziyor: ${penName(color)} kalem`);
            return ok;
        });
    };
    buttons.next.addEventListener('click', () => answerPen?.(true));
    buttons.pause.addEventListener('click', () => {
        device.paused = !device.paused;
        buttons.pause.textContent = device.paused ? 'Sürdür' : 'Duraklat';
    });
    buttons.cancel.addEventListener('click', async () => {
        answerPen?.(false);
        say('Durduruluyor…');
        await device?.cancel().catch((e) => say(e.message, true));
    });

    buttons.send.addEventListener('click', async () => {
        const { strokes, paper } = getDrawing();
        const program = toMachineProgram(strokes, paper, settings());
        let port;
        try {
            port = await navigator.serial.requestPort();
        } catch {
            return; // bağlantı noktası seçilmedi
        }
        device = new SerialPlotter(port);
        setBusy(true);
        buttons.pause.textContent = 'Duraklat';
        try {
            say('Plotter’a bağlanıyor…');
            await device.open();
            const finished = await device.draw(program, {
                onProgress: (p) => { progress.style.width = `${Math.round(p * 100)}%`; },
                onPenChange: askPen,
            });
            say(finished ? 'Çizim plotter’a gönderildi.' : 'Çizim iptal edildi. Yeniden çizmeden önce kalemi sol alt köşeye getir.');
            if (finished) toast('Çizim plotter’a gönderildi.', 'success');
        } catch (e) {
            say(e.message, true);
        } finally {
            await device.close().catch(() => {});
            device = null;
            answerPen = null;
            setBusy(false);
        }
    });

    element.addEventListener('cancel', (e) => { if (device) e.preventDefault(); });
    $('machineClose').addEventListener('click', () => element.close());
    setBusy(false);
    return { open: () => { describe(); element.showModal(); } };
}
