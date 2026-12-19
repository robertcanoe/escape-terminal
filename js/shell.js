/*
 * Intérprete de la shell (una versión reducida de bash)
 * -----------------------------------------------------
 * Soporta lo que un principiante necesita para moverse por Linux:
 *   - comillas simples y dobles, escapes con \
 *   - variables ($HOME, ${USER}, $?, $1...), asignaciones VAR=valor
 *   - ~ como directorio personal y comodines * ? [abc]
 *   - tuberías |, redirecciones > >> < 2> 2>> 2>&1 &>
 *   - listas de comandos con ; && ||
 *   - historial (!!, !n), alias y scripts (#!/bin/bash)
 *
 * Todo es síncrono y no toca el DOM, así que se puede probar con Node.
 */
(function (ET) {
    'use strict';

    const VFS = ET.VFS;

    class ShellError extends Error {}

    /* =====================================================================
     * 1. Análisis léxico: texto -> tokens
     * ===================================================================== */

    // Cada palabra se guarda como segmentos para recordar qué partes iban
    // entre comillas (q: 0 sin comillas, 1 literal, 2 comillas dobles).
    function tokenize(line) {
        const tokens = [];
        let word = null;
        let i = 0;

        const seg = (t, q) => {
            if (!word) word = { type: 'word', segs: [] };
            word.segs.push({ t, q });
        };
        const endWord = () => {
            if (word) tokens.push(word);
            word = null;
        };
        const op = v => {
            endWord();
            tokens.push({ type: 'op', v });
        };

        while (i < line.length) {
            const c = line[i];
            const next = line[i + 1];

            if (c === ' ' || c === '\t' || c === '\n' || c === '\r') {
                endWord();
                i++;
                continue;
            }
            if (c === '#' && !word) break; // comentario
            if (c === '\\') {
                if (i + 1 < line.length) seg(line[i + 1], 1);
                i += 2;
                continue;
            }
            if (c === "'") {
                const end = line.indexOf("'", i + 1);
                if (end === -1) throw new ShellError('error de sintaxis: comilla simple (\') sin cerrar');
                seg(line.slice(i + 1, end), 1);
                // Asegura que '' produce una palabra vacía
                i = end + 1;
                continue;
            }
            if (c === '"') {
                let j = i + 1;
                let buf = '';
                let closed = false;
                if (!word) word = { type: 'word', segs: [] };
                while (j < line.length) {
                    const d = line[j];
                    if (d === '"') { closed = true; break; }
                    if (d === '\\' && j + 1 < line.length && '"\\$`'.includes(line[j + 1])) {
                        if (buf) { seg(buf, 2); buf = ''; }
                        seg(line[j + 1], 1);
                        j += 2;
                        continue;
                    }
                    buf += d;
                    j++;
                }
                if (!closed) throw new ShellError('error de sintaxis: comilla doble (") sin cerrar');
                seg(buf, 2);
                i = j + 1;
                continue;
            }
            // Redirecciones con descriptor: 2> 2>> 2>&1 1>
            if ((c === '2' || c === '1') && !word && next === '>') {
                if (c === '2' && line.startsWith('2>&1', i)) { op('2>&1'); i += 4; continue; }
                if (line[i + 2] === '>') { op(c === '2' ? '2>>' : '>>'); i += 3; continue; }
                op(c === '2' ? '2>' : '>');
                i += 2;
                continue;
            }
            if (c === '|') {
                if (next === '|') { op('||'); i += 2; } else { op('|'); i++; }
                continue;
            }
            if (c === '&') {
                if (next === '&') { op('&&'); i += 2; continue; }
                if (next === '>') { op('&>'); i += 2; continue; }
                op('&');
                i++;
                continue;
            }
            if (c === ';') { op(';'); i++; continue; }
            if (c === '>') {
                if (next === '>') { op('>>'); i += 2; } else { op('>'); i++; }
                continue;
            }
            if (c === '<') { op('<'); i++; continue; }

            // Texto normal sin comillas
            let j = i;
            let buf = '';
            while (j < line.length && !' \t\n\r\\\'"|&;<>'.includes(line[j])) {
                buf += line[j];
                j++;
            }
            seg(buf, 0);
            i = j;
        }
        endWord();
        return tokens;
    }

    /* =====================================================================
     * 2. Análisis sintáctico: tokens -> lista de tuberías
     * ===================================================================== */

    const REDIRS = ['>', '>>', '<', '2>', '2>>', '&>'];

    function syntaxError(tok) {
        return new ShellError(`error sintáctico cerca del elemento inesperado '${tok}'`);
    }

    function parse(tokens) {
        const list = [];
        let pipeline = [];
        let cmd = { words: [], redirs: [] };
        let pendingOp = null;
        const empty = c => c.words.length === 0 && c.redirs.length === 0;

        for (let k = 0; k < tokens.length; k++) {
            const tok = tokens[k];
            if (tok.type === 'word') {
                cmd.words.push(tok);
                continue;
            }
            if (REDIRS.includes(tok.v)) {
                const target = tokens[k + 1];
                if (!target || target.type !== 'word') throw syntaxError(target ? target.v : 'nueva línea');
                cmd.redirs.push({ op: tok.v, word: target });
                k++;
                continue;
            }
            switch (tok.v) {
                case '2>&1':
                    cmd.redirs.push({ op: '2>&1' });
                    break;
                case '|':
                    if (empty(cmd)) throw syntaxError('|');
                    pipeline.push(cmd);
                    cmd = { words: [], redirs: [] };
                    break;
                case '&&':
                case '||':
                case ';':
                    if (empty(cmd)) throw syntaxError(tok.v);
                    pipeline.push(cmd);
                    list.push({ op: pendingOp, pipeline });
                    pipeline = [];
                    cmd = { words: [], redirs: [] };
                    pendingOp = tok.v;
                    break;
                case '&':
                    throw new ShellError('los procesos en segundo plano (&) no están disponibles en esta terminal');
                default:
                    throw syntaxError(tok.v);
            }
        }
        if (!empty(cmd)) {
            pipeline.push(cmd);
        } else if (pipeline.length) {
            throw syntaxError('|');
        } else if (pendingOp && pendingOp !== ';') {
            throw syntaxError(pendingOp);
        }
        if (pipeline.length) list.push({ op: pendingOp, pipeline });
        return list;
    }

    /* =====================================================================
     * 3. Comodines (globbing)
     * ===================================================================== */

    // Convierte un componente con comodines en expresión regular.
    // `chars` es un array de { c, active } (active = comodín sin comillas).
    function globRegex(chars) {
        let re = '^';
        for (let i = 0; i < chars.length; i++) {
            const { c, active } = chars[i];
            if (active && c === '*') re += '.*';
            else if (active && c === '?') re += '.';
            else if (active && c === '[') {
                // Buscar el cierre de la clase
                let j = i + 1;
                let cls = '';
                if (j < chars.length && (chars[j].c === '!' || chars[j].c === '^')) { cls += '^'; j++; }
                if (j < chars.length && chars[j].c === ']') { cls += '\\]'; j++; }
                while (j < chars.length && chars[j].c !== ']') {
                    cls += chars[j].c === '\\' ? '\\\\' : chars[j].c;
                    j++;
                }
                if (j < chars.length) {
                    re += '[' + cls + ']';
                    i = j;
                } else {
                    re += '\\[';
                }
            } else {
                re += c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
            }
        }
        return new RegExp(re + '$');
    }

    function hasActiveGlob(chars) {
        return chars.some(ch => ch.active && (ch.c === '*' || ch.c === '?' || ch.c === '['));
    }

    /** Coincidencia tipo fnmatch (para find -name y similares). */
    function fnmatch(pattern, name, ignoreCase = false) {
        const chars = [...pattern].map(c => ({ c, active: true }));
        const re = globRegex(chars);
        return ignoreCase ? new RegExp(re.source, 'i').test(name) : re.test(name);
    }

    /* =====================================================================
     * 4. La shell
     * ===================================================================== */

    const MAX_DEPTH = 8;

    class Shell {
        constructor(opts = {}) {
            this.fs = opts.fs;
            this.hostname = opts.hostname || 'escape';
            const user = opts.user || 'agente';
            const home = opts.home || `/home/${user}`;
            this.sessions = [{ user, home, cwd: VFS.split(opts.cwd || home), oldpwd: null }];
            this.env = Object.assign({
                HOME: home,
                USER: user,
                LOGNAME: user,
                SHELL: '/bin/bash',
                PATH: '/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin',
                LANG: 'es_ES.UTF-8',
                TERM: 'xterm-256color',
                HOSTNAME: this.hostname
            }, opts.env || {});
            this.aliases = Object.assign({ ll: 'ls -alF', la: 'ls -A', l: 'ls -CF' }, opts.aliases || {});
            this.history = [];
            this.lastStatus = 0;
            this.columns = 80;
            this.processes = opts.processes || [];
            this.nextPid = opts.nextPid || 4100;
            this.programs = opts.programs || {};     // programas propios de cada misión
            this.gameCommands = {};                  // comandos del juego (mision, pista...)
            this.sudoLectured = false;
            this.depth = 0;
            this._activeEvents = [];
            this.fs.onRead = path => {
                for (const ev of this._activeEvents) {
                    if (!ev.reads.includes(path)) ev.reads.push(path);
                }
            };
        }

        /* ---------- Estado de la sesión ---------- */

        get session() { return this.sessions[this.sessions.length - 1]; }
        get user() { return this.session.user; }
        get home() { return this.session.home; }
        get cwd() { return this.session.cwd; }
        set cwd(parts) { this.session.cwd = parts; }
        get cwdString() { return VFS.join(this.cwd); }

        /** Ruta corta para el prompt: /home/agente/docs -> ~/docs */
        displayPath(parts = this.cwd) {
            const path = VFS.join(parts);
            const home = this.home;
            if (path === home) return '~';
            if (home !== '/' && path.startsWith(home + '/')) return '~' + path.slice(home.length);
            return path;
        }

        promptText() {
            const sign = this.user === 'root' ? '#' : '$';
            return `${this.user}@${this.hostname}:${this.displayPath()}${sign}`;
        }

        resolve(path, cwd = this.cwd) {
            return VFS.resolve(path, cwd, this.home);
        }

        /** Entra en una shell de otro usuario (sudo su / sudo -i). */
        pushSession(user, { login = false } = {}) {
            const home = user === 'root' ? '/root' : `/home/${user}`;
            this.sessions.push({
                user,
                home,
                cwd: login ? VFS.split(home) : [...this.cwd],
                oldpwd: null
            });
        }

        popSession() {
            if (this.sessions.length > 1) {
                this.sessions.pop();
                return true;
            }
            return false;
        }

        /* ---------- Variables ---------- */

        getVar(name, positional) {
            if (name === '?') return String(this.lastStatus);
            if (name === 'PWD') return this.cwdString;
            if (name === 'USER' || name === 'LOGNAME') return this.user;
            if (name === 'HOME') return this.home;
            if (positional) {
                if (name === '#') return String(positional.length - 1);
                if (name === '@' || name === '*') return positional.slice(1).join(' ');
                if (/^\d$/.test(name)) return positional[Number(name)] || '';
            } else if (/^\d$/.test(name)) {
                return name === '0' ? 'bash' : '';
            } else if (name === '#') {
                return '0';
            }
            return this.env[name] !== undefined ? String(this.env[name]) : '';
        }

        expandVars(text, positional) {
            if (/\$\(|`/.test(text)) {
                throw new ShellError('la sustitución de comandos $(...) no está disponible en esta terminal');
            }
            return text.replace(/\$(?:\{([A-Za-z_][A-Za-z0-9_]*|[?#@*0-9])\}|([A-Za-z_][A-Za-z0-9_]*|[?#@*0-9]))/g,
                (m, a, b) => this.getVar(a || b, positional));
        }

        /* ---------- Expansión de palabras ---------- */

        /** Devuelve los argumentos resultantes de una palabra (los comodines pueden dar varios). */
        expandWord(word, positional, { glob = true } = {}) {
            const chars = [];
            word.segs.forEach((s, idx) => {
                let text = s.t;
                if (s.q === 0 && idx === 0 && (text === '~' || text.startsWith('~/'))) {
                    [...this.home].forEach(c => chars.push({ c, active: false }));
                    text = text.slice(1);
                }
                if (s.q !== 1) text = this.expandVars(text, positional);
                const active = s.q === 0;
                [...text].forEach(c => chars.push({ c, active }));
            });
            const literal = chars.map(ch => ch.c).join('');
            if (!glob || !hasActiveGlob(chars)) return [literal];
            const matches = this.glob(chars);
            return matches.length ? matches : [literal];
        }

        glob(chars) {
            // Separar en componentes por '/'
            const comps = [[]];
            for (const ch of chars) {
                if (ch.c === '/') comps.push([]);
                else comps[comps.length - 1].push(ch);
            }
            const absolute = chars.length > 0 && chars[0].c === '/';
            let results = [{ display: absolute ? '' : null, parts: absolute ? [] : [...this.cwd] }];
            const lastIndex = comps.length - 1;

            comps.forEach((comp, idx) => {
                if (comp.length === 0) {
                    if (idx === 0) return; // ruta absoluta
                    // barra final: solo directorios
                    if (idx === lastIndex) {
                        results = results.filter(r => this.fs.isDir(r.parts)).map(r => ({ ...r, display: r.display + '/' }));
                    }
                    return;
                }
                const text = comp.map(ch => ch.c).join('');
                const next = [];
                for (const r of results) {
                    const join = (name) => (r.display === null ? name : r.display + '/' + name);
                    if (!hasActiveGlob(comp)) {
                        if (text === '.' || text === '..') {
                            next.push({ display: join(text), parts: VFS.resolve(text, r.parts, this.home) });
                        } else {
                            next.push({ display: join(text), parts: [...r.parts, text] });
                        }
                        continue;
                    }
                    const dir = this.fs.node(r.parts);
                    if (!dir || dir.type !== 'dir') continue;
                    if (!VFS.can(dir, this.user, 4) || !VFS.can(dir, this.user, 1)) continue;
                    const re = globRegex(comp);
                    const showHidden = comp[0].c === '.';
                    Object.keys(dir.children).sort().forEach(name => {
                        if (name.startsWith('.') && !showHidden) return;
                        if (re.test(name)) next.push({ display: join(name), parts: [...r.parts, name] });
                    });
                }
                results = next;
            });
            return results
                .filter(r => this.fs.exists(r.parts))
                .map(r => (r.display === '' ? '/' : r.display))
                .sort((a, b) => a.localeCompare(b, 'es'));
        }

        /* ---------- Historial ---------- */

        /** Expande !! y !n como hace bash. Devuelve null si no hay nada que expandir. */
        expandHistory(line) {
            if (!line.includes('!')) return null;
            let changed = false;
            let error = null;
            const out = line.replace(/!(!|-?\d+|[A-Za-z][\w.-]*)/g, (m, ref) => {
                let found;
                if (ref === '!') found = this.history[this.history.length - 1];
                else if (/^-?\d+$/.test(ref)) {
                    const n = Number(ref);
                    found = n < 0 ? this.history[this.history.length + n] : this.history[n - 1];
                } else {
                    found = [...this.history].reverse().find(h => h.startsWith(ref));
                }
                if (found === undefined) {
                    error = `${m}: evento no encontrado`;
                    return m;
                }
                changed = true;
                return found;
            });
            if (error) throw new ShellError(error);
            return changed ? out : null;
        }

        /* ---------- Ejecución ---------- */

        /**
         * Ejecuta una línea escrita por el usuario.
         * Devuelve { chunks, events, status } donde chunks es la salida
         * a mostrar ({ text, cls } o { clear: true }).
         */
        run(line) {
            const chunks = [];
            const events = [];
            const io = {
                isTTY: true,
                out: (text, cls) => chunks.push({ text: String(text), cls: cls || null }),
                err: (text) => chunks.push({ text: String(text), cls: 'err' }),
                control: (c) => chunks.push(c)
            };
            this._events = events;
            this.exitRequested = false;
            try {
                this.runText(line, io, null);
            } catch (e) {
                if (e instanceof ShellError) {
                    io.err(`bash: ${e.message}\n`);
                    this.lastStatus = 2;
                } else {
                    throw e;
                }
            }
            return { chunks, events, status: this.lastStatus };
        }

        runText(text, io, positional) {
            let list;
            try {
                list = parse(tokenize(text));
            } catch (e) {
                if (e instanceof ShellError) {
                    io.err(`bash: ${e.message}\n`);
                    this.lastStatus = 2;
                    return 2;
                }
                throw e;
            }
            for (const item of list) {
                if (item.op === '&&' && this.lastStatus !== 0) continue;
                if (item.op === '||' && this.lastStatus === 0) continue;
                this.lastStatus = this.runPipeline(item.pipeline, io, positional);
                if (this.exitRequested) break;
            }
            return this.lastStatus;
        }

        runPipeline(cmds, io, positional) {
            let stdin = null;
            let status = 0;
            const names = [];
            const pipelineEvents = [];
            cmds.forEach((cmd, idx) => {
                const res = this.runSimple(cmd, io, {
                    stdin,
                    piped: idx < cmds.length - 1,
                    positional,
                    pipeline: names,
                    pipelineEvents
                });
                status = res.status;
                stdin = res.stdout;
            });
            return status;
        }

        runSimple(cmd, io, { stdin, piped, positional, pipeline, pipelineEvents }) {
            let argv = [];
            const assignments = [];
            try {
                // Asignaciones del tipo VAR=valor al principio
                let w = 0;
                while (w < cmd.words.length) {
                    const first = cmd.words[w].segs[0];
                    const m = first && first.q === 0 && first.t.match(/^([A-Za-z_][A-Za-z0-9_]*)=(.*)$/s);
                    if (!m) break;
                    const rest = { segs: [{ t: m[2], q: 0 }, ...cmd.words[w].segs.slice(1)] };
                    assignments.push([m[1], this.expandWord(rest, positional, { glob: false })[0]]);
                    w++;
                }
                for (; w < cmd.words.length; w++) {
                    argv.push(...this.expandWord(cmd.words[w], positional));
                }
            } catch (e) {
                if (!(e instanceof ShellError)) throw e;
                io.err(`bash: ${e.message}\n`);
                return { status: 1, stdout: piped ? '' : null };
            }

            // Alias (solo la primera palabra, sin comillas)
            if (argv.length && cmd.words.length && cmd.words[assignments.length] &&
                cmd.words[assignments.length].segs.every(s => s.q === 0) && this.aliases[argv[0]]) {
                const aliasWords = tokenize(this.aliases[argv[0]]).filter(t => t.type === 'word');
                const expanded = [];
                aliasWords.forEach(word => expanded.push(...this.expandWord(word, positional)));
                argv = [...expanded, ...argv.slice(1)];
            }

            if (argv.length === 0) {
                assignments.forEach(([k, v]) => { this.env[k] = v; });
            }

            // Preparar salidas
            let stdoutBuf = '';
            let stderrBuf = '';
            let stdoutTarget = piped ? 'pipe' : 'tty';
            let stderrTarget = 'tty';
            const files = { out: null, err: null };
            let input = stdin;

            for (const r of cmd.redirs) {
                if (r.op === '2>&1') { stderrTarget = 'stdout'; continue; }
                let target;
                try {
                    target = this.expandWord(r.word, positional, { glob: false })[0];
                } catch (e) {
                    if (!(e instanceof ShellError)) throw e;
                    io.err(`bash: ${e.message}\n`);
                    return { status: 1, stdout: piped ? '' : null };
                }
                const parts = this.resolve(target);
                try {
                    if (r.op === '<') {
                        input = this.fs.readFile(parts, this.user);
                    } else {
                        const append = r.op === '>>' || r.op === '2>>';
                        // Como bash: el archivo se crea (o vacía) antes de ejecutar el comando
                        this.fs.writeFile(parts, '', this.user, { append: true });
                        if (!append) this.fs.writeFile(parts, '', this.user);
                        const spec = { parts, append, path: VFS.join(parts) };
                        if (r.op === '>' || r.op === '>>') { files.out = spec; stdoutTarget = 'file'; }
                        else if (r.op === '&>') { files.out = spec; stdoutTarget = 'file'; stderrTarget = 'stdout'; }
                        else { files.err = spec; stderrTarget = 'file'; }
                    }
                } catch (e) {
                    if (!(e instanceof VFS.FsError)) throw e;
                    io.err(`bash: ${target}: ${e.message}\n`);
                    return { status: 1, stdout: piped ? '' : null };
                }
            }

            if (argv.length === 0) {
                return { status: 0, stdout: piped ? '' : null };
            }

            const event = {
                name: argv[0],
                cmd: null,
                args: argv.slice(1),
                argv,
                user: this.user,
                cwdBefore: this.cwdString,
                cwd: null,
                stdout: '',
                stderr: '',
                reads: [],
                exit: 0,
                piped,
                pipeline,
                redirect: files.out ? files.out.path : null,
                stderrToTTY: stderrTarget === 'tty' || (stderrTarget === 'stdout' && stdoutTarget === 'tty'),
                result: null
            };
            pipeline.push(argv[0]);
            pipelineEvents.push(event);
            event.pipelineEvents = pipelineEvents;

            const stdoutTTY = stdoutTarget === 'tty' && io.isTTY;
            const writeOut = (text, cls) => {
                if (text === undefined || text === null || text === '') return;
                text = String(text);
                event.stdout += text;
                if (stdoutTarget === 'tty') io.out(text, cls);
                else stdoutBuf += text;
            };
            const writeErr = (text) => {
                if (!text) return;
                text = String(text);
                event.stderr += text;
                if (stderrTarget === 'tty') io.err(text);
                else if (stderrTarget === 'stdout') {
                    if (stdoutTarget === 'tty') io.err(text);
                    else stdoutBuf += text;
                } else stderrBuf += text;
            };

            const savedEnv = {};
            if (argv.length) {
                assignments.forEach(([k, v]) => { savedEnv[k] = this.env[k]; this.env[k] = v; });
            }

            const ctx = this.makeContext({
                argv,
                user: this.user,
                stdin: input,
                out: writeOut,
                err: writeErr,
                isTTY: stdoutTTY,
                event,
                io,
                positional
            });

            this._activeEvents.push(event);
            let status;
            try {
                status = this.exec(ctx);
            } finally {
                this._activeEvents.pop();
                Object.entries(savedEnv).forEach(([k, v]) => {
                    if (v === undefined) delete this.env[k]; else this.env[k] = v;
                });
            }
            event.exit = status;
            event.cwd = this.cwdString;
            if (this._events) this._events.push(event);

            // Volcar redirecciones a archivo
            try {
                if (files.out) this.fs.writeFile(files.out.parts, stdoutBuf, this.user, { append: true });
                if (files.err) this.fs.writeFile(files.err.parts, stderrBuf, this.user, { append: true });
            } catch (e) {
                if (!(e instanceof VFS.FsError)) throw e;
                io.err(`bash: ${e.message}\n`);
            }
            return { status, stdout: piped ? stdoutBuf : null };
        }

        /** Crea el contexto que reciben los comandos. */
        makeContext({ argv, user, stdin, out, err, isTTY, event, io, positional }) {
            const sh = this;
            return {
                sh,
                fs: this.fs,
                argv,
                name: argv[0],
                args: argv.slice(1),
                user,
                stdin,
                out,
                err,
                isTTY,
                event,
                io,
                positional,
                get cwd() { return sh.cwd; },
                resolve: (p) => sh.resolve(p),
                columns: this.columns
            };
        }

        /** Decide qué ejecutar: ruta, orden interna, comando del juego o programa del PATH. */
        exec(ctx) {
            const name = ctx.argv[0];
            const builtins = ET.builtins || {};
            const commands = ET.commands || {};

            if (ctx.args[0] === '--help' && !name.includes('/') && ET.manual && ET.manual[name] &&
                (builtins[name] || commands[name])) {
                ctx.event.cmd = name;
                ET.printUsage(ctx, name);
                return 0;
            }

            if (name.includes('/')) return this.execPath(name, ctx);

            if (builtins[name]) {
                ctx.event.cmd = name;
                return builtins[name](ctx);
            }
            if (this.gameCommands[name]) {
                ctx.event.cmd = name;
                return this.gameCommands[name](ctx);
            }
            const found = this.which(name, ctx.user);
            if (found) return this.execNode(found.node, found.parts, ctx);

            ctx.event.cmd = null;
            ctx.err(`${name}: comando no encontrado\n`);
            const tip = ET.suggestCommand ? ET.suggestCommand(name, this) : null;
            // El consejo va directo a la pantalla, salvo que se hayan silenciado los errores (2>/dev/null)
            if (tip && ctx.event.stderrToTTY !== false) ctx.io.out(tip + '\n', 'info');
            return 127;
        }

        execPath(path, ctx) {
            const parts = this.resolve(path);
            let node;
            try {
                node = this.fs.lookup(parts, ctx.user);
            } catch (e) {
                if (!(e instanceof VFS.FsError)) throw e;
                ctx.err(`bash: ${path}: ${e.message}\n`);
                return e.code === 'ENOENT' ? 127 : 126;
            }
            if (node.type === 'dir') {
                ctx.err(`bash: ${path}: Es un directorio\n`);
                return 126;
            }
            if (!this.fs.canExec(node, ctx.user)) {
                ctx.err(`bash: ${path}: Permiso denegado\n`);
                if (ctx.io.isTTY) {
                    ctx.io.out(`  (consejo: el archivo no tiene permiso de ejecución; compruébalo con 'ls -l')\n`, 'info');
                }
                return 126;
            }
            return this.execNode(node, parts, ctx);
        }

        execNode(node, parts, ctx) {
            ctx.event.path = VFS.join(parts);
            if (node.program) {
                ctx.event.cmd = node.program;
                const impl = this.programs[node.program] || (ET.commands || {})[node.program];
                if (!impl) {
                    ctx.err(`bash: ${ctx.name}: no se puede ejecutar el fichero binario\n`);
                    return 126;
                }
                if (ctx.args[0] === '--help' && ET.manual && ET.manual[node.program] && !this.programs[node.program]) {
                    ET.printUsage(ctx, node.program);
                    return 0;
                }
                const status = impl(ctx);
                return typeof status === 'number' ? status : 0;
            }
            if (node.binary || node.device) {
                ctx.err(`bash: ${ctx.name}: no se puede ejecutar el fichero binario: Formato de ejecutable incorrecto\n`);
                return 126;
            }
            ctx.event.cmd = 'script';
            return this.runScript(node.content, ctx);
        }

        /** Busca un programa en las carpetas del PATH. */
        which(name, user = this.user) {
            const dirs = (this.env.PATH || '').split(':').filter(Boolean);
            for (const dir of dirs) {
                const parts = [...VFS.split(dir), name];
                const node = this.fs.node(parts);
                if (node && node.type === 'file' && VFS.can(node, user, 1)) {
                    return { parts, node, path: VFS.join(parts) };
                }
            }
            return null;
        }

        /** Ejecuta un script línea a línea (con $1, $2... disponibles). */
        runScript(content, ctx) {
            if (this.depth >= MAX_DEPTH) {
                ctx.err('bash: demasiados niveles de scripts anidados\n');
                return 1;
            }
            const positional = [ctx.name, ...ctx.args];
            const io = {
                isTTY: ctx.isTTY,
                out: (t, c) => ctx.out(t, c),
                err: (t) => ctx.err(t),
                control: (c) => ctx.io.control && ctx.io.control(c)
            };
            this.depth++;
            const savedStatus = this.lastStatus;
            let status = 0;
            try {
                for (const raw of String(content).split('\n')) {
                    const line = raw.trim();
                    if (!line || line.startsWith('#')) continue;
                    status = this.runText(line, io, positional);
                    if (this.exitRequested) {
                        this.exitRequested = false;
                        break;
                    }
                }
            } finally {
                this.depth--;
            }
            this.lastStatus = savedStatus;
            return status;
        }

        /**
         * Ejecuta argv como otro usuario reutilizando las salidas del
         * contexto actual (lo usa sudo).
         */
        execAs(argv, parentCtx, user) {
            const event = {
                name: argv[0],
                cmd: null,
                args: argv.slice(1),
                argv,
                user,
                cwdBefore: this.cwdString,
                cwd: null,
                stdout: '',
                stderr: '',
                reads: [],
                exit: 0,
                piped: parentCtx.event.piped,
                pipeline: parentCtx.event.pipeline,
                redirect: parentCtx.event.redirect,
                stderrToTTY: parentCtx.event.stderrToTTY,
                result: null,
                viaSudo: true
            };
            const ctx = this.makeContext({
                argv,
                user,
                stdin: parentCtx.stdin,
                out: (t, c) => { event.stdout += t; parentCtx.out(t, c); },
                err: (t) => { event.stderr += t; parentCtx.err(t); },
                isTTY: parentCtx.isTTY,
                event,
                io: parentCtx.io,
                positional: parentCtx.positional
            });
            // Durante la ejecución, la sesión actual actúa como el otro usuario
            const session = this.session;
            const savedUser = session.user;
            session.user = user;
            this._activeEvents.push(event);
            let status;
            try {
                status = this.exec(ctx);
            } finally {
                this._activeEvents.pop();
                session.user = savedUser;
            }
            event.exit = status;
            event.cwd = this.cwdString;
            if (this._events) this._events.push(event);
            return status;
        }

        /* ---------- Procesos ---------- */

        spawnPid() {
            return this.nextPid++;
        }

        findProcess(pid) {
            return this.processes.find(p => p.pid === pid);
        }

        /* ---------- Autocompletado (Tab) ---------- */

        /**
         * Devuelve { line, options } con la línea completada y, si hay
         * varias posibilidades, la lista para mostrarla.
         */
        complete(line) {
            const m = line.match(/^(.*?)([^\s|;&<>]*)$/s);
            const before = m[1];
            const word = m[2];
            const prevTokens = before.trim().split(/\s+/).filter(Boolean);
            const prev = prevTokens[prevTokens.length - 1];
            const isCommandPos = prevTokens.length === 0 || ['|', '||', '&&', ';', 'sudo', 'which', 'man', 'type'].includes(prev) ||
                /[|;&]$/.test(before.trim());

            let candidates;
            if (isCommandPos && !word.includes('/')) {
                candidates = this.commandNames()
                    .filter(n => n.startsWith(word))
                    .map(n => ({ value: n, suffix: ' ' }));
            } else {
                candidates = this.pathCandidates(word, isCommandPos);
            }
            if (candidates.length === 0) return { line, options: [] };
            if (candidates.length === 1) {
                const c = candidates[0];
                return { line: before + c.value + c.suffix, options: [] };
            }
            // Prefijo común
            let prefix = candidates[0].value;
            for (const c of candidates) {
                while (!c.value.startsWith(prefix)) prefix = prefix.slice(0, -1);
            }
            const options = candidates.map(c => c.label || c.value);
            if (prefix.length > word.length) return { line: before + prefix, options: [] };
            return { line, options };
        }

        commandNames() {
            const names = new Set([
                ...Object.keys(ET.builtins || {}),
                ...Object.keys(this.gameCommands),
                ...Object.keys(this.aliases)
            ]);
            const dirs = (this.env.PATH || '').split(':').filter(Boolean);
            for (const dir of dirs) {
                const node = this.fs.node(VFS.split(dir));
                if (!node || node.type !== 'dir') continue;
                Object.entries(node.children).forEach(([name, child]) => {
                    if (!name.startsWith('.') && child.type === 'file' && VFS.can(child, this.user, 1)) names.add(name);
                });
            }
            return [...names].sort();
        }

        pathCandidates(word, executablesOnly) {
            let expanded = word;
            if (word === '~' || word.startsWith('~/')) expanded = this.home + word.slice(1);
            const slash = expanded.lastIndexOf('/');
            const dirPart = slash >= 0 ? expanded.slice(0, slash + 1) : '';
            const base = slash >= 0 ? expanded.slice(slash + 1) : expanded;
            const shownDir = slash >= 0 ? word.slice(0, word.length - base.length) : '';
            const dirParts = dirPart ? this.resolve(dirPart || '.') : [...this.cwd];
            const dir = this.fs.node(dirParts);
            if (!dir || dir.type !== 'dir' || !VFS.can(dir, this.user, 4)) return [];
            return Object.keys(dir.children)
                .filter(name => name.startsWith(base) && (base.startsWith('.') || !name.startsWith('.')))
                .filter(name => !executablesOnly || dir.children[name].type === 'dir' || VFS.can(dir.children[name], this.user, 1))
                .sort()
                .map(name => {
                    const isDir = dir.children[name].type === 'dir';
                    return {
                        value: shownDir + name,
                        suffix: isDir ? '/' : ' ',
                        label: name + (isDir ? '/' : '')
                    };
                });
        }

        /* ---------- Guardado ---------- */

        snapshot() {
            return {
                fs: this.fs.toJSON(),
                sessions: JSON.parse(JSON.stringify(this.sessions)),
                env: { ...this.env },
                aliases: { ...this.aliases },
                history: [...this.history],
                lastStatus: this.lastStatus,
                processes: JSON.parse(JSON.stringify(this.processes)),
                nextPid: this.nextPid,
                sudoLectured: this.sudoLectured
            };
        }

        restore(data) {
            this.fs.root = JSON.parse(JSON.stringify(data.fs));
            this.sessions = data.sessions;
            this.env = data.env;
            this.aliases = data.aliases || this.aliases;
            this.history = data.history || [];
            this.lastStatus = data.lastStatus || 0;
            this.processes = data.processes || [];
            this.nextPid = data.nextPid || this.nextPid;
            this.sudoLectured = !!data.sudoLectured;
        }
    }

    ET.Shell = Shell;
    ET.ShellError = ShellError;
    ET.shellParser = { tokenize, parse, globRegex, fnmatch };
    ET.fnmatch = fnmatch;
})(globalThis.ET = globalThis.ET || {});
