// Comprueba que la shell simulada se comporta como bash en lo que se enseña:
// rutas, comillas, comodines, tuberías, redirecciones, permisos y sudo.
// Ejecutar con:  npm test
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadET } = require('./load');

const ET = loadET();

function newShell() {
    return new ET.Shell({ fs: ET.buildBaseFilesystem(), processes: ET.baseProcesses() });
}

/** Ejecuta una línea y devuelve {out, err, status}. */
function sh(shell, line) {
    const res = shell.run(line);
    const out = res.chunks.filter(c => c.cls !== 'err' && typeof c.text === 'string').map(c => c.text).join('');
    const err = res.chunks.filter(c => c.cls === 'err').map(c => c.text).join('');
    return { out, err, status: res.status };
}

test('pwd, cd y rutas relativas con varios niveles', () => {
    const s = newShell();
    assert.equal(sh(s, 'pwd').out, '/home/agente\n');
    sh(s, 'cd /var/log');
    assert.equal(sh(s, 'pwd').out, '/var/log\n');
    sh(s, 'cd ../..');
    assert.equal(sh(s, 'pwd').out, '/\n');
    sh(s, 'cd home/agente/documentos');
    assert.equal(sh(s, 'pwd').out, '/home/agente/documentos\n');
    sh(s, 'cd ../../agente/./descargas/..');
    assert.equal(sh(s, 'pwd').out, '/home/agente\n');
    sh(s, 'cd /etc');
    sh(s, 'cd -');
    assert.equal(sh(s, 'pwd').out, '/home/agente\n');
    sh(s, 'cd /tmp');
    sh(s, 'cd');
    assert.equal(sh(s, 'pwd').out, '/home/agente\n');
    sh(s, 'cd ~/documentos');
    assert.equal(sh(s, 'pwd').out, '/home/agente/documentos\n');
});

test('cd informa de errores como bash', () => {
    const s = newShell();
    const r = sh(s, 'cd /no/existe');
    assert.equal(r.status, 1);
    assert.match(r.err, /cd: \/no\/existe: No existe el archivo o el directorio/);
    assert.match(sh(s, 'cd /etc/hostname').err, /No es un directorio/);
    assert.match(sh(s, 'cd /root').err, /Permiso denegado/);
    assert.equal(sh(s, 'pwd').out, '/home/agente\n');
});

test('Linux distingue mayúsculas y minúsculas', () => {
    const s = newShell();
    const r = sh(s, 'LS');
    assert.equal(r.status, 127);
    assert.match(r.err, /LS: comando no encontrado/);
    assert.match(sh(s, 'cat /ETC/hostname').err, /No existe el archivo/);
});

test('ls: archivos ocultos, opciones combinadas y formato largo', () => {
    const s = newShell();
    assert.doesNotMatch(sh(s, 'ls').out, /\.bashrc/);
    assert.match(sh(s, 'ls -a').out, /\.bashrc/);
    const long = sh(s, 'ls -la').out;
    assert.match(long, /^total \d+/);
    assert.match(long, /drwxr-xr-x\s+\d+ agente agente .* documentos/);
    assert.equal(sh(s, 'ls -l -a').out, long);
    assert.match(sh(s, 'ls -ld /tmp').out, /^drwxrwxrwt/);
    assert.equal(sh(s, 'ls /no').status, 2);
});

test('comillas, variables y escapes', () => {
    const s = newShell();
    assert.equal(sh(s, 'echo "hola   mundo"').out, 'hola   mundo\n');
    assert.equal(sh(s, 'echo hola   mundo').out, 'hola mundo\n');
    assert.equal(sh(s, "echo '$HOME'").out, '$HOME\n');
    assert.equal(sh(s, 'echo "$HOME"').out, '/home/agente\n');
    assert.equal(sh(s, 'echo ${USER}@$HOSTNAME').out, 'agente@escape\n');
    assert.equal(sh(s, 'echo a\\ b').out, 'a b\n');
    sh(s, 'NOMBRE=mundo');
    assert.equal(sh(s, 'echo "hola $NOMBRE"').out, 'hola mundo\n');
    assert.match(sh(s, 'echo "sin cerrar').err, /bash:/);
});

