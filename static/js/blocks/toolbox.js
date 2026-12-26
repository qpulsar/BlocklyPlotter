import { COLORS } from './definitions.js';

const number = (n) => ({ shadow: { type: 'math_number', fields: { NUM: n } } });
const formula = (text) => ({ shadow: { type: 'formula', fields: { TEXT: text } } });
const label = (text) => ({ shadow: { type: 'text', fields: { TEXT: text } } });
const wrap = (v) => (typeof v === 'number' ? number(v) : v);
const b = (type, inputs = {}, extra = {}) => ({
    kind: 'block', type, ...extra,
    inputs: Object.fromEntries(Object.entries(inputs).map(([k, v]) => [k, wrap(v)])),
});
const category = (name, colour, contents) => ({ kind: 'category', name, colour, contents });

export const toolbox = {
    kind: 'categoryToolbox',
    contents: [
        category('Kalem', COLORS.pen, [
            b('pen'),
            b('set_pen_color'),
            b('set_pen_size', { SIZE: 0.5 }),
        ]),
        category('Hareket', COLORS.motion, [
            b('move_steps', { STEPS: 50 }),
            b('turn', { ANGLE: 90 }),
            b('set_direction', { ANGLE: 0 }),
            b('goto_xy', { X: 0, Y: 0 }),
            b('change_xy', { DX: 10, DY: 0 }),
            b('pen_state'),
        ]),
        category('Şekil ve Yazı', COLORS.shape, [
            b('draw_line', { X1: -50, Y1: 0, X2: 50, Y2: 0 }),
            b('draw_circle', { X: 0, Y: 0, RADIUS: 30 }),
            b('draw_arc', { X: 0, Y: 0, RADIUS: 30, START_ANGLE: 0, END_ANGLE: 180 }),
            b('draw_rectangle', { X: 0, Y: 0, WIDTH: 60, HEIGHT: 40 }),
            b('draw_polygon', { SIDES: 6, X: 0, Y: 0, RADIUS: 30 }),
            b('draw_text', { TEXT: label('H_2O'), X: 0, Y: 0, SIZE: 8 }),
            b('text'),
            b('text_join', { ADD0: label('x = '), ADD1: number(5) }, { extraState: { itemCount: 2 } }),
        ]),
        category('Grafik', COLORS.graph, [
            b('set_coords', { X: 0, Y: 0, SCALE: 10 }),
            b('draw_axes', { X_MIN: -10, X_MAX: 10, Y_MIN: -8, Y_MAX: 8, STEP: 1 }),
            b('plot_function', { EXPR: formula('x^2 / 4 - 3'), FROM: -6, TO: 6 }),
            b('plot_parametric', { X: formula('5*cos(3*t)*cos(t)'), Y: formula('5*cos(3*t)*sin(t)'), FROM: 0, TO: 180 }),
            b('formula'),
        ]),
        category('Fizik ve Kimya', COLORS.science, [
            b('draw_vector', { X: 0, Y: 0, LENGTH: 40, ANGLE: 45 }),
            b('draw_atom', { Z: 11, X: 0, Y: 0, RADIUS: 40 }),
            b('draw_bond', { X1: -20, Y1: 0, X2: 20, Y2: 0 }),
        ]),
        { kind: 'sep' },
        category('Kontrol', COLORS.control, [
            b('when_flag_clicked'),
            b('controls_repeat_ext', { TIMES: 4 }),
            b('controls_for', { FROM: 1, TO: 10, BY: 1 }, { fields: { VAR: { name: 'i', type: '' } } }),
            b('controls_whileUntil'),
            b('controls_if'),
            b('controls_if', {}, { extraState: { hasElse: true } }),
            b('controls_flow_statements'),
            b('stop'),
        ]),
        category('Mantık', COLORS.logic, [
            b('logic_compare', { A: 0, B: 0 }),
            b('logic_operation'),
            b('logic_negate'),
            b('logic_boolean'),
        ]),
        category('Matematik', COLORS.math, [
            b('math_number'),
            b('math_arithmetic', { A: 1, B: 1 }),
            b('math_single', { NUM: 9 }),
            b('math_trig', { NUM: 45 }),
            b('math_round', { NUM: 3.7 }),
            b('math_modulo', { DIVIDEND: 10, DIVISOR: 3 }),
            b('math_random_int', { FROM: 1, TO: 100 }),
            b('constant'),
        ]),
        { kind: 'category', name: 'Değişkenler', colour: COLORS.variable, custom: 'VARIABLE' },
        category('Listeler', COLORS.list, [
            b('lists_create_empty'),
            b('lists_create_with', { ADD0: 10, ADD1: 20, ADD2: 30 }, { extraState: { itemCount: 3 } }),
            b('controls_forEach', {}, { fields: { VAR: { name: 'öğe', type: '' } } }),
            b('list_append', { ITEM: 5 }),
            b('list_get', { INDEX: 1 }),
            b('list_set', { INDEX: 1, ITEM: 5 }),
            b('list_remove', { INDEX: 1 }),
            b('lists_length'),
            b('math_on_list'),
        ]),
        { kind: 'category', name: 'İşlevler', colour: COLORS.procedure, custom: 'PROCEDURE' },
    ],
};
