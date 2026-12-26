import { createRequire } from 'node:module';
import { defineBlocks } from '../blocks/definitions.js';
import { defineGenerators } from '../blocks/generators.js';
import { Runner } from '../runner.js';

const require = createRequire(import.meta.url);
export const Blockly = require('blockly');
Blockly.setLocale(require('blockly/msg/tr'));
const { javascriptGenerator, Order } = require('blockly/javascript');

defineBlocks(Blockly);
export const generators = defineGenerators(Blockly, javascriptGenerator, Order);
export const isKnown = (type) => type in Blockly.Blocks;

export function load(state) {
    const workspace = new Blockly.Workspace();
    Blockly.serialization.workspaces.load(structuredClone(state), workspace);
    return workspace;
}

/** Projeyi gerçekten Blockly'ye yükler, kod üretir ve çalıştırır. */
export async function runState(state, { stopAfter } = {}) {
    const workspace = load(state);
    const printed = [];
    const runner = new Runner({ nextFrame: () => new Promise((r) => setTimeout(r)), onPrint: (v) => printed.push(v) });
    if (stopAfter) setTimeout(() => runner.stop(), stopAfter);
    const result = await runner.run(generators.program(workspace), { width: 297, height: 210 });
    return { ...result, vars: runner.readVariables(), printed, strokes: result.plotter.strokes };
}

// --- kısa blok yazımı ---
export const num = (NUM) => ({ type: 'math_number', fields: { NUM } });
export const get = (id) => ({ type: 'variables_get', fields: { VAR: { id } } });
export const formula = (TEXT) => ({ type: 'formula', fields: { TEXT } });
export const bool = (v) => ({ type: 'logic_boolean', fields: { BOOL: v ? 'TRUE' : 'FALSE' } });
export const b = (type, inputs = {}, fields = {}, extraState) => ({
    type, fields, ...(extraState && { extraState }),
    inputs: Object.fromEntries(Object.entries(inputs).map(([k, v]) => [k, { block: Array.isArray(v) ? chain(v) : typeof v === 'number' ? num(v) : v }])),
});
export const chain = (blocks) => blocks.reduceRight((next, item) => (next ? { ...item, next: { block: next } } : item), null);
export const set = (id, v) => b('variables_set', { VALUE: v }, { VAR: { id } });
export const change = (id, v) => b('math_change', { DELTA: v }, { VAR: { id } });
export const compare = (A, OP, B) => b('logic_compare', { A, B }, { OP });
export const list = (...items) => b('lists_create_with', Object.fromEntries(items.map((v, i) => [`ADD${i}`, v])), {}, { itemCount: items.length });

export function program(variables, blocks, ...others) {
    return {
        variables: variables.map((name) => ({ name, id: name })),
        blocks: { languageVersion: 0, blocks: [chain([{ type: 'when_flag_clicked' }, ...blocks]), ...others] },
    };
}
export const run = (variables, blocks, ...others) => runState(program(variables, blocks, ...others));