test('comodines * ? y [..]', () => {
    const s = newShell();
    sh(s, 'mkdir /tmp/g && cd /tmp/g && touch a.txt b.txt c.log d1 d2 .oculto');
    assert.equal(sh(s, 'echo *.txt').out, 'a.txt b.txt\n');
    assert.equal(sh(s, 'echo d?').out, 'd1 d2\n');
    assert.equal(sh(s, 'echo [ab].txt').out, 'a.txt b.txt\n');
    assert.equal(sh(s, 'echo *').out, 'a.txt b.txt c.log d1 d2\n');
    // Sin coincidencias, bash deja el patrón tal cual
    assert.equal(sh(s, 'echo *.png').out, '*.png\n');
    assert.equal(sh(s, 'echo "*.txt"').out, '*.txt\n');
    assert.equal(sh(s, 'echo ~/*.txt').out, '~/*.txt\n'.replace('~', '/home/agente'));
});

test('tuberías y filtros', () => {
    const s = newShell();
    assert.equal(sh(s, 'printf_no_existe 2>/dev/null | wc -l').out.trim(), '0');
    assert.equal(sh(s, 'echo -e "b\\na\\nb\\nc" | sort | uniq -c | sort -rn | head -1').out.trim(), '2 b');
    assert.equal(sh(s, 'cat /etc/passwd | grep agente | cut -d: -f6').out, '/home/agente\n');
    assert.equal(sh(s, 'echo hola | tr a-z A-Z').out, 'HOLA\n');
    assert.equal(sh(s, 'grep -c root /etc/passwd').out.trim(), '1');
});

test('redirecciones > >> < y 2>', () => {
    const s = newShell();
    sh(s, 'echo uno > /tmp/f.txt');
    sh(s, 'echo dos >> /tmp/f.txt');
    assert.equal(sh(s, 'cat /tmp/f.txt').out, 'uno\ndos\n');
    sh(s, 'echo tres > /tmp/f.txt');
    assert.equal(sh(s, 'cat /tmp/f.txt').out, 'tres\n');
    assert.equal(sh(s, 'wc -l < /tmp/f.txt').out.trim(), '1');
    const r = sh(s, 'cat /no/existe 2> /tmp/errores.txt');
    assert.equal(r.err, '');
    assert.match(sh(s, 'cat /tmp/errores.txt').out, /No existe el archivo/);
    assert.equal(sh(s, 'ls /root 2>/dev/null').err, '');
    assert.match(sh(s, 'echo x > /etc/passwd').err, /Permiso denegado/);
});

test('operadores ; && || y código de salida $?', () => {
    const s = newShell();
    assert.equal(sh(s, 'true && echo si || echo no').out, 'si\n');
    assert.equal(sh(s, 'false && echo si || echo no').out, 'no\n');
    assert.equal(sh(s, 'echo a; echo b').out, 'a\nb\n');
    sh(s, 'cat /no/existe');
    assert.equal(sh(s, 'echo $?').out, '1\n');
    assert.equal(sh(s, 'echo $?').out, '0\n');
});

test('crear, copiar, mover y borrar', () => {
    const s = newShell();
    sh(s, 'mkdir -p /tmp/a/b/c');
    assert.equal(sh(s, 'ls -d /tmp/a/b/c').out, '/tmp/a/b/c\n');
    assert.match(sh(s, 'mkdir /tmp/x/y').err, /No existe el archivo/);
    sh(s, 'echo dato > /tmp/a/f.txt');
    sh(s, 'cp /tmp/a/f.txt /tmp/a/b/');
    sh(s, 'mv /tmp/a/f.txt /tmp/a/g.txt');
    assert.equal(sh(s, 'cat /tmp/a/b/f.txt /tmp/a/g.txt').out, 'dato\ndato\n');
    assert.match(sh(s, 'rm /tmp/a').err, /Es un directorio/);
    assert.match(sh(s, 'rmdir /tmp/a').err, /no está vacío/);
    sh(s, 'rm -r /tmp/a');
    assert.equal(sh(s, 'ls /tmp/a').status, 2);
    assert.match(sh(s, 'cp -r /no /tmp/z').err, /No existe/);
});

