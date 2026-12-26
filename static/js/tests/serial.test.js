import { SerialPlotter } from '../ui/serial.js';
import { DEFAULT_MACHINE, toMachineProgram } from '../engine/export.js';

/** Her satıra "ok" yanıtı veren sahte GRBL. */
function fakePort({ reply = () => 'ok' } = {}) {
    const received = [];
    let out;
    return {
        received,
        open: async () => {},
        close: async () => {},
        readable: new ReadableStream({ start(c) { out = c; } }),
        writable: new WritableStream({
            write(chunk) {
                for (const line of new TextDecoder().decode(chunk).split('\n').filter(Boolean)) {
                    received.push(line);
                    const r = reply(line);
                    // Yanıt iki parçaya bölünerek gelir
                    if (r) { out.enqueue(new TextEncoder().encode(r.slice(0, 1))); out.enqueue(new TextEncoder().encode(`${r.slice(1)}\r\n`)); }
                }
            },
        }),
    };
}
const stroke = (color, ...points) => ({ color, width: 0.5, points });
const drawing = toMachineProgram([stroke('red', [0, 0], [10, 0]), stroke('blue', [0, 5], [10, 5])], { width: 100, height: 100 }, DEFAULT_MACHINE);
const connect = async (port) => {
    const device = new SerialPlotter(port, { bootMs: 0 });
    await device.open();
    return device;
};

test('bütün satırları sırayla gönderir, her renkte kalem sorar', async () => {
    const port = fakePort();
    const device = await connect(port);
    const pens = [];
    let last = 0;
    const done = await device.draw(drawing, { onPenChange: async (c) => pens.push(c), onProgress: (p) => { last = p; } });
    await device.close();
    expect(done).toBe(true);
    expect(pens).toEqual(['red', 'blue']);
    expect(last).toBe(1);
    expect(port.received.filter((l) => l !== 'G4 P0.01')).toEqual([...drawing.header, ...drawing.sections.flatMap((s) => s.lines), ...drawing.footer]);
});

test('makine hatasında durur', async () => {
    const port = fakePort({ reply: (l) => (l.startsWith('G1') ? 'error:9' : 'ok') });
    const device = await connect(port);
    await expect(device.draw(drawing, { onPenChange: async () => true })).rejects.toThrow('error:9');
    expect(port.received.at(-1)).toMatch(/^G1/);
    await device.close();
});

test('yanıt beklerken iptal kalemi kaldırır', async () => {
    const port = fakePort({ reply: (l) => (l.startsWith('G1') ? null : 'ok') });
    const device = await connect(port);
    const result = device.draw(drawing, { onPenChange: async () => true });
    await new Promise((r) => setTimeout(r, 50));
    device.cancel();
    expect(await result).toBe(false);
    await device.close(); // arayüz de iptali beklemeden kapatır
    expect(port.received.slice(-2)).toContain(DEFAULT_MACHINE.penUp);
});
