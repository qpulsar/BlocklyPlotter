/** Hazır örnekler. Her biri bir kavramı gösterir ve değiştirilerek denenmeye uygundur. */
const n = (NUM) => ({ shadow: { type: 'math_number', fields: { NUM } } });
const f = (TEXT) => ({ shadow: { type: 'formula', fields: { TEXT } } });
const t = (TEXT) => ({ shadow: { type: 'text', fields: { TEXT } } });
const wrap = (v) => (typeof v === 'number' ? n(v) : v);
const block = (b) => ({ block: b });
const get = (id) => block({ type: 'variables_get', fields: { VAR: { id } } });
const b = (type, inputs = {}, fields = {}, extra = {}) => ({
    type, fields, ...extra, inputs: Object.fromEntries(Object.entries(inputs).map(([k, v]) => [k, wrap(v)])),
});
/** Blokları alt alta bağlar. */
const chain = (...blocks) => blocks.reduceRight((next, item) => (next ? { ...item, next: block(next) } : item), null);
const pen = (STATE) => b('pen', {}, { STATE });
const color = (COLOR) => b('set_pen_color', {}, { COLOR });
const coords = (X, Y, SCALE) => b('set_coords', { X, Y, SCALE });
const write = (text, X, Y, SIZE) => b('draw_text', { TEXT: t(text), X, Y, SIZE });
const setVar = (id, v) => b('variables_set', { VALUE: v }, { VAR: { id } });
const change = (id, v) => b('math_change', { DELTA: v }, { VAR: { id } });
const plot = (expr, FROM, TO) => b('plot_function', { EXPR: f(expr), FROM, TO });
const axes = (X_MIN, X_MAX, Y_MIN, Y_MAX, STEP) => b('draw_axes', { X_MIN, X_MAX, Y_MIN, Y_MAX, STEP });
const when = (...blocks) => ({ ...chain(b('when_flag_clicked'), ...blocks), x: 30, y: 30 });

const project = (variables, ...tops) => ({
    variables: variables.map((name) => ({ name, id: name })),
    blocks: { languageVersion: 0, blocks: tops },
});

