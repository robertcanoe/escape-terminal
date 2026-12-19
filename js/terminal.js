/*
 * Interfaz de la terminal (DOM)
 * -----------------------------
 * Pinta la salida, gestiona la línea de entrada, el historial (↑/↓),
 * el autocompletado (Tab) y los atajos (Ctrl+L, Ctrl+C...).
 * No sabe nada del juego: recibe callbacks.
 */
(function (ET) {
    'use strict';

    class Terminal {
        constructor({ root, output, input, prompt, onSubmit, onComplete, getHistory }) {
            this.root = root;
            this.output = output;
            this.input = input;
            this.promptEl = prompt;
            this.onSubmit = onSubmit;
            this.onComplete = onComplete;
            this.getHistory = getHistory || (() => []);
            this.historyIndex = -1;
            this.draft = '';
            this.lastTabLine = null;
            this.enabled = true;
            this.bindEvents();
        }

        bindEvents() {
            this.input.addEventListener('keydown', e => this.onKeyDown(e));

            // Clic en la terminal: enfocar la entrada salvo que se esté seleccionando texto
            this.root.addEventListener('mouseup', () => {
                const selection = window.getSelection && window.getSelection();
                if (selection && selection.toString()) return;
                this.focus();
            });

            // Clic en un comando anterior: lo copia en la línea de entrada
            this.output.addEventListener('click', e => {
                const line = e.target.closest('.terminal-line.command');
                if (!line || !this.enabled) return;
                const selection = window.getSelection && window.getSelection();
                if (selection && selection.toString()) return;
                this.input.value = line.dataset.command || '';
                this.focus();
            });
        }

        onKeyDown(e) {
            if (!this.enabled) return;
            const history = this.getHistory();

            if (e.key !== 'Tab') this.lastTabLine = null;

            if (e.key === 'Enter') {
                e.preventDefault();
                const line = this.input.value;
                this.input.value = '';
                this.historyIndex = -1;
                this.draft = '';
                this.onSubmit(line);
                return;
            }
            if (e.key === 'ArrowUp') {
                e.preventDefault();
                if (!history.length) return;
                if (this.historyIndex === -1) this.draft = this.input.value;
                this.historyIndex = Math.min(this.historyIndex + 1, history.length - 1);
                this.setInput(history[history.length - 1 - this.historyIndex]);
                return;
            }
            if (e.key === 'ArrowDown') {
                e.preventDefault();
                if (this.historyIndex <= -1) return;
                this.historyIndex--;
                this.setInput(this.historyIndex === -1 ? this.draft : history[history.length - 1 - this.historyIndex]);
                return;
            }
            if (e.key === 'Tab') {
                e.preventDefault();
                this.complete();
                return;
            }
            if (e.ctrlKey && !e.altKey && !e.metaKey) {
                const key = e.key.toLowerCase();
                if (key === 'l') {
                    e.preventDefault();
                    this.clear();
                } else if (key === 'c') {
                    // Con texto seleccionado, Ctrl+C copia como siempre
                    const selection = window.getSelection && window.getSelection();
                    const inputSelected = this.input.selectionStart !== this.input.selectionEnd;
                    if ((selection && selection.toString()) || inputSelected) return;
                    e.preventDefault();
                    this.echoCommand(this.promptEl.textContent, this.input.value + '^C');
                    this.input.value = '';
                    this.historyIndex = -1;
                } else if (key === 'u') {
                    e.preventDefault();
                    this.input.value = this.input.value.slice(this.input.selectionStart);
                    this.input.setSelectionRange(0, 0);
                } else if (key === 'a') {
                    e.preventDefault();
                    this.input.setSelectionRange(0, 0);
                } else if (key === 'e') {
                    e.preventDefault();
                    const end = this.input.value.length;
                    this.input.setSelectionRange(end, end);
                }
            }
        }

        setInput(value) {
            this.input.value = value;
            const end = value.length;
            requestAnimationFrame(() => this.input.setSelectionRange(end, end));
        }

        complete() {
            const before = this.input.value.slice(0, this.input.selectionStart);
            const after = this.input.value.slice(this.input.selectionEnd);
            const result = this.onComplete(before);
            if (!result) return;
            if (result.line !== before) {
                this.input.value = result.line + after;
                const pos = result.line.length;
                this.input.setSelectionRange(pos, pos);
                this.lastTabLine = null;
                return;
            }
            if (result.options.length) {
                // Como bash: la segunda pulsación de Tab muestra las opciones
                if (this.lastTabLine === before) {
                    this.echoCommand(this.promptEl.textContent, this.input.value);
                    this.printColumns(result.options);
                    this.lastTabLine = null;
                } else {
                    this.lastTabLine = before;
                }
            }
        }

        /* ---------- Salida ---------- */

        newLine(extraClass) {
            const div = document.createElement('div');
            div.className = 'terminal-line' + (extraClass ? ' ' + extraClass : '');
            return div;
        }

        /** Pinta los fragmentos que devuelve la shell ({text, cls} o {clear}). */
        print(chunks) {
            let line = null;
            const flush = () => {
                if (line) this.output.appendChild(line);
                line = null;
            };
            for (const chunk of chunks) {
                if (chunk.clear) {
                    line = null;
                    this.clear();
                    continue;
                }
                const pieces = String(chunk.text).split('\n');
                pieces.forEach((piece, i) => {
                    if (i > 0) {
                        if (!line) line = this.newLine();
                        flush();
                    }
                    if (piece === '') return;
                    if (!line) line = this.newLine();
                    const span = document.createElement('span');
                    if (chunk.cls) span.className = 't-' + chunk.cls;
                    span.textContent = piece;
                    line.appendChild(span);
                });
            }
            flush();
            this.scrollToBottom();
        }

        /** Escribe un texto (puede tener varias líneas) con un estilo. */
        printLine(text, cls) {
            String(text).split('\n').forEach(piece => {
                const div = this.newLine(cls ? 'line-' + cls : '');
                div.textContent = piece;
                this.output.appendChild(div);
            });
            this.scrollToBottom();
        }

        /** Escribe varias partes con estilos distintos en una misma línea. */
        printParts(parts, lineClass) {
            const div = this.newLine(lineClass);
            parts.forEach(([text, cls]) => {
                const span = document.createElement('span');
                if (cls) span.className = 't-' + cls;
                span.textContent = text;
                div.appendChild(span);
            });
            this.output.appendChild(div);
            this.scrollToBottom();
        }

        printSpacer() {
            const div = document.createElement('div');
            div.className = 'terminal-spacer';
            this.output.appendChild(div);
        }

        printColumns(items) {
            const width = this.columns();
            const max = Math.max(...items.map(i => i.length)) + 2;
            const perRow = Math.max(1, Math.floor(width / max));
            for (let i = 0; i < items.length; i += perRow) {
                this.printLine(items.slice(i, i + perRow).map(it => it.padEnd(max)).join('').trimEnd());
            }
        }

        echoCommand(prompt, command) {
            const div = this.newLine('command');
            div.dataset.command = command.replace(/\^C$/, '');
            const p = document.createElement('span');
            p.className = 't-prompt';
            p.textContent = prompt + ' ';
            const c = document.createElement('span');
            c.textContent = command;
            div.appendChild(p);
            div.appendChild(c);
            this.output.appendChild(div);
            this.scrollToBottom();
        }

        clear() {
            this.output.innerHTML = '';
        }

        scrollToBottom() {
            requestAnimationFrame(() => {
                this.output.scrollTop = this.output.scrollHeight;
            });
        }

        /* ---------- Estado ---------- */

        setPrompt(text) {
            this.promptEl.textContent = text;
        }

        setEnabled(enabled) {
            this.enabled = enabled;
            this.input.disabled = !enabled;
            if (enabled) this.focus();
        }

        focus() {
            if (!this.enabled) return;
            // Sin desplazar la página en móviles
            try { this.input.focus({ preventScroll: true }); } catch (e) { this.input.focus(); }
        }

        /** Cuántos caracteres caben en una línea (para que ls reparta columnas). */
        columns() {
            const probe = document.createElement('span');
            probe.className = 'terminal-probe';
            probe.textContent = 'M'.repeat(20);
            this.output.appendChild(probe);
            const charWidth = probe.getBoundingClientRect().width / 20 || 9.6;
            probe.remove();
            const style = getComputedStyle(this.output);
            const inner = this.output.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight) - 16;
            return Math.max(20, Math.floor(inner / charWidth));
        }
    }

    ET.Terminal = Terminal;
})(globalThis.ET = globalThis.ET || {});
