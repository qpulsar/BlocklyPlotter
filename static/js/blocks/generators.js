/**
 * Blokları JavaScript'e çevirir. Ekrandaki kod önizlemesi ile çalışan program aynı üreticiden çıkar;
 * çalışan sürüme yalnızca await ve adım takibi eklenir.
 */
import * as runtime from '../engine/runtime.js';
import { compileFormula } from '../engine/formula.js';

const HELPERS = Object.keys(runtime).filter((k) => typeof runtime[k] === 'function' && !['ProgramError', 'describe', 'toNumber'].includes(k));
/** Üretilen programa verilen adlar. */
export const PROGRAM_SCOPE = ['plotter', 'step', 'watch', 'enter', 'leave', 'print', 'stop', ...HELPERS];
export const programHelpers = Object.fromEntries(HELPERS.map((k) => [k, runtime[k]]));

const PLOT_PARAMS = {
    plot_function: { EXPR: 'x' },
    plot_parametric: { X: 't', Y: 't' },
};
const PARAM_CODE = { x: 'x_', t: 't_' };

/** Blok bir grafik formülünün içindeyse formülün serbest değişkenini ("x" ya da "t") döndürür. */
function plotParam(block) {
    for (let b = block; b.outputConnection && b.getParent(); b = b.getParent()) {
        const parent = b.getParent();
        const param = PLOT_PARAMS[parent.type]?.[parent.getInputWithBlock(b)?.name];
        if (param) return param;
    }
    return null;
}

/** Öğrencinin hatasını ilgili bloğa bağlar. */
class BlockError extends runtime.ProgramError {
    constructor(message, blockId) {
        super(message);
        this.blockId = blockId;
    }
}

export function formulaCode(block, generator) {
    const param = plotParam(block);
    const variables = block.workspace.getVariableMap().getAllVariables();
    const resolve = (name) => {
        if (name === param) return PARAM_CODE[name];
        const model = variables.find((v) => v.getName() === name);
        return model ? (generator ? generator.getVariableName(model.getId()) : name) : null;
    };
    try {
        return compileFormula(block.getFieldValue('TEXT'), resolve);
    } catch (e) {
        if (!(e instanceof runtime.ProgramError)) throw e;
        const hint = !param && /“[xt]” tanınmıyor/.test(e.message) ? ' (x ve t kendiliğinden yalnızca grafik bloklarının içinde tanımlıdır.)' : '';
        throw new BlockError(e.message + hint, block.id);
    }
}