export const EXAMPLES = [
    {
        name: 'Kare sarmal', topic: 'Döngü ve değişken',
        state: project(['kenar'], when(
            setVar('kenar', 5),
            pen('DOWN'),
            b('controls_repeat_ext', {
                TIMES: 45,
                DO: block(chain(
                    b('move_steps', { STEPS: get('kenar') }),
                    b('turn', { ANGLE: 91 }, { DIR: 'LEFT' }),
                    change('kenar', 3),
                )),
            }),
        )),
    },
    {
        name: 'Fonksiyon grafikleri', topic: 'Matematik',
        state: project([], when(
            coords(0, 0, 12),
            axes(-10, 10, -7, 7, 1),
            color('#1f5fd0'),
            plot('x^2/4 - 4', -6.5, 6.5),
            color('#d62828'),
            plot('3*sin(deg(x))', -10, 10),
            write('y = 3 sin x', 8, 4.5, 4),
        )),
    },
    {
        name: 'Gül eğrisi', topic: 'Parametrik eğri',
        state: project(['a', 'k'], when(
            setVar('a', 90),
            setVar('k', 5),
            color('#d6408f'),
            b('plot_parametric', { X: f('a*cos(k*t)*cos(t)'), Y: f('a*cos(k*t)*sin(t)'), FROM: 0, TO: 180 }),
        )),
    },
    {
        name: 'Eğik atış', topic: 'Fizik',
        state: project(['açı', 'v'], when(
            coords(-110, -60, 4.5),
            axes(0, 45, 0, 25, 5),
            setVar('v', 20),
            b('controls_for', {
                FROM: 30, TO: 75, BY: 15,
                DO: block(chain(
                    b('controls_if', {
                        IF0: block(b('logic_compare', { A: get('açı'), B: 45 }, { OP: 'EQ' })),
                        DO0: block(color('#d62828')),
                        ELSE: block(color('#1f5fd0')),
                    }, {}, { extraState: { hasElse: true } }),
                    b('plot_parametric', {
                        X: f('v*cos(açı)*t'), Y: f('v*sin(açı)*t - g*t^2/2'), FROM: 0, TO: f('2*v*sin(açı)/g'),
                    }),
                )),
            }, { VAR: { id: 'açı' } }),
            color('#1a1a1a'),
            b('draw_vector', { X: 0, Y: 0, LENGTH: 10, ANGLE: 45 }, { LABEL: 'v' }),
            write('En uzak menzil: 45°', 25, 28, 5),
        )),
    },
    {
        name: 'Su molekülü ve oksijen atomu', topic: 'Kimya',
        state: project([], when(
            b('draw_atom', { Z: 8, X: -75, Y: 5, RADIUS: 50 }),
            write('Oksijen: 2, 6', -75, -65, 6),
            color('#d62828'),
            write('O', 70, 25, 10),
            color('#1f5fd0'),
            write('H', 30, -6, 10),
            write('H', 110, -6, 10),
            color('#1a1a1a'),
            b('draw_bond', { X1: 67, Y1: 22.5, X2: 33, Y2: -3.5 }, { KIND: '1', GAP: true }),
            b('draw_bond', { X1: 73, Y1: 22.5, X2: 107, Y2: -3.5 }, { KIND: '1', GAP: true }),
            write('H_2O', 70, -65, 8),
        )),
    },
    {
        name: 'Sütun grafiği', topic: 'Liste',
        state: project(['notlar', 'i', 'puan'], when(
            setVar('notlar', block(b('lists_create_with', { ADD0: 65, ADD1: 80, ADD2: 45, ADD3: 95, ADD4: 70 }, {}, { extraState: { itemCount: 5 } }))),
            coords(-80, -60, 1),
            b('controls_for', {
                FROM: 1, TO: block(b('lists_length', { VALUE: get('notlar') })), BY: 1,
                DO: block(chain(
                    setVar('puan', block(b('list_get', { LIST: get('notlar'), INDEX: get('i') }))),
                    b('draw_rectangle', { X: f('(i-1)*32'), Y: 0, WIDTH: 24, HEIGHT: get('puan') }, { FILL: true }),
                    b('draw_text', { TEXT: get('puan'), X: f('(i-1)*32 + 12'), Y: f('puan + 7'), SIZE: 6 }),
                )),
            }, { VAR: { id: 'i' } }),
        )),
    },
    {
        name: 'Kar tanesi', topic: 'İşlev ve özyineleme',
        state: project(['uzunluk', 'derinlik'], when(
            b('goto_xy', { X: -80, Y: 46 }),
            pen('DOWN'),
            b('controls_repeat_ext', {
                TIMES: 3,
                DO: block(chain(
                    b('procedures_callnoreturn', { ARG0: 160, ARG1: 4 }, {}, { extraState: { name: 'koch', params: ['uzunluk', 'derinlik'] } }),
                    b('turn', { ANGLE: 120 }, { DIR: 'RIGHT' }),
                )),
            }),
        ), {
            type: 'procedures_defnoreturn', x: 520, y: 30, fields: { NAME: 'koch' },
            extraState: { params: ['uzunluk', 'derinlik'].map((name) => ({ name, id: name })) },
            inputs: {
                STACK: block(b('controls_if', {
                    IF0: block(b('logic_compare', { A: get('derinlik'), B: 0 }, { OP: 'EQ' })),
                    DO0: block(b('move_steps', { STEPS: get('uzunluk') })),
                    ELSE: block(chain(...[['LEFT', 60], ['RIGHT', 120], ['LEFT', 60], null].flatMap((turn) => [
                        b('procedures_callnoreturn', { ARG0: f('uzunluk/3'), ARG1: f('derinlik-1') }, {}, { extraState: { name: 'koch', params: ['uzunluk', 'derinlik'] } }),
                        ...(turn ? [b('turn', { ANGLE: turn[1] }, { DIR: turn[0] })] : []),
                    ]))),
                }, {}, { extraState: { hasElse: true } })),
            },
        }),
    },
];

export const STARTER = project([], when(
    pen('DOWN'),
    b('controls_repeat_ext', { TIMES: 4, DO: block(chain(b('move_steps', { STEPS: 50 }), b('turn', { ANGLE: 90 }, { DIR: 'LEFT' }))) }),
));
