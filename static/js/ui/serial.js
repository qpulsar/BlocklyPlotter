/** USB üzerinden (Web Serial) GRBL uyumlu plotter'a satır satır gönderim. */

const delay = (ms) => new Promise((r) => setTimeout(r, ms));

export const isSerialSupported = () => 'serial' in navigator;

export class MachineError extends Error {}

export class SerialPlotter {
    /** @param {SerialPort} port kullanıcının seçtiği bağlantı noktası */
    constructor(port, { baudRate = 115200, bootMs = 2000 } = {}) {
        this.port = port;
        this.baudRate = baudRate;
        this.bootMs = bootMs;
        this.waiter = null;
        this.paused = false;
        this.cancelled = false;
    }

    async open() {
        await this.port.open({ baudRate: this.baudRate });
        this.writer = this.port.writable.getWriter();
        this.reader = this.port.readable.getReader();
        this.reading = this.#read();
        await delay(this.bootMs); // Arduino bağlanınca yeniden başlar
    }

    async #read() {
        const decoder = new TextDecoder();
        let buffer = '';
        let reason = 'Plotter bağlantısı kesildi.';
        try {
            for (;;) {
                const { value, done } = await this.reader.read();
                if (done) break;
                buffer += decoder.decode(value, { stream: true });
                const lines = buffer.split(/\r?\n/);
                buffer = lines.pop();
                for (const line of lines) this.#receive(line.trim());
            }
        } catch (e) {
            reason = `Plotter bağlantısı kesildi: ${e.message}`;
        }
        this.closed = true;
        this.#settle(new MachineError(reason));
    }

    #receive(line) {
        if (line === 'ok') this.#settle();
        else if (/^(error|alarm)/i.test(line)) this.#settle(new MachineError(`Plotter hata bildirdi: ${line}`));
    }

    #settle(error) {
        const waiter = this.waiter;
        this.waiter = null;
        if (error) waiter?.reject(error);
        else waiter?.resolve();
    }

    async #write(text) { await this.writer.write(new TextEncoder().encode(text)); }

    /** Bir satır gönderir ve makinenin "ok" yanıtını bekler. */
    async send(line) {
        if (this.closed) throw new MachineError('Plotter bağlantısı kapalı.');
        const reply = new Promise((resolve, reject) => { this.waiter = { resolve, reject }; });
        reply.catch(() => {}); // yazma hatası önce gelirse yakalanmamış ret oluşmasın
        await this.#write(`${line}\n`);
        await reply;
    }

    /**
     * @param {ReturnType<import('../engine/export.js').toMachineProgram>} program
     * @returns {Promise<boolean>} iptal edildiyse false
     */
    async draw(program, { onProgress, onPenChange }) {
        this.program = program;
        this.cancelled = false;
        this.paused = false;
        const total = program.sections.reduce((s, x) => s + x.lines.length, 0) || 1;
        let sent = 0;
        const sendAll = async (lines, count) => {
            for (const line of lines) {
                while (this.paused && !this.cancelled) await delay(100);
                if (this.cancelled) return;
                await this.send(line);
                if (count) onProgress?.(++sent / total);
            }
        };
        try {
            await sendAll(program.header);
            for (const { color, lines } of program.sections) {
                if (this.cancelled) break;
                // G4: önceki hareketler bitmeden kalem değiştirme sorulmaz
                await this.send('G4 P0.01');
                if (!(await onPenChange(color))) this.cancelled = true;
                await sendAll(lines, true);
            }
            await sendAll(program.footer);
        } catch (e) {
            if (!this.cancelled) throw e;
        }
        return !this.cancelled;
    }

    /** Hareketi hemen durdurur, kuyruğu boşaltır ve kalemi kaldırır. */
    cancel() {
        this.cancelled = true;
        this.cancelling ??= this.#halt();
        return this.cancelling;
    }

    async #halt() {
        await this.#write('!');
        await delay(500);
        await this.#write('\x18');
        this.#settle(new MachineError('İptal edildi.'));
        await delay(1000);
        const recover = (this.program?.header ?? []).filter((l) => !l.startsWith('G92')); // konum sıfırlanmasın
        for (const line of ['$X', ...recover]) await this.#write(`${line}\n`);
    }

    async close() {
        await this.cancelling?.catch(() => {}); // kalem kalkmadan bağlantıyı kapatma
        await this.reader?.cancel().catch(() => {});
        await this.reading;
        this.reader?.releaseLock();
        this.writer?.releaseLock();
        await this.port.close().catch(() => {});
    }
}
