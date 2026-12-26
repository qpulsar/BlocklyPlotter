/** Değişkenlerin canlı değerlerini gösteren panel. Göz düğmesiyle istenmeyenler gizlenebilir. */
import { describe } from '../engine/runtime.js';

const format = (value) => (Array.isArray(value)
    ? `[${value.slice(0, 12).map(format).join(', ')}${value.length > 12 ? `, … ${value.length} öğe` : ''}]`
    : describe(value));

export class VariablePanel {
    constructor(list, getNames) {
        this.list = list;
        this.getNames = getNames;
        this.values = {};
        this.watched = null; // null: hepsi
        this.rows = new Map();
        this.render();
    }

    /** Projeyle kaydedilen seçim; boş liste "hepsi" demektir. */
    get selection() { return this.watched ? [...this.watched] : []; }
    set selection(names) {
        this.watched = names?.length ? new Set(names) : null;
        this.render();
    }

    #toggle(name) {
        const names = this.getNames();
        const next = new Set(this.watched ?? names);
        if (!next.delete(name)) next.add(name);
        this.watched = next.size === 0 || names.every((n) => next.has(n)) ? null : next;
        this.render();
    }

    /** Değişken adları değiştiğinde satırları yeniden kurar. */
    render() {
        this.rows.clear();
        const names = this.getNames();
        if (!names.length) {
            const empty = document.createElement('li');
            empty.className = 'empty';
            empty.textContent = 'Değişken oluşturunca değerleri burada görünür.';
            this.list.replaceChildren(empty);
            return;
        }
        this.list.replaceChildren(...names.map((name) => {
            const visible = !this.watched || this.watched.has(name);
            const row = document.createElement('li');
            row.classList.toggle('muted', !visible);
            const label = document.createElement('span');
            label.textContent = name;
            const value = document.createElement('output');
            const button = document.createElement('button');
            button.type = 'button';
            button.title = visible ? 'Değeri gizle' : 'Değeri göster';
            button.setAttribute('aria-label', `${name}: ${button.title}`);
            button.innerHTML = `<i class="fas ${visible ? 'fa-eye' : 'fa-eye-slash'}"></i>`;
            button.addEventListener('click', () => this.#toggle(name));
            row.append(label, value, button);
            if (visible) this.rows.set(name, value);
            return row;
        }));
        this.update();
    }

    update(values = this.values) {
        this.values = values;
        for (const [name, output] of this.rows) {
            const text = name in values ? format(values[name]) : '–';
            if (output.textContent !== text) output.textContent = text;
        }
    }
}
