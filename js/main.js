/*
 * Arranque del juego
 * ------------------
 * Se carga el último. Comprueba que todo está disponible e inicia el juego.
 */
(function (ET) {
    'use strict';

    const required = ['VFS', 'Shell', 'commands', 'manual', 'buildBaseFilesystem', 'missions', 'MissionRun', 'Terminal', 'Game'];
    const missing = required.filter(name => !ET[name]);

    // El botón "INICIAR MISIÓN" de la pantalla de inicio llama a startGame()
    window.startGame = function () {
        if (missing.length) {
            alert('No se ha podido cargar el juego. Recarga la página.');
            return;
        }
        ET.Game.start();
    };

    // Compatibilidad con la versión anterior
    window.exitGame = function () {
        if (ET.Game) ET.Game.confirmExit();
    };

    function boot() {
        document.querySelectorAll('.current-year').forEach((el) => {
            el.textContent = String(new Date().getFullYear());
        });

        if (missing.length) {
            console.error('Escape Terminal: faltan componentes:', missing.join(', '));
            return;
        }
        ET.Game.init();
    }

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
    else boot();
})(globalThis.ET = globalThis.ET || {});
