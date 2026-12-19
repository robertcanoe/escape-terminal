// Comprueba que todas las misiones se pueden completar y que sus
// mecánicas especiales (virus que se regenera, avisos...) funcionan.
// Ejecutar con:  npm test   (o  node --test tests/*.test.js)
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadET } = require('./load');

const ET = loadET();
const out = res => res.chunks.map(c => c.text || '').join('');

function missionById(id) {
    const m = ET.missions.find(x => x.id === id);
    assert.ok(m, `no existe la misión ${id}`);
    return m;
}

/** Ejecuta comandos y devuelve la última respuesta. Falla si un comando se rompe. */
function play(run, commands) {
    let last;
    for (const cmd of commands) {
        last = run.execute(typeof cmd === 'function' ? cmd(run.vars) : cmd);
    }
    return last;
}

function assertCompleted(run) {
    const missing = run.objectives.filter(o => !run.done.includes(o.id)).map(o => o.id);
    assert.deepEqual(missing, [], `objetivos sin completar: ${missing.join(', ')}`);
}

// Soluciones "de libro" (las mismas que dan las pistas)
const SOLUTIONS = {
    'primer-acceso': [
        'pwd', 'ls', 'cat bienvenida.txt', 'ls -a', 'cat .nota_admin',
        'cd /opt/emergencia', 'cat protocolo.txt', 'cd ..', 'cd'
    ],
    'ordenar-pruebas': [
        'mkdir -p ~/evidencias/logs ~/evidencias/capturas',
        'cd ~/descargas',
        'mv *.log ~/evidencias/logs/',
        'mv *.png ~/evidencias/capturas/',
        'ls *.tmp',
        'rm *.tmp',
        'tree ~/evidencias'
    ],
    'recuperacion-datos': [
        'ls -a /backup', 'cat /backup/.key', 'which decrypt', 'mkdir ~/rescate',
        v => `decrypt /backup/recovery.dat ${v.key} > ~/rescate/datos.txt`,
        'cp ~/rescate/datos.txt ~/rescate/datos.bak'
    ],
    'caza-virus': [
        'grep -ri virus /var/log', 'cat /var/log/infection.log', 'ps aux',
        v => `kill -9 ${v.pid}`, 'rm /tmp/virus/malware.exe', 'cd /tmp/virus', './antivirus.sh --scan'
    ],
    'hackear-kernel': [
        'find / -name hack_tool.sh 2>/dev/null', 'ls -la /sys/kernel', 'cat /sys/kernel/.password',
        'chmod +x /sys/kernel/hack_tool.sh', 'cd /sys/kernel', v => `./hack_tool.sh ${v.password}`
    ],
    'rastreo-intruso': [
        'head /var/log/auth.log', 'grep Failed /var/log/auth.log', 'grep Failed /var/log/auth.log | wc -l',
        "grep Failed /var/log/auth.log | awk '{print $11}' | sort | uniq -c | sort -nr",
        v => `echo "sshd: ${v.ip}" >> /etc/hosts.deny`
    ],
    'escalada-privilegios': [
        'whoami', 'id', "grep ':0:' /etc/passwd", 'sudo ls /root', 'sudo cat /root/plan.txt',
        'sudo rm /etc/cron.d/actualizar', 'sudo rm /usr/local/bin/.puerta_trasera', 'sudo userdel soporte'
    ],
    'mensaje-fragmentado': [
        'cat pista_final.txt', 'find / -name "*.frag" 2>/dev/null',
        v => `cat ${v.p1} ${v.p2} ${v.p3} | base64 -d`,
        v => `cat ${v.p1} ${v.p2} ${v.p3} | base64 -d > ~/mensaje.txt`,
        v => `/opt/salida/escapar.sh ${v.code}`
    ]
};

test('hay una solución para cada misión', () => {
    assert.deepEqual(ET.missions.map(m => m.id).sort(), Object.keys(SOLUTIONS).sort());
});

