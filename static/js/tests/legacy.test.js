import { createRequire } from 'node:module';
import { readProject } from '../blocks/legacy.js';
import { isKnown, runState } from './helpers.js';

const require = createRequire(import.meta.url);
const { JSDOM } = require('jsdom');
const { DOMParser } = new JSDOM().window;
const n = (NUM) => ({ shadow: { type: 'math_number', fields: { NUM } } });
const legacy = (blocks, variables) => JSON.stringify({ variables, blocks: { languageVersion: 0, blocks } });

test('eski döngü ve kalem blokları aynı şekli çizer', async () => {
    const { state, dropped, upgraded } = readProject(legacy([{
        type: 'when_flag_clicked', x: 1, y: 2,
        next: { block: { type: 'pen_down', next: { block: {
            type: 'repeat_times', inputs: { TIMES: n(4), DO: { block: { type: 'move_steps', inputs: { STEPS: n(100) }, next: { block: { type: 'turn_left', inputs: { ANGLE: n(90) } } } } } },
        } } } },
    }]), isKnown);
    expect(dropped).toEqual([]);
    expect(upgraded).toBe(true);
    const { strokes, status } = await runState(state);
    expect(status).toBe('done');
    expect(strokes[0].points).toHaveLength(5);
    expect(strokes[0].points[2]).toEqual([35, 35]);
});

test('XML proje', async () => {
    const xml = '<xml xmlns="https://developers.google.com/blockly/xml"><variables><variable id="v1">x</variable></variables>'
        + '<block type="when_flag_clicked" x="10" y="20"><next><block type="variables_set"><field name="VAR" id="v1">x</field>'
        + '<value name="VALUE"><block type="math_min"><value name="A"><shadow type="math_number"><field name="NUM">4</field></shadow></value>'
        + '<value name="B"><shadow type="math_number"><field name="NUM">9</field></shadow></value></block></value></block></next></block></xml>';
    const { state } = readProject(xml, isKnown, DOMParser);
    expect((await runState(state)).vars.x).toBe(4);
});

test('karşılığı olmayan blok atlanır, sonrası korunur', async () => {
    const { state, dropped } = readProject(legacy([{
        type: 'when_flag_clicked', next: { block: { type: 'bounce_on_edge', next: { block: { type: 'draw_circle', inputs: { X: n(0), Y: n(0), RADIUS: n(10) } } } } },
    }]), isKnown);
    expect(dropped).toEqual(['bounce_on_edge']);
    expect((await runState(state)).strokes).toHaveLength(1);
});

test('eski koşul ve liste blokları', async () => {
    const L = { LIST: { id: 'l' } };
    const { state } = readProject(legacy([{
        type: 'when_flag_clicked', next: { block: { type: 'lists_create', fields: L, next: { block: {
            type: 'if_else',
            inputs: {
                CONDITION: { block: { type: 'comparison_block', fields: { OPERATOR: 'GT' }, inputs: { A: n(1), B: n(2) } } },
                ELSE: { block: { type: 'lists_add', fields: L, inputs: { ITEM: n(7) } } },
            },
        } } } },
    }], [{ name: 'liste', id: 'l' }]), isKnown);
    expect((await runState(state)).vars.liste).toEqual([7]);
});

test('yeni sürüm projeye dokunulmaz', () => {
    const text = JSON.stringify({ blocks: { blocks: [{ type: 'pen' }] }, plotter: { version: 2 } });
    expect(readProject(text, isKnown)).toEqual({ state: JSON.parse(text), dropped: [], upgraded: false });
});
