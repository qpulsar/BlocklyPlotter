/**
 * Eski blok setiyle kaydedilmiş projeleri yeni sete çevirir.
 * Girdi: kaydedilmiş metin (JSON ya da çok eski XML). Çıktı: Blockly JSON durumu.
 */
export const STATE_VERSION = 2;

/** Eski ekran 600×600 birimdi; bu ölçekle A4'e sığar. */
const LEGACY_SCALE = 0.35;

const math = (NUM) => ({ shadow: { type: 'math_number', fields: { NUM } } });
const inner = (input) => input?.block ?? input?.shadow;
const asInput = (block) => ({ block });
const rename = (inputs = {}, map) => Object.fromEntries(Object.entries(map).filter(([from]) => inputs[from]).map(([from, to]) => [to, inputs[from]]));

const arithmetic = (OP) => (b) => ({ type: 'math_arithmetic', fields: { OP }, inputs: b.inputs });
const single = (OP) => (b) => ({ type: 'math_single', fields: { OP }, inputs: b.inputs });
const trig = (OP, from) => (b) => ({ type: 'math_trig', fields: { OP }, inputs: rename(b.inputs, { [from]: 'NUM' }) });
const rounding = (OP) => (b) => ({ type: 'math_round', fields: { OP }, inputs: b.inputs });
const constant = (NAME) => () => ({ type: 'constant', fields: { NAME } });
const same = (type, fields = {}) => (b) => ({ type, fields: { ...b.fields, ...fields }, inputs: b.inputs });
const extreme = (OP) => (b) => ({
    type: 'math_on_list',
    fields: { OP },
    extraState: `<mutation op="${OP}"></mutation>`,
    inputs: { LIST: asInput({ type: 'lists_create_with', extraState: { itemCount: 2 }, inputs: rename(b.inputs, { A: 'ADD0', B: 'ADD1' }) }) },
});
const listVar = (b) => asInput({ type: 'variables_get', fields: { VAR: b.fields.LIST } });
const emptyList = (b) => ({ type: 'variables_set', fields: { VAR: b.fields.LIST }, inputs: { VALUE: asInput({ type: 'lists_create_empty' }) } });
const random = (FROM, TO) => ({ type: 'math_random_int', inputs: { FROM: math(FROM), TO: math(TO) } });
const condition = (hasElse) => (b) => ({
    type: 'controls_if',
    ...(hasElse && { extraState: { hasElse: true } }),
    inputs: rename(b.inputs, { CONDITION: 'IF0', DO: 'DO0', ELSE: 'ELSE' }),
});
const convertAngle = (from, a, b) => (block) => ({
    type: 'math_arithmetic',
    fields: { OP: 'MULTIPLY' },
    inputs: {
        A: block.inputs?.[from] ?? math(0),
        B: asInput({ type: 'math_arithmetic', fields: { OP: 'DIVIDE' }, inputs: { A: a, B: b } }),
    },
});
const PI = asInput({ type: 'constant', fields: { NAME: 'PI' } });

