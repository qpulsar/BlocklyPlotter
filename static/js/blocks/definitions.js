/** Blok tanımları. Blockly'nin yerleşik blokları yeterliyse yenisi yazılmaz. */

export const COLORS = {
    start: '#D99A00', pen: '#0F8A6B', motion: '#3373CC', shape: '#8A55D7', graph: '#C2417A', science: '#C0504D',
    control: '#CF7A00', logic: '#3F8EB5', math: '#3F9142', variable: '#D9661F', list: '#B8571B', procedure: '#7A5BA6',
};

export const PENS = [
    ['siyah', '#1a1a1a'], ['mavi', '#1f5fd0'], ['kırmızı', '#d62828'], ['yeşil', '#23863a'],
    ['turuncu', '#e07b00'], ['mor', '#7b2cbf'], ['pembe', '#d6408f'], ['kahverengi', '#7f4f24'],
];
export const penName = (color) => PENS.find(([, c]) => c === color)?.[0] ?? color;

const num = (name) => ({ type: 'input_value', name, check: 'Number' });
const any = (name) => ({ type: 'input_value', name });
const list = (name) => ({ type: 'input_value', name, check: 'Array' });
const dropdown = (name, options) => ({ type: 'field_dropdown', name, options });
const check = (name, checked = false) => ({ type: 'field_checkbox', name, checked });

const statement = (type, colour, message0, args0, tooltip) => ({
    type, colour, message0, args0, tooltip, inputsInline: true, previousStatement: null, nextStatement: null,
});
const value = (type, colour, output, message0, args0, tooltip) => ({
    type, colour, output, message0, args0, tooltip, inputsInline: true,
});

