/** Uygulamanın giriş noktası: düzenleyici, çalıştırma, kaydetme ve dışa aktarmayı birbirine bağlar. */
import { START_BLOCK, defineBlocks, findEmptyInput } from './blocks/definitions.js';
import { defineGenerators, formulaCode } from './blocks/generators.js';
import { STATE_VERSION, readProject } from './blocks/legacy.js';
import { toolbox } from './blocks/toolbox.js';
import { toSvg } from './engine/export.js';
import { clipStrokes, paperSize } from './engine/geometry.js';
import { EXAMPLES, STARTER } from './examples.js';
import { Runner } from './runner.js';
import { Animator, SPEEDS, nextFrame } from './ui/animator.js';
import { confirmDialog, promptDialog, toast } from './ui/dialogs.js';
import { download, printDrawing, setupMachineDialog } from './ui/output.js';
import { Renderer } from './ui/renderer.js';
import { VariablePanel } from './ui/variables.js';

const { Blockly, javascript } = window;
const $ = (id) => document.getElementById(id);
const DRAFT_KEY = 'blocklyplotter.draft';

// --- düzenleyici ---

const theme = defineBlocks(Blockly);
const generators = defineGenerators(Blockly, javascript.javascriptGenerator, javascript.Order);

Blockly.dialog.setPrompt((message, value, done) => { promptDialog(message, value).then(done); });
Blockly.dialog.setConfirm((message, done) => { confirmDialog(message).then(done); });
Blockly.dialog.setAlert((message, done) => { toast(message); done?.(); });

const workspace = Blockly.inject('blocklyDiv', {
    toolbox,
    theme,
    renderer: 'zelos',
    media: 'https://cdn.jsdelivr.net/npm/blockly@12.5.1/media/',
    maxInstances: { [START_BLOCK]: 1 },
    zoom: { controls: true, wheel: true, pinch: true, startScale: 0.75, maxScale: 2, minScale: 0.3 },
    move: { scrollbars: true, drag: true, wheel: false },
    trashcan: true,
});
new ResizeObserver(() => Blockly.svgResize(workspace)).observe($('blocklyArea'));
// "başlayınca" bloğuna bağlı olmayanlar soluk görünür ve çalışmaz.
workspace.addChangeListener(Blockly.Events.disableOrphans);

// --- kâğıt ---

const renderer = new Renderer($('stage'));
const animator = new Animator(renderer, {
    onFrame: () => {
        if (animator.speed <= SPEEDS.normal && runner.blockId) workspace.highlightBlock(runner.blockId);
    },
});
const runner = new Runner({
    nextFrame: async () => {
        renderer.drawCursor();
        variables.update(runner.readVariables());
        await nextFrame();
    },
    onMove: (from, to, pen, frame) => animator.move(from, to, pen, frame),
    onPrint: (text) => toast(text),
});
const variables = new VariablePanel($('variableList'), () => workspace.getVariableMap().getAllVariables().map((v) => v.getName()));
let strokes = [];

const currentPaper = () => paperSize($('paperSize').value, $('paperOrientation').value === 'landscape');

function setStatus(text, type = '', blockId = null) {
    const status = $('status');
    status.textContent = text;
    status.className = `status ${type}`;
    if (blockId) status.dataset.block = blockId;
    else delete status.dataset.block;
}

function showBlock(id) {
    const block = workspace.getBlockById(id);
    if (!block) return;
    workspace.centerOnBlock(id);
    Blockly.common.setSelected(block);
}
$('status').addEventListener('click', () => { if ($('status').dataset.block) showBlock($('status').dataset.block); });

function clearPaper() {
    strokes = [];
    renderer.reset();
    setStatus('Hazır');
}

// --- çalıştırma ---

function fail(message, blockId) {
    setStatus(message, 'error', blockId);
    const block = blockId && workspace.getBlockById(blockId);
    if (block) {
        block.setWarningText(message, 'run');
        showBlock(blockId);
    }
}