const UPGRADES = {
    pen_down: () => ({ type: 'pen', fields: { STATE: 'DOWN' } }),
    pen_up: () => ({ type: 'pen', fields: { STATE: 'UP' } }),
    turn_left: same('turn', { DIR: 'LEFT' }),
    turn_right: same('turn', { DIR: 'RIGHT' }),
    change_x: (b) => ({ type: 'change_xy', inputs: { DX: b.inputs?.DX ?? math(10), DY: math(0) } }),
    change_y: (b) => ({ type: 'change_xy', inputs: { DX: math(0), DY: b.inputs?.DY ?? math(10) } }),
    set_x: (b) => ({ type: 'goto_xy', inputs: { X: b.inputs?.X ?? math(0), Y: asInput({ type: 'pen_state', fields: { WHAT: 'Y' } }) } }),
    set_y: (b) => ({ type: 'goto_xy', inputs: { X: asInput({ type: 'pen_state', fields: { WHAT: 'X' } }), Y: b.inputs?.Y ?? math(0) } }),
    goto_random: () => ({ type: 'goto_xy', inputs: { X: asInput(random(-300, 300)), Y: asInput(random(-300, 300)) } }),
    get_x: () => ({ type: 'pen_state', fields: { WHAT: 'X' } }),
    get_y: () => ({ type: 'pen_state', fields: { WHAT: 'Y' } }),
    draw_filled_circle: same('draw_circle', { FILL: true }),
    draw_filled_rectangle: same('draw_rectangle', { FILL: true }),

    repeat_times: same('controls_repeat_ext'),
    forever: (b) => ({
        type: 'controls_whileUntil', fields: { MODE: 'WHILE' },
        inputs: { ...b.inputs, BOOL: asInput({ type: 'logic_boolean', fields: { BOOL: 'TRUE' } }) },
    }),
    repeat_until: (b) => ({ type: 'controls_whileUntil', fields: { MODE: 'UNTIL' }, inputs: rename(b.inputs, { CONDITION: 'BOOL', DO: 'DO' }) }),
    if: condition(false),
    if_else: condition(true),
    comparison_block: (b) => ({ type: 'logic_compare', fields: { OP: b.fields?.OPERATOR ?? 'EQ' }, inputs: b.inputs }),
    logic_and: same('logic_operation', { OP: 'AND' }),
    logic_or: same('logic_operation', { OP: 'OR' }),

    math_add: arithmetic('ADD'),
    math_subtract: arithmetic('MINUS'),
    math_multiply: arithmetic('MULTIPLY'),
    math_divide: arithmetic('DIVIDE'),
    math_pow: (b) => ({ type: 'math_arithmetic', fields: { OP: 'POWER' }, inputs: rename(b.inputs, { BASE: 'A', EXPONENT: 'B' }) }),
    math_square: (b) => ({ type: 'math_arithmetic', fields: { OP: 'POWER' }, inputs: { A: b.inputs?.NUM ?? math(0), B: math(2) } }),
    math_modulo: (b) => (b.inputs?.DIVIDEND ? b : { type: 'math_modulo', inputs: rename(b.inputs, { A: 'DIVIDEND', B: 'DIVISOR' }) }),
    math_single: (b) => (b.fields?.OP === 'SQUARE' ? UPGRADES.math_square(b) : b),
    math_round: (b) => rounding({ CEIL: 'ROUNDUP', FLOOR: 'ROUNDDOWN' }[b.fields?.OP] ?? b.fields?.OP ?? 'ROUND')(b),
    math_floor: rounding('ROUNDDOWN'),
    math_ceil: rounding('ROUNDUP'),
    math_abs: single('ABS'),
    math_sqrt: single('ROOT'),
    math_ln: single('LN'),
    math_log10: single('LOG10'),
    math_sin: trig('SIN', 'ANGLE'),
    math_cos: trig('COS', 'ANGLE'),
    math_tan: trig('TAN', 'ANGLE'),
    math_asin: trig('ASIN', 'VALUE'),
    math_acos: trig('ACOS', 'VALUE'),
    math_atan: trig('ATAN', 'VALUE'),
    math_min: extreme('MIN'),
    math_max: extreme('MAX'),
    math_pi: constant('PI'),
    math_e: constant('E'),
    math_phi: constant('PHI'),
    physics_gravity: constant('G'),
    math_to_radians: convertAngle('DEGREES', PI, math(180)),
    math_to_degrees: convertAngle('RADIANS', math(180), PI),
    random_int: () => random(1, 10),
    random_range: (b) => ({ type: 'math_random_int', inputs: { FROM: b.inputs?.MIN ?? math(1), TO: b.inputs?.MAX ?? math(100) } }),

    variables_change: same('math_change'),
    lists_create: emptyList,
    lists_clear: emptyList,
    lists_add: (b) => ({ type: 'list_append', inputs: { LIST: listVar(b), ...rename(b.inputs, { ITEM: 'ITEM' }) } }),
    lists_delete: (b) => ({ type: 'list_remove', inputs: { LIST: listVar(b), ...rename(b.inputs, { INDEX: 'INDEX' }) } }),
    text_join: (b) => (b.inputs?.A || b.inputs?.B
        ? { type: 'text_join', extraState: { itemCount: 2 }, inputs: rename(b.inputs, { A: 'ADD0', B: 'ADD1' }) } : b),
};

