/*
 * Misiones de Escape Terminal
 * ---------------------------
 * Cada misión enseña un bloque de Linux y se juega en una copia limpia
 * del sistema de archivos. Sus partes:
 *
 *   setup(m)        añade archivos, procesos y genera los secretos (m.vars)
 *   briefing        texto inicial ({clave} se sustituye por m.vars.clave)
 *   objectives      lista de objetivos; check(s) devuelve true al cumplirse.
 *                   'nudge' orienta sin dar la solución y 'hint' da el comando;
 *                   cuáles se muestran depende del nivel (ver js/mission.js)
 *   programs        programas propios de la misión (scripts que se ejecutan)
 *   afterCommand(s) reacciones del sistema tras cada comando (opcional)
 *
 * Los objetivos se comprueban sobre el estado real del sistema (archivos,
 * procesos...) o sobre los comandos ejecutados, nunca comparando texto
 * exacto, así que cualquier forma correcta de resolverlos vale.
 */
(function (ET) {
    'use strict';

    const H = '/home/agente';

    // ¿Algún argumento es una opción que contiene la letra indicada? (-la contiene a)
    const hasFlag = (e, letter) => e.args.some(a => /^-[A-Za-z]+$/.test(a) && a.includes(letter));
    // ¿La salida son solo direcciones IP, una por línea?
    const onlyIps = text => {
        const lines = text.split('\n').map(l => l.trim()).filter(Boolean);
        return lines.length >= 2 && lines.every(l => /^\d{1,3}(\.\d{1,3}){3}$/.test(l));
    };
    const failPattern = e => {
        const pattern = e.args.find(a => !a.startsWith('-'));
        return pattern !== undefined && /fail/i.test(pattern);
    };

    /* ===================================================================== */
    const primerAcceso = {
        id: 'primer-acceso',
        title: 'Primer acceso',
        difficulty: 'Fácil',
        topic: 'Orientarse en la terminal',
        learned: ['pwd', 'ls', 'ls -a', 'cat', 'cd /ruta', 'cd ..', 'cd ~'],
        briefing:
            'Acabas de conectarte al servidor comprometido. Antes de actuar necesitas\n' +
            'orientarte: en Linux todo cuelga de la raíz "/" y tú empiezas en tu\n' +
            'directorio personal, /home/agente (también llamado "~").\n\n' +
            'Escribe cada comando y pulsa Enter. Para ver de nuevo los objetivos\n' +
            "escribe 'mision' y si te atascas, 'pista'.",
        setup(m) {
            m.add(`${H}/bienvenida.txt`,
                'Bienvenido, agente.\n\n' +
                'Este servidor ha sido comprometido y te necesitamos dentro.\n' +
                'Antes de nada, aprende las cuatro órdenes básicas:\n\n' +
                '  pwd   -> muestra en qué directorio estás\n' +
                '  ls    -> lista lo que hay en un directorio\n' +
                '  cd    -> cambia de directorio\n' +
                '  cat   -> muestra el contenido de un archivo\n\n' +
                'El administrador dejó una nota escondida en este mismo directorio.\n' +
                "En Linux, los archivos cuyo nombre empieza por punto (.) están ocultos\n" +
                "y 'ls' no los muestra... salvo que se lo pidas con:  ls -a");
            m.add(`${H}/.nota_admin`,
                'NOTA DEL ADMINISTRADOR\n' +
                '----------------------\n' +
                'Si estás leyendo esto, el sistema ha caído.\n' +
                'He dejado el protocolo de emergencia en:\n\n' +
                '    /opt/emergencia/protocolo.txt\n\n' +
                "Ve hasta esa carpeta con 'cd' usando la ruta absoluta (la que empieza\n" +
                "por /) y lee el archivo con 'cat'.");
            m.add('/opt/emergencia/protocolo.txt',
                'PROTOCOLO DE EMERGENCIA\n' +
                '=======================\n' +
                'Bien hecho: has llegado usando una ruta ABSOLUTA, que empieza por /\n' +
                'y funciona estés donde estés.\n\n' +
                'Ahora prueba una ruta RELATIVA: ".." significa "el directorio padre".\n' +
                "Sube un nivel con 'cd ..' y comprueba dónde estás con 'pwd'.\n\n" +
                "Por último vuelve a casa: 'cd' sin nada más (o 'cd ~') te lleva\n" +
                'siempre a tu directorio personal.');
            m.add('/opt/emergencia/estado.log', 'Servicios críticos: DETENIDOS\nAcceso remoto: COMPROMETIDO');
        },
        objectives: [
            {
                id: 'pwd',
                text: "Averigua en qué directorio estás con 'pwd'",
                hint: "Escribe pwd y pulsa Enter.",
                learn: "'pwd' (print working directory) muestra la ruta completa del directorio en el que estás.",
                check: s => s.ran('pwd')
            },
            {
                id: 'ls',
                text: "Lista el contenido de tu directorio con 'ls'",
                hint: 'Escribe ls y pulsa Enter. Las carpetas aparecen en azul.',
                learn: "'ls' lista archivos y carpetas. Las carpetas se muestran en azul.",
                check: s => s.ran('ls')
            },
            {
                id: 'leer',
                text: "Lee el archivo 'bienvenida.txt' con 'cat'",
                hint: 'Escribe cat bienvenida.txt (truco: escribe "cat bi" y pulsa Tab para autocompletar).',
                learn: "'cat archivo' muestra el contenido de un archivo. La tecla Tab completa los nombres por ti.",
                check: s => s.read(`${H}/bienvenida.txt`)
            },
            {
                id: 'ocultos',
                text: "Muestra los archivos ocultos con 'ls -a'",
                hint: 'Escribe ls -a y fíjate en los nombres que empiezan por punto.',
                learn: "Los archivos que empiezan por punto están ocultos. 'ls -a' (all) los muestra todos.",
                check: s => s.ran('ls', e => hasFlag(e, 'a') || hasFlag(e, 'A'))
            },
            {
                id: 'nota',
                text: 'Lee la nota oculta del administrador',
                hint: 'Escribe cat .nota_admin',
                learn: "Un archivo oculto se lee igual que cualquier otro: 'cat .nombre'.",
                check: s => s.read(`${H}/.nota_admin`)
            },
            {
                id: 'protocolo',
                text: 'Ve a /opt/emergencia y lee el protocolo',
                hint: 'Escribe cd /opt/emergencia y después cat protocolo.txt',
                learn: "Una ruta absoluta empieza por '/' y funciona desde cualquier sitio: 'cd /opt/emergencia'.",
                check: s => s.read('/opt/emergencia/protocolo.txt')
            },
            {
                id: 'subir',
                text: "Sube al directorio padre con 'cd ..'",
                hint: 'Escribe cd .. y luego pwd para comprobar dónde estás.',
                learn: "'..' es el directorio padre y '.' el actual. Son rutas relativas: dependen de dónde estés.",
                check: s => s.ran('cd', e => /^\.\.(\/\.\.)*\/?$/.test(e.args[0] || ''))
            },
            {
                id: 'casa',
                text: "Vuelve a tu directorio personal con 'cd' o 'cd ~'",
                hint: 'Escribe simplemente cd (o cd ~) y pulsa Enter.',
                learn: "'~' es un atajo a tu directorio personal. 'cd' sin argumentos también te lleva allí.",
                check: s => s.done('protocolo') && s.ran('cd') && s.cwd === H
            }
        ]
    };

    /* ===================================================================== */
    const ordenarPruebas = {
        id: 'ordenar-pruebas',
        title: 'Ordenar las pruebas',
        difficulty: 'Fácil',
        topic: 'Crear, mover y borrar con comodines',
        learned: ['mkdir -p', 'mv', 'rm', 'comodín *', 'tree'],
        briefing:
            'Hemos descargado las pruebas del ataque en ~/descargas, pero está todo\n' +
            'mezclado: registros (.log), capturas de pantalla (.png) y basura temporal\n' +
            '(.tmp). Organízalo antes de enviarlo al equipo forense.\n\n' +
            "Truco: el comodín '*' significa \"cualquier texto\", así que '*.log' son\n" +
            "todos los archivos que terminan en .log. Prueba 'ls ~/descargas/*.log'.",
        setup(m) {
            const d = `${H}/descargas`;
            m.add(`${d}/acceso_web.log`, '10.0.0.8 GET /admin 403\n185.23.4.77 GET /admin 403\n185.23.4.77 POST /login 401');
            m.add(`${d}/errores_ssh.log`, 'sshd: demasiados intentos de autenticación desde 185.23.4.77');
            m.add(`${d}/firewall.log`, 'DROP IN=eth0 SRC=185.23.4.77 DPT=22\nDROP IN=eth0 SRC=185.23.4.77 DPT=22');
            m.add(`${d}/captura_01.png`, '\x89PNG\r\n\x1a\n[imagen: pantalla de login]', { binary: true });
            m.add(`${d}/captura_02.png`, '\x89PNG\r\n\x1a\n[imagen: mensaje de rescate]', { binary: true });
            m.add(`${d}/tmp_8f3a.tmp`, 'datos temporales');
            m.add(`${d}/tmp_91bc.tmp`, 'datos temporales');
            m.add(`${d}/tmp_c4d2.tmp`, 'datos temporales');
            m.add(`${d}/informe.txt`, 'INFORME PRELIMINAR DEL INCIDENTE\n' +
                '================================\n' +
                'Origen del ataque: 185.23.4.77\n' +
                'Servicios afectados: web, ssh\n\n' +
                '¡NO BORRAR! Es la prueba principal.');
        },
        objectives: [
            {
                id: 'estructura',
                text: "Crea las carpetas '~/evidencias/logs' y '~/evidencias/capturas'",
                hint: 'mkdir -p ~/evidencias/logs ~/evidencias/capturas',
                learn: "'mkdir' crea carpetas. Con '-p' crea también las intermedias que falten (evidencias).",
                check: s => s.isDir(`${H}/evidencias/logs`) && s.isDir(`${H}/evidencias/capturas`)
            },
            {
                id: 'logs',
                text: "Mueve todos los archivos .log a '~/evidencias/logs'",
                hint: 'cd ~/descargas y después: mv *.log ~/evidencias/logs/',
                learn: "'mv' mueve (o renombra). Con el comodín mueves muchos de golpe: 'mv *.log destino/'.",
                check: s => ['acceso_web.log', 'errores_ssh.log', 'firewall.log'].every(f => s.exists(`${H}/evidencias/logs/${f}`))
            },
            {
                id: 'capturas',
                text: "Mueve las capturas .png a '~/evidencias/capturas'",
                hint: 'mv ~/descargas/*.png ~/evidencias/capturas/',
                learn: "Los comodines sirven con cualquier comando: 'ls *.png', 'cp *.png ...', 'rm *.png'.",
                check: s => ['captura_01.png', 'captura_02.png'].every(f => s.exists(`${H}/evidencias/capturas/${f}`))
            },
            {
                id: 'limpiar',
                text: 'Borra los archivos temporales .tmp (¡sin borrar nada más!)',
                hint: 'Comprueba primero qué vas a borrar con ls ~/descargas/*.tmp y luego: rm ~/descargas/*.tmp',
                learn: "'rm' borra para siempre: no hay papelera. Comprueba antes con 'ls patrón' qué vas a borrar.",
                check: s => !s.anyFile(H, n => /\.tmp$/.test(n)) && s.anyFile(H, (n, node) => n === 'informe.txt' && node.content.includes('NO BORRAR'))
            },
            {
                id: 'revisar',
                text: "Revisa el resultado con 'tree ~/evidencias'",
                hint: 'Escribe tree ~/evidencias',
                learn: "'tree' dibuja el árbol de carpetas; 'ls -R' hace algo parecido.",
                check: s => s.done('logs') && s.done('capturas') &&
                    s.events.some(e => (e.cmd === 'tree' || (e.cmd === 'ls' && hasFlag(e, 'R'))) &&
                        (s.argPaths(e).some(p => p === `${H}/evidencias`) || (e.cwdBefore === `${H}/evidencias` && s.argPaths(e).length === 0)))
            }
        ],
        afterCommand(s) {
            const informe = s.anyFile(H, (n, node) => n === 'informe.txt' && node.content.includes('NO BORRAR'));
            if (!informe && !s.mem.warnedInforme) {
                s.mem.warnedInforme = true;
                return [{
                    text: "⚠ ¡Has borrado informe.txt! En Linux 'rm' no tiene papelera de reciclaje.\n" +
                        "  Escribe 'reiniciar' para volver a empezar la misión.",
                    cls: 'warn'
                }];
            }
            return null;
        }
    };

    /* ===================================================================== */
    const recuperacion = {
        id: 'recuperacion-datos',
        title: 'Recuperación de datos',
        difficulty: 'Normal',
        topic: 'Archivos ocultos, PATH, redirección y copias',
        learned: ['ls -a', 'which', 'mkdir', '> (redirección)', 'cp'],
        briefing:
            'Los datos críticos han sido cifrados por el atacante. Sabemos que el\n' +
            'respaldo está en /backup y que el equipo de sistemas instaló un programa\n' +
            'para descifrarlo. Recupera los datos y ponlos a salvo.\n\n' +
            'Recuerda: algunos archivos importantes están ocultos.',
        setup(m) {
            const key = `XK-${m.int(1000, 9999)}`;
            const code = `REC-${m.int(100000, 999999)}`;
            m.vars.key = key;
            m.vars.code = code;
            const junk = [];
            for (let i = 0; i < 4; i++) junk.push(m.token(56));
            m.add('/backup/recovery.dat',
                'DATOS CRÍTICOS - CIFRADOS (AES-256)\n\n' +
                "Para recuperarlos usa el programa 'decrypt':\n" +
                '    decrypt <archivo> <clave>\n\n' +
                '-----BEGIN ENCRYPTED DATA-----\n' + junk.join('\n') + '\n-----END ENCRYPTED DATA-----');
            m.add('/backup/.key', `Clave de descifrado del respaldo: ${key}`);
            m.add('/backup/backup.log',
                'Último respaldo: hace 2 días\nEstado: completo\nArchivos: cifrados\n' +
                'Nota: guardé la clave en un archivo oculto junto al respaldo.');
            m.program('/usr/local/bin/decrypt', 'decrypt');
        },
        programs: {
            decrypt(ctx, game) {
                const [file, key] = ctx.args;
                if (!file || !key) {
                    ctx.err('Uso: decrypt <archivo> <clave>\n');
                    ctx.out("Descifra un archivo y muestra el resultado por pantalla.\nConsejo: añade '> archivo' para guardar el resultado.\n");
                    return 1;
                }
                let content;
                try {
                    content = ctx.fs.readFile(ctx.resolve(file), ctx.user);
                } catch (e) {
                    ctx.err(`decrypt: ${file}: ${e.message}\n`);
                    return 1;
                }
                if (!content.includes('-----BEGIN ENCRYPTED DATA-----')) {
                    ctx.err(`decrypt: '${file}' no es un archivo cifrado\n`);
                    return 1;
                }
                if (key !== game.vars.key) {
                    ctx.err('decrypt: clave incorrecta\n');
                    return 1;
                }
                ctx.out('=== DATOS RECUPERADOS ===\n' +
                    'Proyecto: ESCAPE\n' +
                    'Servidores afectados: web01, db02, backup03\n' +
                    'Cuentas comprometidas: root, soporte, admin\n' +
                    `Código de recuperación: ${game.vars.code}\n` +
                    '=========================\n');
                if (ctx.isTTY) {
                    ctx.io.out("(decrypt) Los datos solo se han mostrado en pantalla. Para guardarlos usa '>':\n" +
                        '          decrypt recovery.dat CLAVE > ~/rescate/datos.txt\n', 'info');
                }
                return 0;
            }
        },
        objectives: [
            {
                id: 'clave',
                text: 'Encuentra la clave de descifrado oculta en /backup',
                nudge: 'La clave está en un archivo oculto dentro de /backup. ¿Cómo se listan los ocultos?',
                hint: 'ls -a /backup y después cat /backup/.key',
                learn: "'ls -a ruta' lista los ocultos de otra carpeta sin moverte de donde estás.",
                check: s => s.read('/backup/.key')
            },
            {
                id: 'which',
                text: "Averigua dónde está instalado el programa 'decrypt'",
                nudge: "Hay un comando que dice en qué carpeta está un programa: búscalo con 'man -k programa'.",
                hint: 'Escribe which decrypt',
                learn: "Los programas están en las carpetas de la variable PATH ('echo $PATH'). 'which' te dice cuál se ejecuta.",
                check: s => s.events.some(e => ['which', 'type'].includes(e.cmd) && e.args.includes('decrypt') && e.exit === 0)
            },
            {
                id: 'carpeta',
                text: "Crea la carpeta 'rescate' en tu directorio personal",
                nudge: "Es el mismo comando con el que creaste las carpetas de 'evidencias'. '~' es tu directorio personal.",
                hint: 'mkdir ~/rescate',
                learn: "'mkdir nombre' crea una carpeta. '~/rescate' es lo mismo que '/home/agente/rescate'.",
                check: s => s.isDir(`${H}/rescate`)
            },
            {
                id: 'descifrar',
                text: "Descifra 'recovery.dat' y guarda el resultado en '~/rescate/datos.txt'",
                nudge: "Lee /backup/recovery.dat: explica cómo se usa decrypt. Lo que sale por pantalla se guarda en un archivo con '>'.",
                hint: 'decrypt /backup/recovery.dat {key} > ~/rescate/datos.txt',
                learn: "'>' redirige la salida a un archivo (lo crea o lo SOBRESCRIBE). '>>' añade al final.",
                check: s => (s.content(`${H}/rescate/datos.txt`) || '').includes(s.vars.code)
            },
            {
                id: 'copia',
                text: "Haz una copia de seguridad en '~/rescate/datos.bak'",
                nudge: "Copiar en inglés es 'copy'. Mira 'man cp'.",
                hint: 'cp ~/rescate/datos.txt ~/rescate/datos.bak',
                learn: "'cp origen destino' copia archivos. Con '-r' copia carpetas enteras.",
                check: s => (s.content(`${H}/rescate/datos.bak`) || '').includes(s.vars.code)
            }
        ]
    };

    /* ===================================================================== */
    const cazaVirus = {
        id: 'caza-virus',
        title: 'Caza del virus',
        difficulty: 'Normal',
        topic: 'Registros, procesos y señales',
        learned: ['grep -r', 'ps aux', 'kill -9', 'rm', './programa'],
        briefing:
            'Un virus se está ejecutando en el servidor y cifra archivos sin parar.\n' +
            'Investiga los registros del sistema en /var/log, encuentra el proceso\n' +
            'malicioso, detenlo y elimina el virus. Después confirma con el antivirus\n' +
            'que el sistema está limpio.\n\n' +
            'Ojo: un virus en ejecución puede volver a copiarse si lo borras antes\n' +
            'de detenerlo.',
        setup(m) {
            const pid = m.int(2000, 3999);
            m.vars.pid = pid;
            m.append('/var/log/syslog',
                'Dec 19 03:14:05 escape kernel: [ALERTA] proceso desconocido consumiendo el 98% de la CPU\n' +
                'Dec 19 03:14:06 escape kernel: [ALERTA] escrituras masivas en /home\n' +
                'Dec 19 03:14:09 escape antivirus: amenaza detectada, ver /var/log/infection.log');
            m.add('/var/log/infection.log',
                '[03:14:07] ALERTA: actividad de ransomware detectada\n' +
                '[03:14:07] Tipo: Ransomware / Cifrador\n' +
                '[03:14:08] Estado: ACTIVO\n' +
                '[03:14:08] Ubicación del ejecutable: /tmp/virus/malware.exe\n' +
                "[03:14:09] Proceso en ejecución: malware.exe (consulta su PID con 'ps aux')\n" +
                '[03:14:10] Recomendación: detener el proceso ANTES de borrar el archivo.');
            m.add('/var/log/access_attempts.log',
                'Múltiples intentos de acceso detectados\nOrigen: desconocido\nObjetivo: /sys/kernel');
            m.dir('/tmp/virus', { owner: 'agente' });
            m.add('/tmp/virus/malware.exe', '\x7fELF  [código malicioso cifrado]', { owner: 'agente', mode: 0o755, binary: true });
            m.add('/tmp/virus/antivirus.sh',
                '#!/bin/bash\n# Antivirus de emergencia\n# Uso: ./antivirus.sh --scan\n# Analiza procesos y archivos en busca de amenazas.',
                { owner: 'agente', mode: 0o755, program: 'antivirus' });
            m.add('/tmp/virus/.backdoor', 'Conexión remota establecida. Puerto: 1337', { owner: 'agente' });
            m.proc({
                pid, ppid: 1, user: 'agente', cmd: '/tmp/virus/malware.exe --cifrar /home', cpu: 97.8, mem: 12.4,
                tty: '?', stat: 'Rl', start: '03:14', time: '41:07', tag: 'malware',
                ignore: [15],
                ignoreMsg: '[malware.exe] 😈 He ignorado tu señal SIGTERM. Hay señales que no se pueden ignorar... (kill -9 {pid})'
            });
        },
        programs: {
            antivirus(ctx, game) {
                const arg = ctx.args[0];
                if (arg === '--remove') {
                    ctx.err("antivirus: la eliminación automática está desactivada. Hazlo a mano con 'kill' y 'rm'.\n");
                    return 1;
                }
                if (arg !== '--scan') {
                    ctx.out('Antivirus de emergencia\nUso: ./antivirus.sh --scan\n');
                    return arg ? 1 : 0;
                }
                ctx.out('Escaneando procesos y archivos...\n');
                const threats = [];
                const proc = ctx.sh.processes.find(p => p.tag === 'malware');
                if (proc) threats.push(`  [!] Proceso malicioso activo: malware.exe (PID ${proc.pid})`);
                if (ctx.fs.exists(['tmp', 'virus', 'malware.exe'])) threats.push('  [!] Archivo infectado: /tmp/virus/malware.exe');
                if (threats.length) {
                    ctx.out(threats.join('\n') + `\nAmenazas encontradas: ${threats.length}\n`);
                    return 1;
                }
                ctx.out('  [OK] No se han encontrado amenazas.\nSistema limpio ✔\n');
                ctx.event.result = 'clean';
                return 0;
            }
        },
        objectives: [
            {
                id: 'logs',
                text: 'Investiga los registros de /var/log y descubre dónde está el virus',
                nudge: "Los registros del sistema están en /var/log. Lista esa carpeta y lee el que hable de la infección.",
                hint: 'ls /var/log y luego cat /var/log/infection.log (o busca en todos: grep -ri virus /var/log)',
                learn: "Los registros (logs) del sistema están en /var/log. 'grep -r texto carpeta' busca en todos.",
                check: s => s.read('/var/log/infection.log')
            },
            {
                id: 'pid',
                text: 'Encuentra el PID (número de proceso) del virus',
                nudge: "Hay un comando que lista los procesos en ejecución (process status). Busca la línea de malware.exe.",
                hint: 'Ejecuta ps aux y busca la línea de malware.exe: el número de la segunda columna es el PID.',
                learn: "'ps aux' lista todos los procesos con su usuario, PID, %CPU y comando.",
                check: s => s.events.some(e => ['ps', 'top', 'pgrep'].includes(e.cmd) && e.stdout.includes(String(s.vars.pid)))
            },
            {
                id: 'kill',
                text: 'Detén el proceso del virus',
                nudge: "Los procesos se detienen con 'kill PID'. Si el virus ignora la señal normal, mira 'kill -l' y 'man kill'.",
                hint: 'kill -9 {pid}',
                learn: "'kill PID' pide a un proceso que termine (SIGTERM). 'kill -9 PID' lo obliga (SIGKILL).",
                check: s => !s.proc('malware')
            },
            {
                id: 'borrar',
                text: 'Elimina el archivo del virus',
                nudge: 'Con el proceso ya muerto, borra el ejecutable cuya ruta aparece en infection.log.',
                hint: 'rm /tmp/virus/malware.exe',
                learn: "'rm archivo' borra un archivo. Primero hay que detener el programa o podría volver.",
                check: s => !s.proc('malware') && !s.exists('/tmp/virus/malware.exe')
            },
            {
                id: 'scan',
                text: 'Confirma con el antivirus que el sistema está limpio',
                nudge: "El antivirus está en /tmp/virus. Un programa de la carpeta actual se ejecuta con './nombre'; sin opciones te dice cómo usarlo.",
                hint: 'cd /tmp/virus y ejecuta ./antivirus.sh --scan',
                learn: "'./programa' ejecuta un archivo de la carpeta actual. El './' hace falta porque Linux no busca programas ahí.",
                check: s => s.events.some(e => e.result === 'clean')
            }
        ],
        afterCommand(s) {
            if (s.proc('malware') && !s.exists('/tmp/virus/malware.exe')) {
                s.restore('/tmp/virus/malware.exe', '\x7fELF  [código malicioso cifrado]', { owner: 'agente', mode: 0o755, binary: true });
                return [{
                    text: '[malware.exe] 😈 ¡Ja! Sigo en ejecución y me he vuelto a copiar en /tmp/virus/malware.exe\n' +
                        '  Detén primero el proceso y después borra el archivo.',
                    cls: 'warn'
                }];
            }
            return null;
        }
    };

    /* ===================================================================== */
    const kernel = {
        id: 'hackear-kernel',
        title: 'Hackear el kernel',
        difficulty: 'Difícil',
        topic: 'Buscar archivos, permisos y ejecución',
        learned: ['find / -name', '2>/dev/null', 'ls -l', 'chmod +x', './script argumento'],
        briefing:
            'Para recuperar el control hay que entrar en el núcleo del sistema.\n' +
            'El atacante dejó una herramienta, hack_tool.sh, escondida en algún lugar\n' +
            'del sistema de archivos y protegió el acceso con una contraseña.\n\n' +
            '  1. Encuentra la herramienta (no sabemos dónde está: búscala).\n' +
            '  2. Consigue la contraseña del kernel.\n' +
            '  3. Ejecuta la herramienta con la contraseña.',
        setup(m) {
            const password = `K3rn3l_${m.token(4)}`;
            m.vars.password = password;
            m.add('/sys/kernel/hack_tool.sh',
                '#!/bin/bash\n# hack_tool.sh - acceso de emergencia al kernel\n# Uso: ./hack_tool.sh <contraseña>\n# Abre el puerto 1337 y concede acceso al núcleo.',
                { owner: 'agente', mode: 0o644, program: 'hack_tool' });
            m.add('/sys/kernel/.password', password, { owner: 'agente', mode: 0o600 });
            m.add('/sys/kernel/notes.txt',
                'La vulnerabilidad está en el puerto 1337.\n' +
                'hack_tool.sh necesita la contraseña del kernel como argumento.\n' +
                "Si al ejecutarlo aparece 'Permiso denegado', revisa los permisos con 'ls -l'.");
            m.add('/sys/kernel/config.sys', 'Configuración del sistema\nModo: emergencia\nAcceso: restringido');
            m.add(`${H}/documentos/aviso.txt`,
                'Alguien ha subido una herramienta llamada hack_tool.sh al servidor.\n' +
                "No sabemos en qué carpeta está. Usa 'find' para buscarla por su nombre.");
        },
        programs: {
            hack_tool(ctx, game) {
                const pass = ctx.args[0];
                if (!pass) {
                    ctx.err('Uso: ./hack_tool.sh <contraseña>\n');
                    return 1;
                }
                if (pass !== game.vars.password) {
                    ctx.err('Contraseña incorrecta. Acceso denegado.\n');
                    return 1;
                }
                ctx.out('[*] Conectando con el puerto 1337...\n[*] Contraseña aceptada.\n[+] ACCESO AL KERNEL CONCEDIDO\n');
                ctx.event.result = 'hacked';
                return 0;
            }
        },
        objectives: [
            {
                id: 'buscar',
                text: "Localiza 'hack_tool.sh' en el sistema de archivos",
                nudge: "Hay un comando que busca archivos por su nombre recorriendo carpetas: 'man find'. Empieza en / para buscar en todo el sistema.",
                hint: 'find / -name hack_tool.sh 2>/dev/null',
                learn: "'find / -name archivo' busca en todo el sistema. '2>/dev/null' tira los errores de permisos a la basura.",
                check: s => s.events.some(e => ['find', 'ls', 'tree'].includes(e.cmd) && e.stdout.includes('hack_tool.sh'))
            },
            {
                id: 'password',
                text: 'Consigue la contraseña del kernel',
                nudge: 'Mira bien la carpeta donde está la herramienta... incluidos los archivos ocultos.',
                hint: 'Está oculta junto a la herramienta: ls -a /sys/kernel y cat /sys/kernel/.password',
                learn: "Los secretos suelen esconderse en archivos ocultos: 'ls -a' es tu amigo.",
                check: s => s.read('/sys/kernel/.password')
            },
            {
                id: 'permisos',
                text: 'Averigua qué permisos tiene la herramienta',
                nudge: "El listado largo de ls muestra los permisos (r, w, x) de cada archivo: 'man ls'.",
                hint: 'ls -l /sys/kernel. ¿Ves alguna x en los permisos de hack_tool.sh?',
                learn: "En '-rw-r--r--' cada trío son los permisos de dueño, grupo y otros: r leer, w escribir, x ejecutar.",
                check: s => s.ran('ls', e => hasFlag(e, 'l') && e.stdout.includes('hack_tool.sh'))
            },
            {
                id: 'chmod',
                text: 'Haz que la herramienta se pueda ejecutar',
                nudge: "Hay un comando para cambiar permisos (change mode). ¿Qué letra significa ejecutar? 'man chmod'.",
                hint: 'chmod +x /sys/kernel/hack_tool.sh',
                learn: "'chmod +x archivo' añade el permiso de ejecución. En números, 'chmod 755' = rwxr-xr-x.",
                check: s => { const n = s.node('/sys/kernel/hack_tool.sh'); return !!n && (n.mode & 0o100) !== 0; }
            },
            {
                id: 'hack',
                text: 'Ejecuta la herramienta con la contraseña correcta',
                nudge: 'Las notas que hay junto a la herramienta explican cómo se usa. Recuerda cómo se ejecuta un programa de la carpeta actual.',
                hint: 'cd /sys/kernel y después ./hack_tool.sh {password}',
                learn: "Los argumentos van detrás del comando separados por espacios: './programa arg1 arg2'.",
                check: s => s.events.some(e => e.result === 'hacked')
            }
        ]
    };

    /* ===================================================================== */
    const intruso = {
        id: 'rastreo-intruso',
        title: 'Rastreo del intruso',
        difficulty: 'Difícil',
        topic: 'Tuberías y filtros de texto',
        learned: ['head / tail', 'grep', '| (tubería)', 'wc -l', 'awk / cut', 'sort | uniq -c', 'sudo tee -a'],
        briefing:
            'Alguien intenta entrar por SSH probando contraseñas sin parar.\n' +
            'El registro /var/log/auth.log tiene demasiadas líneas para leerlas\n' +
            'una a una: usa filtros y tuberías (|) para que la terminal trabaje\n' +
            'por ti.\n\n' +
            'Objetivo final: identificar la IP atacante (la que más intentos fallidos\n' +
            'tiene) y bloquearla en /etc/hosts.deny sin borrar lo que ya hay.\n' +
            'Ese archivo es del sistema: necesitarás lo que aprendiste en la misión anterior.',
        setup(m) {
            const ip = `185.${m.int(10, 250)}.${m.int(1, 254)}.${m.int(1, 254)}`;
            m.vars.ip = ip;
            const failures = [];
            [[ip, 14], ['203.0.113.42', 4], ['192.0.2.17', 3], ['198.51.100.9', 2]].forEach(([addr, n]) => {
                for (let i = 0; i < n; i++) failures.push({ kind: 'fail', ip: addr });
            });
            const others = [
                { kind: 'ok' }, { kind: 'ok' }, { kind: 'ok' },
                { kind: 'cron' }, { kind: 'cron' }, { kind: 'cron' }, { kind: 'cron' }
            ];
            const entries = m.shuffle([...failures, ...others]);
            let t = 3 * 3600;
            const lines = entries.map(entry => {
                t += m.int(3, 95);
                const hh = String(Math.floor(t / 3600)).padStart(2, '0');
                const mm = String(Math.floor((t % 3600) / 60)).padStart(2, '0');
                const ss = String(t % 60).padStart(2, '0');
                const stamp = `Dec 19 ${hh}:${mm}:${ss} escape`;
                if (entry.kind === 'fail') {
                    const who = m.pick(['root', 'admin']);
                    return `${stamp} sshd[${m.int(3000, 9999)}]: Failed password for ${who} from ${entry.ip} port ${m.int(30000, 65000)} ssh2`;
                }
                if (entry.kind === 'ok') {
                    return `${stamp} sshd[${m.int(3000, 9999)}]: Accepted password for agente from 10.0.0.5 port ${m.int(30000, 65000)} ssh2`;
                }
                return `${stamp} CRON[${m.int(3000, 9999)}]: pam_unix(cron:session): session opened for user root`;
            });
            m.add('/var/log/auth.log', lines.join('\n'));
            m.add('/etc/hosts.deny',
                '# /etc/hosts.deny: equipos bloqueados\n# Formato:  servicio: IP\nsshd: 198.51.100.23',
                { owner: 'root', mode: 0o644 });
        },
        objectives: [
            {
                id: 'leer',
                text: 'Echa un vistazo al registro de accesos SSH, /var/log/auth.log',
                nudge: "Es largo: muestra solo el principio o el final ('man head').",
                hint: 'head /var/log/auth.log (las 10 primeras líneas) o cat /var/log/auth.log',
                learn: "'head' y 'tail' muestran el principio y el final de un archivo: 'tail -n 5 archivo'.",
                check: s => s.read('/var/log/auth.log')
            },
            {
                id: 'filtrar',
                text: 'Quédate solo con los intentos de acceso fallidos',
                nudge: "Hay un comando que muestra solo las líneas que contienen un texto: 'man grep'. ¿Qué palabra tienen los intentos fallidos?",
                hint: 'grep Failed /var/log/auth.log',
                learn: "'grep patrón archivo' muestra solo las líneas que contienen el patrón. '-i' ignora mayúsculas.",
                check: s => s.ran('grep', e => failPattern(e) && !hasFlag(e, 'v'))
            },
            {
                id: 'contar',
                text: 'Cuenta cuántos intentos fallidos hay',
                nudge: "Con una tubería '|' la salida de un comando entra en el siguiente. Hay un comando que cuenta líneas: 'man wc'.",
                hint: 'grep Failed /var/log/auth.log | wc -l     (también vale: grep -c Failed /var/log/auth.log)',
                learn: "La tubería '|' envía la salida de un comando a la entrada del siguiente: 'grep ... | wc -l'.",
                check: s => s.ran('grep', e => failPattern(e) && hasFlag(e, 'c')) ||
                    s.events.some(e => e.cmd === 'wc' && hasFlag(e, 'l') &&
                        e.pipelineEvents.some(p => p.cmd === 'grep' && failPattern(p)))
            },
            {
                id: 'extraer',
                text: 'Muestra solo las direcciones IP de los intentos fallidos',
                nudge: "Las palabras de cada línea son columnas separadas por espacios y la IP siempre está en la misma. 'cut' y 'awk' sacan columnas: 'man cut', 'man awk'.",
                hint: "grep Failed /var/log/auth.log | awk '{print $11}'     (también vale: cut -d' ' -f11)",
                learn: "'awk '{print $11}'' o 'cut -d' ' -f11' sacan la columna 11 de cada línea: así te quedas solo con el dato que te interesa.",
                check: s => s.events.some(e => ['awk', 'cut', 'grep'].includes(e.cmd) && e.exit === 0 && onlyIps(e.stdout) &&
                    e.stdout.includes(s.vars.ip))
            },
            {
                id: 'agrupar',
                text: 'Cuenta los intentos de cada IP y descubre cuál es la atacante',
                nudge: "Hay un comando que cuenta líneas repetidas ('man uniq'), pero solo si están juntas: ordénalas antes ('man sort').",
                hint: "grep Failed /var/log/auth.log | awk '{print $11}' | sort | uniq -c | sort -nr",
                learn: "'uniq -c' cuenta líneas repetidas SEGUIDAS; por eso antes se ordena con 'sort'. 'sort -nr' pone primero la mayor.",
                // Solo vale si de verdad se agrupó por IP: la atacante aparece con sus 14 intentos
                check: s => s.events.some(e => e.cmd === 'uniq' && hasFlag(e, 'c') &&
                    e.stdout.split('\n').some(l => /^\s*14\s/.test(l) && l.includes(s.vars.ip)))
            },
            {
                id: 'bloquear',
                text: 'Bloquea la IP atacante en /etc/hosts.deny sin borrar lo que ya hay',
                nudge: "'>>' añade al final, pero el archivo es de root, y en 'sudo echo ... >> archivo' la redirección la hace TU shell, no sudo. " +
                    "Busca un comando que escriba en archivos y pueda ir detrás de una tubería: 'man tee'.",
                hint: 'echo "sshd: {ip}" | sudo tee -a /etc/hosts.deny',
                learn: "'texto | sudo tee -a archivo' añade a un archivo de root. Con '-a' añade; sin él, sobrescribe (como '>').",
                check: s => {
                    const c = s.content('/etc/hosts.deny') || '';
                    return c.includes(s.vars.ip) && c.includes('198.51.100.23');
                }
            }
        ],
        afterCommand(s) {
            const c = s.content('/etc/hosts.deny');
            if (c !== null && !c.includes('198.51.100.23') && !s.mem.warnedDeny) {
                s.mem.warnedDeny = true;
                return [{
                    text: "⚠ ¡Cuidado! /etc/hosts.deny ha perdido el bloqueo que ya tenía (sshd: 198.51.100.23).\n" +
                        "  Lo has sobrescrito: 'tee' sin '-a' (o '>') reemplaza el contenido. Vuelve a añadirlo:\n" +
                        '  echo "sshd: 198.51.100.23" | sudo tee -a /etc/hosts.deny',
                    cls: 'warn'
                }];
            }
            // El clásico: sudo no se aplica a la redirección, que la abre tu shell
            if (/\bsudo\b[^|]*>>?\s*\S*hosts\.deny/.test(s.line) && /hosts\.deny: Permiso denegado/.test(s.errorText) && !s.mem.warnedSudoRedirect) {
                s.mem.warnedSudoRedirect = true;
                return [{
                    text: "ℹ ¿Por qué falla aunque uses sudo? La redirección '>>' la hace TU shell (como agente)\n" +
                        "  antes de ejecutar sudo, y tú no puedes escribir en ese archivo. Necesitas un comando\n" +
                        "  que escriba él mismo en el archivo y que puedas lanzar con sudo: mira 'man tee'.",
                    cls: 'info'
                }];
            }
            return null;
        }
    };

    /* ===================================================================== */
    const privilegios = {
        id: 'escalada-privilegios',
        title: 'Escalada de privilegios',
        difficulty: 'Difícil',
        topic: 'Usuarios, root y sudo',
        learned: ['whoami / id', '/etc/passwd', 'sudo', 'sudo rm', 'userdel'],
        briefing:
            'El intruso consiguió privilegios de administrador (root) y dejó una\n' +
            'puerta trasera para volver cuando quiera. Tú eres un usuario normal,\n' +
            "pero tienes permiso para usar 'sudo', que ejecuta un comando como root.\n\n" +
            'Usa ese poder con cuidado: root puede borrar cualquier cosa.',
        setup(m) {
            m.append('/etc/passwd', 'soporte:x:0:0:Soporte Tecnico:/root:/bin/bash');
            m.append('/etc/shadow', 'soporte:$6$Zz8q$h4sh.del.intruso:19710:0:99999:7:::');
            m.add('/root/plan.txt',
                'PLAN (no borrar)\n' +
                "1. Crear la cuenta 'soporte' con UID 0 (= poderes de root) ......... hecho\n" +
                '2. Tarea programada /etc/cron.d/actualizar que lanza la puerta\n' +
                '   trasera cada minuto ............................................ hecho\n' +
                '3. Puerta trasera escondida en /usr/local/bin/.puerta_trasera ...... hecho\n' +
                '4. Esperar a que nadie se dé cuenta.', { mode: 0o600 });
            m.add('/etc/cron.d/actualizar',
                '# Actualizaciones automáticas (¿seguro?)\n* * * * * root /usr/local/bin/.puerta_trasera');
            m.add('/usr/local/bin/.puerta_trasera', '\x7fELF [puerta trasera: escucha en el puerto 31337]', { mode: 0o755, binary: true });
        },
        objectives: [
            {
                id: 'quien',
                text: 'Comprueba con qué usuario trabajas y a qué grupos perteneces',
                nudge: "Hay un comando que responde a «¿quién soy yo?» en inglés, y otro (de dos letras) que muestra tu UID y tus grupos.",
                hint: 'Escribe whoami y después id (fíjate en el grupo sudo).',
                learn: "'whoami' muestra tu usuario e 'id' tus grupos: estar en 'sudo' te permite actuar como root.",
                check: s => s.ran('whoami') || s.ran('id') || s.ran('groups')
            },
            {
                id: 'cuenta',
                text: 'Encuentra la cuenta sospechosa que tiene los poderes de root (UID 0)',
                nudge: 'Las cuentas de usuario están en /etc/passwd. El tercer campo de cada línea (separados por :) es el UID.',
                hint: "cat /etc/passwd o, mejor, grep ':0:' /etc/passwd",
                learn: 'Cada línea de /etc/passwd es un usuario: nombre:x:UID:GID:descripción:carpeta:shell. UID 0 = root.',
                check: s => s.read('/etc/passwd')
            },
            {
                id: 'plan',
                text: 'Lee el plan del intruso, guardado en la carpeta personal de root',
                nudge: "La carpeta de root es /root y un usuario normal no puede entrar... pero tú puedes ejecutar comandos como root: 'man sudo'.",
                hint: 'sudo ls /root y después sudo cat /root/plan.txt',
                learn: "'sudo comando' ejecuta ese comando como root. /root es la carpeta personal del superusuario.",
                check: s => s.read('/root/plan.txt')
            },
            {
                id: 'cron',
                text: 'Elimina la tarea programada maliciosa',
                nudge: 'El plan del intruso dice dónde está. Borrar archivos del sistema requiere ser root.',
                hint: 'sudo rm /etc/cron.d/actualizar',
                learn: 'En /etc/cron.d hay tareas que el sistema ejecuta periódicamente. Solo root puede tocarlas.',
                check: s => !s.exists('/etc/cron.d/actualizar')
            },
            {
                id: 'puerta',
                text: 'Elimina la puerta trasera',
                nudge: "El plan dice dónde está. Su nombre empieza por punto, así que 'ls' a secas no lo muestra.",
                hint: 'sudo rm /usr/local/bin/.puerta_trasera',
                learn: "Los atacantes esconden programas con nombres que empiezan por punto; 'ls -la' los delata.",
                check: s => !s.exists('/usr/local/bin/.puerta_trasera')
            },
            {
                id: 'usuario',
                text: 'Borra la cuenta del intruso',
                nudge: "No edites /etc/passwd a mano: hay un comando para eliminar usuarios ('man -k usuario').",
                hint: 'sudo userdel soporte',
                learn: "'userdel usuario' elimina una cuenta del sistema (hace falta ser root).",
                check: s => {
                    const c = s.content('/etc/passwd') || '';
                    return !/^soporte:/m.test(c) && /^agente:/m.test(c) && /^root:/m.test(c);
                }
            }
        ],
        afterCommand(s) {
            const c = s.content('/etc/passwd');
            if ((c === null || !/^agente:/m.test(c) || !/^root:/m.test(c)) && !s.mem.warnedPasswd) {
                s.mem.warnedPasswd = true;
                return [{
                    text: "⚠ ¡Has dañado /etc/passwd! Sin esas líneas nadie podría iniciar sesión.\n" +
                        "  Escribe 'reiniciar' para volver a empezar la misión.",
                    cls: 'warn'
                }];
            }
            return null;
        }
    };

    /* ===================================================================== */
    const mensaje = {
        id: 'mensaje-fragmentado',
        title: 'El mensaje fragmentado',
        difficulty: 'Experto',
        topic: 'Combinar todo lo aprendido',
        learned: ['sudo find', 'cat varios archivos', 'base64 -d', 'tuberías + redirección', 'sudo chmod +x'],
        briefing:
            'Última misión. Antes de huir, el intruso partió su clave de escape en\n' +
            'tres fragmentos (.frag), los codificó en base64 y los escondió por el\n' +
            'sistema. Reúnelos en orden, decodifícalos y usa la clave para cerrar su\n' +
            'acceso y salir de aquí.\n\n' +
            'Aquí nadie te va a dar los comandos: tienes todo lo que has aprendido\n' +
            "y el manual ('man', '--help'). Combínalo.",
        setup(m) {
            const code = `LIBERTAD-${m.int(1000, 9999)}`;
            m.vars.code = code;
            const message = `CLAVE DE ESCAPE: ${code}\nEjecuta /opt/salida/escapar.sh con esta clave para cerrar el acceso del intruso.\n`;
            const b64 = ET.cmdUtils.b64encode(message);
            const third = Math.ceil(b64.length / 3);
            const paths = [
                '/var/www/html/.cache/parte1.frag',
                '/var/backups/.antiguo/parte2.frag',
                `${H}/.config/parte3.frag`
            ];
            m.vars.p1 = paths[0];
            m.vars.p2 = paths[1];
            m.vars.p3 = paths[2];
            // El segundo fragmento está donde solo root puede mirar
            m.dir('/var/backups/.antiguo', { owner: 'root', mode: 0o700 });
            paths.forEach((p, i) => m.add(p, b64.slice(i * third, (i + 1) * third), i === 1 ? { owner: 'root', mode: 0o600 } : {}));
            m.add(`${H}/pista_final.txt`,
                'Lo que sabemos de los fragmentos:\n' +
                '  - Su nombre termina en .frag (parte1, parte2, parte3)\n' +
                '  - Están en carpetas ocultas, repartidos por todo el sistema\n' +
                '  - Al menos uno está donde un usuario normal no puede mirar\n' +
                '  - Unidos EN ORDEN forman un texto codificado en base64');
            m.add('/opt/salida/escapar.sh',
                '#!/bin/bash\n# Cierra el acceso del intruso y te saca del sistema\n# Uso: escapar.sh <clave>',
                { mode: 0o644, program: 'escapar' });
        },
        programs: {
            escapar(ctx, game) {
                const key = ctx.args[0];
                if (!key) {
                    ctx.err('Uso: escapar.sh <clave>\n');
                    return 1;
                }
                if (key !== game.vars.code) {
                    ctx.err('Clave incorrecta. El sistema sigue bloqueado.\n');
                    return 1;
                }
                ctx.out('[*] Verificando clave...\n[*] Cerrando el acceso del intruso...\n[*] Restaurando el control del sistema...\n[+] SISTEMA LIBERADO. ¡Has escapado!\n');
                ctx.event.result = 'escaped';
                return 0;
            }
        },
        objectives: [
            {
                id: 'buscar',
                text: "Localiza los tres fragmentos '.frag'",
                nudge: "Busca por nombre en todo el sistema. Si solo aparecen dos, quizá '2>/dev/null' te está escondiendo un 'Permiso denegado'... ¿y si buscas como root?",
                hint: 'sudo find / -name "*.frag"',
                learn: "Si algo no aparece, piensa en permisos: 'sudo find' busca también donde tú no puedes entrar. Las comillas en \"*.frag\" evitan que la shell expanda el '*'.",
                check: s => {
                    const paths = [s.vars.p1, s.vars.p2, s.vars.p3];
                    s.mem.frags = s.mem.frags || {};
                    s.events.forEach(e => {
                        paths.forEach(p => {
                            if (e.reads.includes(p) || (e.cmd === 'find' && e.stdout.includes(p))) s.mem.frags[p] = true;
                        });
                    });
                    return paths.every(p => s.mem.frags[p]);
                }
            },
            {
                id: 'decodificar',
                text: 'Reúnelos en orden y decodifica el mensaje',
                nudge: "Puedes leer varios archivos de una vez y pasar el resultado por una tubería. ¿Qué opción de base64 decodifica? Mira 'base64 --help'.",
                hint: 'sudo cat {p1} {p2} {p3} | base64 -d',
                learn: "'cat a b c' concatena archivos en ese orden y '| base64 -d' decodifica el resultado sin crear archivos intermedios.",
                check: s => s.events.some(e => e.cmd === 'base64' && hasFlag(e, 'd') && e.stdout.includes(s.vars.code))
            },
            {
                id: 'guardar',
                text: "Guarda el mensaje decodificado en '~/mensaje.txt'",
                nudge: 'Tuberías y redirección se combinan en una misma línea: la redirección va al final.',
                hint: 'Repite el comando anterior añadiendo  > ~/mensaje.txt  al final.',
                learn: "Tuberías y redirecciones se combinan: 'cat ... | base64 -d > archivo'.",
                check: s => (s.content(`${H}/mensaje.txt`) || '').includes(s.vars.code)
            },
            {
                id: 'escapar',
                text: 'Usa la clave para cerrar el acceso del intruso y escapar',
                nudge: 'El programa de salida está en /opt/salida. Si no te deja ejecutarlo, revisa sus permisos... y de quién es el archivo.',
                hint: 'sudo chmod +x /opt/salida/escapar.sh y después /opt/salida/escapar.sh {code}',
                learn: "Ejecutar un archivo exige el permiso x, y si el archivo es de root solo root puede dárselo: 'sudo chmod +x'.",
                check: s => s.events.some(e => e.result === 'escaped')
            }
        ]
    };

    // Orden de dificultad: cada misión usa lo aprendido en las anteriores
    ET.missions = [primerAcceso, ordenarPruebas, recuperacion, cazaVirus, kernel, privilegios, intruso, mensaje];
})(globalThis.ET = globalThis.ET || {});
