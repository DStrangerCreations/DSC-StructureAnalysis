/*!
 * DSC StructureAnalysis - analyse-engine v0.1
 * Structuuranalyse zonder AI: geen netwerk, geen externe libraries.
 *  - JavaScript / TypeScript: eigen tokenizer + haakjes-analyse
 *  - Python: inspringings-analyse
 */
(function (global) {
  'use strict';

  const VERSION = '0.1.0';

  const JS_KEYWORDS = new Set(['const', 'let', 'var', 'function', 'class', 'if', 'else', 'for', 'while', 'do',
    'switch', 'case', 'return', 'new', 'typeof', 'instanceof', 'import', 'export', 'from', 'default', 'extends',
    'static', 'async', 'await', 'yield', 'throw', 'try', 'catch', 'finally', 'break', 'continue', 'in', 'of',
    'this', 'super', 'null', 'true', 'false', 'void', 'delete', 'implements', 'interface', 'enum']);
  const JS_REGEX_AFTER = new Set(['return', 'typeof', 'instanceof', 'in', 'of', 'new', 'delete', 'void', 'throw',
    'case', 'do', 'else', 'yield', 'await']);
  const JS_OPS3 = new Set(['===', '!==', '...', '**=', '>>>', '<<=', '>>=']);
  const JS_OPS2 = new Set(['=>', '&&', '||', '??', '?.', '==', '!=', '<=', '>=', '++', '--', '+=', '-=', '*=',
    '/=', '**', '%=', '&=', '|=', '^=', '<<', '>>']);
  const CONTROL = new Set(['if', 'for', 'while', 'switch', 'catch', 'function', 'return', 'typeof', 'new', 'with',
    'super', 'import', 'require']);
  const STMT_KW = new Set(['const', 'let', 'var', 'function', 'class', 'export', 'import', 'return', 'if', 'for',
    'while', 'switch', 'try', 'throw']);
  const NODE_BUILTINS = new Set(['assert', 'async_hooks', 'buffer', 'child_process', 'cluster', 'console', 'crypto',
    'dgram', 'dns', 'events', 'fs', 'http', 'http2', 'https', 'inspector', 'module', 'net', 'os', 'path',
    'perf_hooks', 'process', 'punycode', 'querystring', 'readline', 'repl', 'stream', 'string_decoder', 'timers',
    'tls', 'tty', 'url', 'util', 'v8', 'vm', 'worker_threads', 'zlib']);
  const PY_STDLIB = new Set(['abc', 'argparse', 'array', 'ast', 'asyncio', 'base64', 'bisect', 'builtins', 'bz2',
    'calendar', 'cmd', 'codecs', 'collections', 'concurrent', 'configparser', 'contextlib', 'copy', 'csv',
    'dataclasses', 'datetime', 'decimal', 'difflib', 'email', 'enum', 'fnmatch', 'fractions', 'functools', 'gc',
    'getpass', 'glob', 'gzip', 'hashlib', 'heapq', 'hmac', 'html', 'http', 'importlib', 'inspect', 'io',
    'itertools', 'json', 'locale', 'logging', 'math', 'mimetypes', 'multiprocessing', 'operator', 'os', 'pathlib',
    'pickle', 'platform', 'pprint', 'queue', 'random', 're', 'secrets', 'select', 'shlex', 'shutil', 'signal',
    'socket', 'sqlite3', 'ssl', 'statistics', 'string', 'struct', 'subprocess', 'sys', 'tarfile', 'tempfile',
    'textwrap', 'threading', 'time', 'timeit', 'tkinter', 'traceback', 'types', 'typing', 'unittest', 'urllib',
    'uuid', 'warnings', 'weakref', 'webbrowser', 'xml', 'zipfile', 'zlib']);

  const isP = (t, v) => !!t && t.type === 'punct' && t.value === v;
  const isK = (t, v) => !!t && t.type === 'kw' && t.value === v;
  const isDecl = (t) => isK(t, 'const') || isK(t, 'let') || isK(t, 'var');
  const round1 = (x) => Math.round(x * 10) / 10;

  // ---------- JavaScript / TypeScript: tokenizer ----------

  function regexAllowed(last) {
    if (!last) return true;
    if (last.type === 'punct') return last.value !== ')' && last.value !== ']' && last.value !== '}';
    if (last.type === 'kw') return JS_REGEX_AFTER.has(last.value);
    return false;
  }

  function tokenizeJS(src) {
    const T = [];
    const C = [];
    const n = src.length;
    let i = 0;
    let line = 1;
    let last = null;
    const push = (type, value, ln, endLn) => {
      last = { type, value, line: ln, endLine: endLn === undefined ? ln : endLn };
      T.push(last);
    };
    while (i < n) {
      const c = src[i];
      const d = src[i + 1];
      if (c === '\n') { line++; i++; continue; }
      if (c === ' ' || c === '\t' || c === '\r' || c === '\uFEFF') { i++; continue; }

      if (c === '/' && d === '/') {
        let j = src.indexOf('\n', i);
        if (j < 0) j = n;
        C.push({ line, endLine: line, type: 'regel', text: src.slice(i + 2, j).trim() });
        i = j;
        continue;
      }
      if (c === '/' && d === '*') {
        let j = src.indexOf('*/', i + 2);
        j = j < 0 ? n : j + 2;
        const chunk = src.slice(i, j);
        const startLine = line;
        for (let k = 0; k < chunk.length; k++) if (chunk[k] === '\n') line++;
        const text = chunk.replace(/^\/\*+|\*+\/$/g, '')
          .split('\n').map((s) => s.trim().replace(/^\*\s?/, '')).join(' ').trim();
        C.push({ line: startLine, endLine: line, type: 'blok', text });
        i = j;
        continue;
      }
      if (c === '"' || c === "'") {
        let j = i + 1;
        while (j < n && src[j] !== c && src[j] !== '\n') {
          if (src[j] === '\\') j++;
          j++;
        }
        push('str', src.slice(i + 1, Math.min(j, n)), line);
        i = (j < n && src[j] === c) ? j + 1 : j;
        continue;
      }
      if (c === '`') {
        const startLine = line;
        let j = i + 1;
        while (j < n && src[j] !== '`') {
          if (src[j] === '\\') {
            if (src[j + 1] === '\n') line++;
            j += 2;
            continue;
          }
          if (src[j] === '\n') line++;
          j++;
        }
        push('str', src.slice(i + 1, j), startLine, line);
        i = j + 1;
        continue;
      }
      if (c === '/' && regexAllowed(last)) {
        let j = i + 1;
        let inClass = false;
        while (j < n && src[j] !== '\n') {
          const ch = src[j];
          if (ch === '\\') { j += 2; continue; }
          if (ch === '[') inClass = true;
          else if (ch === ']') inClass = false;
          else if (ch === '/' && !inClass) break;
          j++;
        }
        if (src[j] === '/') {
          j++;
          while (j < n && /[a-z]/i.test(src[j])) j++;
          push('regex', src.slice(i, j), line);
          i = j;
        } else {
          push('punct', '/', line);
          i = i + 1;
        }
        continue;
      }
      if ((c >= '0' && c <= '9') || (c === '.' && d >= '0' && d <= '9')) {
        let j = i + 1;
        while (j < n && /[0-9A-Za-z_.]/.test(src[j])) j++;
        push('num', src.slice(i, j), line);
        i = j;
        continue;
      }
      if (/[A-Za-z_$]/.test(c) || c > '\u007f') {
        let j = i + 1;
        while (j < n && (/[\w$]/.test(src[j]) || src[j] > '\u007f')) j++;
        const w = src.slice(i, j);
        push(JS_KEYWORDS.has(w) ? 'kw' : 'id', w, line);
        i = j;
        continue;
      }
      const three = src.slice(i, i + 3);
      const two = src.slice(i, i + 2);
      const op = JS_OPS3.has(three) ? three : (JS_OPS2.has(two) ? two : c);
      push('punct', op, line);
      i += op.length;
    }
    return { T, C };
  }

  // Index van het bijpassende haakje (of -1)
  function pairIndex(T) {
    const m = new Array(T.length).fill(-1);
    const st = [];
    const OPEN = new Set(['(', '[', '{']);
    const CLOSE = new Set([')', ']', '}']);
    T.forEach((t, i) => {
      if (t.type !== 'punct') return;
      if (OPEN.has(t.value)) st.push(i);
      else if (CLOSE.has(t.value)) {
        const o = st.pop();
        if (o !== undefined) { m[o] = i; m[i] = o; }
      }
    });
    return m;
  }

  // Haakjesdiepte per token (openers en bijpassende sluiters delen dezelfde diepte)
  function depthsOf(T) {
    const d = new Array(T.length);
    let depth = 0;
    for (let i = 0; i < T.length; i++) {
      const t = T[i];
      if (t.type === 'punct' && (t.value === ')' || t.value === ']' || t.value === '}')) depth = Math.max(0, depth - 1);
      d[i] = depth;
      if (t.type === 'punct' && (t.value === '(' || t.value === '[' || t.value === '{')) depth++;
    }
    return d;
  }

  function classifyJS(spec) {
    if (spec.startsWith('.') || spec.startsWith('/')) return { kind: 'lokaal', url: null };
    const bare = spec.replace(/^node:/, '');
    const top = bare.split('/')[0];
    if (spec.startsWith('node:') || NODE_BUILTINS.has(top)) {
      return { kind: 'node', url: 'https://nodejs.org/api/' + top + '.html' };
    }
    const parts = bare.split('/');
    const pkg = bare.startsWith('@') ? parts.slice(0, 2).join('/') : parts[0];
    return { kind: 'npm', url: 'https://www.npmjs.com/package/' + encodeURI(pkg) };
  }

  function makeImport(spec, names, line, form) {
    const c = classifyJS(spec);
    return { module: spec, names: names.filter(Boolean), line, form: form || 'statisch', kind: c.kind, url: c.url };
  }

  function analyzeJS(src) {
    const { T, C } = tokenizeJS(src);
    const M = pairIndex(T);
    const D = depthsOf(T);
    const exportedAt = (i) => isK(T[i - 1], 'export') || isK(T[i - 2], 'export');

    const findBody = (k, limit) => {
      const lim = limit || 80;
      for (let j = k; j < T.length && j < k + lim; j++) {
        if (isP(T[j], '{')) return j;
        if (isP(T[j], ';') || isP(T[j], '}') || isP(T[j], '=>')) return -1;
      }
      return -1;
    };
    const nextParen = (k) => {
      for (let j = k; j < T.length && j < k + 4; j++) if (isP(T[j], '(')) return j;
      return -1;
    };
    const assignedName = (i) => (isP(T[i - 1], '=') && T[i - 2] && T[i - 2].type === 'id' && isDecl(T[i - 3]))
      ? T[i - 2].value : null;
    const exprEnd = (s) => {
      const d0 = D[s];
      let j = s + 1;
      for (; j < T.length; j++) {
        if (D[j] < d0) break;
        if (D[j] === d0 && (isP(T[j], ';') || isP(T[j], ','))) break;
        if (D[j] === d0 && T[j].line > T[j - 1].line && T[j].type === 'kw' && STMT_KW.has(T[j].value)) break;
      }
      return j - 1;
    };

    const funcs = [];
    const classes = [];
    const variables = [];
    const imports = [];

    for (let i = 0; i < T.length; i++) {
      const t = T[i];

      // function-declaraties en function-expressies met naam
      if (isK(t, 'function')) {
        let k = i + 1;
        if (isP(T[k], '*')) k++;
        let name = null;
        if (T[k] && (T[k].type === 'id' || T[k].type === 'kw')) { name = T[k].value; k++; }
        if (!name) name = assignedName(i);
        if (!name) continue;
        const p = nextParen(k);
        if (p < 0 || M[p] < 0) continue;
        const open = findBody(M[p] + 1);
        if (open < 0 || M[open] < 0) continue;
        funcs.push({ name, kind: 'functie', tok: i, bodyStart: open, bodyEnd: M[open],
          line: t.line, endLine: T[M[open]].line, exported: exportedAt(i) });
        continue;
      }

      // arrow-functies: const naam = (...) => ... / const naam = x => ...
      if (t.type === 'id' && isP(T[i + 1], '=') && isDecl(T[i - 1])) {
        let k = i + 2;
        if (isK(T[k], 'async')) k++;
        let arrow = -1;
        if (isP(T[k], '(') && M[k] > 0) {
          const close = M[k];
          if (isP(T[close + 1], '=>')) arrow = close + 1;
          else if (isP(T[close + 1], ':')) {
            for (let j = close + 2; j < T.length && j < close + 25; j++) {
              if (isP(T[j], '=>')) { arrow = j; break; }
              if (isP(T[j], ';') || isP(T[j], '=')) break;
            }
          }
        } else if (T[k] && T[k].type === 'id' && isP(T[k + 1], '=>')) {
          arrow = k + 1;
        }
        if (arrow > 0) {
          const bodyStart = arrow + 1;
          const bodyEnd = isP(T[bodyStart], '{') ? M[bodyStart] : exprEnd(bodyStart);
          if (bodyEnd >= bodyStart) {
            funcs.push({ name: t.value, kind: 'arrow', tok: i, bodyStart, bodyEnd,
              line: t.line, endLine: T[bodyEnd].line, exported: exportedAt(i - 1) });
          }
        }
      }

      // classes
      if (isK(t, 'class') && T[i + 1] && T[i + 1].type === 'id') {
        const open = findBody(i + 2, 60);
        if (open > 0 && M[open] > 0) {
          classes.push({ name: T[i + 1].value, tok: i, bodyStart: open, bodyEnd: M[open],
            line: t.line, endLine: T[M[open]].line, exported: exportedAt(i), methods: [] });
        }
      }

      // imports
      if (isK(t, 'import')) {
        if (isP(T[i + 1], '(') && T[i + 2] && T[i + 2].type === 'str') {
          imports.push(makeImport(T[i + 2].value, [], t.line, 'dynamisch'));
          continue;
        }
        if (D[i] === 0 && !isP(T[i + 1], '.')) {
          let j = i + 1;
          const names = [];
          while (j < T.length && j < i + 40 && !isK(T[j], 'from') && T[j].type !== 'str') {
            if (T[j].type === 'id' && T[j].value !== 'type' && T[j].value !== 'as') names.push(T[j].value);
            j++;
          }
          if (T[j] && T[j].type === 'str') {
            imports.push(makeImport(T[j].value, names, t.line, 'statisch'));
          } else if (isK(T[j], 'from') && T[j + 1] && T[j + 1].type === 'str') {
            imports.push(makeImport(T[j + 1].value, names, t.line, 'statisch'));
          }
        }
        continue;
      }
      if (t.type === 'id' && t.value === 'require' && isP(T[i + 1], '(') && T[i + 2] && T[i + 2].type === 'str') {
        imports.push(makeImport(T[i + 2].value, [], t.line, 'require'));
      }

      // top-level variabelen
      if (isDecl(t) && D[i] === 0 && T[i + 1] && T[i + 1].type === 'id') {
        variables.push({ name: T[i + 1].value, kind: t.value, line: t.line, exported: exportedAt(i) });
      }
    }

    // methoden: id( ... ) { ... } direct in de class-body
    for (const c of classes) {
      const inner = D[c.bodyStart] + 1;
      for (let j = c.bodyStart + 1; j < c.bodyEnd; j++) {
        const t = T[j];
        if (D[j] !== inner) continue;
        if (!(t.type === 'id' || t.type === 'kw') || CONTROL.has(t.value) || !isP(T[j + 1], '(')) continue;
        if (isP(T[j - 1], '.') || isK(T[j - 1], 'new')) continue;
        const close = M[j + 1];
        if (close < 0) continue;
        const open = findBody(close + 1, 30);
        if (open < 0 || M[open] < 0) continue;
        funcs.push({ name: t.value, kind: 'methode', parent: c.name, tok: j, bodyStart: open, bodyEnd: M[open],
          line: t.line, endLine: T[M[open]].line, exported: c.exported });
        c.methods.push(t.value);
      }
    }

    // geneste functies: ouder = omsluitende functie
    for (const f of funcs) {
      if (f.parent) continue;
      let best = null;
      for (const g of funcs) {
        if (g === f) continue;
        if (g.bodyStart < f.tok && f.tok < g.bodyEnd && (!best || g.bodyStart > best.bodyStart)) best = g;
      }
      f.parent = best ? best.name : null;
    }

    // complexiteit en aanroepen per functie
    for (const f of funcs) {
      let cx = 1;
      const calls = new Set();
      for (let k = f.bodyStart; k <= f.bodyEnd; k++) {
        const t = T[k];
        if (t.type === 'kw' && (t.value === 'if' || t.value === 'for' || t.value === 'while' ||
            t.value === 'case' || t.value === 'catch')) {
          cx++;
        } else if (t.type === 'punct' && (t.value === '&&' || t.value === '||' || t.value === '??')) {
          cx++;
        } else if (isP(t, '?')) {
          const nx = T[k + 1];
          if (!(isP(nx, ':') || isP(nx, ',') || isP(nx, ')') || isP(nx, '?'))) cx++;
        }
        if (t.type === 'id' && isP(T[k + 1], '(')) calls.add(t.value);
      }
      f.complexity = cx;
      f.calls = [...calls];
    }

    // variabelen die een functie of class zijn, tellen niet dubbel
    const fnNames = new Set(funcs.filter((f) => f.kind !== 'methode').map((f) => f.name));
    const clsNames = new Set(classes.map((c) => c.name));
    const vars = variables.filter((v) => !fnNames.has(v.name) && !clsNames.has(v.name));

    const codeSet = new Set();
    T.forEach((t) => { for (let l = t.line; l <= t.endLine; l++) codeSet.add(l); });
    const commentSet = new Set();
    C.forEach((c) => { for (let l = c.line; l <= c.endLine; l++) commentSet.add(l); });

    return {
      funcs, classes, variables: vars, imports,
      comments: C.map((c) => ({ line: c.line, type: c.type, text: c.text })),
      codeSet, commentSet,
    };
  }

  // ---------- Python: inspringings-analyse ----------

  // Splitst elke regel in code (strings leeggemaakt) en commentaar
  function stripPy(src) {
    const lines = src.split('\n');
    const out = [];
    let state = null;
    for (const raw of lines) {
      let code = '';
      let comment = null;
      let i = 0;
      while (i < raw.length) {
        if (state) {
          const end = raw.indexOf(state, i);
          if (end < 0) {
            code += ' '.repeat(raw.length - i);
            i = raw.length;
          } else {
            code += ' '.repeat(end + 3 - i);
            i = end + 3;
            state = null;
          }
          continue;
        }
        const ch = raw[i];
        if (ch === '#') {
          comment = raw.slice(i + 1).trim();
          code += ' '.repeat(raw.length - i);
          break;
        }
        const tri = raw.slice(i, i + 3);
        if (tri === '"""' || tri === "'''") {
          state = tri;
          code += '   ';
          i += 3;
          continue;
        }
        if (ch === '"' || ch === "'") {
          let j = i + 1;
          while (j < raw.length && raw[j] !== ch) {
            if (raw[j] === '\\') j++;
            j++;
          }
          const closed = j < raw.length;
          const span = (closed ? j : raw.length) - i + 1;
          code += ch + ' '.repeat(Math.max(0, span - 2)) + (closed ? ch : '');
          i = closed ? j + 1 : raw.length;
          continue;
        }
        code += ch;
        i++;
      }
      out.push({ raw, code, comment });
    }
    return out;
  }

  function classifyPy(mod) {
    if (mod.startsWith('.')) return { kind: 'lokaal', url: null };
    const top = mod.split('.')[0];
    if (PY_STDLIB.has(top)) return { kind: 'stdlib', url: 'https://docs.python.org/3/library/' + top + '.html' };
    return { kind: 'pypi', url: 'https://pypi.org/project/' + encodeURIComponent(top) + '/' };
  }

  function analyzePy(src) {
    const L = stripPy(src);
    const indentOf = (s) => s.length - s.replace(/^\s+/, '').length;
    const blockEnd = (idx, ind) => {
      let last = idx;
      for (let j = idx + 1; j < L.length; j++) {
        const c = L[j].code;
        if (c.trim() === '') continue;
        if (indentOf(c) > ind) last = j;
        else break;
      }
      return last;
    };

    const defs = [];
    const classes = [];
    const reDef = /^(\s*)(async\s+)?def\s+([A-Za-z_]\w*)\s*\(/;
    const reCls = /^(\s*)class\s+([A-Za-z_]\w*)/;
    L.forEach((ln, idx) => {
      const c = ln.code;
      let m = c.match(reDef);
      if (m) {
        const ind = m[1].length;
        defs.push({ name: m[3], idx, ind, endIdx: blockEnd(idx, ind) });
        return;
      }
      m = c.match(reCls);
      if (m) {
        const ind = m[1].length;
        classes.push({ name: m[2], idx, ind, endIdx: blockEnd(idx, ind), methods: [] });
      }
    });

    const funcs = defs.map((d) => {
      let parentCls = null;
      let parentFn = null;
      for (const c of classes) {
        if (c.idx < d.idx && d.idx <= c.endIdx && d.ind > c.ind) parentCls = c;
      }
      for (const o of defs) {
        if (o !== d && o.idx < d.idx && d.idx <= o.endIdx && d.ind > o.ind && (!parentFn || o.idx > parentFn.idx)) {
          parentFn = o;
        }
      }
      const isMethod = parentCls && (!parentFn || parentFn.idx < parentCls.idx);
      const bodyText = L.slice(d.idx + 1, d.endIdx + 1).map((x) => x.code).join('\n');
      const cxMatches = bodyText.match(/\b(if|elif|for|while|except|case)\b|\b(and|or)\b/g) || [];
      const calls = new Set();
      const re = /([A-Za-z_]\w*)\s*\(/g;
      let m;
      while ((m = re.exec(bodyText))) calls.add(m[1]);
      return {
        name: d.name,
        kind: isMethod ? 'methode' : 'functie',
        parent: isMethod ? parentCls.name : (parentFn ? parentFn.name : null),
        tok: d.idx,
        line: d.idx + 1,
        endLine: d.endIdx + 1,
        complexity: 1 + cxMatches.length,
        calls: [...calls],
        exported: !d.name.startsWith('_'),
        _cls: isMethod ? parentCls : null,
      };
    });
    funcs.forEach((f) => { if (f._cls) f._cls.methods.push(f.name); });

    const imports = [];
    L.forEach((ln, idx) => {
      const c = ln.code;
      let m = c.match(/^\s*from\s+([\w.]+)\s+import\s+(.+?)\s*$/);
      if (m) {
        const names = m[2].replace(/[()]/g, '').split(',')
          .map((s) => s.trim().split(/\s+as\s+/)[0]).filter(Boolean);
        imports.push(makePyImport(m[1], names, idx + 1));
        return;
      }
      m = c.match(/^\s*import\s+(.+?)\s*$/);
      if (m) {
        m[1].split(',').map((s) => s.trim().split(/\s+as\s+/)[0]).filter(Boolean)
          .forEach((mod) => imports.push(makePyImport(mod, [], idx + 1)));
      }
    });

    const variables = [];
    L.forEach((ln, idx) => {
      const m = ln.code.match(/^([A-Za-z_]\w*)\s*(?::[^=]+)?=(?!=)/);
      if (m) variables.push({ name: m[1], kind: 'module', line: idx + 1, exported: !m[1].startsWith('_') });
    });

    const comments = [];
    const codeSet = new Set();
    const commentSet = new Set();
    L.forEach((ln, idx) => {
      const lineNo = idx + 1;
      if (ln.code.trim() !== '') codeSet.add(lineNo);
      if (ln.comment !== null) {
        commentSet.add(lineNo);
        comments.push({ line: lineNo, type: 'regel', text: ln.comment });
      }
    });

    return {
      funcs, classes: classes.map((c) => ({ name: c.name, line: c.idx + 1, endLine: c.endIdx + 1,
        methods: c.methods, exported: !c.name.startsWith('_') })),
      variables, imports, comments, codeSet, commentSet,
    };
  }

  function makePyImport(mod, names, line) {
    const c = classifyPy(mod);
    return { module: mod, names, line, form: 'statisch', kind: c.kind, url: c.url };
  }

  // ---------- Ongekende taal: alleen regelstatistieken ----------

  function analyzeUnknown(src) {
    const codeSet = new Set();
    const commentSet = new Set();
    const comments = [];
    src.split('\n').forEach((ln, idx) => {
      const t = ln.trim();
      if (!t) return;
      if (/^(\/\/|#|\/\*|\*)/.test(t)) {
        commentSet.add(idx + 1);
        comments.push({ line: idx + 1, type: 'regel', text: t.replace(/^(\/\/|#)\s?/, '') });
      } else {
        codeSet.add(idx + 1);
      }
    });
    return { funcs: [], classes: [], variables: [], imports: [], comments, codeSet, commentSet };
  }

  // ---------- Gemeenschappelijk ----------

  function buildEdges(funcs) {
    const byName = new Map();
    funcs.forEach((f) => {
      if (!byName.has(f.name)) byName.set(f.name, []);
      byName.get(f.name).push(f);
    });
    const edges = [];
    const seen = new Set();
    for (const f of funcs) {
      for (const name of f.calls) {
        for (const g of (byName.get(name) || [])) {
          if (g.id === f.id) continue;
          const key = f.id + '>' + g.id;
          if (seen.has(key)) continue;
          seen.add(key);
          edges.push({ from: f.id, to: g.id });
        }
      }
    }
    return edges;
  }

  function finish(p) {
    const funcs = p.funcs;
    funcs.forEach((f, i) => { f.id = i; });
    const edges = buildEdges(funcs);
    const code = p.codeSet.size;
    let commentOnly = 0;
    p.commentSet.forEach((l) => { if (!p.codeSet.has(l)) commentOnly++; });
    const blank = Math.max(0, p.total - code - commentOnly);
    const cx = funcs.map((f) => f.complexity);
    const avg = cx.length ? round1(cx.reduce((a, b) => a + b, 0) / cx.length) : 0;
    const max = cx.length ? Math.max(...cx) : 0;
    const methods = funcs.filter((f) => f.kind === 'methode').length;
    return {
      language: p.language,
      supported: p.supported,
      summary: {
        lines: { total: p.total, code, comment: commentOnly, blank },
        functions: funcs.length - methods,
        methods,
        classes: p.classes.length,
        variables: p.variables.length,
        imports: p.imports.length,
        comments: p.comments.length,
        avgComplexity: avg,
        maxComplexity: max,
      },
      functions: funcs.map((f) => ({
        id: f.id, name: f.name, kind: f.kind, parent: f.parent || null,
        line: f.line, endLine: f.endLine, lines: f.endLine - f.line + 1,
        complexity: f.complexity, exported: !!f.exported,
      })),
      classes: p.classes,
      variables: p.variables,
      imports: p.imports,
      comments: p.comments,
      edges,
    };
  }

  function detectLanguage(src, filename) {
    const f = String(filename || '').toLowerCase();
    if (/\.(tsx?|mts|cts)$/.test(f)) return 'typescript';
    if (/\.(jsx?|mjs|cjs)$/.test(f)) return 'javascript';
    if (/\.py$/.test(f)) return 'python';
    const s = String(src || '').slice(0, 5000);
    const py = (/^\s*def \w+\(.*\)\s*:\s*$/m.test(s) ? 2 : 0) +
      (/^\s*class \w+.*:\s*$/m.test(s) ? 2 : 0) +
      (/^\s*(from \S+ )?import \w+/m.test(s) && !/;\s*$/m.test(s) ? 1 : 0);
    const js = (/\b(const|let|var|function)\b/.test(s) ? 2 : 0) +
      (/=>/.test(s) ? 1 : 0) +
      (/;\s*$/m.test(s) ? 1 : 0) +
      (/\brequire\(|\bimport .+ from\b/.test(s) ? 2 : 0);
    const ts = /:\s*(string|number|boolean|any|void)\b|\binterface \w+|\btype \w+\s*=/.test(s) ? 3 : 0;
    if (py === 0 && js === 0) return 'unknown';
    if (py > js) return 'python';
    return ts > 0 ? 'typescript' : 'javascript';
  }

  function analyze(src, opts) {
    const o = opts || {};
    const text = String(src || '').replace(/\r\n?/g, '\n');
    const language = (o.language && o.language !== 'auto') ? o.language : detectLanguage(text, o.filename);
    let parts;
    if (language === 'javascript' || language === 'typescript') parts = analyzeJS(text);
    else if (language === 'python') parts = analyzePy(text);
    else parts = analyzeUnknown(text);
    parts.total = text.split('\n').length;
    parts.language = language;
    parts.supported = language === 'javascript' || language === 'typescript' || language === 'python';
    return finish(parts);
  }

  // ---------- Voorbeelden ----------

  const samples = {
    javascript: [
      "// Voorbeeld: een kleine winkelwagen",
      "import fs from 'node:fs';",
      "import { format } from 'date-fns';",
      "const { v4: uuid } = require('uuid');",
      "import { helper } from './utils/helper.js';",
      "",
      "const TAX = 0.21;",
      "export let cartCount = 0;",
      "",
      "/**",
      " * Berekent het totaal van de winkelwagen.",
      " */",
      "export function calculateTotal(items) {",
      "  let total = 0;",
      "  for (const item of items) {",
      "    if (item.qty > 0 && item.price) { // geen negatieve aantallen",
      "      total += applyDiscount(item) * item.qty;",
      "    }",
      "  }",
      "  return roundCents(total * (1 + TAX));",
      "}",
      "",
      "function applyDiscount(item) {",
      "  return item.onSale ? item.price * 0.9 : item.price;",
      "}",
      "",
      "const roundCents = (value) => Math.round(value * 100) / 100;",
      "",
      "class Cart {",
      "  constructor() {",
      "    this.items = [];",
      "  }",
      "  add(item) {",
      "    this.items.push({ ...item, id: uuid() });",
      "    cartCount++;",
      "  }",
      "  checkout() {",
      "    const total = calculateTotal(this.items);",
      "    fs.writeFileSync('receipt.txt', format(new Date(), 'yyyy') + total);",
      "    return total;",
      "  }",
      "}",
    ].join('\n'),
    python: [
      '"""Voorbeeld: eenvoudige orderverwerking."""',
      'import os',
      'import json',
      'from datetime import datetime',
      'from .models import Order  # lokaal model',
      '',
      'TAX_RATE = 0.21',
      'ORDER_COUNT = 0',
      '',
      'def load_orders(path):',
      '    # Lees alle orders uit een JSON-bestand',
      '    if not os.path.exists(path):',
      '        return []',
      '    with open(path) as f:',
      '        return [Order(**o) for o in json.load(f)]',
      '',
      'def total_price(orders):',
      '    total = 0',
      '    for order in orders:',
      '        if order.paid and order.amount > 0 or order.gift:',
      '            total += order.amount',
      '    return apply_tax(total)',
      '',
      'def apply_tax(amount):',
      '    return round(amount * (1 + TAX_RATE), 2)',
      '',
      'class OrderService:',
      '    def __init__(self, path):',
      '        self.path = path',
      '',
      '    def report(self):',
      '        orders = load_orders(self.path)',
      '        stamp = datetime.now().isoformat()',
      '        return {"total": total_price(orders), "at": stamp}',
    ].join('\n'),
  };

  global.DSCAnalyzer = { version: VERSION, analyze, detectLanguage, samples };
  if (typeof module !== 'undefined' && module.exports) module.exports = global.DSCAnalyzer;
})(typeof window !== 'undefined' ? window : globalThis);