function compile() {
    workspace.getAllBlocks(false).forEach((b) => b.setWarningText(null, 'run'));
    if (!workspace.getBlocksByType(START_BLOCK).length) {
        fail('Program için Kontrol bölümünden “başlayınca” bloğunu ekle ve bloklarını altına bağla.');
        return null;
    }
    const empty = findEmptyInput(workspace, Blockly);
    if (empty) {
        fail('Bu blokta boş bırakılmış bir yer var.', empty.id);
        return null;
    }
    try {
        return generators.program(workspace);
    } catch (e) {
        fail(e.message, e.blockId);
        return null;
    }
}

async function run() {
    const code = compile();
    if (code === null) return;
    const button = $('runButton');
    const setButton = (running) => {
        button.classList.toggle('btn-success', !running);
        button.classList.toggle('btn-danger', running);
        button.querySelector('i').className = `fas ${running ? 'fa-stop' : 'fa-play'}`;
        button.querySelector('span').textContent = running ? 'Durdur' : 'Çalıştır';
        for (const id of ['paperSize', 'paperOrientation', 'clearButton', 'exportButton', 'saveFile']) $(id).disabled = running;
    };
    clearPaper();
    setButton(true);
    setStatus('Çiziyor…');
    animator.start(() => runner.plotter);
    const paper = currentPaper();
    const result = await runner.run(code, paper);
    ({ strokes } = result.plotter);
    renderer.strokes = strokes;
    const { plotter } = result;
    renderer.cursor = { pos: plotter.pos, heading: plotter.heading, down: plotter.isDown };
    renderer.redraw();
    renderer.drawCursor();
    variables.update(runner.readVariables());
    workspace.highlightBlock(null);
    setButton(false);

    if (result.status === 'error') fail(result.message, result.blockId);
    else if (result.status === 'stopped') setStatus('Durduruldu');
    else if (!strokes.length) {
        setStatus(plotter.moved ? 'Kalem hareket etti ama çizmedi. Önce “kalemi indir” bloğunu kullan.' : 'Program bitti; çizilecek bir şey yoktu.', 'warning');
    } else if (clipStrokes(strokes, paper).clipped) {
        setStatus('Bitti. Çizimin bir kısmı kâğıdın dışında kaldı; ölçüleri veya ölçeği küçült.', 'warning');
    } else {
        const mm = strokes.reduce((sum, { points }) => sum + points.slice(1).reduce((s, p, i) => s + Math.hypot(p[0] - points[i][0], p[1] - points[i][1]), 0), 0);
        setStatus(`Bitti · ${mm >= 1000 ? `${(mm / 1000).toFixed(2)} m` : `${Math.round(mm)} mm`} çizgi`);
    }
}

$('runButton').addEventListener('click', () => (runner.running ? runner.stop() : run()));
$('clearButton').addEventListener('click', clearPaper);
$('speed').addEventListener('change', (e) => { animator.speed = SPEEDS[e.target.value]; });
$('showGrid').addEventListener('change', (e) => {
    renderer.showGrid = e.target.checked;
    renderer.redraw();
    if (runner.running) renderer.strokes = runner.plotter.strokes;
});
function paperChanged() {
    renderer.setPaper(currentPaper());
    saveDraft();
}
$('paperSize').addEventListener('change', paperChanged);
$('paperOrientation').addEventListener('change', paperChanged);

// --- kod önizleme, taslak ve değişken listesi ---

function updatePreview() {
    const pre = $('generatedCode');
    if (pre.hidden) return;
    try {
        pre.textContent = generators.preview(workspace) || '// Blokları “başlayınca” bloğunun altına ekle.';
    } catch (e) {
        pre.textContent = `// ${e.message}`;
    }
}
$('togglePreview').addEventListener('click', () => {
    const hidden = !$('generatedCode').toggleAttribute('hidden');
    $('togglePreview').setAttribute('aria-pressed', String(hidden));
    updatePreview();
});