for (const mission of ET.missions) {
    test(`la misión "${mission.title}" se puede completar`, () => {
        for (const seed of [1, 2, 3]) {
            const run = new ET.MissionRun(mission, { seed });
            const last = play(run, SOLUTIONS[mission.id]);
            assertCompleted(run);
            assert.equal(last.victory, true, 'el último comando debería dar la victoria');
            assert.equal(run.score, mission.objectives.length * ET.MissionRun.POINTS_PER_OBJECTIVE);
        }
    });

    test(`"${mission.title}": cada objetivo tiene texto, pista y explicación`, () => {
        const ids = new Set();
        mission.objectives.forEach(o => {
            assert.ok(o.id && !ids.has(o.id), `id duplicado o vacío: ${o.id}`);
            ids.add(o.id);
            assert.ok(o.text && o.hint && o.learn && typeof o.check === 'function', `objetivo incompleto: ${o.id}`);
        });
        const run = new ET.MissionRun(mission, { seed: 7 });
        mission.objectives.forEach(o => assert.doesNotMatch(run.fill(o.hint), /\{\w+\}/, `pista con hueco sin rellenar: ${o.id}`));
    });

    test(`"${mission.title}": ningún objetivo se cumple sin hacer nada`, () => {
        const run = new ET.MissionRun(mission, { seed: 4 });
        const res = run.execute('true');
        assert.deepEqual(res.completed.map(o => o.id), []);
    });
}

test('las claves cambian en cada partida', () => {
    const a = new ET.MissionRun(missionById('recuperacion-datos'), { seed: 10 });
    const b = new ET.MissionRun(missionById('recuperacion-datos'), { seed: 11 });
    assert.notEqual(a.vars.key, b.vars.key);
});

test('caza del virus: el virus se regenera si se borra antes de matar el proceso', () => {
    const run = new ET.MissionRun(missionById('caza-virus'), { seed: 1 });
    const res = run.execute('rm /tmp/virus/malware.exe');
    assert.ok(run.fs.exists(['tmp', 'virus', 'malware.exe']), 'el archivo debería volver');
    assert.match(res.messages.map(m => m.text).join(''), /vuelto a copiar/);
    assert.ok(!run.done.includes('borrar'));
});

test('caza del virus: SIGTERM se ignora y SIGKILL funciona', () => {
    const run = new ET.MissionRun(missionById('caza-virus'), { seed: 1 });
    run.execute(`kill ${run.vars.pid}`);
    assert.ok(run.shell.processes.some(p => p.tag === 'malware'), 'kill normal no debería bastar');
    run.execute(`kill -9 ${run.vars.pid}`);
    assert.ok(!run.shell.processes.some(p => p.tag === 'malware'));
    assert.ok(run.done.includes('kill'));
});

test('caza del virus: el antivirus no da el visto bueno con amenazas activas', () => {
    const run = new ET.MissionRun(missionById('caza-virus'), { seed: 1 });
    const res = run.execute('/tmp/virus/antivirus.sh --scan');
    assert.match(out(res), /Amenazas encontradas: 2/);
    assert.ok(!run.done.includes('scan'));
});

test('hackear el kernel: sin chmod +x la herramienta no se puede ejecutar', () => {
    const run = new ET.MissionRun(missionById('hackear-kernel'), { seed: 1 });
    const res = run.execute(`/sys/kernel/hack_tool.sh ${run.vars.password}`);
    assert.match(out(res), /Permiso denegado/);
    assert.ok(!run.done.includes('hack'));
});

test('hackear el kernel: find muestra errores de permisos y 2>/dev/null los oculta', () => {
    const run = new ET.MissionRun(missionById('hackear-kernel'), { seed: 1 });
    assert.match(out(run.execute('find / -name hack_tool.sh')), /find: '\/root': Permiso denegado/);
    const quiet = out(run.execute('find / -name hack_tool.sh 2>/dev/null'));
    assert.equal(quiet, '/sys/kernel/hack_tool.sh\n');
});

test('rastreo del intruso: la IP atacante es la que más se repite', () => {
    const run = new ET.MissionRun(missionById('rastreo-intruso'), { seed: 5 });
    const res = run.execute("grep Failed /var/log/auth.log | cut -d' ' -f11 | sort | uniq -c | sort -nr | head -1");
    assert.match(out(res), new RegExp(`14 ${run.vars.ip.replace(/\./g, '\\.')}`));
    assert.equal(out(run.execute('grep -c Failed /var/log/auth.log')), '23\n');
});

