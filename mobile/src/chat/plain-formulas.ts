/**
 * Формулы в ответах ИИ: Gemini иногда пишет их в LaTeX ($V_{Ed}$, $A_v$, \gamma_{M0}).
 * В приложении нет отрисовки LaTeX, поэтому показываем их обычным текстом: VEd, Av, γM0,
 * без знаков $ и фигурных скобок. Меняется только показ — текст ответа и проверки на сервере те же.
 * Чистая функция — её проверяют тесты.
 */

const SYMBOLS: Record<string, string> = {
  alpha: 'α', beta: 'β', gamma: 'γ', Gamma: 'Γ', delta: 'δ', Delta: 'Δ', epsilon: 'ε', varepsilon: 'ε',
  zeta: 'ζ', eta: 'η', theta: 'θ', kappa: 'κ', lambda: 'λ', bar_lambda: 'λ̄', mu: 'μ', nu: 'ν', xi: 'ξ',
  pi: 'π', rho: 'ρ', sigma: 'σ', Sigma: 'Σ', tau: 'τ', phi: 'φ', varphi: 'φ', Phi: 'Φ', chi: 'χ', psi: 'ψ',
  omega: 'ω', Omega: 'Ω',
  cdot: '·', times: '×', div: '÷', pm: '±', leq: '≤', le: '≤', geq: '≥', ge: '≥', neq: '≠', ne: '≠',
  approx: '≈', infty: '∞', sum: 'Σ', to: '→', rightarrow: '→', Rightarrow: '⇒', ldots: '…', dots: '…',
  cdots: '…', circ: '°', degree: '°', prime: '′',
};

const SUPERSCRIPT: Record<string, string> = { '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹', '-': '⁻' };

/** Содержимое {…} с учётом вложенных скобок. Возвращает текст и позицию после «}». */
function readGroup(s: string, open: number): [string, number] | null {
  if (s[open] !== '{') return null;
  let depth = 0;
  for (let i = open; i < s.length; i++) {
    if (s[i] === '{') depth++;
    else if (s[i] === '}' && --depth === 0) return [s.slice(open + 1, i), i + 1];
  }
  return null;
}

/** Аргумент команды: {…} или один знак. */
function readArg(s: string, i: number): [string, number] {
  while (s[i] === ' ') i++;
  return readGroup(s, i) ?? [s[i] ?? '', i + 1];
}

/** Простое выражение (одно слово или число) — без скобок, иначе в скобки: a/b, (a + b)/c. */
function wrap(x: string): string {
  return /^[\p{L}\p{N}.,·′]+$/u.test(x) ? x : `(${x})`;
}

function latexToText(src: string): string {
  let out = '';
  let i = 0;
  while (i < src.length) {
    const c = src[i];
    if (c === '\\') {
      const m = /^\\([A-Za-z]+|.)/.exec(src.slice(i));
      const name = m ? m[1] : '';
      i += 1 + name.length;
      if (name === 'frac' || name === 'dfrac' || name === 'tfrac') {
        const [a, ia] = readArg(src, i);
        const [b, ib] = readArg(src, ia);
        out += `${wrap(latexToText(a))}/${wrap(latexToText(b))}`;
        i = ib;
      } else if (name === 'sqrt') {
        const [a, ia] = readArg(src, i);
        out += `√${wrap(latexToText(a))}`;
        i = ia;
      } else if (['text', 'mathrm', 'mathit', 'mathbf', 'textbf', 'textit', 'operatorname', 'mathsf', 'boldsymbol'].includes(name)) {
        const [a, ia] = readArg(src, i);
        out += latexToText(a);
        i = ia;
      } else if (name === 'bar' || name === 'overline') {
        const [a, ia] = readArg(src, i);
        out += `${latexToText(a)}̄`;
        i = ia;
      } else if (name === 'left' || name === 'right' || name === 'displaystyle') {
        // скобки после \left( и \right) остаются как есть
      } else if (name === ',' || name === ';' || name === ':' || name === ' ' || name === 'quad' || name === 'qquad') {
        out += ' ';
      } else if (name === '!') {
        // отрицательный пробел — ничего
      } else if (name === '\\') {
        out += '\n';
      } else if (SYMBOLS[name]) {
        out += SYMBOLS[name];
        // «\gamma M0» → «γM0»: пробел после греческой буквы — только разделитель команды.
        if (/^\p{L}/u.test(SYMBOLS[name]) && src[i] === ' ' && /[A-Za-z]/.test(src[i + 1] ?? '')) i++;
      } else {
        out += name; // \% → %, \{ → {, неизвестная команда — её имя
      }
    } else if (c === '_') {
      const [a, ia] = readArg(src, i + 1);
      out += latexToText(a);
      i = ia;
    } else if (c === '^') {
      const [a, ia] = readArg(src, i + 1);
      const t = latexToText(a);
      out += [...t].every((ch) => SUPERSCRIPT[ch]) ? [...t].map((ch) => SUPERSCRIPT[ch]).join('') : `^${wrap(t)}`;
      i = ia;
    } else if (c === '{' || c === '}') {
      i++;
    } else {
      out += c;
      i++;
    }
  }
  return out;
}

/** Ответ ИИ для показа: формулы LaTeX → обычный текст. */
export function plainFormulas(text: string): string {
  // Формулы в $$…$$, $…$, \[…\], \(…\).
  let s = text.replace(/\$\$([\s\S]+?)\$\$|\\\[([\s\S]+?)\\\]|\\\(([\s\S]+?)\\\)|\$([^$\n]+?)\$/g, (_m, a, b, c, d) =>
    latexToText((a ?? b ?? c ?? d) as string).trim(),
  );
  // Обозначения без знаков $: V_{Ed}, \gamma_{M0}, N_{b,Rd}.
  s = s.replace(/\\[A-Za-z]+(?:_\{[^{}\n]*\}|_[A-Za-z0-9])?|[A-Za-zА-Яа-я]_\{[^{}\n]*\}/g, (m) => latexToText(m));
  return s;
}