function checkFormulas() {
    for (const block of workspace.getBlocksByType('formula')) {
        let message = null;
        if (!block.isInFlyout) {
            try { formulaCode(block); } catch (e) { message = e.message; }
        }
        block.setWarningText(message, 'formula');
    }
}

let currentProjectId = null;

const serialize = () => ({
    ...Blockly.serialization.workspaces.save(workspace),
    plotter: { version: STATE_VERSION, paper: $('paperSize').value, orientation: $('paperOrientation').value },
});

function saveDraft() {
    if (currentProjectId) return;
    try {
        localStorage.setItem(DRAFT_KEY, JSON.stringify({ name: $('projectName').value, state: serialize() }));
    } catch { /* depolama kapalı ya da dolu; taslak isteğe bağlıdır */ }
}

let pending = null;
workspace.addChangeListener((event) => {
    if (event.isUiEvent) return;
    clearTimeout(pending);
    pending = setTimeout(() => {
        checkFormulas();
        updatePreview();
        variables.render();
        saveDraft();
    }, 250);
});

// --- proje açma ve kaydetme ---

function openState(state) {
    runner.stop();
    if (state.plotter?.paper) $('paperSize').value = state.plotter.paper;
    if (state.plotter?.orientation) $('paperOrientation').value = state.plotter.orientation;
    Blockly.serialization.workspaces.load(state, workspace);
    renderer.setPaper(currentPaper());
    clearPaper();
    workspace.scrollCenter();
    const start = workspace.getBlocksByType(START_BLOCK)[0];
    if (start) {
        // Program sol üstten görünsün
        const { x, y } = start.getRelativeToSurfaceXY();
        const scale = workspace.getScale();
        workspace.scroll(30 - x * scale, 30 - y * scale);
    }
    variables.selection = [];
}

function setProject(id, name) {
    currentProjectId = id;
    $('projectName').value = name;
    const url = new URL(window.location);
    url.search = '';
    if (id) url.searchParams.set('project_id', id);
    window.history.replaceState({}, '', url);
}

const confirmReplace = async (question) => workspace.getAllBlocks(false).length <= 1
    || confirmDialog(`${question} Kaydetmediğin değişiklikler kaybolur.`, 'Devam et');

$('newFile').addEventListener('click', async () => {
    if (!(await confirmReplace('Yeni projeye başlansın mı?'))) return;
    setProject(null, 'isimsiz');
    openState({ blocks: { languageVersion: 0, blocks: [{ type: START_BLOCK, x: 30, y: 30 }] } });
});

$('exampleMenu').append(...EXAMPLES.map(({ name, topic, state }) => {
    const button = document.createElement('button');
    button.className = 'dropdown-item';
    button.textContent = name;
    const small = document.createElement('small');
    small.className = 'text-muted ms-2';
    small.textContent = topic;
    button.append(small);
    button.addEventListener('click', async () => {
        if (!(await confirmReplace(`“${name}” örneği açılsın mı?`))) return;
        setProject(null, name);
        openState(state);
        run();
    });
    const item = document.createElement('li');
    item.append(button);
    return item;
}));

