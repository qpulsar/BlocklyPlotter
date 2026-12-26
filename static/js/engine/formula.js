/**
 * "30*sin(2x)" gibi formülleri güvenli biçimde JavaScript ifadesine çevirir.
 * Yalnızca bilinen işlev, sabit ve değişken adları çıktıya geçer; eval edilecek serbest metin yoktur.
 */
import { ProgramError } from './runtime.js';

export const FUNCTIONS = {
    sin: 1, cos: 1, tan: 1, asin: 1, acos: 1, atan: 1, sqrt: 1, abs: 1, ln: 1, log: 1, exp: 1,
    round: 1, floor: 1, ceil: 1, rad: 1, deg: 1, min: 2, max: 2, mod: 2,
};

export const CONSTANTS = {
    pi: 'Math.PI', π: 'Math.PI', e: 'Math.E', phi: '1.618033988749895', φ: '1.618033988749895', g: '9.81',
};

function tokenize(source) {
    const tokens = [];
    const re = /\s*(?:(\d+(?:\.\d+)?|\.\d+)|([\p{L}_][\p{L}\p{N}_]*)|(\*\*|[-+*/^(),;])|(\S))/uy;
    const text = source.replace(/[×·]/g, '*').replace(/÷/g, '/').replace(/−/g, '-').replace(/²/g, '^2').replace(/³/g, '^3').trimEnd();
    while (re.lastIndex < text.length) {
        const m = re.exec(text);
        if (!m) break;
        if (m[1]) tokens.push({ type: 'number', value: m[1] });
        else if (m[2]) tokens.push({ type: 'name', value: m[2] });
        else if (m[3]) tokens.push({ type: 'op', value: m[3] === '**' ? '^' : m[3] === ';' ? ',' : m[3] });
        else throw new ProgramError(`Formülde “${m[4]}” kullanılamaz.`);
    }
    return tokens;
}

/**
 * @param {string} source formül metni
 * @param {(name: string) => (string|null)} resolve değişken adını koda çevirir, yoksa null
 * @returns {string} JavaScript ifadesi
 */
export function compileFormula(source, resolve = () => null) {
    const tokens = tokenize(source);
    let pos = 0;
    const peek = () => tokens[pos];
    const isOp = (value) => peek()?.type === 'op' && peek().value === value;
    const wrap = (node, level) => (node.level < level ? `(${node.code})` : node.code);
    const expect = (value) => {
        if (!isOp(value)) throw new ProgramError(value === ')' ? 'Formülde kapanmamış parantez var.' : `Formülde “${value}” bekleniyordu.`);
        pos++;
    };

    // level: 1 toplama, 2 çarpma, 3 tekli eksi, 4 üs, 5 atom
    function sum() {
        let left = product();
        while (isOp('+') || isOp('-')) {
            const op = tokens[pos++].value;
            left = { code: `${wrap(left, 1)} ${op} ${wrap(product(), 2)}`, level: 1 };
        }
        return left;
    }

    function product() {
        let left = unary();
        for (;;) {
            const next = peek();
            const implicit = next && (next.type !== 'op' || next.value === '(');
            if (!implicit && !isOp('*') && !isOp('/')) return left;
            const op = implicit ? '*' : tokens[pos++].value;
            left = { code: `${wrap(left, 2)} ${op} ${wrap(unary(), 3)}`, level: 2 };
        }
    }

    function unary() {
        if (isOp('-')) {
            pos++;
            return { code: `-${wrap(unary(), 5)}`, level: 3 };
        }
        if (isOp('+')) {
            pos++;
            return unary();
        }
        return power();
    }

    function power() {
        const base = atom();
        if (!isOp('^')) return base;
        pos++;
        return { code: `${wrap(base, 5)} ** ${wrap(unary(), 4)}`, level: 4 };
    }

    function atom() {
        const token = tokens[pos++];
        if (!token) throw new ProgramError('Formül eksik görünüyor.');
        if (token.type === 'number') return { code: String(Number(token.value)), level: 5 };
        if (token.type === 'op') {
            if (token.value !== '(') throw new ProgramError(`Formülde “${token.value}” burada olamaz.`);
            const inner = sum();
            expect(')');
            return inner;
        }
        const { value: name } = token;
        const variable = resolve(name);
        if (variable) return { code: variable, level: 5 };
        const fn = name.toLowerCase();
        if (Object.hasOwn(FUNCTIONS, fn)) {
            if (!isOp('(')) throw new ProgramError(`“${name}” için parantez gerekli, örneğin ${name}(x).`);
            pos++;
            const args = [sum().code];
            while (isOp(',')) {
                pos++;
                args.push(sum().code);
            }
            expect(')');
            if (args.length !== FUNCTIONS[fn]) throw new ProgramError(`“${name}” ${FUNCTIONS[fn]} değer alır. Ondalık sayılarda nokta kullan (2.5).`);
            return { code: `${fn}(${args.join(', ')})`, level: 5 };
        }
        if (Object.hasOwn(CONSTANTS, name)) return { code: CONSTANTS[name], level: 5 };
        throw new ProgramError(`Formüldeki “${name}” tanınmıyor. Önce bu adla bir değişken oluştur; çarpma için * kullan.`);
    }

    if (!tokens.length) throw new ProgramError('Formül boş.');
    const result = sum();
    if (pos < tokens.length) throw new ProgramError(`Formülde “${tokens[pos].value}” burada olamaz.`);
    return result.code;
}
