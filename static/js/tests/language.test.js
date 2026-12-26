import { b, bool, change, compare, formula, generators, get, list, load, program, run, runState, set } from './helpers.js';

const append = (id, v) => b('list_append', { LIST: get(id), ITEM: v });
const loopFor = (id, FROM, TO, BY, DO) => b('controls_for', { FROM, TO, BY, DO }, { VAR: { id } });

describe('değişkenler', () => {
    test('değer verilmemiş değişken 0’dan başlar', async () => {
        const { vars } = await run(['x'], [change('x', 5)]);
        expect(vars).toEqual({ x: 5 });
    });

    test('0 değeri varsayılanla ezilmez', async () => {
        const r = await run(['x'], [set('x', 0), b('draw_circle', { X: 0, Y: 0, RADIUS: get('x') })]);
        expect(r.status).toBe('done');
        expect(r.strokes).toHaveLength(0);
    });

    test('ondalık artışlarda hata birikmez', async () => {
        const { vars } = await run(['x'], [b('controls_repeat_ext', { TIMES: 10, DO: [change('x', 0.1)] })]);
        expect(vars.x).toBe(1);
    });

    test('Türkçe adlar ve ayrılmış sözcükler çakışmaz', async () => {
        const { vars, status } = await run(['öğe', 'plotter', 'sin', 'x_', 'i'], [
            set('öğe', 1), set('plotter', 2), set('sin', 3), set('x_', 4), set('i', 5),
            b('controls_repeat_ext', { TIMES: 3, DO: [b('move_steps', { STEPS: 1 })] }),
        ]);
        expect(status).toBe('done');
        expect(vars).toEqual({ öğe: 1, plotter: 2, sin: 3, x_: 4, i: 5 });
    });
});

describe('döngüler', () => {
    test('iç içe tekrar', async () => {
        const { vars } = await run(['n'], [
            b('controls_repeat_ext', { TIMES: 4, DO: [b('controls_repeat_ext', { TIMES: 5, DO: [change('n', 1)] })] }),
        ]);
        expect(vars.n).toBe(20);
    });

    test('tekrar sayısı döngü içinde değişse de baştaki değer geçerlidir', async () => {
        const { vars } = await run(['n', 'k'], [
            set('n', 3), b('controls_repeat_ext', { TIMES: get('n'), DO: [change('n', 1), change('k', 1)] }),
        ]);
        expect(vars.k).toBe(3);
    });

    test.each([
        [1, 5, 1, [1, 2, 3, 4, 5]],
        [5, 1, 2, [5, 3, 1]],
        [0, 0.3, 0.1, [0, 0.1, 0.2, 0.3]],
        [1, 1, 1, [1]],
        [0, 1, 0.3, [0, 0.3, 0.6, 0.9]],
    ])('sayaç %p → %p adım %p', async (from, to, step, expected) => {
        const { vars } = await run(['i', 'l'], [
            set('l', b('lists_create_empty')), loopFor('i', from, to, step, [append('l', get('i'))]),
        ]);
        expect(vars.l).toEqual(expected);
    });

    test('adımı 0 olan sayaç hata verir', async () => {
        const r = await run(['i'], [loopFor('i', 0, 5, 0, [change('i', 1)])]);
        expect(r).toMatchObject({ status: 'error', message: expect.stringContaining('0 olamaz') });
    });

    test('oldukça / olana kadar', async () => {
        const { vars } = await run(['a', 'c'], [
            b('controls_whileUntil', { BOOL: compare(get('a'), 'LT', 5), DO: [change('a', 1)] }, { MODE: 'WHILE' }),
            b('controls_whileUntil', { BOOL: compare(get('c'), 'EQ', 1), DO: [change('c', 0.1)] }, { MODE: 'UNTIL' }),
        ]);
        expect(vars).toEqual({ a: 5, c: 1 });
    });

    test('döngüden çık ve sonraki tur yalnızca en içteki döngüyü etkiler', async () => {
        const flow = (FLOW) => b('controls_flow_statements', {}, { FLOW });
        const { vars } = await run(['i', 'j', 'toplam'], [
            loopFor('i', 1, 3, 1, [
                loopFor('j', 1, 10, 1, [
                    b('controls_if', { IF0: compare(get('j'), 'EQ', 2), DO0: [flow('CONTINUE')] }),
                    b('controls_if', { IF0: compare(get('j'), 'GT', 4), DO0: [flow('BREAK')] }),
                    change('toplam', 1),
                ]),
            ]),
        ]);
        expect(vars.toplam).toBe(9);
    });

    test('sonsuz döngü arayüzü dondurmaz ve durdurulabilir', async () => {
        for (const DO of [[change('n', 1)], null]) {
            const loop = b('controls_whileUntil', { BOOL: bool(true), ...(DO && { DO }) }, { MODE: 'WHILE' });
            const r = await runState(program(['n'], [loop]), { stopAfter: 60 });
            expect(r.status).toBe('stopped');
        }
    });

    test('programı bitir iç içe döngülerden de çıkar', async () => {
        const { vars, status } = await run(['n'], [
            b('controls_repeat_ext', { TIMES: 5, DO: [b('controls_repeat_ext', { TIMES: 5, DO: [
                change('n', 1), b('controls_if', { IF0: compare(get('n'), 'EQ', 7), DO0: [{ type: 'stop' }] }),
            ] })] }),
            set('n', 99),
        ]);
        expect(status).toBe('done');
        expect(vars.n).toBe(7);
    });
});