async function blockThumbnail() {
    const box = workspace.getBlocksBoundingBox();
    const pad = 16;
    const width = box.right - box.left + 2 * pad;
    const height = box.bottom - box.top + 2 * pad;
    const k = Math.min(1, 1000 / Math.max(width, height));
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('width', width * k);
    svg.setAttribute('height', height * k);
    svg.setAttribute('viewBox', `${box.left - pad} ${box.top - pad} ${width} ${height}`);
    svg.setAttribute('class', `blocklySvg ${workspace.getInjectionDiv().className}`);
    const style = document.createElement('style');
    style.textContent = [...document.styleSheets].flatMap((sheet) => {
        try { return [...sheet.cssRules].map((r) => r.cssText).filter((t) => t.includes('blockly') || t.includes('-renderer')); } catch { return []; }
    }).join('\n');
    const blocks = workspace.getCanvas().cloneNode(true);
    blocks.removeAttribute('transform');
    svg.append(style, blocks);
    const image = new Image();
    image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(svg))}`;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil(width * k);
    canvas.height = Math.ceil(height * k);
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(image, 0, 0);
    return canvas.toDataURL('image/png');
}

async function save() {
    const button = $('saveFile');
    if (button.disabled) return;
    button.disabled = true;
    try {
        const response = await fetch('/blockly/save/', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'X-CSRFToken': document.querySelector('[name=csrfmiddlewaretoken]').value },
            body: JSON.stringify({
                name: $('projectName').value.trim() || 'isimsiz',
                blocks: JSON.stringify(serialize()),
                project_id: currentProjectId,
                canvas_thumbnail: renderer.thumbnail(),
                block_thumbnail: await blockThumbnail().catch(() => ''),
                watched_variables: variables.selection,
            }),
        });
        const data = await response.json().catch(() => ({ error: `Sunucu yanıtı: ${response.status}` }));
        if (!data.success) throw new Error(data.error);
        setProject(data.project_id, $('projectName').value);
        toast('Proje kaydedildi.', 'success');
    } catch (e) {
        toast(`Kaydedilemedi: ${e.message}`, 'error');
    } finally {
        button.disabled = false;
    }
}
$('saveFile').addEventListener('click', save);
document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        save();
    }
});

async function openProject(id) {
    const response = await fetch(`/blockly/get_project_info/${encodeURIComponent(id)}/`);
    const data = await response.json().catch(() => ({ error: 'Proje bulunamadı.' }));
    if (!data.success) throw new Error(data.error);
    const { state, dropped, upgraded } = readProject(data.xml_data, (type) => type in Blockly.Blocks);
    currentProjectId = data.is_owner ? data.project_id : null;
    $('projectName').value = data.project_name;
    openState(state);
    variables.selection = data.watched_variables;
    if (dropped.length) toast(`Artık desteklenmeyen bloklar çıkarıldı: ${dropped.join(', ')}`, 'error');
    else if (upgraded) toast('Proje yeni blok setine çevrildi. Kaydedince kalıcı olur.');
    else if (!data.is_owner) toast('Paylaşılan proje. Kaydedersen kendi kopyan oluşur.');
}

async function start() {
    const projectId = new URLSearchParams(window.location.search).get('project_id');
    if (projectId) {
        try {
            await openProject(projectId);
        } catch (e) {
            toast(`Proje açılamadı: ${e.message}`, 'error');
            openState(STARTER);
        }
        return;
    }
    try {
        const draft = JSON.parse(localStorage.getItem(DRAFT_KEY));
        if (draft?.state?.blocks?.blocks?.length) {
            openState(draft.state);
            $('projectName').value = draft.name;
            return;
        }
    } catch { /* bozuk taslak yok sayılır */ }
    openState(STARTER);
}

// --- kâğıda aktarma ---

const fileName = () => $('projectName').value.trim().replace(/[\\/:*?"<>|]+/g, '-') || 'cizim';
const machine = setupMachineDialog({ getDrawing: () => ({ strokes, paper: currentPaper() }), getFileName: fileName });
const needsDrawing = (action) => () => {
    if (strokes.length) action();
    else toast('Önce Çalıştır’a basıp çizimi oluştur.');
};
$('openMachine').addEventListener('click', needsDrawing(() => machine.open()));
$('printButton').addEventListener('click', needsDrawing(() => printDrawing(strokes, currentPaper())));
$('svgButton').addEventListener('click', needsDrawing(() => download(`${fileName()}.svg`, toSvg(strokes, currentPaper()), 'image/svg+xml')));

renderer.setPaper(currentPaper());
start();