test('permisos: chmod y ejecución de scripts', () => {
    const s = newShell();
    sh(s, 'echo \'#!/bin/bash\' > ~/hola.sh');
    sh(s, 'echo \'echo "Hola $1"\' >> ~/hola.sh');
    const denied = sh(s, './hola.sh');
    assert.equal(denied.status, 126);
    assert.match(denied.err, /Permiso denegado/);
    sh(s, 'chmod +x hola.sh');
    assert.match(sh(s, 'ls -l hola.sh').out, /^-rwxr-xr-x/);
    assert.equal(sh(s, './hola.sh mundo').out, 'Hola mundo\n');
    assert.equal(sh(s, 'bash hola.sh Linux').out, 'Hola Linux\n');
    sh(s, 'chmod 600 hola.sh');
    assert.match(sh(s, 'ls -l hola.sh').out, /^-rw-------/);
    sh(s, 'chmod u=rwx,go=r hola.sh');
    assert.match(sh(s, 'ls -l hola.sh').out, /^-rwxr--r--/);
    assert.match(sh(s, 'chmod 777 /etc/passwd').err, /no permitida/i);
});

test('sudo y su: privilegios de root', () => {
    const s = newShell();
    assert.match(sh(s, 'cat /etc/shadow').err, /Permiso denegado/);
    assert.match(sh(s, 'sudo cat /etc/shadow').out, /^root:/m);
    assert.equal(sh(s, 'sudo whoami').out, 'root\n');
    assert.equal(sh(s, 'whoami').out, 'agente\n');
    sh(s, 'sudo -i');
    assert.equal(sh(s, 'whoami').out, 'root\n');
    assert.equal(sh(s, 'pwd').out, '/root\n');
    sh(s, 'exit');
    assert.equal(sh(s, 'whoami').out, 'agente\n');
    assert.match(sh(s, 'sudo cd /root').err, /orden no encontrada/);
});

test('find y grep recursivos', () => {
    const s = newShell();
    assert.equal(sh(s, 'find /home/agente -name "*.txt"').out, '/home/agente/documentos/notas.txt\n');
    assert.equal(sh(s, 'find /home/agente -maxdepth 1 -type d -name doc*').out, '/home/agente/documentos\n');
    assert.match(sh(s, 'find / -name hosts').err, /Permiso denegado/);
    assert.equal(sh(s, 'find / -name hosts 2>/dev/null').out, '/etc/hosts\n');
    assert.match(sh(s, 'grep -r agente /etc 2>/dev/null').out, /^\/etc\/passwd:/m);
    assert.equal(sh(s, 'grep -i AGENTE /etc/hostname').status, 1);
});

test('procesos: ps, kill y señales', () => {
    const s = newShell();
    assert.match(sh(s, 'ps aux').out, /nginx/);
    assert.match(sh(s, 'kill 1').err, /no permitida/);
    assert.match(sh(s, 'kill 99999').err, /No existe el proceso/);
    assert.match(sh(s, 'kill -l').out, /KILL/);
});

test('alias, historial y type', () => {
    const s = newShell();
    assert.equal(sh(s, 'll').out, sh(s, 'ls -alF').out);
    sh(s, "alias saluda='echo hola'");
    assert.equal(sh(s, 'saluda').out, 'hola\n');
    assert.match(sh(s, 'type cd').out, /orden interna/);
    assert.match(sh(s, 'type ls').out, /\/usr\/bin\/ls/);
    s.history.push('echo repetido');
    assert.equal(s.expandHistory('!!'), 'echo repetido');
});

test('sugerencias para errores típicos de principiante', () => {
    const s = newShell();
    assert.match(sh(s, 'cd..').err + sh(s, 'cd..').out, /cd \.\./);
    assert.match(sh(s, 'dir').err + sh(s, 'dir').out, /ls/);
    assert.match(sh(s, 'ls-la').err + sh(s, 'ls-la').out, /ls -la/);
});

test('autocompletado con Tab', () => {
    const s = newShell();
    assert.equal(s.complete('cd /op').line, 'cd /opt/');
    assert.equal(s.complete('cat ~/.bash').line, 'cat ~/.bashrc ');
    const multi = s.complete('ls /usr/s');
    assert.equal(multi.line, 'ls /usr/s');
    assert.deepEqual(multi.options.sort(), ['sbin/', 'share/']);
    assert.equal(s.complete('whoa').line, 'whoami ');
});

test('man y --help documentan cada comando', () => {
    const s = newShell();
    const names = Object.keys(ET.commands);
    for (const name of names) {
        const r = sh(s, `man ${name}`);
        assert.equal(r.status, 0, `falta la página de manual de ${name}: ${r.err}`);
    }
    assert.match(sh(s, 'ls --help').out, /ls/);
    assert.match(sh(s, 'man -k directorio').out, /cd|mkdir|pwd/);
});