export function defineGenerators(Blockly, generator, Order) {
    const g = generator.forBlock;
    let running = false;
    const aw = () => (running ? 'await ' : '');
    const val = (block, name, fallback = '0') => generator.valueToCode(block, name, Order.COMMA) || fallback;
    const args = (block, ...names) => names.map((n) => val(block, n)).join(', ');
    const flag = (block, name) => (block.getFieldValue(name) === 'TRUE' ? ', true' : '');
    const call = (method, ...names) => (block) => `${aw()}plotter.${method}(${args(block, ...names)});\n`;

    generator.addReservedWords([...PROGRAM_SCOPE, ...Object.values(PARAM_CODE)].join(','));
    // Kimlikler paylaşılan projelerden gelebilir; tırnak kaçışı kod enjeksiyonunu önler.
    generator.injectId = (msg, block) => msg.replace(/%1/g, () => JSON.stringify(block.id));

    // Türkçe değişken adları kodda da okunur kalsın (varsayılan: "öğe" → "_C3_B6_C4_9Fe")
    const names = new Blockly.Names(generator.RESERVED_WORDS_);
    names.safeName = (name) => {
        const safe = name.trim().replace(/[^\p{L}\p{N}_]+/gu, '_') || 'ad';
        return /^\p{N}/u.test(safe) ? `_${safe}` : safe;
    };
    generator.nameDB_ = names;

    const init = generator.init.bind(generator);
    let shownVariables = [];
    generator.init = (workspace) => {
        init(workspace);
        shownVariables = [];
        const declared = generator.definitions_.variables;
        if (declared) {
            const list = declared.replace(/^var |;$/g, '').split(', ');
            generator.definitions_.variables = `var ${list.map((n) => `${n} = 0`).join(', ')};`;
            for (const model of workspace.getVariableMap().getAllVariables()) {
                const code = names.getName(model.getId(), 'VARIABLE');
                if (list.includes(code)) shownVariables.push(`${JSON.stringify(model.getName())}: ${code}`);
            }
        }
    };

    g.when_flag_clicked = () => '';
    g.stop = () => 'stop();\n';
    g.text_print = (b) => `print(${val(b, 'TEXT', "''")});\n`;

    // Kalem ve hareket
    g.pen = (b) => `plotter.${b.getFieldValue('STATE') === 'UP' ? 'up' : 'down'}();\n`;
    g.set_pen_color = (b) => `plotter.setColor(${JSON.stringify(b.getFieldValue('COLOR'))});\n`;
    g.set_pen_size = (b) => `plotter.setWidth(${val(b, 'SIZE')});\n`;
    g.move_steps = call('forward', 'STEPS');
    g.turn = (b) => `plotter.${b.getFieldValue('DIR') === 'LEFT' ? 'left' : 'right'}(${val(b, 'ANGLE')});\n`;
    g.set_direction = (b) => `plotter.setHeading(${val(b, 'ANGLE')});\n`;
    g.goto_xy = call('goTo', 'X', 'Y');
    g.change_xy = call('moveBy', 'DX', 'DY');
    g.pen_state = (b) => [`plotter.${{ X: 'x', Y: 'y', HEADING: 'heading' }[b.getFieldValue('WHAT')]}`, Order.MEMBER];

    // Şekiller
    g.draw_line = call('line', 'X1', 'Y1', 'X2', 'Y2');
    g.draw_arc = call('arc', 'X', 'Y', 'RADIUS', 'START_ANGLE', 'END_ANGLE');
    g.draw_circle = (b) => `${aw()}plotter.circle(${args(b, 'X', 'Y', 'RADIUS')}${flag(b, 'FILL')});\n`;
    g.draw_rectangle = (b) => `${aw()}plotter.rectangle(${args(b, 'X', 'Y', 'WIDTH', 'HEIGHT')}${flag(b, 'FILL')});\n`;
    g.draw_polygon = (b) => `${aw()}plotter.polygon(${args(b, 'SIDES', 'X', 'Y', 'RADIUS')}${flag(b, 'FILL')});\n`;
    g.draw_text = call('text', 'TEXT', 'X', 'Y', 'SIZE');

    // Grafik
    const lambda = (block, name, param) => `${running ? 'async ' : ''}(${param}) => ${generator.valueToCode(block, name, Order.ASSIGNMENT) || '0'}`;
    g.set_coords = call('setCoordinates', 'X', 'Y', 'SCALE');
    g.draw_axes = call('axes', 'X_MIN', 'X_MAX', 'Y_MIN', 'Y_MAX', 'STEP');
    g.plot_function = (b) => `${aw()}plotter.plot(${lambda(b, 'EXPR', 'x_')}, ${args(b, 'FROM', 'TO')});\n`;
    g.plot_parametric = (b) => `${aw()}plotter.parametric(${lambda(b, 'X', 't_')}, ${lambda(b, 'Y', 't_')}, ${args(b, 'FROM', 'TO')});\n`;
    g.formula = (b) => {
        const code = formulaCode(b, generator);
        return [code, /^[\p{L}\p{N}_.]+$/u.test(code) ? Order.ATOMIC : Order.CONDITIONAL];
    };
    const variablesGet = g.variables_get;
    g.variables_get = (b, gen) => {
        const param = plotParam(b);
        return param && b.getField('VAR').getText() === param ? [PARAM_CODE[param], Order.ATOMIC] : variablesGet(b, gen);
    };

    // Fizik ve kimya
    g.draw_vector = (b) => `${aw()}plotter.vector(${args(b, 'X', 'Y', 'LENGTH', 'ANGLE')}, ${generator.quote_(b.getFieldValue('LABEL'))});\n`;
    g.draw_atom = call('atom', 'Z', 'X', 'Y', 'RADIUS');
    g.draw_bond = (b) => `${aw()}plotter.bond(${Number(b.getFieldValue('KIND'))}, ${args(b, 'X1', 'Y1', 'X2', 'Y2')}`
        + `${b.getFieldValue('GAP') === 'TRUE' ? '' : ', false'});\n`;

    // Döngüler
    const loop = (head, block) => `${head} {\n${generator.addLoopTrap(generator.statementToCode(block, 'DO'), block)}}\n`;
    g.controls_repeat_ext = (b) => {
        const i = generator.nameDB_.getDistinctName('i', 'VARIABLE');
        const n = generator.nameDB_.getDistinctName('n', 'VARIABLE');
        return loop(`for (let ${i} = 0, ${n} = repeatCount(${val(b, 'TIMES')}); ${i} < ${n}; ${i}++)`, b);
    };
    const variable = (b) => generator.getVariableName(b.getFieldValue('VAR'));
    g.controls_for = (b) => loop(`for (${variable(b)} of range(${args(b, 'FROM', 'TO', 'BY')}))`, b);
    g.controls_forEach = (b) => loop(`for (${variable(b)} of each(${val(b, 'LIST', '[]')}))`, b);

    // Değişkenler, matematik, karşılaştırma
    g.math_change = (b) => `${variable(b)} = add(${variable(b)}, ${val(b, 'DELTA')});\n`;
    g.constant = (b) => [{ PI: 'Math.PI', E: 'Math.E', PHI: '1.618033988749895', G: '9.81' }[b.getFieldValue('NAME')], Order.MEMBER];
    g.math_trig = (b) => [`${b.getFieldValue('OP').toLowerCase()}(${val(b, 'NUM')})`, Order.FUNCTION_CALL];
    g.math_modulo = (b) => [`mod(${args(b, 'DIVIDEND', 'DIVISOR')})`, Order.FUNCTION_CALL];
    const compare = g.logic_compare;
    g.logic_compare = (b, gen) => {
        const op = b.getFieldValue('OP');
        if (op !== 'EQ' && op !== 'NEQ') return compare(b, gen);
        const code = `equal(${args(b, 'A', 'B')})`;
        return op === 'EQ' ? [code, Order.FUNCTION_CALL] : [`!${code}`, Order.LOGICAL_NOT];
    };

    // Listeler (sıra 1'den başlar, sınır dışı erişim anlaşılır hata verir)
    g.list_append = (b) => `append(${args(b, 'LIST', 'ITEM')});\n`;
    g.list_get = (b) => [`item(${args(b, 'LIST', 'INDEX')})`, Order.FUNCTION_CALL];
    g.list_set = (b) => `setItem(${args(b, 'LIST', 'INDEX', 'ITEM')});\n`;
    g.list_remove = (b) => `removeItem(${args(b, 'LIST', 'INDEX')});\n`;
    g.lists_length = (b) => [`size(${val(b, 'VALUE', '[]')})`, Order.FUNCTION_CALL];

    // İşlevler: çalışırken async olur; derinlik sayacı sonsuz özyinelemeyi yakalar.
    const defReturn = g.procedures_defreturn;
    g.procedures_defreturn = g.procedures_defnoreturn = (b, gen) => {
        defReturn(b, gen);
        const key = `%${generator.getProcedureName(b.getFieldValue('NAME'))}`;
        if (running) {
            generator.definitions_[key] = generator.definitions_[key]
                .replace(/^(function .*\{\n)([\s\S]*)\}$/m, (_, head, body) => `async ${head}enter();\ntry {\n${body}} finally { leave(); }\n}`);
        }
        return null;
    };
    const callReturn = g.procedures_callreturn;
    g.procedures_callreturn = (b, gen) => {
        const [code, order] = callReturn(b, gen);
        return running ? [`(await ${code})`, Order.ATOMIC] : [code, order];
    };
    g.procedures_callnoreturn = (b, gen) => `${aw()}${callReturn(b, gen)[0]};\n`;

    const generate = (workspace, run) => {
        running = run;
        generator.STATEMENT_PREFIX = run ? 'await step(%1);\n' : null;
        generator.INFINITE_LOOP_TRAP = run ? 'await step();\n' : null;
        try {
            return generator.workspaceToCode(workspace);
        } finally {
            running = false;
            generator.STATEMENT_PREFIX = null;
            generator.INFINITE_LOOP_TRAP = null;
        }
    };

    return {
        /** Öğrenciye gösterilen kod. */
        preview: (workspace) => generate(workspace, false).replace(/\bx_\b/g, 'x').replace(/\bt_\b/g, 't'),
        /** Çalıştırılan kod; değişken izleme için watch() çağrısı içerir. */
        program: (workspace) => {
            const code = generate(workspace, true);
            return `watch(() => ({ ${shownVariables.join(', ')} }));\n${code}`;
        },
    };
}
