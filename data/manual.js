/*
 * Páginas del manual (man) en español
 * -----------------------------------
 * Se usan en `man comando`, `comando --help`, `help comando` y `help`.
 * Están pensadas para aprender: explicación corta, opciones más útiles
 * y ejemplos que se pueden copiar.
 */
(function (ET) {
    'use strict';

    const M = {};

    /* ---------- Navegación ---------- */

    M.pwd = {
        category: 'Navegación',
        summary: 'muestra el directorio actual',
        synopsis: 'pwd',
        description: 'pwd (print working directory) escribe la ruta absoluta del directorio en el que te encuentras. Úsalo cuando no sepas dónde estás.',
        examples: [['pwd', 'muestra algo como /home/agente']]
    };

    M.cd = {
        category: 'Navegación',
        summary: 'cambia de directorio',
        synopsis: 'cd [DIRECTORIO]',
        description: 'Cambia el directorio de trabajo. Admite rutas absolutas (empiezan por /) y relativas (dependen de dónde estés). Es una orden interna de bash.',
        options: [
            ['cd', 'sin argumentos vuelve a tu directorio personal (~)'],
            ['cd ..', 'sube al directorio padre'],
            ['cd -', 'vuelve al directorio anterior'],
            ['cd ~/docs', '~ es un atajo a tu directorio personal']
        ],
        examples: [
            ['cd /var/log', 'ruta absoluta: funciona desde cualquier sitio'],
            ['cd documentos', 'ruta relativa: entra en la carpeta documentos del directorio actual'],
            ['cd ../..', 'sube dos niveles']
        ]
    };

    M.ls = {
        category: 'Navegación',
        summary: 'lista el contenido de directorios',
        synopsis: 'ls [OPCIÓN]... [ARCHIVO]...',
        description: 'Muestra los archivos y carpetas de un directorio (por defecto, el actual). En color: azul = directorio, verde = ejecutable.',
        options: [
            ['-a', 'muestra también los ocultos (los que empiezan por .), incluidos . y ..'],
            ['-A', 'como -a pero sin . ni ..'],
            ['-l', 'formato largo: permisos, dueño, tamaño y fecha'],
            ['-h', 'con -l, tamaños legibles (4,0K, 2,1M)'],
            ['-R', 'recursivo: lista también el contenido de las subcarpetas'],
            ['-t', 'ordena por fecha de modificación (lo más nuevo primero)'],
            ['-r', 'invierte el orden'],
            ['-d', 'muestra el directorio en sí, no su contenido'],
            ['-F', 'añade / a los directorios y * a los ejecutables']
        ],
        examples: [
            ['ls -la', 'todo, incluidos ocultos, en formato largo'],
            ['ls /etc', 'lista otro directorio sin moverte'],
            ['ls *.txt', 'solo los archivos que terminan en .txt']
        ],
        notes: 'Cómo leer -l:  -rwxr-xr-x 1 agente agente 120 dic 19 12:05 script.sh\n' +
            'El primer carácter es el tipo (- archivo, d directorio). Después van tres\n' +
            'tríos rwx: permisos del dueño, del grupo y del resto (r leer, w escribir, x ejecutar).'
    };

    M.tree = {
        category: 'Navegación',
        summary: 'muestra un árbol de directorios',
        synopsis: 'tree [-a] [-d] [-L NIVEL] [DIRECTORIO]...',
        description: 'Dibuja la estructura de carpetas y archivos en forma de árbol.',
        options: [
            ['-a', 'incluye los archivos ocultos'],
            ['-d', 'solo directorios'],
            ['-L N', 'baja como mucho N niveles'],
            ['-f', 'muestra la ruta completa de cada elemento']
        ],
        examples: [['tree', 'árbol del directorio actual'], ['tree -L 1 /', 'primer nivel de la raíz']]
    };

    /* ---------- Ver archivos ---------- */

    M.cat = {
        category: 'Ver archivos',
        summary: 'muestra (y concatena) archivos',
        synopsis: 'cat [OPCIÓN]... [ARCHIVO]...',
        description: 'Escribe el contenido de los archivos en la pantalla. Con varios archivos los muestra uno detrás de otro (concatenados). Sin archivos lee de la entrada estándar (una tubería).',
        options: [['-n', 'numera las líneas']],
        examples: [
            ['cat notas.txt', 'muestra un archivo'],
            ['cat a.txt b.txt > ambos.txt', 'une dos archivos en uno nuevo'],
            ['cat -n script.sh', 'con números de línea']
        ]
    };

    M.less = {
        category: 'Ver archivos',
        summary: 'muestra un archivo página a página',
        synopsis: 'less ARCHIVO',
        description: 'En un Linux real permite moverse por archivos largos con las flechas (q para salir, /texto para buscar). En esta terminal muestra el archivo completo. more es una versión más antigua.'
    };
    M.more = M.less;

    M.head = {
        category: 'Ver archivos',
        summary: 'muestra el principio de un archivo',
        synopsis: 'head [-n N] [ARCHIVO]...',
        description: 'Muestra las primeras 10 líneas (o las que indiques).',
        options: [['-n N', 'muestra las primeras N líneas (también vale -N)']],
        examples: [['head -n 3 /etc/passwd', 'tres primeras líneas'], ['ls -l | head -5', 'cinco primeras líneas de una salida']]
    };

    M.tail = {
        category: 'Ver archivos',
        summary: 'muestra el final de un archivo',
        synopsis: 'tail [-n N] [ARCHIVO]...',
        description: 'Muestra las últimas 10 líneas (o las que indiques). Muy útil con registros (logs), donde lo último es lo más reciente.',
        options: [
            ['-n N', 'muestra las últimas N líneas'],
            ['-n +N', 'muestra desde la línea N hasta el final'],
            ['-f', 'en un Linux real se queda esperando líneas nuevas']
        ],
        examples: [['tail -n 5 /var/log/syslog', 'las cinco últimas entradas del registro']]
    };

    M.wc = {
        category: 'Ver archivos',
        summary: 'cuenta líneas, palabras y bytes',
        synopsis: 'wc [-l] [-w] [-c] [ARCHIVO]...',
        description: 'Sin opciones muestra líneas, palabras y bytes. Combinado con tuberías sirve para contar resultados.',
        options: [['-l', 'solo líneas'], ['-w', 'solo palabras'], ['-c', 'solo bytes']],
        examples: [['wc -l /etc/passwd', '¿cuántos usuarios hay?'], ['ls | wc -l', '¿cuántos archivos hay en este directorio?']]
    };

    M.file = {
        category: 'Ver archivos',
        summary: 'indica el tipo de un archivo',
        synopsis: 'file ARCHIVO...',
        description: 'En Linux la extensión no importa: file mira el contenido para decirte si es texto, un script, un programa, una imagen...',
        examples: [['file /usr/bin/ls', 'un programa (ejecutable ELF)']]
    };

    /* ---------- Buscar ---------- */

    M.find = {
        category: 'Buscar',
        summary: 'busca archivos y directorios',
        synopsis: 'find [RUTA...] [EXPRESIÓN]',
        description: 'Recorre las carpetas indicadas (por defecto la actual) y muestra lo que cumple las condiciones. Pon los patrones entre comillas para que la shell no los expanda antes de tiempo.',
        options: [
            ['-name PATRÓN', "por nombre; admite comodines: -name '*.log'"],
            ['-iname PATRÓN', 'como -name sin distinguir mayúsculas'],
            ['-type f / -type d', 'solo archivos / solo directorios'],
            ['-maxdepth N', 'baja como mucho N niveles'],
            ['-user USUARIO', 'archivos de ese dueño'],
            ['-empty', 'archivos o carpetas vacíos'],
            ['-not / !', 'niega la condición siguiente']
        ],
        examples: [
            ['find / -name notas.txt 2>/dev/null', 'busca en todo el sistema y oculta los errores de permisos'],
            ["find . -name '*.sh'", 'todos los scripts bajo el directorio actual'],
            ['find /home -type d', 'solo carpetas']
        ]
    };

    M.grep = {
        category: 'Buscar',
        summary: 'busca texto dentro de archivos',
        synopsis: 'grep [OPCIÓN]... PATRÓN [ARCHIVO]...',
        description: 'Muestra las líneas que contienen el patrón (una expresión regular). Sin archivos busca en la entrada estándar, así que es perfecto al final de una tubería.',
        options: [
            ['-i', 'ignora mayúsculas/minúsculas'],
            ['-r', 'busca recursivamente en todas las subcarpetas'],
            ['-n', 'muestra el número de línea'],
            ['-v', 'invierte: muestra las líneas que NO coinciden'],
            ['-c', 'solo cuenta las líneas que coinciden'],
            ['-l', 'solo los nombres de los archivos con coincidencias'],
            ['-o', 'solo la parte que coincide'],
            ['-w', 'solo palabras completas'],
            ['-E', "expresiones regulares extendidas: 'a|b', '[0-9]+'"]
        ],
        examples: [
            ['grep error /var/log/syslog', 'líneas que contienen "error"'],
            ['grep -ri virus /var/log', 'busca en todos los registros sin importar mayúsculas'],
            ['ps aux | grep bash', 'filtra la salida de otro comando']
        ]
    };

    M.which = {
        category: 'Buscar',
        summary: 'localiza un programa en el PATH',
        synopsis: 'which PROGRAMA...',
        description: 'Cuando escribes un comando, bash lo busca en las carpetas de la variable PATH (mírala con echo $PATH). which te dice qué archivo se ejecutaría.',
        examples: [['which ls', '/usr/bin/ls']]
    };

    /* ---------- Archivos ---------- */

    M.touch = {
        category: 'Archivos',
        summary: 'crea un archivo vacío (o actualiza su fecha)',
        synopsis: 'touch ARCHIVO...',
        description: 'Si el archivo no existe lo crea vacío; si existe, actualiza su fecha de modificación.',
        examples: [['touch notas.txt', 'crea notas.txt']]
    };

    M.mkdir = {
        category: 'Archivos',
        summary: 'crea directorios',
        synopsis: 'mkdir [-p] DIRECTORIO...',
        description: 'Crea una o varias carpetas.',
        options: [['-p', 'crea también los directorios intermedios que falten y no da error si ya existe'], ['-v', 'informa de cada carpeta creada']],
        examples: [['mkdir proyectos', 'una carpeta'], ['mkdir -p a/b/c', 'tres niveles de golpe']]
    };

    M.rmdir = {
        category: 'Archivos',
        summary: 'borra directorios vacíos',
        synopsis: 'rmdir DIRECTORIO...',
        description: 'Solo borra carpetas vacías. Para borrar una carpeta con contenido usa rm -r.'
    };

    M.rm = {
        category: 'Archivos',
        summary: 'borra archivos y directorios',
        synopsis: 'rm [OPCIÓN]... ARCHIVO...',
        description: '¡Cuidado! En la terminal no hay papelera de reciclaje: lo que borras desaparece. Antes de usar comodines, comprueba con ls qué vas a borrar.',
        options: [
            ['-r', 'recursivo: borra carpetas con todo su contenido'],
            ['-f', 'fuerza: no avisa si algo no existe'],
            ['-v', 'informa de cada archivo borrado']
        ],
        examples: [['rm notas.txt', 'borra un archivo'], ['rm *.tmp', 'borra todos los .tmp'], ['rm -r carpeta', 'borra una carpeta entera']]
    };

    M.cp = {
        category: 'Archivos',
        summary: 'copia archivos y directorios',
        synopsis: 'cp [-r] ORIGEN... DESTINO',
        description: 'Copia el origen en el destino. Si el destino es una carpeta, la copia se guarda dentro con el mismo nombre.',
        options: [['-r', 'copia carpetas completas'], ['-v', 'informa de cada copia'], ['-n', 'no sobrescribe archivos existentes']],
        examples: [['cp a.txt b.txt', 'duplica un archivo'], ['cp *.log copias/', 'copia varios a una carpeta'], ['cp -r fotos fotos_bak', 'copia una carpeta']]
    };

    M.mv = {
        category: 'Archivos',
        summary: 'mueve o renombra archivos',
        synopsis: 'mv ORIGEN... DESTINO',
        description: 'Mueve archivos o carpetas. Si el destino está en la misma carpeta con otro nombre, simplemente lo renombra.',
        options: [['-v', 'informa de cada movimiento'], ['-n', 'no sobrescribe archivos existentes']],
        examples: [['mv viejo.txt nuevo.txt', 'renombrar'], ['mv *.png imagenes/', 'mover todas las imágenes']]
    };

    M.chmod = {
        category: 'Archivos',
        summary: 'cambia los permisos',
        synopsis: 'chmod [-R] MODO ARCHIVO...',
        description: 'Cambia quién puede leer (r), escribir (w) o ejecutar (x) un archivo. Solo el dueño o root pueden hacerlo.',
        options: [
            ['+x', 'añade permiso de ejecución para todos'],
            ['u+x / g-w / o-r', 'u dueño, g grupo, o otros, a todos; + añade, - quita'],
            ['755', 'en números: r=4 w=2 x=1, sumados para dueño/grupo/otros → rwxr-xr-x'],
            ['644', 'rw-r--r--: lo típico de un archivo normal'],
            ['-R', 'aplica el cambio a toda una carpeta']
        ],
        examples: [['chmod +x script.sh', 'hace un script ejecutable'], ['chmod 600 secreto.txt', 'solo el dueño puede leerlo y modificarlo']]
    };

    M.chown = {
        category: 'Archivos',
        summary: 'cambia el dueño de archivos',
        synopsis: 'chown [-R] USUARIO[:GRUPO] ARCHIVO...',
        description: 'Cambia el propietario. Solo root puede hacerlo (usa sudo).',
        examples: [['sudo chown agente informe.txt', 'agente pasa a ser el dueño']]
    };

    /* ---------- Texto ---------- */

    M.echo = {
        category: 'Texto',
        summary: 'escribe un texto',
        synopsis: 'echo [-n] [-e] [TEXTO]...',
        description: 'Escribe sus argumentos. Combinado con > o >> sirve para crear o ampliar archivos sin editor.',
        options: [['-n', 'sin salto de línea al final'], ['-e', 'interpreta \\n (salto de línea) y \\t (tabulador)']],
        examples: [
            ['echo Hola mundo', 'escribe en pantalla'],
            ['echo $HOME', 'muestra el valor de una variable'],
            ['echo "línea" >> notas.txt', 'añade una línea al final de un archivo']
        ]
    };

    M.sort = {
        category: 'Texto',
        summary: 'ordena líneas',
        synopsis: 'sort [OPCIÓN]... [ARCHIVO]...',
        description: 'Ordena alfabéticamente las líneas de los archivos o de la entrada estándar.',
        options: [['-r', 'orden inverso'], ['-n', 'orden numérico (10 va después de 9)'], ['-u', 'elimina repetidos'], ['-k N', 'ordena por el campo N'], ['-t SEP', 'separador de campos para -k']],
        examples: [['sort nombres.txt', 'orden alfabético'], ['... | sort -nr', 'de mayor a menor']]
    };

    M.uniq = {
        category: 'Texto',
        summary: 'elimina o cuenta líneas repetidas consecutivas',
        synopsis: 'uniq [-c] [-d] [ARCHIVO]',
        description: 'Solo compara líneas SEGUIDAS, por eso casi siempre se usa después de sort.',
        options: [['-c', 'antepone cuántas veces se repite cada línea'], ['-d', 'muestra solo las repetidas'], ['-u', 'muestra solo las que no se repiten']],
        examples: [['sort ips.txt | uniq -c', 'cuántas veces aparece cada IP']]
    };

    M.cut = {
        category: 'Texto',
        summary: 'extrae columnas de cada línea',
        synopsis: 'cut -d SEP -f CAMPOS [ARCHIVO]...',
        description: 'Corta cada línea por un separador y se queda con los campos indicados.',
        options: [['-d SEP', 'separador (por defecto, tabulador)'], ['-f LISTA', 'campos: 1  1,3  2-4'], ['-c LISTA', 'caracteres en vez de campos']],
        examples: [['cut -d: -f1 /etc/passwd', 'solo los nombres de usuario'], ["cut -d' ' -f1,3 archivo", 'columnas 1 y 3 separadas por espacios']]
    };

    M.tr = {
        category: 'Texto',
        summary: 'traduce o borra caracteres',
        synopsis: 'tr [-d] CONJUNTO1 [CONJUNTO2]',
        description: 'Lee de la entrada estándar y cambia cada carácter del primer conjunto por el correspondiente del segundo.',
        options: [['-d', 'borra los caracteres del conjunto'], ['-s', 'junta repeticiones en una']],
        examples: [['echo hola | tr a-z A-Z', 'HOLA'], ["cat archivo | tr -d '0-9'", 'quita los números']]
    };

    M.awk = {
        category: 'Texto',
        summary: 'procesa texto por columnas',
        synopsis: "awk [-F SEP] '[/patrón/] {print $N, ...}' [ARCHIVO]...",
        description: 'awk es un lenguaje completo; aquí está disponible su uso más habitual: imprimir columnas. $1 es la primera columna, $NF la última, $0 la línea entera.',
        options: [['-F SEP', 'separador de columnas (por defecto, espacios)']],
        examples: [["awk '{print $1}' archivo", 'primera columna'], ["awk -F: '{print $1, $7}' /etc/passwd", 'usuario y shell'], ["awk '/Failed/ {print $11}' auth.log", 'columna 11 de las líneas con Failed']]
    };

    M.tee = {
        category: 'Texto',
        summary: 'copia la entrada a la pantalla y a archivos',
        synopsis: 'tee [-a] ARCHIVO...',
        description: 'Como una T de fontanería: lo que entra por la tubería sale por la pantalla y además se guarda en archivos.',
        options: [['-a', 'añade al final en vez de sobrescribir']],
        examples: [['ls | tee lista.txt', 'ver y guardar a la vez'], ['echo texto | sudo tee -a /etc/archivo', 'escribir en un archivo de root']]
    };

    M.base64 = {
        category: 'Texto',
        summary: 'codifica o decodifica en base64',
        synopsis: 'base64 [-d] [ARCHIVO]',
        description: 'base64 convierte cualquier dato en letras y números para poder copiarlo como texto. No es cifrado: cualquiera lo puede decodificar.',
        options: [['-d', 'decodifica']],
        examples: [['echo hola | base64', 'aG9sYQo='], ['echo aG9sYQo= | base64 -d', 'hola']]
    };

    /* ---------- Sistema ---------- */

    M.whoami = { category: 'Sistema', summary: 'muestra tu nombre de usuario', synopsis: 'whoami', description: 'Escribe el usuario con el que estás trabajando.' };

    M.id = {
        category: 'Sistema',
        summary: 'muestra tu usuario y tus grupos',
        synopsis: 'id [USUARIO]',
        description: 'Muestra el identificador de usuario (UID), el grupo principal y todos los grupos. UID 0 es root, el superusuario. Pertenecer al grupo sudo permite usar el comando sudo.'
    };

    M.groups = {
        category: 'Usuarios',
        summary: 'muestra los grupos a los que perteneces',
        synopsis: 'groups [USUARIO]',
        description: 'Lista los grupos del usuario (por defecto, tú). Los permisos de un archivo se aplican al dueño, a su grupo y al resto; pertenecer al grupo sudo te permite usar sudo.',
        examples: [['groups', 'tus grupos'], ['groups root', 'los grupos de root']]
    };

    M.hostname = { category: 'Sistema', summary: 'muestra el nombre de la máquina', synopsis: 'hostname', description: 'Escribe el nombre del equipo (el que aparece en el prompt tras la @).' };

    M.uname = {
        category: 'Sistema',
        summary: 'información del sistema',
        synopsis: 'uname [-a]',
        description: 'Muestra el nombre del sistema operativo. Con -a muestra toda la información, incluida la versión del núcleo (kernel).'
    };

    M.date = { category: 'Sistema', summary: 'muestra la fecha y la hora', synopsis: 'date', description: 'Escribe la fecha y hora actuales del sistema.' };
    M.uptime = { category: 'Sistema', summary: 'tiempo encendido y carga', synopsis: 'uptime', description: 'Muestra cuánto tiempo lleva encendido el sistema, cuántos usuarios hay y la carga media.' };
    M.df = { category: 'Sistema', summary: 'espacio libre en disco', synopsis: 'df [-h]', description: 'Muestra el espacio usado y disponible de cada disco. Con -h, en unidades legibles.' };
    M.free = { category: 'Sistema', summary: 'memoria libre', synopsis: 'free [-h]', description: 'Muestra la memoria RAM total, usada y libre.' };

    M.ps = {
        category: 'Procesos',
        summary: 'lista los procesos',
        synopsis: 'ps [aux]',
        description: 'Un proceso es un programa en ejecución y cada uno tiene un número único: el PID. ps sin opciones solo muestra los de tu terminal.',
        options: [['aux', 'todos los procesos de todos los usuarios, con %CPU y %MEM'], ['-ef', 'todos, en otro formato (incluye el PID del padre)']],
        examples: [['ps aux', 'todos los procesos'], ['ps aux | grep nginx', 'busca un proceso concreto']]
    };

    M.top = {
        category: 'Procesos',
        summary: 'procesos que más recursos consumen',
        synopsis: 'top',
        description: 'En un Linux real muestra en tiempo real los procesos ordenados por uso de CPU (se sale con q). Aquí muestra una instantánea.'
    };

    M.kill = {
        category: 'Procesos',
        summary: 'envía una señal a un proceso',
        synopsis: 'kill [-SEÑAL] PID...',
        description: 'Por defecto envía SIGTERM (15), que pide amablemente al proceso que termine; el proceso puede ignorarla. SIGKILL (9) lo termina a la fuerza y no se puede ignorar. Solo puedes matar tus procesos (root puede con todos).',
        options: [['-9', 'SIGKILL: terminar a la fuerza'], ['-15', 'SIGTERM: pedir que termine (por defecto)'], ['-l', 'lista las señales']],
        examples: [['kill 1234', 'pide al proceso 1234 que termine'], ['kill -9 1234', 'lo obliga']]
    };

    M.pgrep = { category: 'Procesos', summary: 'busca procesos por nombre', synopsis: 'pgrep [-l] NOMBRE', description: 'Muestra el PID de los procesos cuyo nombre coincide.', examples: [['pgrep -l bash', 'PID y nombre']] };
    M.pkill = { category: 'Procesos', summary: 'mata procesos por nombre', synopsis: 'pkill [-SEÑAL] NOMBRE', description: 'Como kill, pero indicando el nombre en vez del PID.' };
    M.killall = { category: 'Procesos', summary: 'mata procesos por nombre exacto', synopsis: 'killall [-SEÑAL] NOMBRE', description: 'Como pkill, pero el nombre tiene que coincidir exactamente.' };

    M.sudo = {
        category: 'Usuarios',
        summary: 'ejecuta un comando como superusuario (root)',
        synopsis: 'sudo COMANDO [ARGUMENTOS]...',
        description: 'root puede hacerlo todo. Los usuarios del grupo sudo pueden ejecutar comandos como root anteponiendo sudo. Ojo: las redirecciones (>, >>) las hace tu shell, no sudo; para escribir en un archivo de root usa tee.',
        options: [['-i', 'abre una shell de root (sal con exit)'], ['-l', 'muestra qué puedes hacer con sudo']],
        examples: [['sudo cat /etc/shadow', 'leer un archivo protegido'], ['sudo -i', 'convertirse en root hasta escribir exit']]
    };

    M.su = { category: 'Usuarios', summary: 'cambia de usuario', synopsis: 'su [-] [USUARIO]', description: 'Abre una shell como otro usuario (por defecto root) pidiendo SU contraseña. Si no la sabes pero tienes sudo, usa sudo -i.' };

    M.passwd = {
        category: 'Usuarios',
        summary: 'cambia la contraseña de un usuario',
        synopsis: 'passwd [USUARIO]',
        description: 'En un Linux real pide la contraseña actual y la nueva, y guarda su resumen cifrado en /etc/shadow (que solo root puede leer). En esta simulación no se pueden cambiar contraseñas.'
    };

    M.userdel = {
        category: 'Usuarios',
        summary: 'elimina una cuenta de usuario',
        synopsis: 'userdel [-r] USUARIO',
        description: 'Borra el usuario de /etc/passwd, /etc/shadow y /etc/group. Requiere ser root.',
        options: [['-r', 'borra también su directorio personal']],
        examples: [['sudo userdel invitado', 'elimina la cuenta invitado']]
    };

    /* ---------- La shell ---------- */

    M.history = {
        category: 'Shell',
        summary: 'muestra los comandos anteriores',
        synopsis: 'history [N]',
        description: 'Lista los comandos que has escrito. También puedes moverte por ellos con las flechas ↑ y ↓.',
        options: [['!!', 'repite el último comando (útil: sudo !!)'], ['!N', 'repite el comando número N'], ['-c', 'borra el historial']]
    };

    M.clear = { category: 'Shell', summary: 'limpia la pantalla', synopsis: 'clear', description: 'Borra la pantalla de la terminal. Atajo: Ctrl+L.' };
    M.exit = { category: 'Shell', summary: 'sale de la shell', synopsis: 'exit', description: 'Si eres root (tras sudo -i) vuelves a ser agente. Si no, sales de la misión.' };

    M.env = {
        category: 'Shell',
        summary: 'muestra las variables de entorno',
        synopsis: 'env',
        description: 'Las variables guardan datos que usan los programas: HOME (tu carpeta), USER (tu usuario), PATH (dónde se buscan los programas)... Para ver una: echo $NOMBRE.'
    };
    M.printenv = { category: 'Shell', summary: 'muestra variables de entorno', synopsis: 'printenv [VARIABLE]', description: 'Como env; si indicas una variable, muestra solo su valor.' };

    M.export = {
        category: 'Shell',
        summary: 'define variables de entorno',
        synopsis: 'export NOMBRE=VALOR',
        description: 'Crea o cambia una variable para la shell y los programas que lance. Sin espacios alrededor del =.',
        examples: [['export EQUIPO=rojo', 'define EQUIPO'], ['echo $EQUIPO', 'muestra rojo']]
    };

    M.alias = {
        category: 'Shell',
        summary: 'define atajos de comandos',
        synopsis: "alias [NOMBRE='COMANDO']",
        description: "Un alias es un nombre corto para un comando largo. Ya tienes algunos: ll (ls -alF) y la (ls -A).",
        examples: [["alias ver='ls -la'", 'crea el atajo ver']]
    };

    M.type = { category: 'Shell', summary: 'dice qué es un comando', synopsis: 'type NOMBRE...', description: 'Indica si un comando es un alias, una orden interna de bash o un programa (y dónde está).' };
    M.man = { category: 'Shell', summary: 'muestra el manual de un comando', synopsis: 'man [-k TEMA] COMANDO', description: 'Abre la página del manual. Con -k busca comandos relacionados con un tema.', examples: [['man ls', 'manual de ls'], ['man -k archivo', 'comandos relacionados con archivos'], ['man hier', 'qué hay en cada carpeta del sistema']] };
    M.apropos = M.man;
    M.help = { category: 'Shell', summary: 'ayuda de la terminal y del juego', synopsis: 'help [COMANDO]', description: 'Sin argumentos lista todos los comandos disponibles. Con un comando muestra su uso resumido.' };

    M.bash = {
        category: 'Shell',
        section: 1,
        summary: 'la shell: operadores, comodines y variables',
        synopsis: 'bash [-c "comandos"] [script.sh]',
        description: 'bash es el programa que interpreta lo que escribes. Además de ejecutar comandos, entiende estos operadores:',
        options: [
            ['cmd1 | cmd2', 'tubería: la salida de cmd1 es la entrada de cmd2'],
            ['cmd > archivo', 'guarda la salida en un archivo (lo sobrescribe)'],
            ['cmd >> archivo', 'añade la salida al final del archivo'],
            ['cmd < archivo', 'usa el archivo como entrada'],
            ['cmd 2> archivo', 'guarda los ERRORES en un archivo (2>/dev/null los descarta)'],
            ['cmd1 && cmd2', 'ejecuta cmd2 solo si cmd1 fue bien'],
            ['cmd1 || cmd2', 'ejecuta cmd2 solo si cmd1 falló'],
            ['cmd1 ; cmd2', 'ejecuta uno detrás de otro'],
            ['*  ?  [abc]', 'comodines: cualquier texto, un carácter, uno de la lista'],
            ['~', 'tu directorio personal'],
            ['$VAR  $?', 'valor de una variable; $? es el código de salida del último comando (0 = bien)'],
            ["'...'  \"...\"", 'comillas: protegen espacios; las simples no expanden variables']
        ],
        examples: [['ls -l | grep txt > lista.txt', 'combina tubería y redirección'], ['mkdir copia && cp *.txt copia/', 'solo copia si la carpeta se creó']],
        notes: 'Scripts: un archivo que empieza por #!/bin/bash con un comando por línea.\n' +
            "Hazlo ejecutable con 'chmod +x script.sh' y lánzalo con './script.sh'."
    };
    M.sh = M.bash;

    M.hier = {
        category: 'Conceptos',
        section: 7,
        summary: 'estructura de directorios de Linux',
        synopsis: 'man hier',
        description: 'En Linux todo cuelga de una única raíz "/". Estas son las carpetas más importantes:',
        options: [
            ['/', 'la raíz: el principio de todo'],
            ['/home', 'directorios personales de los usuarios (/home/agente es el tuyo, ~)'],
            ['/root', 'directorio personal del superusuario root'],
            ['/etc', 'archivos de configuración del sistema (passwd, hosts...)'],
            ['/var', 'datos que cambian: registros en /var/log, webs en /var/www'],
            ['/tmp', 'archivos temporales; cualquiera puede escribir aquí'],
            ['/usr/bin', 'programas de los usuarios (ls, cat, grep...)'],
            ['/usr/local/bin', 'programas instalados a mano por el administrador'],
            ['/opt', 'programas adicionales'],
            ['/dev', 'dispositivos (discos, /dev/null "el agujero negro")'],
            ['/proc', 'información del sistema en tiempo real, en forma de archivos'],
            ['/boot', 'archivos de arranque y el núcleo (kernel)']
        ]
    };

    M.nano = {
        category: 'Archivos',
        summary: 'editor de texto (no disponible aquí)',
        synopsis: 'nano ARCHIVO',
        description: 'nano, vi y vim son editores interactivos que en esta terminal no están disponibles. Para escribir en archivos usa echo con > o >>.'
    };
    M.vi = M.vim = M.emacs = M.nano;

    ET.manual = M;

    /* =====================================================================
     * Formato de salida
     * ===================================================================== */

    function wrap(text, width, indent) {
        const out = [];
        text.split('\n').forEach(paragraph => {
            let line = '';
            paragraph.split(' ').forEach(word => {
                if ((line + ' ' + word).trim().length > width && line) {
                    out.push(indent + line);
                    line = word;
                } else {
                    line = line ? line + ' ' + word : word;
                }
            });
            out.push(indent + line);
        });
        return out.join('\n') + '\n';
    }

    ET.printManPage = function (ctx, name, page) {
        const width = Math.min(70, Math.max(30, (ctx.columns || 80) - 10));
        const title = `${name.toUpperCase()}(${page.section || 1})`;
        const center = 'Manual de Escape Terminal';
        const gap = Math.max(2, width - title.length * 2 - center.length);
        const h = text => ctx.out(text + '\n', ctx.isTTY ? 'heading' : null);
        ctx.out(`${title}${' '.repeat(Math.floor(gap / 2))}${center}${' '.repeat(Math.ceil(gap / 2))}${title}\n\n`);
        h('NOMBRE');
        ctx.out(`       ${name} - ${page.summary}\n\n`);
        h('SINOPSIS');
        ctx.out(`       ${page.synopsis}\n\n`);
        if (page.description) {
            h('DESCRIPCIÓN');
            ctx.out(wrap(page.description, width, '       ') + '\n');
        }
        if (page.options && page.options.length) {
            h('OPCIONES');
            page.options.forEach(([opt, desc]) => {
                ctx.out(`       ${opt}\n`, ctx.isTTY ? 'accent' : null);
                ctx.out(wrap(desc, width - 7, '              '));
            });
            ctx.out('\n');
        }
        if (page.examples && page.examples.length) {
            h('EJEMPLOS');
            page.examples.forEach(([ex, desc]) => {
                ctx.out(`       ${ex}\n`, ctx.isTTY ? 'accent' : null);
                ctx.out(wrap(desc, width - 7, '              '));
            });
            ctx.out('\n');
        }
        if (page.notes) {
            h('NOTAS');
            page.notes.split('\n').forEach(l => ctx.out(`       ${l}\n`));
            ctx.out('\n');
        }
    };

    ET.printUsage = function (ctx, name) {
        const page = ET.manual[name];
        ctx.out(`Uso: ${page.synopsis}\n`);
        ctx.out(`${page.summary.charAt(0).toUpperCase() + page.summary.slice(1)}.\n`);
        if (page.options && page.options.length) {
            ctx.out('\n');
            const w = Math.min(22, Math.max(...page.options.map(([o]) => o.length)) + 2);
            page.options.forEach(([opt, desc]) => ctx.out(`  ${opt.padEnd(w)}${desc}\n`));
        }
        if (page.examples && page.examples.length) {
            ctx.out('\nEjemplo: ' + page.examples[0][0] + '\n');
        }
        ctx.out(`\nMás información: man ${name}\n`);
    };

    const HELP_GROUPS = [
        ['Navegación', 'pwd cd ls tree'],
        ['Ver archivos', 'cat less head tail wc file'],
        ['Buscar', 'find grep which'],
        ['Archivos', 'touch mkdir cp mv rm rmdir chmod chown'],
        ['Texto', 'echo sort uniq cut tr awk tee base64'],
        ['Procesos', 'ps top kill pkill pgrep'],
        ['Usuarios', 'whoami id sudo su userdel'],
        ['Sistema', 'hostname uname date uptime df free'],
        ['Shell', 'history clear env export alias type man help exit']
    ];

    ET.printHelp = function (ctx) {
        const tty = ctx.isTTY;
        ctx.out('COMANDOS DE LINUX DISPONIBLES', tty ? 'heading' : null);
        ctx.out("   (usa 'man comando' o 'comando --help' para aprender cada uno)\n\n");
        HELP_GROUPS.forEach(([group, cmds]) => {
            ctx.out(`  ${(group + ':').padEnd(15)}`, tty ? 'accent' : null);
            ctx.out(cmds.split(' ').join('  ') + '\n');
        });
        ctx.out('\n');
        ctx.out('OPERADORES DE LA SHELL', tty ? 'heading' : null);
        ctx.out("   (más detalles en 'man bash')\n\n");
        [
            ['|', 'tubería: pasa la salida de un comando al siguiente'],
            ['>  >>', 'guarda la salida en un archivo (sobrescribe / añade)'],
            ['2>/dev/null', 'oculta los mensajes de error'],
            ['&&  ;', 'encadena comandos'],
            ['*  ?', 'comodines: *.txt = todo lo que termina en .txt'],
            ['~  ..  .', 'tu carpeta personal, la carpeta padre, la actual']
        ].forEach(([op, desc]) => {
            ctx.out(`  ${op.padEnd(15)}`, tty ? 'accent' : null);
            ctx.out(desc + '\n');
        });
        ctx.out('\n');
        ctx.out('COMANDOS DEL JUEGO\n', tty ? 'heading' : null);
        [
            ['mision', 'muestra la misión actual y sus objetivos'],
            ['pista', 'pista para el siguiente objetivo (hint también vale)'],
            ['misiones', 'lista todas las misiones y tu progreso'],
            ['mision N', 'salta a la misión número N'],
            ['reiniciar', 'vuelve a empezar la misión actual'],
            ['salir', 'vuelve a la pantalla de inicio']
        ].forEach(([cmd, desc]) => {
            ctx.out(`  ${cmd.padEnd(15)}`, tty ? 'accent' : null);
            ctx.out(desc + '\n');
        });
        ctx.out('\n');
        ctx.out('ATAJOS DE TECLADO\n', tty ? 'heading' : null);
        ctx.out('  Tab            autocompleta comandos y rutas (pulsa dos veces para ver opciones)\n');
        ctx.out('  ↑ / ↓          recorre el historial de comandos\n');
        ctx.out('  Ctrl+L         limpia la pantalla\n');
        ctx.out('  Ctrl+C         cancela la línea actual\n');
    };
})(globalThis.ET = globalThis.ET || {});