describe('koşullar', () => {
    const grade = (n) => run(['n', 'r'], [set('n', n), b('controls_if', {
        IF0: compare(get('n'), 'GTE', 85), DO0: [set('r', 3)],
        IF1: compare(get('n'), 'GTE', 50), DO1: [set('r', 2)],
        ELSE: [set('r', 1)],
    }, {}, { elseIfCount: 1, hasElse: true })]);

    test.each([[100, 3], [85, 3], [84.9, 2], [50, 2], [0, 1]])('eğer / değilse eğer / değilse: %p', async (n, r) => {
        expect((await grade(n)).vars.r).toBe(r);
    });

    test('ondalık eşitlik beklendiği gibi', async () => {
        const sum = b('math_arithmetic', { A: 0.1, B: 0.2 }, { OP: 'ADD' });
        const { vars } = await run(['a', 'c'], [set('a', compare(sum, 'EQ', 0.3)), set('c', compare(1, 'NEQ', 2))]);
        expect(vars).toEqual({ a: true, c: true });
    });

    test('ve / veya / değil', async () => {
        const op = (A, OP, B) => b('logic_operation', { A, B }, { OP });
        const { vars } = await run(['a', 'c', 'd'], [
            set('a', op(bool(true), 'AND', bool(false))), set('c', op(bool(true), 'OR', bool(false))),
            set('d', b('logic_negate', { BOOL: compare(2, 'LTE', 1) })),
        ]);
        expect(vars).toEqual({ a: false, c: true, d: true });
    });
});

describe('listeler', () => {
    test('ekle, al, değiştir, sil, uzunluk', async () => {
        const { vars } = await run(['l', 'ilk', 'boy', 'toplam'], [
            set('l', list(10, 20, 30)), append('l', 40),
            b('list_set', { LIST: get('l'), INDEX: 2, ITEM: 25 }),
            b('list_remove', { LIST: get('l'), INDEX: 1 }),
            set('ilk', b('list_get', { LIST: get('l'), INDEX: 1 })),
            set('boy', b('lists_length', { VALUE: get('l') })),
            set('toplam', b('math_on_list', { LIST: get('l') }, { OP: 'SUM' })),
        ]);
        expect(vars).toEqual({ l: [25, 30, 40], ilk: 25, boy: 3, toplam: 95 });
    });

    test('her öğe döngüsü sırayı korur ve listeye eklemek döngüyü uzatmaz', async () => {
        const { vars } = await run(['l', 'm', 'e'], [
            set('l', list(3, 1, 2)), set('m', b('lists_create_empty')),
            b('controls_forEach', { LIST: get('l'), DO: [append('m', get('e')), append('l', 9)] }, { VAR: { id: 'e' } }),
        ]);
        expect(vars.m).toEqual([3, 1, 2]);
    });

    test.each([0, 4, 1.5])('%p. öğe anlaşılır hata verir', async (i) => {
        const r = await run(['l', 'x'], [set('l', list(1, 2, 3)), set('x', b('list_get', { LIST: get('l'), INDEX: i }))]);
        expect(r).toMatchObject({ status: 'error', message: expect.stringContaining('Listede 3 öğe var') });
        expect(r.blockId).toBeTruthy();
    });

    test('liste olmayan değer', async () => {
        const r = await run(['l'], [append('l', 1)]);
        expect(r.message).toContain('liste gerekli');
    });
});

describe('işlevler', () => {
    const def = (type, NAME, params, inputs) => ({
        ...b(type, inputs, { NAME }, { params: params.map((name) => ({ name, id: name })) }), x: 500, y: 0,
    });
    test('özyinelemeli sonuç (faktöriyel)', async () => {
        const recurse = b('procedures_callreturn', { ARG0: formula('n-1') }, {}, { name: 'faktöriyel', params: ['n'] });
        const { vars } = await run(['n', 'r', 's'], [
            set('s', b('procedures_callreturn', { ARG0: 5 }, {}, { name: 'faktöriyel', params: ['n'] })),
        ], def('procedures_defreturn', 'faktöriyel', ['n'], {
            STACK: [b('procedures_ifreturn', { CONDITION: compare(get('n'), 'LTE', 1), VALUE: 1 }, {}, '<mutation value="1"></mutation>')],
            RETURN: b('math_arithmetic', { A: get('n'), B: recurse }, { OP: 'MULTIPLY' }),
        }));
        expect(vars.s).toBe(120);
    });

    test('bitmeyen özyineleme yakalanır', async () => {
        const call = b('procedures_callnoreturn', {}, {}, { name: 'f' });
        const r = await run([], [call], def('procedures_defnoreturn', 'f', [], { STACK: [call] }));
        expect(r).toMatchObject({ status: 'error', message: expect.stringContaining('bitiş koşulu') });
    });
});

describe('güvenlik ve önizleme', () => {
    test('blok kimliği üzerinden kod çalıştırılamaz', async () => {
        const evil = { ...b('move_steps', { STEPS: 1 }), id: "');globalThis.hacked=1;('" };
        const r = await run([], [evil]);
        expect(r.status).toBe('done');
        expect(globalThis.hacked).toBeUndefined();
    });

    test('önizleme sade koddur', () => {
        const code = generators.preview(load(program([], [
            b('controls_repeat_ext', { TIMES: 4, DO: [b('move_steps', { STEPS: 50 })] }),
            b('plot_function', { EXPR: formula('2x^2'), FROM: 0, TO: 5 }),
        ])));
        expect(code).toContain('plotter.forward(50);');
        expect(code).toContain('plotter.plot((x) => 2 * x ** 2, 0, 5);');
        expect(code).not.toMatch(/await|step\(/);
    });
});