const CUSTOM_BLOCKS = [
    {
        type: 'when_flag_clicked', colour: COLORS.start, message0: '▶ başlayınca', nextStatement: null,
        tooltip: 'Çalıştır düğmesine basınca program buradan başlar.',
    },

    // Kalem
    statement('pen', COLORS.pen, 'kalemi %1', [dropdown('STATE', [['indir', 'DOWN'], ['kaldır', 'UP']])],
        'Kalem indirilince hareketler çizgi bırakır, kaldırılınca bırakmaz.'),
    statement('set_pen_color', COLORS.pen, 'kalem rengi %1', [dropdown('COLOR', PENS)],
        'Plotter bu bloğa gelince seçilen renkteki kalemi takmanı bekler.'),
    statement('set_pen_size', COLORS.pen, 'kalem kalınlığı %1 mm', [num('SIZE')],
        'Ekranda ve yazıcıda çizgi kalınlığı. Plotter’da kalınlığı taktığın kalemin ucu belirler.'),

    // Hareket
    statement('move_steps', COLORS.motion, '%1 birim ilerle', [num('STEPS')],
        'Baktığı yönde ilerler. Ölçeği değiştirmediysen 1 birim kâğıtta 1 mm’dir. Eksi sayı geri gider.'),
    statement('turn', COLORS.motion, '%1 %2 derece dön', [dropdown('DIR', [['sola ↺', 'LEFT'], ['sağa ↻', 'RIGHT']]), num('ANGLE')],
        'Olduğu yerde döner.'),
    statement('set_direction', COLORS.motion, 'yönü %1 derece yap', [num('ANGLE')],
        '0 sağ, 90 yukarı, 180 sol, 270 aşağı.'),
    statement('goto_xy', COLORS.motion, 'x %1 y %2 noktasına git', [num('X'), num('Y')],
        'Kalem inikse çizerek gider. (0, 0) kâğıdın ortasıdır.'),
    statement('change_xy', COLORS.motion, 'x’i %1 y’yi %2 değiştir', [num('DX'), num('DY')],
        'Bulunduğu yere göre kayar. Kalem inikse çizer.'),
    value('pen_state', COLORS.motion, 'Number', 'kalemin %1', [dropdown('WHAT', [['x konumu', 'X'], ['y konumu', 'Y'], ['yönü', 'HEADING']])],
        'Kalemin o anki konumu ya da yönü.'),

    // Şekiller
    statement('draw_line', COLORS.shape, 'çizgi x %1 y %2 → x %3 y %4', [num('X1'), num('Y1'), num('X2'), num('Y2')],
        'İki nokta arasına çizgi çizer. Şekil blokları kalemin yerini değiştirmez.'),
    statement('draw_circle', COLORS.shape, 'çember merkez x %1 y %2 yarıçap %3 taralı %4', [num('X'), num('Y'), num('RADIUS'), check('FILL')],
        'Taralı seçilirse içi çizgilerle doldurulur.'),
    statement('draw_arc', COLORS.shape, 'yay merkez x %1 y %2 yarıçap %3 açı %4 → %5',
        [num('X'), num('Y'), num('RADIUS'), num('START_ANGLE'), num('END_ANGLE')], 'Açılar sağdan başlar, saat yönünün tersine artar.'),
    statement('draw_rectangle', COLORS.shape, 'dikdörtgen sol alt x %1 y %2 en %3 boy %4 taralı %5',
        [num('X'), num('Y'), num('WIDTH'), num('HEIGHT'), check('FILL')], 'Sol alt köşesi verilen noktada olan dikdörtgen.'),
    statement('draw_polygon', COLORS.shape, '%1 kenarlı çokgen merkez x %2 y %3 yarıçap %4 taralı %5',
        [num('SIDES'), num('X'), num('Y'), num('RADIUS'), check('FILL')], 'Düzgün çokgen. Yarıçap merkezden köşeye uzaklıktır.'),
    statement('draw_text', COLORS.shape, 'yaz %1 x %2 y %3 boy %4 mm', [any('TEXT'), num('X'), num('Y'), num('SIZE')],
        'Yazıyı verilen noktaya ortalar. Alt ve üst simge: H_2O, x^2, Ca^{2+}'),

    // Grafik
    statement('set_coords', COLORS.graph, 'koordinat merkezi x %1 y %2 mm, 1 birim = %3 mm', [num('X'), num('Y'), num('SCALE')],
        'Sonraki bütün konum ve uzunluklar bu merkeze ve ölçeğe göre olur. Merkez, kâğıdın ortasına göre mm olarak verilir.'),
    statement('draw_axes', COLORS.graph, 'eksenler x %1 → %2 y %3 → %4 aralık %5',
        [num('X_MIN'), num('X_MAX'), num('Y_MIN'), num('Y_MAX'), num('STEP')], 'Sayılı x ve y eksenlerini çizer. Aralık 0 ise işaret koymaz.'),
    statement('plot_function', COLORS.graph, 'grafik çiz y = %1 x %2 → %3', [num('EXPR'), num('FROM'), num('TO')],
        'Fonksiyonun grafiğini çizer. Formülde x kullan: x^2, 3*sin(x), a*x+b'),
    statement('plot_parametric', COLORS.graph, 'eğri çiz x = %1 y = %2 t %3 → %4', [num('X'), num('Y'), num('FROM'), num('TO')],
        'Parametrik eğri. Formüllerde t kullan. Zamana bağlı hareket, yörünge ve gül eğrileri için uygundur.'),
    value('formula', COLORS.graph, 'Number', 'ƒ %1', [{ type: 'field_input', name: 'TEXT', text: 'x^2' }],
        'Formül. Değişkenlerini adıyla kullanabilirsin. İşlemler: + - * / ^  İşlevler: sin cos tan asin acos atan sqrt abs ln log exp '
        + 'round floor ceil min max mod rad deg  Sabitler: pi e phi g. Açılar derecedir; radyan için sin(deg(x)) yaz.'),

    // Fizik ve kimya
    statement('draw_vector', COLORS.science, 'vektör %1 x %2 y %3 büyüklük %4 açı %5',
        [{ type: 'field_input', name: 'LABEL', text: 'F' }, num('X'), num('Y'), num('LENGTH'), num('ANGLE')],
        'Kuvvet, hız, ivme gibi vektörleri ok olarak çizer.'),
    statement('draw_atom', COLORS.science, 'atom numarası %1 x %2 y %3 yarıçap %4', [num('Z'), num('X'), num('Y'), num('RADIUS')],
        'Bohr modeli: çekirdek ve katmanlardaki elektronlar. Atom numarası 1–36.'),
    statement('draw_bond', COLORS.science, '%1 bağ x %2 y %3 → x %4 y %5 harf boşluğu %6',
        [dropdown('KIND', [['tekli', '1'], ['ikili', '2'], ['üçlü', '3']]), num('X1'), num('Y1'), num('X2'), num('Y2'), check('GAP', true)],
        'İki atom arasındaki kimyasal bağ. Harf boşluğu, uçlardaki atom harfleri için yer bırakır.'),

    // Kontrol, matematik, liste
    { type: 'stop', colour: COLORS.control, message0: 'programı bitir', previousStatement: null, tooltip: 'Programı burada bitirir.' },
    value('constant', COLORS.math, 'Number', '%1', [dropdown('NAME', [
        ['π', 'PI'], ['e', 'E'], ['φ altın oran', 'PHI'], ['g = 9.81 m/s²', 'G'],
    ])], 'Matematik ve fizik sabitleri.'),
    statement('list_append', COLORS.list, '%1 listesinin sonuna %2 ekle', [list('LIST'), any('ITEM')], 'Listenin sonuna yeni öğe ekler.'),
    value('list_get', COLORS.list, null, '%1 listesinin %2 . öğesi', [list('LIST'), num('INDEX')], 'İlk öğenin sırası 1’dir.'),
    statement('list_set', COLORS.list, '%1 listesinin %2 . öğesini %3 yap', [list('LIST'), num('INDEX'), any('ITEM')], 'Var olan bir öğeyi değiştirir.'),
    statement('list_remove', COLORS.list, '%1 listesinin %2 . öğesini sil', [list('LIST'), num('INDEX')], 'Öğeyi siler; sonrakiler bir sıra öne gelir.'),
];

