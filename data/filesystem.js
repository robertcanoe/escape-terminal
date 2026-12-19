/*
 * Sistema de archivos base del servidor "escape"
 * ----------------------------------------------
 * Es la estructura típica de un Linux (Debian/Ubuntu). Cada misión parte
 * de una copia limpia de este árbol y le añade sus propios archivos
 * (ver data/missions.js), así que lo que rompas en una misión no afecta
 * a las demás.
 */
(function (ET) {
    'use strict';

    const VFS = ET.VFS;

    // Ayudantes para describir el árbol de forma compacta
    function D(children = {}, opts = {}) {
        const dir = VFS.makeDir(opts);
        Object.entries(children).forEach(([name, node]) => {
            dir.children[name] = typeof node === 'string' ? F(node, { owner: opts.owner }) : node;
        });
        return dir;
    }

    // Los archivos de texto terminan siempre en salto de línea, como en Linux
    function F(content, opts = {}) {
        let text = String(content);
        if (text && !text.endsWith('\n') && !opts.binary) text += '\n';
        return VFS.makeFile(text, opts);
    }

    const BIN = '\x7fELF\x02\x01\x01\x00\x00\x00\x00\x00\x00\x00\x00\x00\x03\x00>\x00\x01\x00\x00\x00';

    function program(name, opts = {}) {
        return VFS.makeFile(BIN + ` ${name} `, Object.assign({ mode: 0o755, owner: 'root', program: name, binary: true }, opts));
    }

    const USER = 'agente';
    const U = { owner: USER };

    function passwd() {
        return [
            'root:x:0:0:root:/root:/bin/bash',
            'daemon:x:1:1:daemon:/usr/sbin:/usr/sbin/nologin',
            'bin:x:2:2:bin:/bin:/usr/sbin/nologin',
            'sys:x:3:3:sys:/dev:/usr/sbin/nologin',
            'www-data:x:33:33:www-data:/var/www:/usr/sbin/nologin',
            'syslog:x:104:110::/home/syslog:/usr/sbin/nologin',
            'sshd:x:110:65534::/run/sshd:/usr/sbin/nologin',
            `${USER}:x:1000:1000:Agente de Seguridad:/home/${USER}:/bin/bash`
        ].join('\n');
    }

    function buildBase() {
        const usrBin = {};
        Object.keys(ET.commands).forEach(name => {
            if (!ET.sbinCommands[name]) usrBin[name] = program(name);
        });
        const usrSbin = {};
        Object.keys(ET.sbinCommands).forEach(name => { usrSbin[name] = program(name); });

        return D({
            bin: D({ bash: program('bash'), sh: program('sh') }),
            boot: D({
                'vmlinuz-6.1.0-escape': F(BIN + ' kernel', { binary: true }),
                grub: D({ 'grub.cfg': '# Configuración del gestor de arranque\nset default=0\nset timeout=5' })
            }),
            dev: D({
                null: VFS.makeFile('', { mode: 0o666, device: 'null' }),
                tty: VFS.makeFile('', { mode: 0o666, device: 'tty' }),
                sda: VFS.makeFile('', { mode: 0o660, device: 'disk' }),
                sda1: VFS.makeFile('', { mode: 0o660, device: 'disk' })
            }),
            etc: D({
                hostname: 'escape',
                hosts: '127.0.0.1\tlocalhost\n127.0.1.1\tescape\n\n# Servidores internos\n10.0.0.5\tbackup.interno\n10.0.0.8\tweb.interno',
                'hosts.deny': '# /etc/hosts.deny: equipos bloqueados\n# Formato:  servicio: IP\nsshd: 198.51.100.23',
                motd: 'Bienvenido a EscapeOS 2.0 (GNU/Linux 6.1.0-escape x86_64)\n\n * Documentación:  man hier\n * Ayuda:          help',
                'os-release': 'PRETTY_NAME="EscapeOS 2.0"\nNAME="EscapeOS"\nVERSION_ID="2.0"\nID=escapeos\nID_LIKE=debian\nHOME_URL="https://example.com/escapeos"',
                passwd: passwd(),
                group: `root:x:0:\nsudo:x:27:${USER}\nwww-data:x:33:\nsyslog:x:110:\n${USER}:x:1000:`,
                shadow: F(`root:$6$Tq3r$h4sh.secreto.root:19700:0:99999:7:::\n${USER}:$6$Xp9k$h4sh.secreto.agente:19700:0:99999:7:::`, { mode: 0o640 }),
                sudoers: F('# Usuarios con permiso para usar sudo\nroot    ALL=(ALL:ALL) ALL\n%sudo   ALL=(ALL:ALL) NOPASSWD: ALL', { mode: 0o440 }),
                crontab: '# /etc/crontab: tareas programadas del sistema\n# m h dom mon dow usuario  comando\n17 *  * * *   root    cd / && run-parts --report /etc/cron.hourly',
                'cron.d': D({ 'limpieza-tmp': '# Borra los temporales antiguos cada noche\n30 3 * * * root find /tmp -mtime +7 -delete' }),
                ssh: D({ sshd_config: '# Configuración del servidor SSH\nPort 22\nPermitRootLogin no\nPasswordAuthentication yes\nMaxAuthTries 3' }),
                security: D({
                    'access.log': 'Último acceso: 23:59:59\nActividad sospechosa detectada\nIntento de acceso desde IP: 127.0.0.1',
                    'users.db': 'Base de datos de usuarios comprometida. Se requiere acceso root para repararla.'
                })
            }),
            home: D({
                [USER]: D({
                    '.bashrc': '# ~/.bashrc: configuración de bash para agente\nexport EDITOR=nano\nalias ll=\'ls -alF\'\nalias la=\'ls -A\'\nalias l=\'ls -CF\'',
                    '.profile': '# ~/.profile: se ejecuta al iniciar sesión\nif [ -f ~/.bashrc ]; then . ~/.bashrc; fi',
                    documentos: D({
                        'notas.txt': 'Recordatorio: en Linux las MAYÚSCULAS importan.\n"Notas.txt" y "notas.txt" serían dos archivos distintos.'
                    }, U),
                    descargas: D({}, U)
                }, U)
            }),
            media: D(),
            mnt: D(),
            opt: D(),
            proc: D({
                version: 'Linux version 6.1.0-escape (gcc 12.2.0) #1 SMP PREEMPT_DYNAMIC',
                cpuinfo: 'processor\t: 0\nmodel name\t: Escape Virtual CPU @ 3.00GHz\ncpu cores\t: 2',
                meminfo: 'MemTotal:        4016832 kB\nMemFree:         1153424 kB\nMemAvailable:    2516480 kB',
                uptime: '273145.31 512034.88'
            }, { mode: 0o555 }),
            root: D({
                '.bashrc': '# ~/.bashrc de root\nPS1=\'\\u@\\h:\\w# \''
            }, { mode: 0o700 }),
            srv: D(),
            sys: D({ kernel: D() }),
            tmp: D({}, { mode: 0o1777 }),
            usr: D({
                bin: D(usrBin),
                sbin: D(usrSbin),
                local: D({ bin: D(), sbin: D() }),
                share: D({ doc: D({ bash: D({ 'LEEME': 'Documentación de bash: escribe "man bash".' }) }) })
            }),
            var: D({
                backups: D(),
                log: D({
                    syslog: [
                        'Dec 19 02:58:01 escape systemd[1]: Iniciado: tareas programadas (cron).',
                        'Dec 19 03:00:01 escape CRON[2101]: (root) CMD (run-parts /etc/cron.hourly)',
                        'Dec 19 03:02:44 escape sshd[455]: Servidor escuchando en 0.0.0.0 puerto 22.',
                        'Dec 19 03:10:12 escape kernel: [ 9811.20] EXT4-fs (sda1): montado en modo lectura/escritura'
                    ].join('\n'),
                    'auth.log': 'Dec 19 02:59:10 escape sshd[1190]: Accepted password for agente from 10.0.0.5 port 50122 ssh2',
                    'dpkg.log': '2025-04-20 10:02:11 status installed coreutils:amd64 9.1-1',
                    nginx: D({ 'access.log': '10.0.0.8 - - [19/Dec:02:55:01] "GET / HTTP/1.1" 200 612' })
                }),
                www: D({
                    html: D({ 'index.html': '<!DOCTYPE html>\n<html><body><h1>Servidor en mantenimiento</h1></body></html>' })
                })
            })
        });
    }

    const BASE_PROCESSES = [
        { pid: 1, ppid: 0, user: 'root', cmd: '/sbin/init', cpu: 0.0, mem: 0.3, tty: '?', stat: 'Ss', start: '09:12', time: '0:02' },
        { pid: 2, ppid: 0, user: 'root', cmd: '[kthreadd]', cpu: 0.0, mem: 0.0, tty: '?', stat: 'S', start: '09:12', time: '0:00' },
        { pid: 312, ppid: 1, user: 'root', cmd: '/usr/sbin/cron -f', cpu: 0.0, mem: 0.1, tty: '?', stat: 'Ss', start: '09:12', time: '0:00' },
        { pid: 401, ppid: 1, user: 'syslog', cmd: '/usr/sbin/rsyslogd -n', cpu: 0.1, mem: 0.2, tty: '?', stat: 'Ssl', start: '09:12', time: '0:01' },
        { pid: 455, ppid: 1, user: 'root', cmd: 'sshd: /usr/sbin/sshd -D', cpu: 0.0, mem: 0.2, tty: '?', stat: 'Ss', start: '09:12', time: '0:00' },
        { pid: 820, ppid: 1, user: 'www-data', cmd: 'nginx: worker process', cpu: 0.2, mem: 0.4, tty: '?', stat: 'S', start: '09:13', time: '0:03' },
        { pid: 1200, ppid: 455, user: USER, cmd: '-bash', cpu: 0.0, mem: 0.1, tty: 'pts/0', stat: 'Ss', start: '12:00', time: '0:00', tag: 'shell' }
    ];

    ET.buildBaseFilesystem = function () {
        return new VFS(buildBase());
    };

    ET.baseProcesses = function () {
        return JSON.parse(JSON.stringify(BASE_PROCESSES));
    };

    ET.fsHelpers = { D, F, program, BIN };
    ET.PLAYER = USER;
})(globalThis.ET = globalThis.ET || {});