test('rastreo del intruso: sobrescribir hosts.deny con > avisa y no cuenta', () => {
    const run = new ET.MissionRun(missionById('rastreo-intruso'), { seed: 5 });
    const res = run.execute(`echo "sshd: ${run.vars.ip}" > /etc/hosts.deny`);
    assert.match(res.messages.map(m => m.text).join(''), /198\.51\.100\.23/);
    assert.ok(!run.done.includes('bloquear'));
    run.execute('echo "sshd: 198.51.100.23" >> /etc/hosts.deny');
    assert.ok(run.done.includes('bloquear'));
});

test('escalada de privilegios: sin sudo no se puede leer /root ni borrar usuarios', () => {
    const run = new ET.MissionRun(missionById('escalada-privilegios'), { seed: 1 });
    assert.match(out(run.execute('cat /root/plan.txt')), /Permiso denegado/);
    assert.match(out(run.execute('userdel soporte')), /Permiso denegado/);
    assert.match(out(run.execute('rm /etc/cron.d/actualizar')), /Permiso denegado/);
    assert.equal(run.done.length, 0);
});

test('escalada de privilegios: también se resuelve desde una shell de root (sudo -i)', () => {
    const run = new ET.MissionRun(missionById('escalada-privilegios'), { seed: 1 });
    play(run, ['id', 'cat /etc/passwd', 'sudo -i']);
    assert.equal(run.shell.user, 'root');
    assert.equal(run.shell.promptText(), 'root@escape:~#');
    play(run, ['cat plan.txt', 'rm /etc/cron.d/actualizar /usr/local/bin/.puerta_trasera', 'userdel soporte']);
    assertCompleted(run);
    run.execute('exit');
    assert.equal(run.shell.user, 'agente');
});

test('ordenar las pruebas: borrar informe.txt avisa e impide completar la misión', () => {
    const run = new ET.MissionRun(missionById('ordenar-pruebas'), { seed: 1 });
    const res = run.execute('rm ~/descargas/*');
    assert.match(res.messages.map(m => m.text).join(''), /informe\.txt/);
    assert.ok(!run.done.includes('limpiar'));
});

test('mensaje fragmentado: en el orden equivocado no se decodifica la clave', () => {
    const run = new ET.MissionRun(missionById('mensaje-fragmentado'), { seed: 1 });
    run.execute(`cat ${run.vars.p3} ${run.vars.p2} ${run.vars.p1} | base64 -d`);
    assert.ok(!run.done.includes('decodificar'));
});

test('las pistas se gastan una vez por objetivo y se agotan', () => {
    const run = new ET.MissionRun(missionById('primer-acceso'), { seed: 1 });
    const h1 = run.hint();
    assert.equal(h1.cost, 1);
    assert.equal(run.hint().cost, 0, 'repetir la misma pista es gratis');
    run.execute('pwd');
    run.hint();
    run.execute('ls');
    run.hint();
    run.execute('cat bienvenida.txt');
    const h4 = run.hint();
    assert.ok(h4.empty);
    assert.equal(run.hintsLeft, 0);
});

test('guardar y restaurar una misión a medias conserva el estado', () => {
    const mission = missionById('recuperacion-datos');
    const run = new ET.MissionRun(mission, { seed: 3 });
    play(run, ['cat /backup/.key', 'mkdir ~/rescate', 'cd ~/rescate']);
    const snap = JSON.parse(JSON.stringify(run.snapshot()));
    const restored = new ET.MissionRun(mission, { snapshot: snap });
    assert.equal(restored.vars.key, run.vars.key);
    assert.deepEqual(restored.done, run.done);
    assert.equal(restored.shell.cwdString, '/home/agente/rescate');
    play(restored, [v => `decrypt /backup/recovery.dat ${v.key} > datos.txt`, 'cp datos.txt datos.bak', 'which decrypt']);
    assertCompleted(restored);
});

test('el resumen final calcula bonus y logros', () => {
    const run = new ET.MissionRun(missionById('primer-acceso'), { seed: 1 });
    play(run, SOLUTIONS['primer-acceso']);
    const sum = run.summary(550, 600);
    assert.equal(sum.timeBonus, 55);
    assert.deepEqual(sum.achievements.map(a => a.name), ['Velocista', 'Experto', 'Perfección']);
    assert.equal(sum.total, run.score + 55 + 450);
});
