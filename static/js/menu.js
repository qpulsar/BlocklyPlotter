// Dosya ve Düzen menülerinin düzenleyici işlemleri
(function () {
    const onClick = (id, handler) => document.getElementById(id).addEventListener('click', event => {
        event.preventDefault();
        handler();
    });
    const nameInput = document.getElementById('projectName');
    let clipboard = null;
    let selected = null;

    // Menüye tıklamak seçimi kaldırdığı için seçili blok menü açılırken saklanır
    document.getElementById('copy').closest('.dropdown').querySelector('.dropdown-toggle')
        .addEventListener('pointerdown', () => { selected = Blockly.getSelected(); }, true);

    const copySelected = () => {
        const block = selected;
        if (!block || typeof block.toCopyData !== 'function') return null;
        clipboard = block.toCopyData();
        return block;
    };

    onClick('undo', () => workspace.undo(false));
    onClick('redo', () => workspace.undo(true));
    onClick('copy', copySelected);
    onClick('cut', () => {
        const block = copySelected();
        if (block && block.isDeletable()) block.dispose(true);
    });
    onClick('paste', () => {
        if (clipboard) Blockly.clipboard.paste(clipboard, workspace);
    });

    onClick('saveAsCopy', () => {
        const name = prompt('Kopyanın adı:', `${nameInput.value || 'untitled'} kopya`);
        if (!name || !name.trim()) return;
        nameInput.value = name.trim();
        document.getElementById('saveFile').click();
    });

    onClick('downloadFile', () => {
        const xml = Blockly.Xml.domToPrettyText(Blockly.Xml.workspaceToDom(workspace));
        const link = document.createElement('a');
        link.href = URL.createObjectURL(new Blob([xml], {type: 'application/xml'}));
        link.download = `${nameInput.value.trim() || 'untitled'}.xml`;
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    });

    onClick('loadFile', () => {
        const input = document.createElement('input');
        input.type = 'file';
        input.accept = '.xml';
        input.addEventListener('change', async () => {
            const file = input.files[0];
            if (!file) return;
            try {
                const dom = Blockly.utils.xml.textToDom(await file.text());
                // Önce boş bir çalışma alanında dene: bozuk dosya mevcut blokları silmesin
                const trial = new Blockly.Workspace();
                try {
                    Blockly.Xml.domToWorkspace(dom, trial);
                } finally {
                    trial.dispose();
                }
                Blockly.Xml.clearWorkspaceAndLoadFromXml(dom, workspace);
                nameInput.value = file.name.replace(/\.xml$/i, '');
            } catch (error) {
                console.error('Dosya yüklenemedi:', error);
                alert('Bu dosya geçerli bir blok projesi değil.');
            }
        });
        input.click();
    });

    document.getElementById('projectInfoButton').addEventListener('click', () => {
        const count = workspace.getAllBlocks(false).filter(block => !block.isShadow()).length;
        alert(`Proje: ${nameInput.value || 'untitled'}\nBlok sayısı: ${count}`);
    });
})();
