/*
 * Flujo del juego (interfaz)
 * --------------------------
 * Une la terminal con el motor de misiones: temporizador, puntuación,
 * pistas, pantallas de victoria y derrota, comandos del juego y guardado
 * automático en localStorage.
 */
(function (ET) {
    'use strict';

    const TIME_LIMIT = 600; // 10:00, como anuncia la pantalla de inicio (cada nivel fija el suyo)

    // Qué cambia al llegar a cada nivel: se explica en la primera misión de ese nivel
    const LEVEL_INTROS = {
        'Normal': 'NIVEL NORMAL: los objetivos ya no siempre te dicen qué comando usar.\n' +
            "Las pistas van en dos pasos: la primera te orienta y, si vuelves a pedirla,\n" +
            'la segunda te da el comando. Cada paso gasta una pista.',
        'Difícil': 'NIVEL DIFÍCIL: los objetivos solo dicen QUÉ conseguir, no CÓMO, y tienes\n' +
            "2 pistas. Acostúmbrate a consultar 'man comando' y 'comando --help':\n" +
            'es lo que hace cualquier administrador de sistemas.',
        'Experto': 'NIVEL EXPERTO: las pistas solo te orientan, nunca te dan el comando.\n' +
            'Tienes todo lo que has aprendido y el manual. Demuéstralo.'
    };
    const STORAGE_KEY = 'escapeTerminal.v2';
    const LEGACY_KEYS = ['escapeTerminalState', 'tutorialShown'];

    const $ = sel => document.querySelector(sel);

    function formatTime(seconds) {
        const s = Math.max(0, Math.ceil(seconds));
        return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
    }

    /* =====================================================================
     * Guardado
     * ===================================================================== */

    const Storage = {
        load() {
            try {
                LEGACY_KEYS.forEach(k => localStorage.removeItem(k));
                const data = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
                if (data && data.version === 2) return data;
            } catch (e) {
                console.warn('No se pudo leer la partida guardada:', e);
            }
            return { version: 2, completed: {}, current: null, welcomed: false };
        },
        save(data) {
            try {
                localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
            } catch (e) {
                console.warn('No se pudo guardar la partida:', e);
            }
        }
    };

    /* =====================================================================
     * Efectos visuales (en cola, para que no se pisen)
     * ===================================================================== */

    const Effects = {
        queue: [],
        busy: false,
        show(text, type) {
            // Si se acumulan (comandos muy seguidos), se descartan los más antiguos
            if (this.queue.length >= 2) this.queue.shift();
            this.queue.push({ text, type });
            if (!this.busy) this.next();
        },
        next() {
            const item = this.queue.shift();
            if (!item) {
                this.busy = false;
                return;
            }
            this.busy = true;
            const container = $('#effects-container');
            const div = document.createElement('div');
            div.className = `effect ${item.type}`;
            div.textContent = item.text;
            div.style.animation = 'fadeIn 0.3s ease-in, glow 1s infinite alternate';
            container.appendChild(div);
            setTimeout(() => {
                div.style.animation = 'fadeOut 0.3s ease-out forwards';
                setTimeout(() => {
                    div.remove();
                    this.next();
                }, 300);
            }, 1400);
        },
        clear() {
            this.queue = [];
        }
    };

    /* =====================================================================
     * Ventana modal reutilizable
     * ===================================================================== */

    const Modal = {
        open({ title, message, buttons }) {
            const container = $('#modal-container');
            container.querySelector('h2').textContent = title;
            container.querySelector('.modal-message').textContent = message;
            const box = container.querySelector('.modal-buttons');
            box.innerHTML = '';
            buttons.forEach((b, i) => {
                const btn = document.createElement('button');
                btn.type = 'button';
                btn.textContent = b.label;
                if (b.secondary) btn.className = 'secondary';
                btn.addEventListener('click', () => {
                    this.close();
                    if (b.action) b.action();
                });
                box.appendChild(btn);
                if (i === 0) setTimeout(() => btn.focus(), 30);
            });
            this.onEscape = (buttons.find(b => b.cancel) || {}).action || null;
            this.escapeEnabled = buttons.some(b => b.cancel);
            // Mientras la ventana está abierta no se pueden escribir comandos detrás
            if (!this.isOpen) this.inputWasEnabled = Boolean(Game.terminal && Game.terminal.enabled);
            if (Game.terminal) Game.terminal.setEnabled(false);
            container.style.display = 'flex';
            this.isOpen = true;
        },
        close() {
            $('#modal-container').style.display = 'none';
            const restore = this.isOpen && this.inputWasEnabled && Game.state === 'playing';
            this.isOpen = false;
            this.inputWasEnabled = false;
            if (restore) Game.terminal.setEnabled(true);
        },
        isOpen: false
    };

    /* =====================================================================
     * Juego
     * ===================================================================== */

    const Game = {
        data: null,
        run: null,
        index: 0,
        timeRemaining: TIME_LIMIT,
        timer: null,
        lastTick: 0,
        state: 'intro', // intro | playing | paused | victory | gameover
        warned: {},

        init() {
            this.data = Storage.load();
            this.terminal = new ET.Terminal({
                root: $('#terminal'),
                output: $('#output'),
                input: $('#command-input'),
                prompt: $('#input-line .prompt'),
                onSubmit: line => this.submit(line),
                onComplete: line => (this.run ? this.run.shell.complete(line) : null),
                getHistory: () => (this.run ? this.run.shell.history : [])
            });

            $('#terminal-header .btn.close').addEventListener('click', () => this.confirmExit());
            $('#terminal-header .btn.close').addEventListener('keydown', e => {
                if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    this.confirmExit();
                }
            });

            document.addEventListener('keydown', e => {
                if (e.key === 'Escape' && Modal.isOpen && Modal.escapeEnabled) {
                    Modal.close();
                    if (Modal.onEscape) Modal.onEscape();
                    return;
                }
                // En la pantalla de inicio, Enter también inicia la misión
                if (e.key === 'Enter' && this.state === 'intro' && !Modal.isOpen && $('#intro-screen').style.display !== 'none' &&
                    !(e.target && e.target.closest && e.target.closest('button'))) {
                    e.preventDefault();
                    this.start();
                }
            });

            document.addEventListener('visibilitychange', () => {
                if (document.hidden) this.save();
                this.lastTick = performance.now();
            });
            window.addEventListener('beforeunload', () => this.save());
            window.addEventListener('resize', () => {
                if (this.run) this.run.shell.columns = this.terminal.columns();
            });
        },

        /* ---------- Inicio y misiones ---------- */

        /** Botón "INICIAR MISIÓN": continúa la partida guardada o empieza la siguiente misión. */
        start() {
            if (this.state !== 'intro') return;
            $('#intro-screen').style.display = 'none';
            $('#terminal').style.display = 'flex';
            this.terminal.clear();

            const current = this.data.current;
            const savedIndex = current ? ET.missions.findIndex(m => m.id === current.run.missionId) : -1;
            if (savedIndex >= 0) {
                this.resumeMission(savedIndex, current);
            } else {
                this.startMission(this.firstPendingMission());
            }

            if (!this.data.welcomed) {
                this.data.welcomed = true;
                this.save();
                this.pauseTimer();
                Modal.open({
                    title: 'Bienvenido a Escape Terminal',
                    message: 'Vas a aprender a manejar Linux escribiendo comandos reales en una terminal.\n\n' +
                        '• Escribe un comando y pulsa Enter.\n' +
                        "• 'mision' muestra tus objetivos y 'pista' te ayuda si te atascas.\n" +
                        "• 'help' lista los comandos y 'man comando' explica cada uno.\n" +
                        '• Tab autocompleta nombres y ↑/↓ recuperan comandos anteriores.\n\n' +
                        'Hay 8 misiones y cada nivel te ayuda un poco menos que el anterior:\n' +
                        'empiezas con los comandos explicados y acabas resolviendo por tu cuenta.\n\n' +
                        'Las primeras misiones duran 10 minutos. ¡Suerte, agente!',
                    buttons: [{ label: 'Entendido', cancel: true, action: () => this.resumeTimer() }]
                });
            }
        },

        firstPendingMission() {
            const idx = ET.missions.findIndex(m => !this.data.completed[m.id]);
            return idx >= 0 ? idx : 0;
        },

        startMission(index, { quiet = false } = {}) {
            this.index = index;
            this.run = new ET.MissionRun(ET.missions[index]);
            this.setupRun();
            this.timeRemaining = this.run.timeLimit;
            this.warned = {};
            this.terminal.clear();
            if (!quiet) Effects.show('🚀 INICIANDO MISIÓN', 'success');
            this.printBriefing(true);
            this.beginPlaying();
            this.save();
        },

        resumeMission(index, saved) {
            this.index = index;
            this.run = new ET.MissionRun(ET.missions[index], { snapshot: saved.run });
            this.setupRun();
            this.timeRemaining = saved.timeRemaining;
            this.warned = { two: saved.timeRemaining <= 120, thirty: saved.timeRemaining <= 30 };
            this.terminal.clear();
            this.terminal.printLine(`Sesión restaurada: continúas la misión ${index + 1}/${ET.missions.length} con ${formatTime(this.timeRemaining)} restantes.`, 'info');
            this.terminal.printLine("(Para empezarla de cero escribe 'reiniciar'.)", 'muted');
            this.printBriefing(false);
            this.beginPlaying();
        },

        setupRun() {
            const shell = this.run.shell;
            shell.columns = this.terminal.columns();
            shell.onExitRequest = () => { this.pendingAction = () => this.confirmExit(); };
            shell.gameCommands = {
                mision: ctx => this.cmdMission(ctx),
                objetivos: ctx => this.cmdMission(ctx),
                misiones: ctx => this.cmdMissions(ctx),
                pista: ctx => this.cmdHint(ctx),
                hint: ctx => this.cmdHint(ctx),
                reiniciar: ctx => this.cmdRestart(ctx),
                salir: ctx => { this.pendingAction = () => this.confirmExit(); return 0; }
            };
        },

        beginPlaying() {
            this.state = 'playing';
            this.removeVictory();
            this.terminal.setEnabled(true);
            this.updatePrompt();
            this.updateStats();
            this.startTimer();
        },

        /* ---------- Textos de misión ---------- */

        printBriefing(full) {
            const t = this.terminal;
            const m = this.run.mission;
            t.printSpacer();
            t.printLine(`=== MISIÓN ${this.index + 1}/${ET.missions.length}: ${m.title.toUpperCase()} ===`, 'mission-header');
            const level = this.run.level;
            t.printLine(`Dificultad: ${m.difficulty}  ·  Tema: ${m.topic}`, 'mission');
            t.printLine(`Tiempo: ${formatTime(level.time)}  ·  Pistas: ${level.hints}  ·  ${level.points} pts por objetivo`, 'muted');
            const firstOfLevel = ET.missions.findIndex(x => x.difficulty === m.difficulty) === this.index;
            if (full && firstOfLevel && LEVEL_INTROS[m.difficulty]) {
                t.printLine('');
                t.printLine(LEVEL_INTROS[m.difficulty], 'info');
            }
            if (full) {
                t.printLine('');
                t.printLine(this.run.fill(m.briefing), 'mission');
            }
            this.printObjectives();
            if (full) {
                t.printLine('');
                t.printLine("Comandos del juego: 'mision' (objetivos) · 'pista' (ayuda) · 'help' (comandos) · 'man ls' (manual)", 'muted');
                t.printLine('Buena suerte, agente.', 'mission-footer');
            }
        },

        printObjectives() {
            const t = this.terminal;
            const run = this.run;
            const next = run.currentObjective();
            t.printLine('');
            t.printLine('OBJETIVOS:', 'mission');
            run.objectives.forEach((o, i) => {
                const done = run.done.includes(o.id);
                const mark = done ? '✔' : (o === next ? '➜' : '☐');
                t.printParts([[`  ${mark} ${i + 1}. `, done ? 'ok' : (o === next ? 'accent' : null)], [o.text, done ? 'done' : null]],
                    done ? 'objective done' : 'objective');
            });
        },

        /* ---------- Comandos del juego ---------- */

        cmdMission(ctx) {
            const arg = ctx.args[0];
            if (arg !== undefined) {
                const n = Number(arg);
                if (!Number.isInteger(n) || n < 1 || n > ET.missions.length) {
                    ctx.err(`mision: número de misión inválido (elige entre 1 y ${ET.missions.length}; escribe 'misiones' para verlas)\n`);
                    return 1;
                }
                this.pendingAction = () => {
                    this.data.current = null;
                    this.startMission(n - 1);
                };
                return 0;
            }
            // Se imprime después del eco del comando
            this.pendingAction = () => this.printBriefing(true);
            return 0;
        },

        cmdMissions(ctx) {
            ctx.out('MISIONES\n', ctx.isTTY ? 'heading' : null);
            ET.missions.forEach((m, i) => {
                const best = this.data.completed[m.id];
                const current = i === this.index;
                const mark = best ? '✔' : (current ? '▶' : ' ');
                const status = current ? '(en curso)' : (best ? `${best.best} pts` : '');
                ctx.out(`  ${mark} `, best ? 'ok' : (current ? 'accent' : null));
                ctx.out(`${String(i + 1).padStart(2)}. ${m.title.padEnd(26)} ${m.difficulty.padEnd(8)} ${status}\n`);
            });
            ctx.out(`\nPuntuación total: ${this.totalScore()} pts\n`);
            ctx.out("Escribe 'mision N' para jugar la misión número N.\n", ctx.isTTY ? 'muted' : null);
            return 0;
        },

        cmdHint(ctx) {
            const run = this.run;
            const h = run.hint();
            if (!h.objective) {
                ctx.out(h.texts[0] + '\n', 'info');
                return 0;
            }
            const numbered = run.hintSteps(h.objective).length > 1;
            if (h.texts.length) {
                ctx.out(`💡 PISTA (${h.objective.text}):\n`, 'info');
                h.texts.forEach((text, i) => ctx.out(`   ${numbered ? `${i + 1}) ` : ''}${text}\n`, 'accent'));
            }
            if (h.empty) {
                ctx.out(h.texts.length ? 'No te quedan más pistas en esta misión.\n' : 'No te quedan pistas en esta misión.\n', 'warn');
                if (!h.texts.length) ctx.out(`Objetivo actual: ${h.objective.text}\n`);
                ctx.out("Recursos gratis: 'help' (comandos), 'man comando' (manual) y 'comando --help'.\n", 'muted');
                this.updateStats();
                return 1;
            }
            if (h.repeated) {
                ctx.out('   (Ya habías visto todas las pistas de este objetivo: no gasta.)\n', 'muted');
                if (!run.level.steps.includes('hint')) {
                    ctx.out("   En nivel Experto las pistas no dan el comando: consulta 'man' o '--help'.\n", 'muted');
                }
            } else {
                ctx.out(`   Te quedan ${run.hintsLeft} pista${run.hintsLeft === 1 ? '' : 's'}.\n`, 'muted');
                if (h.more) ctx.out("   ¿Sigues atascado? Vuelve a escribir 'pista' para ver el comando (gasta otra).\n", 'muted');
                else if (!run.level.steps.includes('hint')) ctx.out("   En nivel Experto las pistas no dan el comando: consulta 'man' o '--help'.\n", 'muted');
            }
            this.updateStats();
            return 0;
        },

        cmdRestart() {
            this.pendingAction = () => {
                this.data.current = null;
                this.startMission(this.index);
            };
            return 0;
        },

        /* ---------- Ejecución de comandos ---------- */

        submit(line) {
            if (this.state !== 'playing' || !this.run) return;
            const prompt = this.run.shell.promptText();
            this.terminal.echoCommand(prompt, line);
            if (!line.trim()) return;

            this.pendingAction = null;
            this.run.shell.columns = this.terminal.columns();
            let result;
            try {
                result = this.run.execute(line);
            } catch (e) {
                console.error('Error ejecutando el comando:', e);
                this.terminal.printLine('Error interno del simulador. Prueba otro comando.', 'err');
                return;
            }
            if (result.expanded) this.terminal.printLine(result.expanded, 'muted');
            this.terminal.print(result.chunks);
            result.messages.forEach(m => this.terminal.printLine(m.text, m.cls));

            result.completed.forEach(obj => {
                this.terminal.printParts([['✔ Objetivo completado: ', 'ok'], [obj.text, null], [`  (+${this.run.pointsPerObjective} pts)`, 'muted']], 'objective-complete');
                this.terminal.printLine(`  📘 ${obj.learn}`, 'learn');
            });
            if (result.completed.length) {
                Effects.show(`✔ +${this.run.pointsPerObjective * result.completed.length} pts`, 'success');
                const next = this.run.currentObjective();
                if (next) this.terminal.printParts([['➜ Siguiente objetivo: ', 'accent'], [next.text, null]], 'objective-next');
            }

            this.updatePrompt();
            this.updateStats();

            if (result.victory) {
                this.victory();
                return;
            }
            this.save();
            if (this.pendingAction) {
                const action = this.pendingAction;
                this.pendingAction = null;
                action();
            }
        },

        updatePrompt() {
            if (!this.run) return;
            const shell = this.run.shell;
            this.terminal.setPrompt(shell.promptText());
            $('.terminal-title').textContent = `${shell.user}@${shell.hostname}: ${shell.displayPath()}`;
        },

        updateStats() {
            const time = $('#terminal-header .time');
            time.textContent = `⏱ ${formatTime(this.timeRemaining)}`;
            time.classList.toggle('low', this.timeRemaining <= 60);
            if (this.run) {
                $('#terminal-header .objectives').textContent = `🎯 ${this.run.done.length}/${this.run.objectives.length}`;
                $('#terminal-header .hints').textContent = `💡 ${this.run.hintsLeft}`;
                $('#terminal-header .score').textContent = `${this.run.score} pts`;
            }
        },

        /* ---------- Temporizador ---------- */

        startTimer() {
            this.stopTimer();
            this.lastTick = performance.now();
            this.timer = setInterval(() => this.tick(), 250);
        },

        stopTimer() {
            if (this.timer) clearInterval(this.timer);
            this.timer = null;
        },

        pauseTimer() {
            this.paused = true;
        },

        resumeTimer() {
            this.paused = false;
            this.lastTick = performance.now();
            this.terminal.focus();
        },

        tick() {
            const now = performance.now();
            const delta = (now - this.lastTick) / 1000;
            this.lastTick = now;
            // El tiempo no corre con la pestaña oculta ni con una ventana abierta
            if (this.state !== 'playing' || this.paused || Modal.isOpen || document.hidden) return;
            const before = Math.ceil(this.timeRemaining);
            this.timeRemaining = Math.max(0, this.timeRemaining - Math.min(delta, 1));
            if (Math.ceil(this.timeRemaining) !== before) this.updateStats();

            if (this.timeRemaining <= 120 && !this.warned.two) {
                this.warned.two = true;
                Effects.show('⚠️ 2 MINUTOS RESTANTES ⚠️', 'warning');
            }
            if (this.timeRemaining <= 30 && !this.warned.thirty) {
                this.warned.thirty = true;
                Effects.show('⏳ 30 SEGUNDOS', 'warning');
            }
            if (this.timeRemaining <= 0) this.gameOver();
        },

        /* ---------- Victoria y derrota ---------- */

        victory() {
            this.stopTimer();
            this.state = 'victory';
            this.terminal.setEnabled(false);
            const mission = this.run.mission;
            const sum = this.run.summary(this.timeRemaining, this.run.timeLimit);
            const prev = this.data.completed[mission.id];
            const record = !prev || sum.total > prev.best;
            this.data.completed[mission.id] = { best: Math.max(sum.total, prev ? prev.best : 0) };
            this.data.current = null;
            this.save();

            const isLast = this.index === ET.missions.length - 1;
            const allDone = ET.missions.every(m => this.data.completed[m.id]);

            this.removeVictory();
            const div = document.createElement('div');
            div.className = 'victory-screen fade-effect';
            div.setAttribute('role', 'dialog');
            div.setAttribute('aria-modal', 'true');
            div.setAttribute('aria-labelledby', 'victory-title');

            const h2 = document.createElement('h2');
            h2.id = 'victory-title';
            h2.textContent = isLast && allDone ? '¡HAS ESCAPADO!' : '¡MISIÓN COMPLETADA!';
            div.appendChild(h2);

            const subtitle = document.createElement('p');
            subtitle.className = 'victory-subtitle';
            subtitle.textContent = `Misión ${this.index + 1}/${ET.missions.length}: ${mission.title}`;
            div.appendChild(subtitle);

            const stats = document.createElement('div');
            stats.className = 'stats-container';
            const statRow = (label, value) => {
                const row = document.createElement('div');
                row.className = 'stat-item';
                const l = document.createElement('span');
                l.className = 'stat-label';
                l.textContent = label;
                const v = document.createElement('span');
                v.className = 'stat-value';
                v.textContent = value;
                row.append(l, v);
                stats.appendChild(row);
            };
            statRow('Tiempo empleado:', formatTime(sum.elapsed));
            statRow('Objetivos:', `${sum.base} pts`);
            statRow('Bonus de tiempo:', `+${sum.timeBonus}`);
            statRow('Pistas usadas:', String(this.run.hintsUsed));

            if (sum.achievements.length) {
                const box = document.createElement('div');
                box.className = 'achievements-container';
                const h3 = document.createElement('h3');
                h3.textContent = 'Logros desbloqueados';
                const ul = document.createElement('ul');
                ul.className = 'achievements-list';
                sum.achievements.forEach(a => {
                    const li = document.createElement('li');
                    li.className = 'achievement';
                    const n = document.createElement('span');
                    n.className = 'achievement-name';
                    n.textContent = a.name;
                    const d = document.createElement('span');
                    d.className = 'achievement-desc';
                    d.textContent = a.description;
                    const p = document.createElement('span');
                    p.className = 'achievement-points';
                    p.textContent = `+${a.points}`;
                    li.append(n, d, p);
                    ul.appendChild(li);
                });
                box.append(h3, ul);
                stats.appendChild(box);
            }

            const learned = document.createElement('div');
            learned.className = 'learned-container';
            const lh = document.createElement('h3');
            lh.textContent = 'Has practicado';
            const tags = document.createElement('div');
            tags.className = 'learned-tags';
            mission.learned.forEach(cmd => {
                const tag = document.createElement('code');
                tag.textContent = cmd;
                tags.appendChild(tag);
            });
            learned.append(lh, tags);
            stats.appendChild(learned);

            const final = document.createElement('div');
            final.className = 'final-score';
            final.textContent = `Puntuación: ${sum.total}${record && prev ? '  ¡nuevo récord!' : ''}`;
            stats.appendChild(final);

            const total = document.createElement('div');
            total.className = 'total-score';
            total.textContent = `Puntuación total de la campaña: ${this.totalScore()} pts`;
            stats.appendChild(total);
            div.appendChild(stats);

            const buttons = document.createElement('div');
            buttons.className = 'victory-buttons';
            const next = document.createElement('button');
            next.type = 'button';
            next.className = 'next-mission';
            if (isLast) {
                next.textContent = allDone ? 'Jugar de nuevo' : 'Misiones pendientes';
                next.addEventListener('click', () => this.startMission(allDone ? 0 : this.firstPendingMission()));
            } else {
                next.textContent = 'Siguiente Misión';
                next.addEventListener('click', () => this.startMission(this.index + 1));
            }
            const exit = document.createElement('button');
            exit.type = 'button';
            exit.className = 'exit-game';
            exit.textContent = 'Salir';
            exit.addEventListener('click', () => this.exitToIntro());
            buttons.append(next, exit);
            div.appendChild(buttons);

            document.body.appendChild(div);
            setTimeout(() => next.focus({ preventScroll: true }), 50);

            Effects.show(isLast && allDone ? '🏆 ¡HAS ESCAPADO! 🏆' : '🏆 ¡MISIÓN COMPLETADA! 🏆', 'success');
            if (sum.timeBonus) Effects.show(`⭐ +${sum.timeBonus} pts por tiempo`, 'success');
        },

        removeVictory() {
            document.querySelectorAll('.victory-screen').forEach(el => el.remove());
        },

        gameOver() {
            this.stopTimer();
            this.state = 'gameover';
            this.terminal.setEnabled(false);
            this.data.current = null;
            this.save();
            Effects.show('❌ MISIÓN FALLIDA ❌', 'error');
            this.terminal.printLine('Se agotó el tiempo. Sistema bloqueado.', 'err');
            const left = this.run.objectives.length - this.run.done.length;
            Modal.open({
                title: 'GAME OVER',
                message: `Se agotó el tiempo y el sistema se ha bloqueado.\nTe faltaban ${left} objetivo${left === 1 ? '' : 's'}. ` +
                    'Cada intento genera claves nuevas, así que tendrás que volver a encontrarlas.',
                buttons: [
                    { label: 'Reintentar misión', action: () => this.startMission(this.index) },
                    { label: 'Salir', secondary: true, action: () => this.exitToIntro() }
                ]
            });
        },

        /* ---------- Salir ---------- */

        confirmExit() {
            if (this.state !== 'playing') {
                this.exitToIntro();
                return;
            }
            Modal.open({
                title: '¿Salir de la misión?',
                message: 'Tu progreso se guarda automáticamente: la próxima vez que pulses "INICIAR MISIÓN" continuarás donde lo dejaste.',
                buttons: [
                    { label: 'Salir', action: () => this.exitToIntro() },
                    { label: 'Seguir jugando', secondary: true, cancel: true, action: () => this.terminal.focus() }
                ]
            });
        },

        exitToIntro() {
            this.save();
            this.stopTimer();
            Effects.clear();
            this.state = 'intro';
            this.removeVictory();
            Modal.close();
            this.terminal.setEnabled(false);
            $('#terminal').style.display = 'none';
            $('#intro-screen').style.display = 'flex';
            const button = $('#intro-screen .start-button');
            if (button) button.focus({ preventScroll: true });
        },

        /* ---------- Persistencia ---------- */

        save() {
            if (this.state === 'playing' && this.run) {
                this.data.current = { run: this.run.snapshot(), timeRemaining: Math.ceil(this.timeRemaining) };
            }
            Storage.save(this.data);
        },

        totalScore() {
            return Object.values(this.data.completed).reduce((s, c) => s + (c.best || 0), 0);
        }
    };

    ET.Game = Game;
    ET.formatTime = formatTime;
    ET.Modal = Modal;
})(globalThis.ET = globalThis.ET || {});
