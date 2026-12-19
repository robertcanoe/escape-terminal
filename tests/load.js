// Carga los scripts del juego (pensados para el navegador) en Node.
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const FILES = [
    'js/vfs.js',
    'js/shell.js',
    'js/commands.js',
    'data/manual.js',
    'data/filesystem.js',
    'data/missions.js',
    'js/mission.js'
];

function loadET() {
    delete globalThis.ET;
    for (const file of FILES) {
        vm.runInThisContext(fs.readFileSync(path.join(ROOT, file), 'utf8'), { filename: file });
    }
    return globalThis.ET;
}

module.exports = { loadET, ROOT };