/** Blockly'nin zayıf Türkçe çevirileri yerine kullanılan metinler. */
const MESSAGES = {
    CONTROLS_REPEAT_TITLE: '%1 kez tekrarla',
    CONTROLS_WHILEUNTIL_OPERATOR_WHILE: 'koşul doğru oldukça tekrarla:',
    CONTROLS_WHILEUNTIL_OPERATOR_UNTIL: 'koşul doğru olana kadar tekrarla:',
    CONTROLS_FOR_TITLE: 'say %1 : %2 → %3 adım %4',
    CONTROLS_FOREACH_TITLE: 'listedeki her %1 için, liste %2',
    CONTROLS_REPEAT_INPUT_DO: 'yap',
    CONTROLS_FLOW_STATEMENTS_OPERATOR_BREAK: 'döngüden çık',
    CONTROLS_FLOW_STATEMENTS_OPERATOR_CONTINUE: 'döngünün sonraki turuna geç',
    CONTROLS_IF_MSG_IF: 'eğer', CONTROLS_IF_MSG_ELSEIF: 'değilse eğer', CONTROLS_IF_MSG_ELSE: 'değilse', CONTROLS_IF_MSG_THEN: 'ise',
    LOGIC_BOOLEAN_TRUE: 'doğru', LOGIC_BOOLEAN_FALSE: 'yanlış', LOGIC_NEGATE_TITLE: '%1 değil',
    MATH_MULTIPLICATION_SYMBOL: '×', MATH_POWER_SYMBOL: '^',
    MATH_SINGLE_OP_ROOT: 'karekök', MATH_SINGLE_OP_ABSOLUTE: 'mutlak değer',
    MATH_TRIG_SIN: 'sin', MATH_TRIG_COS: 'cos', MATH_TRIG_TAN: 'tan', MATH_TRIG_ASIN: 'arcsin', MATH_TRIG_ACOS: 'arccos', MATH_TRIG_ATAN: 'arctan',
    MATH_MODULO_TITLE: '%1 ÷ %2 işleminin kalanı', MATH_CHANGE_TITLE: '%1 değişkenini %2 artır',
    MATH_RANDOM_INT_TITLE: '%1 ile %2 arasında rastgele tam sayı',
    MATH_ONLIST_OPERATOR_SUM: 'toplamı:', MATH_ONLIST_OPERATOR_MIN: 'en küçüğü:', MATH_ONLIST_OPERATOR_MAX: 'en büyüğü:',
    MATH_ONLIST_OPERATOR_AVERAGE: 'ortalaması:', MATH_ONLIST_OPERATOR_MEDIAN: 'ortancası:', MATH_ONLIST_OPERATOR_MODE: 'tepe değerleri:',
    MATH_ONLIST_OPERATOR_STD_DEV: 'standart sapması:', MATH_ONLIST_OPERATOR_RANDOM: 'rastgele öğesi:',
    VARIABLES_SET: '%1 değişkenini %2 yap', VARIABLES_DEFAULT_NAME: 'sayı',
    VARIABLES_SET_CREATE_GET: '%1 değerini al', VARIABLES_GET_CREATE_SET: '%1 değerini ayarla',
    LISTS_CREATE_EMPTY_TITLE: 'boş liste', LISTS_CREATE_WITH_INPUT_WITH: 'liste', LISTS_LENGTH_TITLE: '%1 uzunluğu',
    LISTS_CREATE_WITH_CONTAINER_TITLE_ADD: 'liste', LISTS_CREATE_WITH_ITEM_TITLE: 'öğe',
    TEXT_JOIN_TITLE_CREATEWITH: 'metni birleştir', TEXT_CREATE_JOIN_TITLE_JOIN: 'birleştir', TEXT_CREATE_JOIN_ITEM_TITLE_ITEM: 'parça',
    PROCEDURES_DEFNORETURN_TITLE: 'işlev', PROCEDURES_DEFRETURN_TITLE: 'işlev',
    PROCEDURES_DEFNORETURN_PROCEDURE: 'şekil çiz', PROCEDURES_DEFRETURN_PROCEDURE: 'hesapla',
    PROCEDURES_DEFRETURN_RETURN: 'sonuç', PROCEDURES_BEFORE_PARAMS: 'girdi:', PROCEDURES_CALL_BEFORE_PARAMS: 'girdi:',
    PROCEDURES_MUTATORCONTAINER_TITLE: 'girdiler', PROCEDURES_MUTATORARG_TITLE: 'girdi:',
    NEW_VARIABLE: 'Değişken oluştur…',
};

