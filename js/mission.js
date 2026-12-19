/*
 * Motor de una misión
 * -------------------
 * Crea el sistema de archivos y la shell de una misión, ejecuta los
 * comandos del jugador y comprueba los objetivos. No toca el DOM, así
 * que se puede probar con Node (ver tests/).
 */
(function (ET) {
    'use strict';

    const VFS = ET.VFS;
    const HOME = '/home/agente';
    const POINTS_PER_OBJECTIVE = 50;
    const HINTS_PER_MISSION = 3;

    /** Generador pseudoaleatorio con semilla (mulberry32) para poder repetir partidas en los tests. */
    function createRng(seed) {
        if (seed === undefined) return Math.random;
        let a = seed >>> 0;
        return function () {
            a = (a + 0x6D2B79F5) >>> 0;
            let t = a;
            t = Math.imul(t ^ (t >>> 15), t | 1);
            t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
            return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };
    }

    /** Herramientas que reciben las misiones en setup() para preparar el escenario. */
    class MissionBuilder {
        constructor(run, rng) {
            this.run = run;
            this.fs = run.fs;
            this.rng = rng;
            this.vars = run.vars;
        }

        defaultOwner(path) {
            return path === HOME || path.startsWith(HOME + '/') ? 'agente' : 'root';
        }

        dir(path, opts = {}) {
            const parts = VFS.split(path);
            let cur = this.fs.root;
            parts.forEach((seg, i) => {
                if (!cur.children[seg]) {
                    const sub = VFS.join(parts.slice(0, i + 1));
                    cur.children[seg] = VFS.makeDir({
                        owner: i === parts.length - 1 && opts.owner ? opts.owner : this.defaultOwner(sub),
                        mode: i === parts.length - 1 && opts.mode !== undefined ? opts.mode : 0o755
                    });
                }
                cur = cur.children[seg];
            });
            return cur;
        }

        add(path, content, opts = {}) {
            const parts = VFS.split(path);
            const parent = this.dir(VFS.join(parts.slice(0, -1)));
            let text = String(content);
            if (text && !text.endsWith('\n') && !opts.binary) text += '\n';
            const node = VFS.makeFile(text, {
                owner: opts.owner || this.defaultOwner(path),
                mode: opts.mode !== undefined ? opts.mode : 0o644,
                program: opts.program,
                binary: opts.binary
            });
            parent.children[parts[parts.length - 1]] = node;
            return node;
        }

        append(path, text) {
            const node = this.fs.node(VFS.split(path));
            if (!node) return this.add(path, text);
            if (node.content && !node.content.endsWith('\n')) node.content += '\n';
            node.content += text.endsWith('\n') ? text : text + '\n';
            return node;
        }

        program(path, name) {
            return this.add(path, ET.fsHelpers.BIN + ` ${name} `, { mode: 0o755, program: name, binary: true });
        }

        proc(p) {
            this.run.shell.processes.push(Object.assign({ tty: '?', stat: 'S', start: '09:00', time: '0:00', cpu: 0, mem: 0.1 }, p));
        }

        int(min, max) {
            return min + Math.floor(this.rng() * (max - min + 1));
        }

        pick(list) {
            return list[Math.floor(this.rng() * list.length)];
        }

        shuffle(list) {
            const a = [...list];
            for (let i = a.length - 1; i > 0; i--) {
                const j = Math.floor(this.rng() * (i + 1));
                [a[i], a[j]] = [a[j], a[i]];
            }
            return a;
        }

        token(length) {
            const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
            let s = '';
            for (let i = 0; i < length; i++) s += chars[Math.floor(this.rng() * chars.length)];
            return s;
        }
    }

    class MissionRun {
        constructor(mission, { seed, snapshot } = {}) {
            this.mission = mission;
            this.vars = {};
            this.mem = {};
            this.done = [];
            this.hintsLeft = HINTS_PER_MISSION;
            this.revealed = [];
            this.errors = 0;
            this.commands = 0;
            this.score = 0;
            this.fs = ET.buildBaseFilesystem();
            this.shell = new ET.Shell({
                fs: this.fs,
                processes: ET.baseProcesses(),
                programs: this.wrapPrograms(mission.programs || {})
            });
            if (snapshot) {
                this.restore(snapshot);
            } else {
                mission.setup(new MissionBuilder(this, createRng(seed)));
            }
        }

        wrapPrograms(programs) {
            const wrapped = {};
            Object.entries(programs).forEach(([name, fn]) => {
                wrapped[name] = ctx => fn(ctx, this);
            });
            return wrapped;
        }

        get objectives() {
            return this.mission.objectives;
        }

        get finished() {
            return this.done.length === this.objectives.length;
        }

        currentObjective() {
            return this.objectives.find(o => !this.done.includes(o.id)) || null;
        }

        /** Sustituye {clave} por los valores secretos de la misión. */
        fill(text) {
            return String(text).replace(/\{(\w+)\}/g, (m, k) => (this.vars[k] !== undefined ? this.vars[k] : m));
        }

        /** API que reciben los objetivos y afterCommand para consultar el estado. */
        stateApi(events) {
            const fs = this.fs;
            const shell = this.shell;
            const run = this;
            const nodeAt = path => fs.node(VFS.split(path));
            const api = {
                events,
                vars: this.vars,
                mem: this.mem,
                done: id => run.done.includes(id),
                cwd: shell.cwdString,
                user: shell.user,
                ran: (cmd, pred) => events.some(e => e.cmd === cmd && e.exit === 0 && (!pred || pred(e))),
                read: path => events.some(e => e.reads.includes(path)),
                node: nodeAt,
                exists: path => !!nodeAt(path),
                isDir: path => { const n = nodeAt(path); return !!n && n.type === 'dir'; },
                content: path => { const n = nodeAt(path); return n && n.type === 'file' ? n.content : null; },
                proc: tag => shell.processes.find(p => p.tag === tag),
                argPaths: e => e.args.filter(a => !a.startsWith('-')).map(a => VFS.join(VFS.resolve(a, VFS.split(e.cwdBefore), shell.home))),
                anyFile: (root, pred) => {
                    let found = false;
                    fs.walk(VFS.split(root), (parts, node) => {
                        if (!found && node.type === 'file' && pred(parts[parts.length - 1], node)) found = true;
                    });
                    return found;
                },
                restore: (path, content, opts) => new MissionBuilder(run, Math.random).add(path, content, opts)
            };
            return api;
        }

        /**
         * Ejecuta una línea escrita por el jugador.
         * Devuelve { echo, chunks, completed, messages, victory, error }.
         */
        execute(rawLine) {
            const result = { echo: rawLine, chunks: [], completed: [], messages: [], victory: false, error: false };
            let line = rawLine;
            if (!line.trim()) return result;

            try {
                const expanded = this.shell.expandHistory(line);
                if (expanded !== null) {
                    line = expanded;
                    result.expanded = expanded;
                }
            } catch (e) {
                if (!(e instanceof ET.ShellError)) throw e;
                result.chunks.push({ text: `bash: ${e.message}\n`, cls: 'err' });
                result.error = true;
                this.errors++;
                return result;
            }

            this.shell.history.push(line);
            if (this.shell.history.length > 500) this.shell.history.shift();
            this.commands++;

            const res = this.shell.run(line);
            result.chunks = res.chunks;
            result.events = res.events;
            result.status = res.status;
            if (res.chunks.some(c => c.cls === 'err')) {
                result.error = true;
                this.errors++;
            }

            // Si el directorio actual ya no existe (lo has borrado), subir al primero que exista
            if (!this.fs.isDir(this.shell.cwd)) {
                let parts = [...this.shell.cwd];
                while (parts.length && !this.fs.isDir(parts)) parts.pop();
                this.shell.cwd = parts;
                result.messages.push({ text: `(Tu directorio actual ya no existe; ahora estás en ${VFS.join(parts)})`, cls: 'info' });
            }

            const api = this.stateApi(res.events);
            if (this.mission.afterCommand) {
                const msgs = this.mission.afterCommand(api);
                if (msgs) result.messages.push(...msgs);
            }
            const api2 = this.stateApi(res.events);
            this.objectives.forEach(obj => {
                if (this.done.includes(obj.id)) return;
                let ok = false;
                try {
                    ok = !!obj.check(api2);
                } catch (e) {
                    ok = false;
                }
                if (ok) {
                    this.done.push(obj.id);
                    this.score += POINTS_PER_OBJECTIVE;
                    result.completed.push(obj);
                }
            });
            result.victory = this.finished && result.completed.length > 0;
            return result;
        }

        /** Pista para el siguiente objetivo. Las ya reveladas no gastan pistas. */
        hint() {
            const obj = this.currentObjective();
            if (!obj) return { text: 'Ya has completado todos los objetivos.', cost: 0 };
            const text = this.fill(obj.hint);
            if (this.revealed.includes(obj.id)) return { text, cost: 0, objective: obj, repeated: true };
            if (this.hintsLeft <= 0) return { text: null, cost: 0, objective: obj, empty: true };
            this.hintsLeft--;
            this.revealed.push(obj.id);
            return { text, cost: 1, objective: obj };
        }

        get hintsUsed() {
            return HINTS_PER_MISSION - this.hintsLeft;
        }

        /** Resultado final: puntos, bonus de tiempo y logros. */
        summary(timeRemaining, timeLimit) {
            const elapsed = timeLimit - timeRemaining;
            const timeBonus = Math.max(0, Math.floor(timeRemaining / 10));
            const achievements = [];
            if (elapsed < 120) achievements.push({ name: 'Velocista', description: 'Completaste la misión en menos de 2 minutos', points: 100 });
            if (this.hintsUsed === 0) achievements.push({ name: 'Experto', description: 'Completaste la misión sin usar pistas', points: 150 });
            if (this.errors === 0) achievements.push({ name: 'Perfección', description: 'Ningún comando terminó en error', points: 200 });
            const bonus = achievements.reduce((s, a) => s + a.points, 0);
            return {
                base: this.score,
                timeBonus,
                achievements,
                bonus,
                total: this.score + timeBonus + bonus,
                elapsed
            };
        }

        snapshot() {
            return {
                missionId: this.mission.id,
                vars: this.vars,
                mem: this.mem,
                done: this.done,
                hintsLeft: this.hintsLeft,
                revealed: this.revealed,
                errors: this.errors,
                commands: this.commands,
                score: this.score,
                shell: this.shell.snapshot()
            };
        }

        restore(data) {
            this.vars = Object.assign(this.vars, data.vars);
            this.mem = data.mem || {};
            this.done = data.done || [];
            this.hintsLeft = data.hintsLeft !== undefined ? data.hintsLeft : HINTS_PER_MISSION;
            this.revealed = data.revealed || [];
            this.errors = data.errors || 0;
            this.commands = data.commands || 0;
            this.score = data.score || 0;
            this.shell.restore(data.shell);
        }
    }

    MissionRun.POINTS_PER_OBJECTIVE = POINTS_PER_OBJECTIVE;
    MissionRun.HINTS_PER_MISSION = HINTS_PER_MISSION;

    ET.MissionRun = MissionRun;
    ET.MissionBuilder = MissionBuilder;
    ET.createRng = createRng;
})(globalThis.ET = globalThis.ET || {});