/** @returns {object|null} yeni blok; tanınmayan blok atlanır ve adı dropped'a eklenir */
function upgradeBlock(block, isKnown, dropped) {
    const next = inner(block.next);
    const upgradedNext = next ? upgradeBlock(next, isKnown, dropped) : null;
    const base = Object.hasOwn(UPGRADES, block.type) ? UPGRADES[block.type](block) : block;
    if (!isKnown(base.type)) {
        dropped.add(block.type);
        return upgradedNext; // zincir kopmasın
    }
    const result = { ...base };
    for (const key of ['id', 'x', 'y']) if (block[key] !== undefined) result[key] = block[key];
    if (base.inputs) {
        result.inputs = {};
        for (const [name, input] of Object.entries(base.inputs)) {
            const upgraded = {};
            for (const kind of ['shadow', 'block']) {
                const child = input[kind] && upgradeBlock(input[kind], isKnown, dropped);
                if (child) upgraded[kind] = child;
            }
            if (Object.keys(upgraded).length) result.inputs[name] = upgraded;
        }
    }
    delete result.next;
    if (upgradedNext) result.next = { block: upgradedNext };
    return result;
}

const childrenOf = (el, ...tags) => Array.from(el.childNodes).filter((n) => tags.includes(n.nodeName?.toLowerCase()));

function xmlBlockToJson(el) {
    const block = { type: el.getAttribute('type') };
    for (const key of ['id', 'x', 'y']) {
        const v = el.getAttribute(key);
        if (v !== null && v !== '') block[key] = key === 'id' ? v : Number(v);
    }
    const mutation = childrenOf(el, 'mutation')[0];
    if (mutation) {
        const n = (name) => Number(mutation.getAttribute(name) || 0);
        if (n('items')) block.extraState = { itemCount: n('items') };
        if (n('else') || n('elseif')) block.extraState = { hasElse: !!n('else'), elseIfCount: n('elseif') };
    }
    for (const f of childrenOf(el, 'field')) {
        const id = f.getAttribute('id');
        (block.fields ??= {})[f.getAttribute('name')] = id ? { id } : f.textContent;
    }
    const socket = (container) => {
        const result = {};
        for (const c of childrenOf(container, 'block', 'shadow')) result[c.nodeName.toLowerCase()] = xmlBlockToJson(c);
        return result;
    };
    for (const v of childrenOf(el, 'value', 'statement')) (block.inputs ??= {})[v.getAttribute('name')] = socket(v);
    const next = childrenOf(el, 'next')[0];
    if (next) block.next = socket(next);
    return block;
}

function xmlToState(text, DOMParserClass) {
    const root = new DOMParserClass().parseFromString(text, 'text/xml').documentElement;
    if (root.nodeName.toLowerCase() !== 'xml') throw new Error('Proje verisi okunamadı.');
    const variables = childrenOf(root, 'variables').flatMap((v) => childrenOf(v, 'variable'))
        .map((v) => ({ name: v.textContent, id: v.getAttribute('id') }));
    return { variables, blocks: { languageVersion: 0, blocks: childrenOf(root, 'block').map(xmlBlockToJson) } };
}

/**
 * @param {string} text sunucudaki block_data
 * @param {(type: string) => boolean} isKnown blok türü tanımlı mı
 * @returns {{state: object, dropped: string[], upgraded: boolean}}
 */
export function readProject(text, isKnown, DOMParserClass = globalThis.DOMParser) {
    const state = text.trim().startsWith('<') ? xmlToState(text, DOMParserClass) : JSON.parse(text);
    if (state.plotter?.version >= STATE_VERSION) return { state, dropped: [], upgraded: false };

    const dropped = new Set();
    const blocks = (state.blocks?.blocks ?? []).map((b) => upgradeBlock(b, isKnown, dropped)).filter(Boolean);
    for (const block of blocks) {
        if (block.type === 'when_flag_clicked' && block.next) {
            block.next = { block: { type: 'set_coords', inputs: { X: math(0), Y: math(0), SCALE: math(LEGACY_SCALE) }, next: block.next } };
        }
    }
    return {
        state: { ...state, blocks: { languageVersion: 0, blocks }, plotter: { version: STATE_VERSION } },
        dropped: [...dropped],
        upgraded: blocks.length > 0,
    };
}