export const START_BLOCK = 'when_flag_clicked';

export function defineBlocks(Blockly) {
    Object.assign(Blockly.Msg, MESSAGES);
    Blockly.common.defineBlocks(Blockly.common.createBlockDefinitionsFromJsonArray(CUSTOM_BLOCKS));

    // Formüldeki değişken adları da "kullanılıyor" sayılsın ki programda tanımlansın.
    Blockly.Blocks.formula.getVarModels = function () {
        const names = new Set(this.getFieldValue('TEXT').match(/[\p{L}_][\p{L}\p{N}_]*/gu) || []);
        return this.workspace.getVariableMap().getAllVariables().filter((v) => names.has(v.getName()));
    };

    const { Theme, Themes } = Blockly;
    const blend = Blockly.utils.colour.blend;
    const style = (colour) => ({
        colourPrimary: colour, colourSecondary: blend('#000000', colour, 0.15), colourTertiary: blend('#000000', colour, 0.3),
    });
    return Theme.defineTheme('plotter', {
        name: 'plotter',
        base: Themes.Zelos ?? Themes.Classic,
        blockStyles: {
            loop_blocks: style(COLORS.control), logic_blocks: style(COLORS.logic), math_blocks: style(COLORS.math),
            variable_blocks: style(COLORS.variable), list_blocks: style(COLORS.list), text_blocks: style(COLORS.shape),
            procedure_blocks: style(COLORS.procedure),
        },
        fontStyle: { family: 'system-ui, "Segoe UI", sans-serif', weight: '500', size: 11 },
        startHats: true,
    });
}

/** Boş bırakılmış yuvaları bulur. Çalıştırmadan önce öğrenciye gösterilir. */
export function findEmptyInput(workspace, Blockly) {
    const roots = workspace.getTopBlocks(true).filter((b) => b.type === START_BLOCK || b.type.startsWith('procedures_def'));
    for (const root of roots) {
        for (const block of root.getDescendants(true)) {
            if (!block.isEnabled()) continue;
            const empty = block.inputList.find((i) => i.type === Blockly.inputs.inputTypes.VALUE && !i.connection.targetBlock());
            if (empty) return block;
        }
    }
    return null;
}
