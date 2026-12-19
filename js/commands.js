/*
 * Comandos de Linux simulados
 * ---------------------------
 * ET.builtins  -> órdenes internas de bash (cd, export, history...)
 * ET.commands  -> programas que "viven" en /usr/bin (ls, cat, grep...)
 *
 * Cada comando recibe un contexto (ver Shell.makeContext) y devuelve
 * su código de salida (0 = éxito), igual que en un Linux real.
 */
(function (ET) {
    'use strict';

    const VFS = ET.VFS;
    const FsError = VFS.FsError;

    /* =====================================================================
     * Utilidades
     * ===================================================================== */

    const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
    const DAYS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];

    const pad2 = n => String(n).padStart(2, '0');

    function errMsg(e) {
        if (e instanceof FsError) return e.message;
        throw e;
    }

    function splitLines(text) {
        if (text === '' || text === null || text === undefined) return [];
        const lines = String(text).split('\n');
        if (lines[lines.length - 1] === '') lines.pop();
        return lines;
    }

    const joinLines = lines => lines.map(l => l + '\n').join('');

    function escapeRegex(s) {
        return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    }

    function usageError(ctx, text) {
        ctx.err(`${ctx.name}: ${text}\nPruebe '${ctx.name} --help' para más información.\n`);
        return null;
    }

    /**
     * Analizador de opciones al estilo GNU: -la, -n 5, -n5, --all, --
     *   flags:  letras sin valor
     *   valued: letras que esperan un valor
     *   long:   { 'nombre-largo': 'letra' }
     *   numeric: acepta -5 como -n 5 (head/tail)
     */
    function parseArgs(ctx, { flags = '', valued = '', long = {}, numeric = false } = {}) {
        const opts = {};
        const operands = [];
        const args = ctx.args;
        for (let i = 0; i < args.length; i++) {
            const a = args[i];
            if (a === '--') { operands.push(...args.slice(i + 1)); break; }
            if (a.startsWith('--') && a.length > 2) {
                const eq = a.indexOf('=');
                const key = eq >= 0 ? a.slice(2, eq) : a.slice(2);
                const letter = long[key];
                if (letter === undefined) return usageError(ctx, `opción no reconocida '${a}'`);
                if (valued.includes(letter)) {
                    const val = eq >= 0 ? a.slice(eq + 1) : args[++i];
                    if (val === undefined) return usageError(ctx, `la opción '--${key}' requiere un argumento`);
                    opts[letter] = val;
                } else {
                    opts[letter] = true;
                }
                continue;
            }
            if (numeric && /^-\d+$/.test(a)) { opts.n = a.slice(1); continue; }
            if (a.startsWith('-') && a.length > 1) {
                for (let j = 1; j < a.length; j++) {
                    const f = a[j];
                    if (valued.includes(f)) {
                        const rest = a.slice(j + 1);
                        const val = rest !== '' ? rest : args[++i];
                        if (val === undefined) return usageError(ctx, `la opción requiere un argumento -- '${f}'`);
                        opts[f] = val;
                        break;
                    }
                    if (flags.includes(f)) { opts[f] = true; continue; }
                    return usageError(ctx, `opción inválida -- '${f}'`);
                }
                continue;
            }
            operands.push(a);
        }
        return { opts, operands };
    }

    /**
     * Lee las entradas de un comando de texto: archivos o, si no hay,
     * la entrada estándar (lo que llega por una tubería).
     */
    function readInputs(ctx, operands) {
        const inputs = [];
        let status = 0;
        if (operands.length === 0) {
            if (ctx.stdin === null || ctx.stdin === undefined) {
                ctx.err(`${ctx.name}: falta el nombre de un archivo\n`);
                if (ctx.io.isTTY) {
                    ctx.io.out(`  (consejo: '${ctx.name} archivo' o envíale datos con una tubería: comando | ${ctx.name})\n`, 'info');
                }
                return { inputs, status: 1, missing: true };
            }
            inputs.push({ name: '-', content: ctx.stdin });
            return { inputs, status };
        }
        for (const op of operands) {
            if (op === '-') {
                inputs.push({ name: '-', content: ctx.stdin || '' });
                continue;
            }
            try {
                const parts = ctx.resolve(op);
                const content = ctx.fs.readFile(parts, ctx.user);
                inputs.push({ name: op, content, node: ctx.fs.node(parts) });
            } catch (e) {
                ctx.err(`${ctx.name}: ${op}: ${errMsg(e)}\n`);
                status = 1;
            }
        }
        return { inputs, status };
    }

    function fmtDate(ts) {
        const d = new Date(ts);
        const sixMonths = 182 * 24 * 3600 * 1000;
        const tail = Math.abs(Date.now() - ts) > sixMonths
            ? ' ' + d.getFullYear()
            : `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
        return `${MONTHS[d.getMonth()]} ${String(d.getDate()).padStart(2)} ${tail.padStart(5)}`;
    }

    function humanSize(bytes) {
        if (bytes < 1024) return String(bytes);
        const units = ['K', 'M', 'G', 'T'];
        let v = bytes;
        let u = -1;
        do { v /= 1024; u++; } while (v >= 1024 && u < units.length - 1);
        return (v < 10 ? v.toFixed(1).replace('.', ',') : String(Math.ceil(v))) + units[u];
    }

    function colorFor(node) {
        if (node.type === 'dir') return 'dir';
        if (node.device) return 'dev';
        if (node.mode & 0o111) return 'exec';
        return null;
    }

    /** Distribuye nombres en columnas como hace `ls` en una terminal. */
    function printColumns(ctx, items) {
        if (!items.length) return;
        const width = Math.max(20, ctx.columns || 80);
        let layout = null;
        for (let cols = items.length; cols >= 1; cols--) {
            const rows = Math.ceil(items.length / cols);
            const realCols = Math.ceil(items.length / rows);
            const widths = [];
            for (let c = 0; c < realCols; c++) {
                const slice = items.slice(c * rows, (c + 1) * rows);
                widths.push(Math.max(...slice.map(it => it.text.length)));
            }
            const total = widths.reduce((a, b) => a + b, 0) + 2 * (realCols - 1);
            if (total <= width || cols === 1) {
                layout = { rows, widths };
                break;
            }
        }
        for (let r = 0; r < layout.rows; r++) {
            for (let c = 0; c < layout.widths.length; c++) {
                const it = items[c * layout.rows + r];
                if (!it) continue;
                const isLast = c === layout.widths.length - 1 || !items[(c + 1) * layout.rows + r];
                ctx.out(it.text, it.cls);
                if (!isLast) ctx.out(' '.repeat(layout.widths[c] - it.text.length + 2));
            }
            ctx.out('\n');
        }
    }

    function readPasswd(ctx) {
        const node = ctx.fs.node(['etc', 'passwd']);
        if (!node) return [];
        return splitLines(node.content).map(line => {
            const f = line.split(':');
            return { name: f[0], uid: Number(f[2]), gid: Number(f[3]), line };
        });
    }

    function groupsOf(user, fs) {
        const node = fs.node(['etc', 'group']);
        const groups = [];
        if (!node) return groups;
        splitLines(node.content).forEach(line => {
            const [name, , gid, members] = line.split(':');
            const list = (members || '').split(',').filter(Boolean);
            if (name === user || list.includes(user)) groups.push({ name, gid: Number(gid) });
        });
        return groups;
    }

    // Codificación base64 con soporte UTF-8 (funciona en navegador y Node)
    function b64encode(text) {
        const bytes = new TextEncoder().encode(text);
        let bin = '';
        bytes.forEach(b => { bin += String.fromCharCode(b); });
        return btoa(bin);
    }

    function b64decode(text) {
        const clean = text.replace(/\s+/g, '');
        if (!/^[A-Za-z0-9+/]*={0,2}$/.test(clean) || clean.length % 4 === 1) throw new Error('entrada inválida');
        const bin = atob(clean);
        const bytes = Uint8Array.from(bin, c => c.charCodeAt(0));
        return new TextDecoder().decode(bytes);
    }

    /* =====================================================================
     * Navegación
     * ===================================================================== */

    function cd(ctx) {
        const sh = ctx.sh;
        const args = ctx.args.filter(a => a !== '--');
        if (args.length > 1) {
            ctx.err('bash: cd: demasiados argumentos\n');
            return 1;
        }
        let target = args[0];
        if (target === undefined || target === '') target = sh.home;
        if (target === '-') {
            if (!sh.session.oldpwd) {
                ctx.err('bash: cd: OLDPWD no establecido\n');
                return 1;
            }
            target = sh.session.oldpwd;
            ctx.out(target + '\n');
        }
        const parts = ctx.resolve(target);
        let node;
        try {
            node = ctx.fs.lookup(parts, ctx.user);
        } catch (e) {
            ctx.err(`bash: cd: ${args[0]}: ${errMsg(e)}\n`);
            return 1;
        }
        if (node.type !== 'dir') {
            ctx.err(`bash: cd: ${args[0]}: No es un directorio\n`);
            if (ctx.io.isTTY) ctx.io.out(`  (consejo: '${args[0]}' es un archivo; para verlo usa 'cat ${args[0]}')\n`, 'info');
            return 1;
        }
        if (!ctx.fs.canExec(node, ctx.user)) {
            ctx.err(`bash: cd: ${args[0]}: Permiso denegado\n`);
            return 1;
        }
        sh.session.oldpwd = sh.cwdString;
        sh.cwd = parts;
        sh.env.OLDPWD = sh.session.oldpwd;
        return 0;
    }

    function pwd(ctx) {
        ctx.out(ctx.sh.cwdString + '\n');
        return 0;
    }

    function ls(ctx) {
        const p = parseArgs(ctx, {
            flags: 'alhAR1dFrtS',
            long: {
                all: 'a', 'almost-all': 'A', 'human-readable': 'h', recursive: 'R',
                directory: 'd', classify: 'F', reverse: 'r'
            }
        });
        if (!p) return 2;
        const o = p.opts;
        const targets = p.operands.length ? p.operands : ['.'];
        const oneLine = o['1'] || !ctx.isTTY;
        let status = 0;
        const fileEntries = [];
        const dirTargets = [];

        for (const t of targets) {
            const parts = ctx.resolve(t);
            let node;
            try {
                node = ctx.fs.lookup(parts, ctx.user);
            } catch (e) {
                ctx.err(`ls: no se puede acceder a '${t}': ${errMsg(e)}\n`);
                status = 2;
                continue;
            }
            if (node.type === 'dir' && !o.d) dirTargets.push({ display: t, parts, node });
            else fileEntries.push({ name: t, node, parts });
        }

        const sortEntries = entries => {
            entries.sort((a, b) => {
                if (o.t) return b.node.mtime - a.node.mtime;
                if (o.S) return VFS.size(b.node) - VFS.size(a.node);
                return a.name.replace(/^\.+/, '').localeCompare(b.name.replace(/^\.+/, ''), 'es', { sensitivity: 'base' }) ||
                    a.name.localeCompare(b.name);
            });
            if (o.r) entries.reverse();
            return entries;
        };

        const suffix = node => {
            if (!o.F) return '';
            if (node.type === 'dir') return '/';
            if (node.mode & 0o111) return '*';
            return '';
        };

        const printEntries = (entries, withTotal) => {
            if (o.l) {
                const rows = entries.map(e => {
                    const n = e.node;
                    const links = n.type === 'dir'
                        ? 2 + Object.values(n.children).filter(c => c.type === 'dir').length
                        : 1;
                    const size = VFS.size(n);
                    return {
                        mode: VFS.modeString(n),
                        links: String(links),
                        owner: n.owner,
                        group: n.owner,
                        size: o.h ? humanSize(size) : String(size),
                        date: fmtDate(n.mtime),
                        name: e.name,
                        node: n,
                        blocks: n.type === 'dir' ? 4 : Math.ceil(size / 4096) * 4
                    };
                });
                if (withTotal) {
                    const total = rows.reduce((s, r) => s + r.blocks, 0);
                    ctx.out(`total ${o.h ? humanSize(total * 1024) : total}\n`);
                }
                const w = key => Math.max(0, ...rows.map(r => r[key].length));
                const wl = w('links'), wo = w('owner'), wg = w('group'), ws = w('size');
                rows.forEach(r => {
                    ctx.out(`${r.mode} ${r.links.padStart(wl)} ${r.owner.padEnd(wo)} ${r.group.padEnd(wg)} ${r.size.padStart(ws)} ${r.date} `);
                    ctx.out(r.name, ctx.isTTY ? colorFor(r.node) : null);
                    ctx.out(suffix(r.node) + '\n');
                });
                return;
            }
            if (oneLine) {
                entries.forEach(e => {
                    ctx.out(e.name, ctx.isTTY ? colorFor(e.node) : null);
                    ctx.out(suffix(e.node) + '\n');
                });
                return;
            }
            printColumns(ctx, entries.map(e => ({
                text: e.name + suffix(e.node),
                cls: colorFor(e.node)
            })));
        };

        if (fileEntries.length) printEntries(sortEntries(fileEntries), false);

        const showHeaders = targets.length > 1 || o.R;
        let first = fileEntries.length === 0;

        const listDir = (display, parts, node) => {
            if (!first) ctx.out('\n');
            first = false;
            if (showHeaders) ctx.out(`${display}:\n`);
            let entries;
            try {
                entries = ctx.fs.list(parts, ctx.user).map(([name, n]) => ({ name, node: n, parts: [...parts, name] }));
            } catch (e) {
                ctx.err(`ls: no se puede abrir el directorio '${display}': ${errMsg(e)}\n`);
                status = 2;
                return;
            }
            if (!o.a && !o.A) entries = entries.filter(e => !e.name.startsWith('.'));
            sortEntries(entries);
            if (o.a) {
                const parent = ctx.fs.node(parts.slice(0, -1)) || node;
                entries.unshift({ name: '.', node }, { name: '..', node: parent });
            }
            printEntries(entries, true);
            if (o.R) {
                entries
                    .filter(e => e.name !== '.' && e.name !== '..' && e.node.type === 'dir')
                    .forEach(e => {
                        const sub = display.endsWith('/') ? display + e.name : `${display}/${e.name}`;
                        listDir(sub, e.parts, e.node);
                    });
            }
        };

        dirTargets.forEach(d => listDir(d.display, d.parts, d.node));
        return status;
    }

    function tree(ctx) {
        const p = parseArgs(ctx, { flags: 'adf', valued: 'L', long: { all: 'a' } });
        if (!p) return 1;
        const o = p.opts;
        const maxLevel = o.L !== undefined ? Number(o.L) : Infinity;
        if (o.L !== undefined && (!Number.isInteger(maxLevel) || maxLevel < 1)) {
            ctx.err('tree: nivel inválido, debe ser mayor que 0.\n');
            return 1;
        }
        const targets = p.operands.length ? p.operands : ['.'];
        let dirs = 0;
        let files = 0;
        let status = 0;

        const walk = (node, parts, prefix, depth) => {
            let names = Object.keys(node.children).sort((a, b) => a.localeCompare(b, 'es'));
            if (!o.a) names = names.filter(n => !n.startsWith('.'));
            if (o.d) names = names.filter(n => node.children[n].type === 'dir');
            names.forEach((name, i) => {
                const child = node.children[name];
                const last = i === names.length - 1;
                ctx.out(prefix + (last ? '└── ' : '├── '));
                ctx.out(o.f ? VFS.join([...parts, name]) : name, ctx.isTTY ? colorFor(child) : null);
                if (child.type === 'dir') {
                    dirs++;
                    if (!ctx.fs.canRead(child, ctx.user) || !ctx.fs.canExec(child, ctx.user)) {
                        ctx.out('  [error al abrir el directorio]\n');
                        return;
                    }
                    ctx.out('\n');
                    if (depth + 1 < maxLevel) walk(child, [...parts, name], prefix + (last ? '    ' : '│   '), depth + 1);
                } else {
                    files++;
                    ctx.out('\n');
                }
            });
        };

        targets.forEach(t => {
            const parts = ctx.resolve(t);
            let node;
            try {
                node = ctx.fs.lookup(parts, ctx.user);
            } catch (e) {
                ctx.out(`${t}  [error al abrir el directorio]\n`);
                status = 2;
                return;
            }
            if (node.type !== 'dir') {
                ctx.out(`${t}  [error al abrir el directorio]\n`);
                status = 2;
                return;
            }
            ctx.out(t, ctx.isTTY ? 'dir' : null);
            if (!ctx.fs.canRead(node, ctx.user)) {
                ctx.out('  [error al abrir el directorio]\n');
                return;
            }
            ctx.out('\n');
            walk(node, parts, '', 0);
        });
        const plural = (n, s, pl) => `${n} ${n === 1 ? s : pl}`;
        ctx.out(`\n${plural(dirs, 'directorio', 'directorios')}${o.d ? '' : ', ' + plural(files, 'archivo', 'archivos')}\n`);
        return status;
    }

    /* =====================================================================
     * Ver archivos
     * ===================================================================== */

    function cat(ctx) {
        const p = parseArgs(ctx, { flags: 'nAE', long: { number: 'n' } });
        if (!p) return 1;
        const { inputs, status } = readInputs(ctx, p.operands);
        let lineNo = 1;
        inputs.forEach(input => {
            if (p.opts.n) {
                splitLines(input.content).forEach(line => {
                    ctx.out(`${String(lineNo++).padStart(6)}\t${line}\n`);
                });
            } else {
                ctx.out(input.content);
            }
        });
        return status;
    }

    function less(ctx) {
        const p = parseArgs(ctx, { flags: 'NSR' });
        if (!p) return 1;
        if (!p.operands.length && (ctx.stdin === null || ctx.stdin === undefined)) {
            ctx.err(`${ctx.name}: falta el nombre de un archivo\n`);
            return 1;
        }
        const { inputs, status } = readInputs(ctx, p.operands);
        inputs.forEach(input => ctx.out(input.content));
        if (ctx.isTTY && inputs.length) {
            ctx.io.out(`(${ctx.name}: en esta terminal se muestra el archivo completo; en un Linux real te moverías con las flechas y saldrías con q)\n`, 'info');
        }
        return status;
    }

    function headTail(ctx, isTail) {
        const p = parseArgs(ctx, { flags: 'qvf', valued: 'n', numeric: true, long: { lines: 'n', quiet: 'q', follow: 'f' } });
        if (!p) return 1;
        let spec = p.opts.n !== undefined ? String(p.opts.n) : '10';
        const fromStart = isTail && spec.startsWith('+');
        const n = parseInt(spec.replace(/^[+-]/, ''), 10);
        if (Number.isNaN(n)) {
            ctx.err(`${ctx.name}: número de líneas inválido: '${spec}'\n`);
            return 1;
        }
        const { inputs, status } = readInputs(ctx, p.operands);
        const multiple = inputs.length > 1 && !p.opts.q;
        inputs.forEach((input, i) => {
            if (multiple) ctx.out(`${i > 0 ? '\n' : ''}==> ${input.name === '-' ? 'entrada estándar' : input.name} <==\n`);
            const lines = splitLines(input.content);
            let selected;
            if (!isTail) selected = spec.startsWith('-') ? lines.slice(0, Math.max(0, lines.length - n)) : lines.slice(0, n);
            else if (fromStart) selected = lines.slice(Math.max(0, n - 1));
            else selected = n === 0 ? [] : lines.slice(-n);
            ctx.out(joinLines(selected));
        });
        if (isTail && p.opts.f && ctx.isTTY) {
            ctx.io.out('(tail -f: en esta simulación no llegan líneas nuevas, así que termina aquí)\n', 'info');
        }
        return status;
    }

    const head = ctx => headTail(ctx, false);
    const tail = ctx => headTail(ctx, true);

    function wc(ctx) {
        const p = parseArgs(ctx, { flags: 'lwcm', long: { lines: 'l', words: 'w', bytes: 'c', chars: 'm' } });
        if (!p) return 1;
        const o = p.opts;
        const all = !o.l && !o.w && !o.c && !o.m;
        const { inputs, status } = readInputs(ctx, p.operands);
        if (!inputs.length) return status;
        const rows = inputs.map(input => {
            const text = input.content;
            return {
                name: input.name === '-' ? '' : input.name,
                l: (text.match(/\n/g) || []).length,
                w: text.split(/\s+/).filter(Boolean).length,
                c: VFS.byteLength(text),
                m: [...text].length
            };
        });
        if (rows.length > 1) {
            rows.push(['l', 'w', 'c', 'm'].reduce((acc, k) => {
                acc[k] = rows.reduce((s, r) => s + r[k], 0);
                return acc;
            }, { name: 'total' }));
        }
        const keys = all ? ['l', 'w', 'c'] : ['l', 'w', 'm', 'c'].filter(k => o[k]);
        const single = keys.length === 1 && rows.length === 1;
        const width = single ? 0 : Math.max(...rows.map(r => Math.max(...keys.map(k => String(r[k]).length))));
        rows.forEach(r => {
            const nums = keys.map(k => String(r[k]).padStart(width)).join(' ');
            ctx.out(nums + (r.name ? ' ' + r.name : '') + '\n');
        });
        return status;
    }

    function file(ctx) {
        if (!ctx.args.length) {
            ctx.err('Modo de empleo: file ARCHIVO...\n');
            return 1;
        }
        let status = 0;
        ctx.args.forEach(op => {
            let node;
            try {
                node = ctx.fs.lookup(ctx.resolve(op), ctx.user);
            } catch (e) {
                ctx.out(`${op}: no se puede abrir '${op}' (${errMsg(e)})\n`);
                status = 1;
                return;
            }
            let type;
            if (node.type === 'dir') type = 'directorio';
            else if (node.device) type = 'archivo especial de caracteres (dispositivo)';
            else if (!ctx.fs.canRead(node, ctx.user)) type = `no se puede abrir '${op}' (Permiso denegado)`;
            else if (node.program && node.binary !== false && !/^#!/.test(node.content)) type = 'ejecutable ELF de 64 bits, x86-64, enlazado dinámicamente';
            else if (/\.png$/i.test(op) || node.content.startsWith('\u2030PNG') || node.content.startsWith('\x89PNG')) type = 'imagen PNG, 1280 x 720, 8 bits/color RGBA';
            else if (node.binary) type = 'datos binarios';
            else if (node.content === '') type = 'vacío';
            else {
                const utf8 = /[^\x00-\x7f]/.test(node.content);
                const enc = utf8 ? 'texto Unicode UTF-8' : 'texto ASCII';
                if (/^#!/.test(node.content)) type = `script de shell (bash), ${enc}${node.mode & 0o111 ? ', ejecutable' : ''}`;
                else type = enc;
            }
            ctx.out(`${op}: ${type}\n`);
        });
        return status;
    }

    /* =====================================================================
     * Buscar
     * ===================================================================== */

    function find(ctx) {
        const args = ctx.args;
        let i = 0;
        const starts = [];
        while (i < args.length && !args[i].startsWith('-') && args[i] !== '!' && args[i] !== '(') starts.push(args[i++]);
        if (!starts.length) starts.push('.');

        const groups = [[]];
        let negate = false;
        let maxdepth = Infinity;
        let mindepth = 0;
        const add = fn => {
            const neg = negate;
            negate = false;
            groups[groups.length - 1].push(neg ? x => !fn(x) : fn);
        };

        while (i < args.length) {
            const a = args[i++];
            const need = () => {
                if (i >= args.length) {
                    ctx.err(`find: falta un argumento para '${a}'\n`);
                    return null;
                }
                return args[i++];
            };
            switch (a) {
                case '-name':
                case '-iname': {
                    const pat = need();
                    if (pat === null) return 1;
                    const ic = a === '-iname';
                    add(x => ET.fnmatch(pat, x.name, ic));
                    break;
                }
                case '-path': {
                    const pat = need();
                    if (pat === null) return 1;
                    add(x => ET.fnmatch(pat, x.display));
                    break;
                }
                case '-type': {
                    const t = need();
                    if (t === null) return 1;
                    if (!['f', 'd'].includes(t)) {
                        ctx.err(`find: argumento desconocido para -type: ${t} (usa f para archivos o d para directorios)\n`);
                        return 1;
                    }
                    add(x => (t === 'd' ? x.node.type === 'dir' : x.node.type === 'file'));
                    break;
                }
                case '-maxdepth':
                case '-mindepth': {
                    const v = need();
                    if (v === null) return 1;
                    const n = Number(v);
                    if (!Number.isInteger(n) || n < 0) {
                        ctx.err(`find: ${a}: se esperaba un número entero positivo, no '${v}'\n`);
                        return 1;
                    }
                    if (a === '-maxdepth') maxdepth = n; else mindepth = n;
                    break;
                }
                case '-user': {
                    const u = need();
                    if (u === null) return 1;
                    add(x => x.node.owner === u);
                    break;
                }
                case '-empty':
                    add(x => (x.node.type === 'dir' ? Object.keys(x.node.children).length === 0 : x.node.content === ''));
                    break;
                case '-executable':
                    add(x => x.node.type === 'file' && ctx.fs.canExec(x.node, ctx.user));
                    break;
                case '-not':
                case '!':
                    negate = true;
                    break;
                case '-o':
                case '-or':
                    groups.push([]);
                    break;
                case '-a':
                case '-and':
                case '-print':
                    break;
                case '-exec':
                case '-execdir':
                case '-delete':
                case '-ok':
                    ctx.err(`find: la acción '${a}' no está disponible en esta terminal\n`);
                    if (ctx.io.isTTY) ctx.io.out('  (consejo: usa find solo para localizar y después trabaja con las rutas que muestra)\n', 'info');
                    return 1;
                default:
                    ctx.err(`find: predicado desconocido '${a}'\n`);
                    return 1;
            }
        }

        const matches = x => groups.some(g => g.every(fn => fn(x)));
        let status = 0;
        const join = (base, name) => (base.endsWith('/') ? base + name : `${base}/${name}`);

        const walk = (display, parts, node, depth) => {
            const name = depth === 0 ? (parts.length ? parts[parts.length - 1] : '/') : parts[parts.length - 1];
            if (depth >= mindepth && matches({ name, node, display })) ctx.out(display + '\n');
            if (node.type !== 'dir' || depth >= maxdepth) return;
            if (!ctx.fs.canRead(node, ctx.user) || !ctx.fs.canExec(node, ctx.user)) {
                ctx.err(`find: '${display}': Permiso denegado\n`);
                status = 1;
                return;
            }
            Object.keys(node.children).sort().forEach(child => {
                walk(join(display, child), [...parts, child], node.children[child], depth + 1);
            });
        };

        starts.forEach(s => {
            const parts = ctx.resolve(s);
            let node;
            try {
                node = ctx.fs.lookup(parts, ctx.user);
            } catch (e) {
                ctx.err(`find: '${s}': ${errMsg(e)}\n`);
                status = 1;
                return;
            }
            walk(s, parts, node, 0);
        });
        if (status !== 0 && ctx.io.isTTY && /Permiso denegado/.test(ctx.event.stderr) && ctx.event.stderrToTTY) {
            ctx.io.out("  (consejo: añade '2>/dev/null' al final para ocultar los errores de permisos)\n", 'info');
        }
        return status;
    }

    // Convierte una expresión regular básica (BRE, la de grep sin -E) a JavaScript
    function breToJs(p) {
        let out = '';
        for (let i = 0; i < p.length; i++) {
            const c = p[i];
            if (c === '\\' && i + 1 < p.length) {
                const n = p[i + 1];
                out += '|+?(){}'.includes(n) ? n : c + n;
                i++;
                continue;
            }
            out += '|+?(){}'.includes(c) ? '\\' + c : c;
        }
        return out;
    }

    function grep(ctx) {
        const p = parseArgs(ctx, {
            flags: 'ivnclrRowEFhHqsx',
            valued: 'e',
            long: {
                'ignore-case': 'i', 'invert-match': 'v', 'line-number': 'n', count: 'c',
                'files-with-matches': 'l', recursive: 'r', 'only-matching': 'o', 'word-regexp': 'w',
                'extended-regexp': 'E', 'fixed-strings': 'F', 'no-filename': 'h', 'with-filename': 'H',
                quiet: 'q', silent: 'q', 'no-messages': 's', 'line-regexp': 'x', regexp: 'e'
            }
        });
        if (!p) return 2;
        const o = p.opts;
        let pattern = o.e;
        let operands = p.operands;
        if (pattern === undefined) {
            if (!operands.length) {
                ctx.err("Modo de empleo: grep [OPCIÓN]... PATRÓN [ARCHIVO]...\nPruebe 'grep --help' para más información.\n");
                return 2;
            }
            pattern = operands[0];
            operands = operands.slice(1);
        }
        let src = o.F ? escapeRegex(pattern) : (o.E ? pattern : breToJs(pattern));
        if (o.w) src = `(?<![A-Za-z0-9_À-ÿ])(?:${src})(?![A-Za-z0-9_À-ÿ])`;
        if (o.x) src = `^(?:${src})$`;
        let re;
        try {
            re = new RegExp(src, o.i ? 'gi' : 'g');
        } catch (e) {
            ctx.err('grep: expresión regular inválida\n');
            return 2;
        }
        const recursive = o.r || o.R;
        let error = false;
        const sources = [];
        const err = text => { error = true; if (!o.s) ctx.err(text); };

        if (!operands.length) {
            if (recursive) operands = ['.'];
            else if (ctx.stdin === null || ctx.stdin === undefined) {
                ctx.err('grep: falta el archivo donde buscar\n');
                if (ctx.io.isTTY) ctx.io.out("  (consejo: 'grep patrón archivo', 'grep -r patrón carpeta' o 'comando | grep patrón')\n", 'info');
                return 2;
            } else sources.push({ display: '(entrada estándar)', content: ctx.stdin, stdin: true });
        }

        operands.forEach(op => {
            const parts = ctx.resolve(op);
            let node;
            try {
                node = ctx.fs.lookup(parts, ctx.user);
            } catch (e) {
                err(`grep: ${op}: ${errMsg(e)}\n`);
                return;
            }
            if (node.type === 'dir') {
                if (!recursive) {
                    err(`grep: ${op}: Es un directorio\n`);
                    return;
                }
                const walkDir = (display, dparts, dnode) => {
                    if (!ctx.fs.canRead(dnode, ctx.user) || !ctx.fs.canExec(dnode, ctx.user)) {
                        err(`grep: ${display}: Permiso denegado\n`);
                        return;
                    }
                    Object.keys(dnode.children).sort().forEach(name => {
                        const child = dnode.children[name];
                        const childDisplay = display.endsWith('/') ? display + name : `${display}/${name}`;
                        if (child.type === 'dir') walkDir(childDisplay, [...dparts, name], child);
                        else if (!child.device) sources.push({ display: childDisplay, parts: [...dparts, name] });
                    });
                };
                walkDir(op, parts, node);
            } else {
                sources.push({ display: op, parts });
            }
        });

        const showName = !o.h && (o.H || sources.length > 1 || recursive);
        const tty = ctx.isTTY;
        let anyMatch = false;

        for (const src2 of sources) {
            let content = src2.content;
            let node = null;
            if (!src2.stdin) {
                try {
                    content = ctx.fs.readFile(src2.parts, ctx.user);
                    node = ctx.fs.node(src2.parts);
                } catch (e) {
                    err(`grep: ${src2.display}: ${errMsg(e)}\n`);
                    continue;
                }
            }
            const lines = splitLines(content);
            let count = 0;
            const prefix = (num) => {
                if (showName) { ctx.out(src2.display, tty ? 'c-file' : null); ctx.out(':', tty ? 'c-sep' : null); }
                if (o.n) { ctx.out(String(num), tty ? 'c-num' : null); ctx.out(':', tty ? 'c-sep' : null); }
            };
            if (node && node.binary) {
                const hit = lines.some(l => { re.lastIndex = 0; return re.test(l) !== !!o.v; });
                if (hit) {
                    anyMatch = true;
                    if (o.q) return 0;
                    if (!o.c && !o.l) ctx.out(`grep: ${src2.display}: coincidencia en fichero binario\n`);
                    if (o.l) ctx.out(src2.display + '\n', tty ? 'c-file' : null);
                    if (o.c) { if (showName) ctx.out(src2.display + ':'); ctx.out('1\n'); }
                } else if (o.c) {
                    if (showName) ctx.out(src2.display + ':');
                    ctx.out('0\n');
                }
                continue;
            }
            for (let idx = 0; idx < lines.length; idx++) {
                const line = lines[idx];
                re.lastIndex = 0;
                const matched = re.test(line);
                if (matched === !!o.v) continue;
                count++;
                anyMatch = true;
                if (o.q) return 0;
                if (o.l || o.c) continue;
                if (o.o && !o.v) {
                    re.lastIndex = 0;
                    let m;
                    while ((m = re.exec(line)) !== null) {
                        if (m[0] === '') { re.lastIndex++; continue; }
                        prefix(idx + 1);
                        ctx.out(m[0], tty ? 'c-match' : null);
                        ctx.out('\n');
                    }
                    continue;
                }
                prefix(idx + 1);
                if (tty && !o.v) {
                    re.lastIndex = 0;
                    let last = 0;
                    let m;
                    while ((m = re.exec(line)) !== null) {
                        if (m[0] === '') { re.lastIndex++; continue; }
                        ctx.out(line.slice(last, m.index));
                        ctx.out(m[0], 'c-match');
                        last = m.index + m[0].length;
                    }
                    ctx.out(line.slice(last) + '\n');
                } else {
                    ctx.out(line + '\n');
                }
            }
            if (o.c) {
                if (showName) { ctx.out(src2.display, tty ? 'c-file' : null); ctx.out(':', tty ? 'c-sep' : null); }
                ctx.out(count + '\n');
            }
            if (o.l && count > 0) ctx.out(src2.display + '\n', tty ? 'c-file' : null);
        }
        if (o.q) return anyMatch ? 0 : (error ? 2 : 1);
        if (error) return 2;
        return anyMatch ? 0 : 1;
    }

    function which(ctx) {
        const names = ctx.args.filter(a => !a.startsWith('-'));
        if (!names.length) return 1;
        let status = 0;
        names.forEach(name => {
            if (name.includes('/')) {
                const node = ctx.fs.node(ctx.resolve(name));
                if (node && node.type === 'file' && ctx.fs.canExec(node, ctx.user)) ctx.out(name + '\n');
                else status = 1;
                return;
            }
            const found = ctx.sh.which(name, ctx.user);
            if (found) ctx.out(found.path + '\n');
            else {
                status = 1;
                if (ET.builtins[name] && ctx.io.isTTY) {
                    ctx.io.out(`  (${name} es una orden interna de bash, no un programa; prueba 'type ${name}')\n`, 'info');
                }
            }
        });
        return status;
    }

    /* =====================================================================
     * Crear, copiar, mover y borrar
     * ===================================================================== */

    function touch(ctx) {
        const p = parseArgs(ctx, { flags: 'acm' });
        if (!p) return 1;
        if (!p.operands.length) {
            ctx.err("touch: falta un operando\nPruebe 'touch --help' para más información.\n");
            return 1;
        }
        let status = 0;
        p.operands.forEach(op => {
            try {
                ctx.fs.touch(ctx.resolve(op), ctx.user);
            } catch (e) {
                ctx.err(`touch: no se puede efectuar 'touch' sobre '${op}': ${errMsg(e)}\n`);
                status = 1;
            }
        });
        return status;
    }

    function mkdir(ctx) {
        const p = parseArgs(ctx, { flags: 'pv', long: { parents: 'p', verbose: 'v' } });
        if (!p) return 1;
        if (!p.operands.length) {
            ctx.err("mkdir: falta un operando\nPruebe 'mkdir --help' para más información.\n");
            return 1;
        }
        let status = 0;
        p.operands.forEach(op => {
            const parts = ctx.resolve(op);
            try {
                if (p.opts.p) {
                    // Comprobar permisos de cada nivel que haya que crear
                    for (let i = 1; i <= parts.length; i++) {
                        const sub = parts.slice(0, i);
                        const n = ctx.fs.node(sub);
                        if (n) {
                            if (n.type !== 'dir') throw new FsError('ENOTDIR', sub);
                            continue;
                        }
                        ctx.fs.mkdir(sub, ctx.user);
                        if (p.opts.v) ctx.out(`mkdir: se ha creado el directorio '${VFS.join(sub)}'\n`);
                    }
                } else {
                    ctx.fs.mkdir(parts, ctx.user);
                    if (p.opts.v) ctx.out(`mkdir: se ha creado el directorio '${op}'\n`);
                }
            } catch (e) {
                ctx.err(`mkdir: no se puede crear el directorio '${op}': ${errMsg(e)}\n`);
                if (e.code === 'ENOENT' && ctx.io.isTTY) {
                    ctx.io.out("  (consejo: usa 'mkdir -p' para crear también las carpetas intermedias)\n", 'info');
                }
                status = 1;
            }
        });
        return status;
    }

    function rmdir(ctx) {
        const p = parseArgs(ctx, { flags: 'pv' });
        if (!p) return 1;
        if (!p.operands.length) {
            ctx.err("rmdir: falta un operando\nPruebe 'rmdir --help' para más información.\n");
            return 1;
        }
        let status = 0;
        p.operands.forEach(op => {
            try {
                ctx.fs.rmdir(ctx.resolve(op), ctx.user);
            } catch (e) {
                ctx.err(`rmdir: fallo al borrar '${op}': ${errMsg(e)}\n`);
                if (e.code === 'ENOTEMPTY' && ctx.io.isTTY) {
                    ctx.io.out("  (consejo: rmdir solo borra carpetas vacías; para borrarla con todo su contenido: rm -r)\n", 'info');
                }
                status = 1;
            }
        });
        return status;
    }

    function rm(ctx) {
        const p = parseArgs(ctx, {
            flags: 'rRfvdi',
            long: { recursive: 'r', force: 'f', verbose: 'v', dir: 'd', 'no-preserve-root': 'N' }
        });
        if (!p) return 1;
        const o = p.opts;
        const recursive = o.r || o.R;
        if (o.i) {
            ctx.err('rm: el modo interactivo (-i) no está disponible en esta terminal\n');
            return 1;
        }
        if (!p.operands.length) {
            if (o.f) return 0;
            ctx.err("rm: falta un operando\nPruebe 'rm --help' para más información.\n");
            return 1;
        }
        let status = 0;
        for (const op of p.operands) {
            const parts = ctx.resolve(op);
            const base = op.replace(/\/+$/, '').split('/').pop();
            if (base === '.' || base === '..') {
                ctx.err(`rm: no se permite borrar los directorios '.' o '..': se omite '${op}'\n`);
                status = 1;
                continue;
            }
            if (parts.length === 0) {
                if (recursive && !o.N) {
                    ctx.err("rm: es peligroso operar recursivamente sobre '/'\nrm: use --no-preserve-root para inhibir esta medida de seguridad\n");
                } else {
                    ctx.err(`rm: no se puede borrar '${op}': ${recursive ? 'Dispositivo o recurso ocupado' : 'Es un directorio'}\n`);
                }
                status = 1;
                continue;
            }
            try {
                const node = ctx.fs.lookup(parts, ctx.user);
                if (node.type === 'dir' && !recursive) {
                    if (o.d && Object.keys(node.children).length === 0) {
                        ctx.fs.rmdir(parts, ctx.user);
                        continue;
                    }
                    ctx.err(`rm: no se puede borrar '${op}': Es un directorio\n`);
                    if (ctx.io.isTTY) ctx.io.out("  (consejo: para borrar una carpeta y todo su contenido usa 'rm -r')\n", 'info');
                    status = 1;
                    continue;
                }
                ctx.fs.remove(parts, ctx.user, { recursive });
                if (o.v) ctx.out(`se ha borrado '${op}'\n`);
            } catch (e) {
                if (o.f && e.code === 'ENOENT') continue;
                ctx.err(`rm: no se puede borrar '${op}': ${errMsg(e)}\n`);
                if (e.code === 'EACCES' && ctx.user !== 'root' && ctx.io.isTTY) {
                    ctx.io.out("  (consejo: no tienes permiso; si debes hacerlo como administrador usa 'sudo')\n", 'info');
                }
                status = 1;
            }
        }
        return status;
    }

    function copyOrMove(ctx, move) {
        const p = parseArgs(ctx, {
            flags: move ? 'fivn' : 'rRfivpan',
            long: { recursive: 'r', force: 'f', verbose: 'v' }
        });
        if (!p) return 1;
        const o = p.opts;
        const name = ctx.name;
        if (p.operands.length < 2) {
            ctx.err(p.operands.length === 0
                ? `${name}: falta un archivo como operando\nPruebe '${name} --help' para más información.\n`
                : `${name}: falta el archivo de destino después de '${p.operands[0]}'\nPruebe '${name} --help' para más información.\n`);
            return 1;
        }
        const srcs = p.operands.slice(0, -1);
        const dest = p.operands[p.operands.length - 1];
        const destParts = ctx.resolve(dest);
        const destNode = ctx.fs.node(destParts);
        const destIsDir = destNode && destNode.type === 'dir';
        if (srcs.length > 1 && !destIsDir) {
            ctx.err(`${name}: el destino '${dest}' no es un directorio\n`);
            return 1;
        }
        let status = 0;
        for (const src of srcs) {
            const srcParts = ctx.resolve(src);
            let srcNode;
            try {
                srcNode = ctx.fs.lookup(srcParts, ctx.user);
            } catch (e) {
                ctx.err(`${name}: no se puede efectuar 'stat' sobre '${src}': ${errMsg(e)}\n`);
                status = 1;
                continue;
            }
            const target = destIsDir ? [...destParts, srcParts[srcParts.length - 1]] : destParts;
            if (VFS.join(target) === VFS.join(srcParts)) {
                ctx.err(`${name}: '${src}' y '${dest}' son el mismo fichero\n`);
                status = 1;
                continue;
            }
            if (!move && srcNode.type === 'dir' && !(o.r || o.R || o.a)) {
                ctx.err(`cp: -r no especificado; se omite el directorio '${src}'\n`);
                if (ctx.io.isTTY) ctx.io.out("  (consejo: para copiar carpetas usa 'cp -r origen destino')\n", 'info');
                status = 1;
                continue;
            }
            if (o.n && ctx.fs.exists(target)) continue;
            try {
                if (move) ctx.fs.move(srcParts, target, ctx.user);
                else ctx.fs.copy(srcParts, target, ctx.user, { recursive: true });
                if (o.v) ctx.out(`'${src}' -> '${VFS.join(target)}'\n`);
            } catch (e) {
                const verb = move ? `no se puede mover '${src}' a '${VFS.join(target)}'` : `no se puede copiar '${src}' a '${VFS.join(target)}'`;
                if (e.code === 'EINVAL') ctx.err(`${name}: no se puede ${move ? 'mover' : 'copiar'} un directorio, '${src}', dentro de sí mismo\n`);
                else ctx.err(`${name}: ${verb}: ${errMsg(e)}\n`);
                status = 1;
            }
        }
        return status;
    }

    const cp = ctx => copyOrMove(ctx, false);
    const mv = ctx => copyOrMove(ctx, true);

    /** Calcula el nuevo modo a partir de "755", "+x", "u+rw,go-w"... */
    function applyMode(spec, current, isDir) {
        if (/^[0-7]{1,4}$/.test(spec)) return parseInt(spec, 8);
        let mode = current;
        for (const clause of spec.split(',')) {
            const m = clause.match(/^([ugoa]*)((?:[-+=][rwxXt]*)+)$/);
            if (!m) return null;
            const who = m[1] || 'a';
            const ops = m[2].match(/[-+=][rwxXt]*/g);
            for (const op of ops) {
                const sign = op[0];
                let bits = 0;
                for (const perm of op.slice(1)) {
                    const val = perm === 'r' ? 4 : perm === 'w' ? 2 : (perm === 'x' || (perm === 'X' && (isDir || (current & 0o111)))) ? 1 : 0;
                    for (const w of who) {
                        if (w === 'u' || w === 'a') bits |= val << 6;
                        if (w === 'g' || w === 'a') bits |= val << 3;
                        if (w === 'o' || w === 'a') bits |= val;
                    }
                    if (perm === 't') bits |= 0o1000;
                }
                if (sign === '+') mode |= bits;
                else if (sign === '-') mode &= ~bits;
                else {
                    let mask = 0;
                    for (const w of who) {
                        if (w === 'u' || w === 'a') mask |= 0o700;
                        if (w === 'g' || w === 'a') mask |= 0o070;
                        if (w === 'o' || w === 'a') mask |= 0o007;
                    }
                    mode = (mode & ~mask) | bits;
                }
            }
        }
        return mode;
    }

    function chmod(ctx) {
        const args = [...ctx.args];
        let recursive = false;
        let verbose = false;
        while (args.length && /^-[Rvcf]+$/.test(args[0])) {
            const a = args.shift();
            if (a.includes('R')) recursive = true;
            if (a.includes('v') || a.includes('c')) verbose = true;
        }
        if (args.length < 2) {
            ctx.err(args.length === 0
                ? "chmod: falta un operando\nPruebe 'chmod --help' para más información.\n"
                : `chmod: falta un operando después de '${args[0]}'\nPruebe 'chmod --help' para más información.\n`);
            return 1;
        }
        const spec = args[0];
        if (applyMode(spec, 0o644, false) === null) {
            ctx.err(`chmod: modo inválido: '${spec}'\nPruebe 'chmod --help' para más información.\n`);
            return 1;
        }
        let status = 0;
        const apply = (parts, display) => {
            const node = ctx.fs.lookup(parts, ctx.user);
            const before = node.mode;
            const mode = applyMode(spec, node.mode, node.type === 'dir');
            ctx.fs.chmod(parts, mode, ctx.user);
            if (verbose && before !== mode) {
                ctx.out(`el modo de '${display}' cambió de ${before.toString(8).padStart(4, '0')} a ${mode.toString(8).padStart(4, '0')}\n`);
            }
            if (recursive && node.type === 'dir') {
                Object.keys(node.children).forEach(n => apply([...parts, n], `${display}/${n}`));
            }
        };
        args.slice(1).forEach(op => {
            const parts = ctx.resolve(op);
            try {
                apply(parts, op);
            } catch (e) {
                if (e.code === 'EPERM') ctx.err(`chmod: cambiando los permisos de '${op}': Operación no permitida\n`);
                else ctx.err(`chmod: no se puede acceder a '${op}': ${errMsg(e)}\n`);
                status = 1;
            }
        });
        return status;
    }

    function chown(ctx) {
        const args = [...ctx.args];
        let recursive = false;
        while (args.length && /^-[Rvf]+$/.test(args[0])) {
            if (args.shift().includes('R')) recursive = true;
        }
        if (args.length < 2) {
            ctx.err("chown: falta un operando\nPruebe 'chown --help' para más información.\n");
            return 1;
        }
        const owner = args[0].split(/[:.]/)[0];
        if (owner && !readPasswd(ctx).some(u => u.name === owner)) {
            ctx.err(`chown: usuario inválido: '${args[0]}'\n`);
            return 1;
        }
        let status = 0;
        const apply = (parts, display) => {
            const node = ctx.fs.lookup(parts, ctx.user);
            if (owner) ctx.fs.chown(parts, owner, ctx.user);
            if (recursive && node.type === 'dir') {
                Object.keys(node.children).forEach(n => apply([...parts, n], `${display}/${n}`));
            }
        };
        args.slice(1).forEach(op => {
            try {
                apply(ctx.resolve(op), op);
            } catch (e) {
                if (e.code === 'EPERM') ctx.err(`chown: cambiando el propietario de '${op}': Operación no permitida\n`);
                else ctx.err(`chown: no se puede acceder a '${op}': ${errMsg(e)}\n`);
                status = 1;
            }
        });
        return status;
    }

    /* =====================================================================
     * Texto
     * ===================================================================== */

    function echo(ctx) {
        const args = [...ctx.args];
        let newline = true;
        let escapes = false;
        while (args.length && /^-[neE]+$/.test(args[0])) {
            const f = args.shift();
            if (f.includes('n')) newline = false;
            if (f.includes('e')) escapes = true;
            if (f.includes('E')) escapes = false;
        }
        let text = args.join(' ');
        if (escapes) {
            text = text.replace(/\\(n|t|\\|e|a)/g, (m, c) => ({ n: '\n', t: '\t', '\\': '\\', e: '', a: '' }[c]));
        }
        ctx.out(text + (newline ? '\n' : ''));
        return 0;
    }

    function sort(ctx) {
        const p = parseArgs(ctx, {
            flags: 'rnufbh',
            valued: 'kt',
            long: { reverse: 'r', 'numeric-sort': 'n', unique: 'u', 'ignore-case': 'f', key: 'k', 'field-separator': 't' }
        });
        if (!p) return 2;
        const o = p.opts;
        const { inputs, status, missing } = readInputs(ctx, p.operands);
        if (missing) return 2;
        const lines = [];
        inputs.forEach(i => lines.push(...splitLines(i.content)));
        let keyStart = null;
        let keyEnd = null;
        let numeric = o.n;
        let reverse = o.r;
        if (o.k) {
            const m = String(o.k).match(/^(\d+)(?:,(\d+))?([nr]*)$/);
            if (!m) {
                ctx.err(`sort: posición de campo inválida: '${o.k}'\n`);
                return 2;
            }
            keyStart = Number(m[1]);
            keyEnd = m[2] ? Number(m[2]) : null;
            if (m[3].includes('n')) numeric = true;
            if (m[3].includes('r')) reverse = true;
        }
        const keyOf = line => {
            if (keyStart === null) return line;
            const fields = o.t ? line.split(o.t) : line.trim().split(/\s+/);
            return fields.slice(keyStart - 1, keyEnd || undefined).join(o.t || ' ');
        };
        const num = s => {
            const m = String(s).trim().match(/^-?\d+(?:[.,]\d+)?/);
            return m ? parseFloat(m[0].replace(',', '.')) : 0;
        };
        const cmp = (a, b) => {
            const ka = keyOf(a);
            const kb = keyOf(b);
            if (numeric) {
                const d = num(ka) - num(kb);
                if (d !== 0) return d;
            } else {
                const d = ka.localeCompare(kb, 'es', { sensitivity: o.f ? 'base' : 'variant' });
                if (d !== 0) return d;
            }
            return a < b ? -1 : a > b ? 1 : 0;
        };
        lines.sort(cmp);
        if (reverse) lines.reverse();
        let result = lines;
        if (o.u) {
            result = [];
            lines.forEach(l => {
                const prev = result[result.length - 1];
                if (prev === undefined || (numeric ? num(keyOf(prev)) !== num(keyOf(l)) : keyOf(prev) !== keyOf(l))) result.push(l);
            });
        }
        ctx.out(joinLines(result));
        return status;
    }

    function uniq(ctx) {
        const p = parseArgs(ctx, { flags: 'cdui', long: { count: 'c', repeated: 'd', unique: 'u', 'ignore-case': 'i' } });
        if (!p) return 1;
        const o = p.opts;
        const { inputs, status, missing } = readInputs(ctx, p.operands.slice(0, 1));
        if (missing) return 1;
        const lines = [];
        inputs.forEach(i => lines.push(...splitLines(i.content)));
        const groups = [];
        lines.forEach(line => {
            const last = groups[groups.length - 1];
            const same = last && (o.i ? last.line.toLowerCase() === line.toLowerCase() : last.line === line);
            if (same) last.count++;
            else groups.push({ line, count: 1 });
        });
        groups.forEach(g => {
            if (o.d && g.count < 2) return;
            if (o.u && g.count > 1) return;
            ctx.out((o.c ? String(g.count).padStart(7) + ' ' : '') + g.line + '\n');
        });
        return status;
    }

    function parseList(spec) {
        const ranges = [];
        for (const part of String(spec).split(',')) {
            const m = part.match(/^(\d*)(-?)(\d*)$/);
            if (!m || (!m[1] && !m[3])) return null;
            const start = m[1] ? Number(m[1]) : 1;
            const end = m[2] ? (m[3] ? Number(m[3]) : Infinity) : start;
            if (start < 1) return null;
            ranges.push([start, end]);
        }
        return ranges;
    }

    function cut(ctx) {
        const p = parseArgs(ctx, { flags: 's', valued: 'dfcb', long: { delimiter: 'd', fields: 'f', characters: 'c', bytes: 'b', 'only-delimited': 's' } });
        if (!p) return 1;
        const o = p.opts;
        const listSpec = o.f || o.c || o.b;
        if (!listSpec) {
            ctx.err("cut: debe especificar una lista de bytes, caracteres o campos\nPruebe 'cut --help' para más información.\n");
            return 1;
        }
        const ranges = parseList(listSpec);
        if (!ranges) {
            ctx.err(`cut: lista de campos inválida: '${listSpec}'\n`);
            return 1;
        }
        const delim = o.d !== undefined ? o.d : '\t';
        if (o.f && delim.length !== 1) {
            ctx.err('cut: el delimitador debe ser un único carácter\n');
            return 1;
        }
        const inRange = n => ranges.some(([a, b]) => n >= a && n <= b);
        const { inputs, status, missing } = readInputs(ctx, p.operands);
        if (missing) return 1;
        inputs.forEach(input => {
            splitLines(input.content).forEach(line => {
                if (o.f) {
                    if (!line.includes(delim)) {
                        if (!o.s) ctx.out(line + '\n');
                        return;
                    }
                    const fields = line.split(delim).filter((f, i) => inRange(i + 1));
                    ctx.out(fields.join(delim) + '\n');
                } else {
                    ctx.out([...line].filter((c, i) => inRange(i + 1)).join('') + '\n');
                }
            });
        });
        return status;
    }

    function expandSet(set) {
        const classes = {
            '[:upper:]': 'ABCDEFGHIJKLMNOPQRSTUVWXYZ',
            '[:lower:]': 'abcdefghijklmnopqrstuvwxyz',
            '[:digit:]': '0123456789',
            '[:space:]': ' \t\n',
            '[:alpha:]': 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz',
            '[:alnum:]': 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'
        };
        let s = set;
        Object.entries(classes).forEach(([k, v]) => { s = s.split(k).join(v); });
        s = s.replace(/\\n/g, '\n').replace(/\\t/g, '\t');
        const chars = [...s];
        const out = [];
        for (let i = 0; i < chars.length; i++) {
            if (chars[i + 1] === '-' && chars[i + 2] !== undefined) {
                const a = chars[i].codePointAt(0);
                const b = chars[i + 2].codePointAt(0);
                for (let c = a; c <= b; c++) out.push(String.fromCodePoint(c));
                i += 2;
            } else {
                out.push(chars[i]);
            }
        }
        return out;
    }

    function tr(ctx) {
        const args = [...ctx.args];
        let del = false;
        let squeeze = false;
        while (args.length && /^-[ds]+$/.test(args[0])) {
            const f = args.shift();
            if (f.includes('d')) del = true;
            if (f.includes('s')) squeeze = true;
        }
        if (!args.length || (!del && !squeeze && args.length < 2)) {
            ctx.err("tr: falta un operando\nPruebe 'tr --help' para más información.\n");
            return 1;
        }
        if (ctx.stdin === null || ctx.stdin === undefined) {
            ctx.err('tr: tr solo lee de la entrada estándar\n');
            if (ctx.io.isTTY) ctx.io.out("  (consejo: envíale texto con una tubería: echo hola | tr a-z A-Z)\n", 'info');
            return 1;
        }
        const set1 = expandSet(args[0]);
        const set2 = args[1] !== undefined ? expandSet(args[1]) : [];
        let out = '';
        let prev = null;
        for (const c of ctx.stdin) {
            const idx = set1.indexOf(c);
            let r = c;
            if (idx >= 0) {
                if (del) { continue; }
                if (set2.length) r = set2[Math.min(idx, set2.length - 1)];
            }
            if (squeeze && r === prev && (set2.length ? set2.includes(r) : set1.includes(r))) continue;
            out += r;
            prev = r;
        }
        ctx.out(out);
        return 0;
    }

    function awk(ctx) {
        const p = parseArgs(ctx, { valued: 'F' });
        if (!p) return 2;
        if (!p.operands.length) {
            ctx.err("Modo de empleo: awk [-F sep] 'programa' [archivo...]\n");
            return 2;
        }
        const program = p.operands[0].trim();
        const m = program.match(/^(?:\/((?:[^/\\]|\\.)*)\/)?\s*(?:\{\s*(.*?)\s*;?\s*\})?$/s);
        const unsupported = () => {
            ctx.err("awk: esta terminal solo admite programas sencillos como '{print $1}' o '/patrón/ {print $2, $3}'\n");
            return 2;
        };
        if (!m || (m[1] === undefined && m[2] === undefined)) return unsupported();
        let filter = null;
        if (m[1] !== undefined) {
            try { filter = new RegExp(m[1]); } catch (e) { return unsupported(); }
        }
        const body = m[2] === undefined ? 'print' : m[2];
        if (!/^print\b/.test(body) && body !== '') return unsupported();
        const argText = body.replace(/^print\s*/, '');
        const tokens = argText.match(/\$NF|\$\(NF-\d+\)|\$\d+|NR|NF|"(?:[^"\\]|\\.)*"|,|\S+/g) || [];
        if (tokens.some(t => !/^(\$NF|\$\(NF-\d+\)|\$\d+|NR|NF|"(?:[^"\\]|\\.)*"|,)$/.test(t))) return unsupported();
        const sep = p.opts.F;
        const { inputs, status, missing } = readInputs(ctx, p.operands.slice(1));
        if (missing) return 2;
        let nr = 0;
        inputs.forEach(input => {
            splitLines(input.content).forEach(line => {
                nr++;
                if (filter && !filter.test(line)) return;
                const fields = sep !== undefined
                    ? line.split(sep === ' ' ? /\s+/ : sep)
                    : line.trim().split(/\s+/).filter(Boolean);
                const nf = fields.length;
                const field = n => (n === 0 ? line : (fields[n - 1] !== undefined ? fields[n - 1] : ''));
                if (!tokens.length) {
                    ctx.out(line + '\n');
                    return;
                }
                const parts = [''];
                tokens.forEach(t => {
                    if (t === ',') { parts.push(''); return; }
                    let v;
                    if (t === '$NF') v = field(nf);
                    else if (t.startsWith('$(NF-')) v = field(nf - Number(t.slice(5, -1)));
                    else if (t.startsWith('$')) v = field(Number(t.slice(1)));
                    else if (t === 'NR') v = String(nr);
                    else if (t === 'NF') v = String(nf);
                    else v = t.slice(1, -1).replace(/\\n/g, '\n').replace(/\\t/g, '\t').replace(/\\"/g, '"');
                    parts[parts.length - 1] += v;
                });
                ctx.out(parts.join(' ') + '\n');
            });
        });
        return status;
    }

    function tee(ctx) {
        const p = parseArgs(ctx, { flags: 'a', long: { append: 'a' } });
        if (!p) return 1;
        const text = ctx.stdin || '';
        let status = 0;
        p.operands.forEach(op => {
            try {
                ctx.fs.writeFile(ctx.resolve(op), text, ctx.user, { append: !!p.opts.a });
            } catch (e) {
                ctx.err(`tee: ${op}: ${errMsg(e)}\n`);
                status = 1;
            }
        });
        ctx.out(text);
        return status;
    }

    function base64(ctx) {
        const p = parseArgs(ctx, { flags: 'di', valued: 'w', long: { decode: 'd', wrap: 'w' } });
        if (!p) return 1;
        const { inputs, status, missing } = readInputs(ctx, p.operands.slice(0, 1));
        if (missing || !inputs.length) return 1;
        const text = inputs[0].content;
        if (p.opts.d) {
            try {
                ctx.out(b64decode(text));
            } catch (e) {
                ctx.err('base64: entrada inválida\n');
                return 1;
            }
            return status;
        }
        const wrap = p.opts.w !== undefined ? Number(p.opts.w) : 76;
        const enc = b64encode(text);
        if (!wrap) ctx.out(enc + '\n');
        else ctx.out(joinLines(enc.match(new RegExp(`.{1,${wrap}}`, 'g')) || ['']));
        return status;
    }

    /* =====================================================================
     * Sistema
     * ===================================================================== */

    function whoami(ctx) {
        ctx.out(ctx.user + '\n');
        return 0;
    }

    function idCmd(ctx) {
        const user = ctx.args.find(a => !a.startsWith('-')) || ctx.user;
        const entry = readPasswd(ctx).find(u => u.name === user);
        if (!entry) {
            ctx.err(`id: '${user}': no existe ese usuario\n`);
            return 1;
        }
        const groups = groupsOf(user, ctx.fs);
        const primary = groups.find(g => g.gid === entry.gid) || { name: user, gid: entry.gid };
        if (ctx.args.includes('-u')) { ctx.out(entry.uid + '\n'); return 0; }
        if (ctx.args.includes('-un') || ctx.args.includes('-nu')) { ctx.out(user + '\n'); return 0; }
        const list = [primary, ...groups.filter(g => g.gid !== primary.gid)].map(g => `${g.gid}(${g.name})`).join(',');
        ctx.out(`uid=${entry.uid}(${user}) gid=${primary.gid}(${primary.name}) grupos=${list}\n`);
        return 0;
    }

    function groups(ctx) {
        const user = ctx.args[0] || ctx.user;
        ctx.out(groupsOf(user, ctx.fs).map(g => g.name).join(' ') + '\n');
        return 0;
    }

    function hostname(ctx) {
        ctx.out(ctx.sh.hostname + '\n');
        return 0;
    }

    function uname(ctx) {
        const p = parseArgs(ctx, { flags: 'asnrvmo', long: { all: 'a' } });
        if (!p) return 1;
        const o = p.opts;
        const info = {
            s: 'Linux', n: ctx.sh.hostname, r: '6.1.0-escape', v: '#1 SMP PREEMPT_DYNAMIC', m: 'x86_64', o: 'GNU/Linux'
        };
        const keys = o.a ? ['s', 'n', 'r', 'v', 'm', 'o'] : ['s', 'n', 'r', 'v', 'm', 'o'].filter(k => o[k]);
        ctx.out((keys.length ? keys : ['s']).map(k => info[k]).join(' ') + '\n');
        return 0;
    }

    function date(ctx) {
        const d = new Date();
        ctx.out(`${DAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()} ` +
            `${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())} CET\n`);
        return 0;
    }

    function uptimeText() {
        const d = new Date();
        return ` ${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())} up 3 días,  4:12,  1 usuario,  carga media: 0,98, 0,77, 0,51`;
    }

    function uptime(ctx) {
        ctx.out(uptimeText() + '\n');
        return 0;
    }

    function df(ctx) {
        const h = ctx.args.some(a => a.startsWith('-') && a.includes('h'));
        ctx.out(h
            ? 'S.ficheros     Tamaño Usados  Disp Uso% Montado en\n/dev/sda1         20G   7,4G   12G  39% /\ntmpfs            2,0G      0  2,0G   0% /dev/shm\n'
            : 'S.ficheros     bloques de 1K   Usados Disponibles Uso% Montado en\n/dev/sda1           20509264  7759128    11684456  40% /\ntmpfs                2008416        0     2008416   0% /dev/shm\n');
        return 0;
    }

    function free(ctx) {
        ctx.out('               total       usado       libre  compartido   búf/caché  disponible\n' +
            'Mem:           3,8Gi       1,2Gi       1,1Gi        12Mi       1,5Gi       2,4Gi\n' +
            'Inter:         1,0Gi          0B       1,0Gi\n');
        return 0;
    }

    function psRows(ctx) {
        const sh = ctx.sh;
        const self = { pid: sh.spawnPid(), user: ctx.user, cmd: ctx.argv.join(' '), cpu: 0, mem: 0.1, tty: 'pts/0', stat: 'R+', start: '12:00', time: '0:00' };
        return [...sh.processes, self];
    }

    function ps(ctx) {
        const args = ctx.args.join(' ');
        const full = /a|x|e|A/.test(args.replace(/-/g, '')) || /-e|-A/.test(args);
        const rows = psRows(ctx);
        if (!full) {
            ctx.out('    PID TTY          TIME CMD\n');
            rows.filter(r => r.tty === 'pts/0' && r.user === ctx.user).forEach(r => {
                const name = r.cmd.split(' ')[0].split('/').pop().replace(/^-/, '');
                ctx.out(`${String(r.pid).padStart(7)} pts/0    00:00:00 ${name}\n`);
            });
            if (ctx.io.isTTY) ctx.io.out("(consejo: 'ps' solo muestra los procesos de esta terminal; usa 'ps aux' para ver todos)\n", 'info');
            return 0;
        }
        if (/-ef|-e -f|-f/.test(args)) {
            ctx.out('UID          PID    PPID  C STIME TTY          TIME CMD\n');
            rows.forEach(r => {
                ctx.out(`${r.user.padEnd(8)} ${String(r.pid).padStart(7)} ${String(r.ppid || 1).padStart(7)} ${String(Math.round(r.cpu)).padStart(2)} ${r.start.padEnd(5)} ${(r.tty || '?').padEnd(8)} 00:00:0${Math.min(9, Math.round(r.cpu / 10))} ${r.cmd}\n`);
            });
            return 0;
        }
        ctx.out('USER         PID %CPU %MEM TTY      STAT START   TIME COMMAND\n');
        rows.forEach(r => {
            ctx.out(`${r.user.padEnd(10)} ${String(r.pid).padStart(5)} ${r.cpu.toFixed(1).padStart(4)} ${r.mem.toFixed(1).padStart(4)} ${(r.tty || '?').padEnd(8)} ${(r.stat || 'S').padEnd(4)} ${r.start.padEnd(5)} ${(r.time || '0:00').padStart(6)} ${r.cmd}\n`);
        });
        return 0;
    }

    function top(ctx) {
        const rows = psRows(ctx).sort((a, b) => b.cpu - a.cpu);
        const cpu = rows.reduce((s, r) => s + r.cpu, 0);
        ctx.out(`top - ${uptimeText().trim()}\n`);
        ctx.out(`Tareas: ${String(rows.length).padStart(3)} total,   1 ejecutar, ${String(rows.length - 1).padStart(3)} hibernar,   0 detener,   0 zombie\n`);
        ctx.out(`%Cpu(s): ${Math.min(99.9, cpu).toFixed(1).replace('.', ',')} us,  1,0 sy,  0,0 ni, ${Math.max(0, 99 - cpu).toFixed(1).replace('.', ',')} id\n\n`);
        ctx.out('    PID USER      %CPU %MEM COMMAND\n', ctx.isTTY ? 'heading' : null);
        rows.forEach(r => {
            ctx.out(`${String(r.pid).padStart(7)} ${r.user.padEnd(9)} ${r.cpu.toFixed(1).padStart(4)} ${r.mem.toFixed(1).padStart(4)} ${r.cmd.split(' ')[0].split('/').pop()}\n`);
        });
        if (ctx.io.isTTY) ctx.io.out('(top es interactivo en un Linux real y se cierra con q; aquí se muestra una única instantánea)\n', 'info');
        return 0;
    }

    const SIGNALS = { HUP: 1, INT: 2, QUIT: 3, KILL: 9, TERM: 15, STOP: 19, CONT: 18, USR1: 10 };
    const SIGNAL_NAMES = Object.fromEntries(Object.entries(SIGNALS).map(([k, v]) => [v, k]));

    function parseSignal(text) {
        const t = text.replace(/^SIG/i, '').toUpperCase();
        if (/^\d+$/.test(t)) return SIGNAL_NAMES[Number(t)] ? Number(t) : null;
        return SIGNALS[t] || null;
    }

    /** Envía una señal a un proceso respetando permisos (usado por kill, pkill...). */
    function signalProcess(ctx, proc, sig, label) {
        const sh = ctx.sh;
        if (ctx.user !== 'root' && proc.user !== ctx.user) {
            ctx.err(`${label}: (${proc.pid}) - Operación no permitida\n`);
            return false;
        }
        if (proc.tag === 'shell') {
            ctx.err(`${label}: (${proc.pid}) - es tu propia shell; si la matas perderías la conexión 😉\n`);
            return false;
        }
        if (proc.pid === 1) return true; // init ignora las señales
        if (proc.ignore && proc.ignore.includes(sig)) {
            if (proc.ignoreMsg) ctx.io.out(proc.ignoreMsg.replace('{pid}', proc.pid) + '\n', 'warn');
            return true;
        }
        if (sig === 19 || sig === 18 || sig === 10) return true;
        sh.processes = sh.processes.filter(p => p !== proc);
        ctx.event.killed = ctx.event.killed || [];
        ctx.event.killed.push(proc.pid);
        return true;
    }

    function kill(ctx) {
        const args = [...ctx.args];
        if (!args.length) {
            ctx.err('bash: kill: uso: kill [-s señal | -señal] pid ... o kill -l\n');
            return 2;
        }
        if (args[0] === '-l' || args[0] === '-L') {
            ctx.out(Object.entries(SIGNALS).sort((a, b) => a[1] - b[1]).map(([k, v]) => `${String(v).padStart(2)}) SIG${k}`).join('\n') + '\n');
            return 0;
        }
        let sig = 15;
        if (args[0] === '-s' || args[0] === '-n') {
            args.shift();
            sig = parseSignal(args.shift() || '');
        } else if (/^-/.test(args[0])) {
            sig = parseSignal(args.shift().slice(1));
        }
        if (!sig) {
            ctx.err('bash: kill: señal inválida (usa por ejemplo -15 o -9)\n');
            return 1;
        }
        if (!args.length) {
            ctx.err('bash: kill: uso: kill [-s señal | -señal] pid ... o kill -l\n');
            return 2;
        }
        let status = 0;
        args.forEach(a => {
            if (!/^\d+$/.test(a)) {
                ctx.err(`bash: kill: ${a}: argumentos deben ser IDs de proceso o de trabajo\n`);
                if (ctx.io.isTTY) ctx.io.out("  (consejo: kill necesita el número de proceso (PID); búscalo con 'ps aux' o usa 'pkill nombre')\n", 'info');
                status = 1;
                return;
            }
            const proc = ctx.sh.findProcess(Number(a));
            if (!proc) {
                ctx.err(`bash: kill: (${a}) - No existe el proceso\n`);
                status = 1;
                return;
            }
            if (!signalProcess(ctx, proc, sig, 'bash: kill')) status = 1;
        });
        return status;
    }

    function procName(p) {
        return p.cmd.split(' ')[0].split('/').pop().replace(/^-/, '');
    }

    function pgrep(ctx) {
        const p = parseArgs(ctx, { flags: 'lfa' });
        if (!p) return 2;
        if (!p.operands.length) {
            ctx.err('pgrep: no se ha indicado ningún criterio\n');
            return 2;
        }
        let re;
        try { re = new RegExp(p.operands[0]); } catch (e) { ctx.err('pgrep: expresión regular inválida\n'); return 2; }
        const matches = ctx.sh.processes.filter(pr => re.test(p.opts.f ? pr.cmd : procName(pr)));
        matches.forEach(pr => ctx.out(`${pr.pid}${p.opts.l ? ' ' + procName(pr) : ''}${p.opts.a ? ' ' + pr.cmd : ''}\n`));
        return matches.length ? 0 : 1;
    }

    function pkill(ctx, exact) {
        const args = [...ctx.args];
        let sig = 15;
        if (args[0] && /^-/.test(args[0])) sig = parseSignal(args.shift().slice(1));
        if (!sig) {
            ctx.err(`${ctx.name}: señal inválida\n`);
            return 1;
        }
        if (!args.length) {
            ctx.err(`${ctx.name}: no se ha indicado ningún proceso\n`);
            return exact ? 1 : 2;
        }
        let found = 0;
        let status = 0;
        args.forEach(name => {
            const procs = ctx.sh.processes.filter(pr => (exact ? procName(pr) === name : procName(pr).includes(name)));
            procs.forEach(pr => {
                found++;
                if (!signalProcess(ctx, pr, sig, ctx.name)) status = 1;
            });
            if (!procs.length && exact) ctx.err(`${name}: no se ha encontrado ningún proceso\n`);
        });
        if (!found) return 1;
        return status;
    }

    /* =====================================================================
     * Usuarios y privilegios
     * ===================================================================== */

    const SHELL_ONLY_BUILTINS = ['cd', 'export', 'unset', 'history', 'alias', 'unalias', 'exit', 'logout', 'type', 'help'];

    function sudo(ctx) {
        const sh = ctx.sh;
        const args = [...ctx.args];
        if (!args.length || args[0] === '-h' || args[0] === '--help') {
            ctx.err('uso: sudo comando [argumentos]   ejecuta un comando como root\n      sudo -i                      abre una shell de root (sal con exit)\n      sudo -l                      muestra qué puedes hacer con sudo\n');
            return 1;
        }
        const groupsList = groupsOf(ctx.user, ctx.fs).map(g => g.name);
        if (ctx.user !== 'root' && !groupsList.includes('sudo')) {
            ctx.err(`${ctx.user} no está en el archivo sudoers. Este incidente será reportado.\n`);
            return 1;
        }
        if (args[0] === '-l') {
            ctx.out(`El usuario ${ctx.user} puede ejecutar los siguientes comandos en ${sh.hostname}:\n    (ALL : ALL) NOPASSWD: ALL\n`);
            return 0;
        }
        if (args[0] === '-k' || args[0] === '-K') return 0;
        if (!sh.sudoLectured && ctx.user !== 'root') {
            sh.sudoLectured = true;
            ctx.io.out('\nConfiamos en que haya recibido la charla habitual del administrador del\n' +
                'sistema local. Generalmente se reduce a estas tres cosas:\n\n' +
                '    #1) Respete la privacidad de los demás.\n' +
                '    #2) Piense antes de escribir.\n' +
                '    #3) Un gran poder conlleva una gran responsabilidad.\n\n', 'info');
        }
        const opensShell = args[0] === '-i' || args[0] === '-s' ||
            ((args[0] === 'su' || args[0] === 'bash' || args[0] === 'sh') && args.slice(1).every(a => ['-', '-l', 'root', '--login'].includes(a)));
        if (opensShell) {
            sh.pushSession('root', { login: args[0] === '-i' || args.includes('-') || args.includes('-l') || args.includes('--login') });
            ctx.event.result = 'root-shell';
            ctx.io.out("Ahora eres root (fíjate en el '#' del prompt). Ten cuidado: puedes romper cualquier cosa.\nEscribe 'exit' para volver a ser agente.\n", 'warn');
            return 0;
        }
        if (args[0] === '-u') {
            ctx.err('sudo: en esta terminal sudo solo permite ejecutar comandos como root\n');
            return 1;
        }
        if (SHELL_ONLY_BUILTINS.includes(args[0])) {
            ctx.err(`sudo: ${args[0]}: orden no encontrada\n`);
            if (ctx.io.isTTY) ctx.io.out(`  (${args[0]} es una orden interna de la shell; para trabajar como root abre una shell con 'sudo -i')\n`, 'info');
            return 1;
        }
        return sh.execAs(args, ctx, 'root');
    }

    function su(ctx) {
        const target = ctx.args.find(a => !a.startsWith('-')) || 'root';
        if (ctx.user === 'root') {
            if (!readPasswd(ctx).some(u => u.name === target)) {
                ctx.err(`su: el usuario ${target} no existe\n`);
                return 1;
            }
            ctx.sh.pushSession(target, { login: ctx.args.includes('-') || ctx.args.includes('-l') });
            return 0;
        }
        ctx.err('Contraseña: \nsu: Fallo de autenticación\n');
        if (ctx.io.isTTY) ctx.io.out("  (no conoces la contraseña de root; como tienes permisos de sudo puedes usar 'sudo -i' o 'sudo su')\n", 'info');
        return 1;
    }

    function userdel(ctx) {
        const p = parseArgs(ctx, { flags: 'rf', long: { remove: 'r', force: 'f' } });
        if (!p) return 2;
        const name = p.operands[0];
        if (!name) {
            ctx.err('Modo de uso: userdel [opciones] USUARIO\n');
            return 2;
        }
        if (ctx.user !== 'root') {
            ctx.err('userdel: Permiso denegado.\nuserdel: no se puede bloquear /etc/passwd; inténtelo de nuevo más tarde.\n');
            if (ctx.io.isTTY) ctx.io.out("  (consejo: gestionar usuarios requiere ser root: 'sudo userdel usuario')\n", 'info');
            return 1;
        }
        const users = readPasswd(ctx);
        if (!users.some(u => u.name === name)) {
            ctx.err(`userdel: el usuario «${name}» no existe\n`);
            return 6;
        }
        if (name === 'root') {
            ctx.err('userdel: el usuario root está siendo usado por el proceso 1\n');
            return 8;
        }
        const busy = ctx.sh.processes.find(pr => pr.user === name);
        if (busy) {
            ctx.err(`userdel: el usuario ${name} está siendo usado por el proceso ${busy.pid}\n`);
            return 8;
        }
        const strip = path => {
            const node = ctx.fs.node(path);
            if (!node) return;
            node.content = joinLines(splitLines(node.content).filter(l => !l.startsWith(name + ':')));
        };
        strip(['etc', 'passwd']);
        strip(['etc', 'shadow']);
        strip(['etc', 'group']);
        if (p.opts.r) {
            const home = ['home', name];
            if (ctx.fs.exists(home)) ctx.fs.remove(home, 'root', { recursive: true });
        }
        return 0;
    }

    function passwd(ctx) {
        ctx.err('passwd: cambiar contraseñas no está disponible en esta simulación\n');
        return 1;
    }

    /* =====================================================================
     * Otros programas
     * ===================================================================== */

    function clear(ctx) {
        if (ctx.isTTY && ctx.io.control) ctx.io.control({ clear: true });
        return 0;
    }

    function editor(ctx) {
        ctx.err(`${ctx.name}: los editores interactivos no están disponibles en esta terminal.\n`);
        ctx.io.out("  Para escribir en un archivo usa la redirección:\n" +
            "    echo \"texto\" > archivo    (crea o SOBRESCRIBE el archivo)\n" +
            "    echo \"texto\" >> archivo   (AÑADE al final)\n", 'info');
        return 1;
    }

    function bashCmd(ctx) {
        const args = ctx.args;
        if (!args.length) {
            ctx.io.out('Ya estás dentro de bash 😉 (la shell es el programa que interpreta lo que escribes)\n', 'info');
            return 0;
        }
        if (args[0] === '-c') {
            if (args[1] === undefined) {
                ctx.err('bash: -c: la opción requiere un argumento\n');
                return 2;
            }
            const io = { isTTY: ctx.isTTY, out: (t, c) => ctx.out(t, c), err: t => ctx.err(t), control: c => ctx.io.control && ctx.io.control(c) };
            return ctx.sh.runText(args[1], io, ['bash', ...args.slice(2)]);
        }
        const path = args[0];
        let content;
        try {
            const parts = ctx.resolve(path);
            const node = ctx.fs.lookup(parts, ctx.user);
            if (node.program) {
                // Un "script" que en realidad es un programa del juego
                const fakeCtx = Object.assign({}, ctx, { argv: args, name: path, args: args.slice(1) });
                ctx.event.path = VFS.join(parts);
                return ctx.sh.execNode(node, parts, fakeCtx);
            }
            content = ctx.fs.readFile(parts, ctx.user);
        } catch (e) {
            ctx.err(`${ctx.name}: ${path}: ${errMsg(e)}\n`);
            return 127;
        }
        const fakeCtx = Object.assign({}, ctx, { name: path, args: args.slice(1) });
        return ctx.sh.runScript(content, fakeCtx);
    }

    function man(ctx) {
        const args = ctx.args;
        if (!args.length) {
            ctx.err('¿Qué página del manual desea?\n');
            if (ctx.io.isTTY) ctx.io.out("  (por ejemplo: 'man ls'. Para buscar por tema: 'man -k archivo')\n", 'info');
            return 1;
        }
        if (args[0] === '-k' || ctx.name === 'apropos') {
            const term = (args[0] === '-k' ? args[1] : args[0]) || '';
            if (!term) {
                ctx.err('apropos: ¿qué está buscando?\n');
                return 1;
            }
            const lower = term.toLowerCase();
            const hits = Object.entries(ET.manual)
                .filter(([name, page]) => name.includes(lower) || page.summary.toLowerCase().includes(lower) ||
                    (page.description || '').toLowerCase().includes(lower))
                .sort(([a], [b]) => a.localeCompare(b));
            if (!hits.length) {
                ctx.out(`${term}: nada apropiado.\n`);
                return 16;
            }
            hits.forEach(([name, page]) => ctx.out(`${(name + ' (' + (page.section || 1) + ')').padEnd(16)} - ${page.summary}\n`));
            return 0;
        }
        let status = 0;
        args.filter(a => !/^\d$/.test(a)).forEach(name => {
            const page = ET.manual[name];
            if (!page) {
                ctx.err(`No hay ninguna entrada de manual para ${name}\n`);
                status = 16;
                return;
            }
            ET.printManPage(ctx, name, page);
        });
        return status;
    }

    /* =====================================================================
     * Órdenes internas de bash
     * ===================================================================== */

    function history(ctx) {
        const sh = ctx.sh;
        if (ctx.args[0] === '-c') {
            sh.history = [];
            return 0;
        }
        let entries = sh.history.map((line, i) => [i + 1, line]);
        if (ctx.args[0] && /^\d+$/.test(ctx.args[0])) entries = entries.slice(-Number(ctx.args[0]));
        entries.forEach(([n, line]) => ctx.out(`${String(n).padStart(5)}  ${line}\n`));
        return 0;
    }

    function env(ctx) {
        if (ctx.args.length && ctx.name === 'printenv') {
            let status = 0;
            ctx.args.forEach(k => {
                const v = ctx.sh.getVar(k);
                if (v === '' && ctx.sh.env[k] === undefined && !['PWD', 'USER', 'HOME', 'LOGNAME'].includes(k)) status = 1;
                else ctx.out(v + '\n');
            });
            return status;
        }
        if (ctx.args.length && ctx.name === 'env') {
            ctx.err('env: en esta terminal env solo muestra las variables (sin argumentos)\n');
            return 1;
        }
        const vars = Object.assign({}, ctx.sh.env, {
            PWD: ctx.sh.cwdString, USER: ctx.user, LOGNAME: ctx.user, HOME: ctx.sh.home
        });
        Object.keys(vars).sort().forEach(k => ctx.out(`${k}=${vars[k]}\n`));
        return 0;
    }

    function exportCmd(ctx) {
        if (!ctx.args.length || ctx.args[0] === '-p') {
            Object.keys(ctx.sh.env).sort().forEach(k => ctx.out(`declare -x ${k}="${ctx.sh.env[k]}"\n`));
            return 0;
        }
        let status = 0;
        ctx.args.forEach(a => {
            const m = a.match(/^([A-Za-z_][A-Za-z0-9_]*)(?:=(.*))?$/s);
            if (!m) {
                ctx.err(`bash: export: '${a}': no es un identificador válido\n`);
                status = 1;
                return;
            }
            if (m[2] !== undefined) ctx.sh.env[m[1]] = m[2];
            else if (ctx.sh.env[m[1]] === undefined) ctx.sh.env[m[1]] = '';
        });
        return status;
    }

    function unset(ctx) {
        ctx.args.forEach(k => { delete ctx.sh.env[k]; });
        return 0;
    }

    function alias(ctx) {
        const sh = ctx.sh;
        if (!ctx.args.length) {
            Object.keys(sh.aliases).sort().forEach(k => ctx.out(`alias ${k}='${sh.aliases[k]}'\n`));
            return 0;
        }
        let status = 0;
        ctx.args.forEach(a => {
            const eq = a.indexOf('=');
            if (eq < 0) {
                if (sh.aliases[a]) ctx.out(`alias ${a}='${sh.aliases[a]}'\n`);
                else { ctx.err(`bash: alias: ${a}: no se encontró\n`); status = 1; }
                return;
            }
            sh.aliases[a.slice(0, eq)] = a.slice(eq + 1);
        });
        return status;
    }

    function unalias(ctx) {
        let status = 0;
        ctx.args.forEach(a => {
            if (a === '-a') { ctx.sh.aliases = {}; return; }
            if (ctx.sh.aliases[a]) delete ctx.sh.aliases[a];
            else { ctx.err(`bash: unalias: ${a}: no se encontró\n`); status = 1; }
        });
        return status;
    }

    function type(ctx) {
        let status = 0;
        ctx.args.forEach(name => {
            const sh = ctx.sh;
            if (sh.aliases[name]) ctx.out(`${name} es un alias de '${sh.aliases[name]}'\n`);
            else if (ET.builtins[name]) ctx.out(`${name} es una orden interna del shell\n`);
            else if (sh.gameCommands[name]) ctx.out(`${name} es un comando del juego Escape Terminal\n`);
            else {
                const found = sh.which(name, ctx.user);
                if (found) ctx.out(`${name} es ${found.path}\n`);
                else { ctx.err(`bash: type: ${name}: no se encontró\n`); status = 1; }
            }
        });
        return status;
    }

    function exit(ctx) {
        const sh = ctx.sh;
        if (sh.depth > 0) {
            sh.exitRequested = true;
            return Number(ctx.args[0]) || 0;
        }
        if (sh.popSession()) {
            ctx.out(ctx.name === 'logout' ? 'logout\n' : 'exit\n');
            if (ctx.io.isTTY) ctx.io.out(`Has vuelto a ser ${sh.user}.\n`, 'info');
            return 0;
        }
        if (typeof sh.onExitRequest === 'function') sh.onExitRequest();
        return 0;
    }

    function help(ctx) {
        if (ctx.args[0]) {
            const name = ctx.args[0];
            if (ET.manual[name]) {
                ET.printUsage(ctx, name);
                return 0;
            }
            ctx.err(`bash: help: no hay temas de ayuda que coincidan con '${name}'\n`);
            return 1;
        }
        ET.printHelp(ctx);
        return 0;
    }

    /* =====================================================================
     * Sugerencias para errores típicos de principiantes
     * ===================================================================== */

    const WINDOWS = {
        dir: 'ls', cls: 'clear', copy: 'cp', move: 'mv', del: 'rm', erase: 'rm', md: 'mkdir', rd: 'rmdir',
        ren: 'mv', rename: 'mv', tasklist: 'ps aux', taskkill: 'kill', where: 'which', findstr: 'grep',
        ipconfig: 'ip a (no disponible aquí: el servidor está aislado)', ver: 'uname -a', systeminfo: 'uname -a',
        tracert: 'traceroute (no disponible aquí)', notepad: 'echo "texto" > archivo'
    };

    const UNAVAILABLE = {
        ping: 'El servidor está aislado de la red por seguridad: no hay comandos de red.',
        curl: 'El servidor está aislado de la red por seguridad: no se puede descargar nada.',
        wget: 'El servidor está aislado de la red por seguridad: no se puede descargar nada.',
        ssh: 'El servidor está aislado de la red: no puedes conectarte a otras máquinas.',
        scp: 'El servidor está aislado de la red: no puedes copiar a otras máquinas.',
        ip: 'Los comandos de red no están disponibles: el servidor está aislado.',
        ifconfig: 'Los comandos de red no están disponibles: el servidor está aislado.',
        netstat: 'Los comandos de red no están disponibles: el servidor está aislado.',
        apt: 'Instalar programas no está disponible en esta simulación.',
        'apt-get': 'Instalar programas no está disponible en esta simulación.',
        dnf: 'Instalar programas no está disponible en esta simulación.',
        yum: 'Instalar programas no está disponible en esta simulación.',
        git: 'git no está instalado en este servidor.',
        python: 'Python no está instalado en este servidor.',
        python3: 'Python no está instalado en este servidor.',
        systemctl: 'Gestionar servicios no está disponible en esta simulación.',
        service: 'Gestionar servicios no está disponible en esta simulación.',
        shutdown: 'Buen intento 😉 Apagar el servidor no te sacará de aquí.',
        reboot: 'Buen intento 😉 Reiniciar el servidor no te sacará de aquí.',
        poweroff: 'Buen intento 😉 Apagar el servidor no te sacará de aquí.',
        htop: "htop no está instalado; prueba 'top' o 'ps aux'.",
        locate: "locate no está instalado; usa 'find / -name nombre'."
    };

    function levenshtein(a, b) {
        const dp = Array.from({ length: a.length + 1 }, (_, i) => [i]);
        for (let j = 1; j <= b.length; j++) dp[0][j] = j;
        for (let i = 1; i <= a.length; i++) {
            for (let j = 1; j <= b.length; j++) {
                dp[i][j] = Math.min(
                    dp[i - 1][j] + 1,
                    dp[i][j - 1] + 1,
                    dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)
                );
            }
        }
        return dp[a.length][b.length];
    }

    ET.suggestCommand = function (name, sh) {
        const lower = name.toLowerCase();
        if (name === 'cd..') return "  💡 Falta un espacio: escribe 'cd ..'";
        if (name === 'cd~') return "  💡 Falta un espacio: escribe 'cd ~'";
        const known = sh.commandNames();
        const glued = name.match(/^([a-z]+)(-.*)$/);
        if (glued && known.includes(glued[1])) return `  💡 Falta un espacio entre el comando y la opción: prueba '${glued[1]} ${glued[2]}'`;
        if (WINDOWS[lower]) return `  💡 ¿Vienes de Windows? En Linux se usa: ${WINDOWS[lower]}`;
        if (UNAVAILABLE[lower]) return `  💡 ${UNAVAILABLE[lower]}`;
        if (lower !== name && known.includes(lower)) return `  💡 Linux distingue entre mayúsculas y minúsculas: prueba '${lower}'`;
        const local = sh.fs.node([...sh.cwd, name]);
        if (local && local.type === 'file') {
            if (local.mode & 0o111 || local.program || /^#!/.test(local.content)) {
                return `  💡 Para ejecutar un programa del directorio actual escribe './${name}' (Linux no busca programas en la carpeta actual)`;
            }
            return `  💡 '${name}' es un archivo, no un comando. Para verlo: cat ${name}`;
        }
        if (local && local.type === 'dir') return `  💡 '${name}' es un directorio. Para entrar: cd ${name}`;
        let best = null;
        let bestDist = Infinity;
        known.forEach(k => {
            const d = levenshtein(lower, k);
            if (d < bestDist) { bestDist = d; best = k; }
        });
        if (best && bestDist <= (name.length > 4 ? 2 : 1)) return `  💡 ¿Quisiste decir '${best}'?`;
        return "  💡 Escribe 'help' para ver los comandos disponibles.";
    };

    /* =====================================================================
     * Registro
     * ===================================================================== */

    ET.builtins = {
        cd, pwd, echo, export: exportCmd, unset, history, exit, logout: exit, help, type, kill,
        alias, unalias,
        true: () => 0,
        false: () => 1
    };

    ET.commands = {
        ls, tree, cat, less, more: less, head, tail, wc, file, find, grep, which,
        touch, mkdir, rmdir, rm, cp, mv, chmod, chown,
        echo, pwd, kill, sort, uniq, cut, tr, awk, tee, base64,
        whoami, id: idCmd, groups, hostname, uname, date, uptime, df, free,
        ps, top, pgrep, pkill: ctx => pkill(ctx, false), killall: ctx => pkill(ctx, true),
        sudo, su, passwd, clear, man, apropos: man, env, printenv: env,
        bash: bashCmd, sh: bashCmd,
        nano: editor, vi: editor, vim: editor, emacs: editor
    };

    // Programas que en un Linux real viven en /usr/sbin
    ET.sbinCommands = { userdel };
    Object.assign(ET.commands, ET.sbinCommands);

    ET.cmdUtils = { parseArgs, readInputs, splitLines, joinLines, b64encode, b64decode, applyMode, fmtDate, humanSize };
})(globalThis.ET = globalThis.ET || {});
