/** Bildirim, onay ve metin sorma pencereleri. Metinler her zaman textContent ile yazılır. */

export function toast(message, type = 'info') {
    let host = document.getElementById('toasts');
    if (!host) {
        host = document.createElement('div');
        host.id = 'toasts';
        host.setAttribute('role', 'status');
        document.body.append(host);
    }
    const item = document.createElement('div');
    item.className = `app-toast ${type}`;
    item.textContent = message;
    host.append(item);
    setTimeout(() => item.remove(), type === 'error' ? 7000 : 3500);
}

function openDialog(message, { input = null, confirmText = 'Tamam' } = {}) {
    return new Promise((resolve) => {
        const dialog = document.createElement('dialog');
        dialog.className = 'app-dialog';
        const form = document.createElement('form');
        form.method = 'dialog';
        const text = document.createElement('p');
        text.textContent = message;
        form.append(text);
        const field = document.createElement('input');
        if (input !== null) {
            field.className = 'form-control';
            field.value = input;
            field.setAttribute('aria-label', message);
            form.append(field);
        }
        const actions = document.createElement('div');
        actions.className = 'actions';
        const cancel = Object.assign(document.createElement('button'), { type: 'button', className: 'btn btn-light', textContent: 'Vazgeç' });
        const ok = Object.assign(document.createElement('button'), { className: 'btn btn-primary', textContent: confirmText, value: 'ok' });
        cancel.addEventListener('click', () => dialog.close(''));
        actions.append(cancel, ok);
        form.append(actions);
        dialog.append(form);
        dialog.addEventListener('close', () => {
            dialog.remove();
            const accepted = dialog.returnValue === 'ok';
            resolve(input === null ? accepted : accepted ? field.value : null);
        });
        document.body.append(dialog);
        dialog.showModal();
        if (input !== null) field.select();
    });
}

export const confirmDialog = (message, confirmText) => openDialog(message, { confirmText });
export const promptDialog = (message, value = '') => openDialog(message, { input: value });
