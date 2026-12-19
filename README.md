# Escape Terminal 🖥️

Un juego de escape room en el navegador para **aprender a manejar Linux**: entras en un servidor comprometido y tienes que resolver cada misión escribiendo comandos reales en una terminal antes de que se acabe el tiempo.

La terminal se comporta como bash en un Ubuntu: rutas absolutas y relativas, archivos ocultos, permisos, usuarios, `sudo`, tuberías, redirecciones, comodines, variables, historial y autocompletado con Tab. Los mensajes de error son los mismos que verías en un Linux en español, así que lo que aprendes aquí te sirve en un sistema de verdad.

## 🚀 Cómo jugar

1. Abre `index.html` en el navegador (no hace falta instalar nada ni servidor web).
2. Pulsa **INICIAR MISIÓN** (o Enter).
3. Lee el briefing y los objetivos, y escribe comandos para cumplirlos.
4. Cada objetivo cumplido explica qué acabas de aprender (📘).
5. Completa la misión antes de que se acabe el tiempo para pasar a la siguiente.

El progreso se guarda solo: si cierras la pestaña, la próxima vez continúas donde lo dejaste.

### Comandos del juego

| Comando | Qué hace |
|---|---|
| `mision` | Vuelve a mostrar el briefing y los objetivos |
| `pista` (o `hint`) | Da una pista del objetivo actual (cuántas y cómo depende del nivel; volver a ver una es gratis) |
| `misiones` | Lista todas las misiones y tu mejor puntuación |
| `mision N` | Salta a la misión N |
| `reiniciar` | Empieza la misión actual desde cero (con claves nuevas) |
| `salir` | Vuelve a la pantalla de inicio (el progreso queda guardado) |
| `help` | Lista los comandos disponibles |
| `man COMANDO` | Manual en español de cada comando (`man hier` explica las carpetas del sistema) |

### Atajos de teclado

- **Tab**: autocompleta comandos, archivos y carpetas (dos veces muestra las opciones).
- **↑ / ↓**: recorre el historial de comandos.
- **Ctrl+L**: limpia la pantalla · **Ctrl+C**: cancela la línea · **Ctrl+U / Ctrl+A / Ctrl+E**: borrar línea, ir al inicio, ir al final.
- Clic en un comando anterior para copiarlo a la línea de entrada.

## 🗺️ Misiones

Cada misión enseña un bloque de Linux y usa lo aprendido en las anteriores. Las claves y contraseñas cambian en cada partida, así que hay que encontrarlas de verdad.

| # | Misión | Nivel | Qué aprendes |
|---|---|---|---|
| 1 | Primer acceso | Fácil | `pwd`, `ls`, `ls -a`, `cat`, `cd /ruta`, `cd ..`, `cd ~` |
| 2 | Ordenar las pruebas | Fácil | `mkdir -p`, `mv`, `rm`, comodín `*`, `tree` |
| 3 | Recuperación de datos | Normal | archivos ocultos, `which` y el PATH, redirección `>`, `cp` |
| 4 | Caza del virus | Normal | `grep -r`, `ps aux`, señales y `kill -9`, ejecutar `./programa` |
| 5 | Hackear el kernel | Difícil | `find / -name`, `2>/dev/null`, `ls -l`, `chmod +x`, argumentos |
| 6 | Escalada de privilegios | Difícil | `whoami`/`id`, `/etc/passwd`, `sudo`, `userdel` |
| 7 | Rastreo del intruso | Difícil | `head`, `grep`, tuberías `\|`, `wc -l`, `awk`/`cut`, `sort \| uniq -c`, `sudo tee -a` |
| 8 | El mensaje fragmentado | Experto | todo junto: `sudo find`, `cat` de varios archivos, `base64 -d`, tuberías y redirección, `sudo chmod` |

### La ayuda disminuye en cada nivel

| Nivel | Enunciados | Pistas | Puntos por objetivo | Tiempo |
|---|---|---|---|---|
| Fácil | dicen qué comando usar | 3, con el comando | 50 | 10:00 |
| Normal | dicen qué hacer, no siempre con qué | 3, en dos pasos: primero te orienta, luego el comando | 75 | 10:00 |
| Difícil | solo el objetivo, sin comandos | 2, en dos pasos | 100 | 12:00 |
| Experto | solo el objetivo | 2, solo orientan (nunca dan el comando) | 150 | 15:00 |

Al empezar cada nivel la terminal explica qué cambia. A partir del nivel Difícil la idea es que te acostumbres a consultar `man` y `--help`, como hace cualquier administrador.

Los objetivos se comprueban sobre el estado real del sistema (archivos, procesos, permisos…), no comparando texto, así que **cualquier forma correcta de resolverlos vale**.

## 📝 Comandos de Linux disponibles

- **Navegar y ver archivos:** `ls` (`-l -a -h -R -t -S -r -d -F -1`), `cd`, `pwd`, `tree`, `cat`, `less`/`more`, `head`, `tail`, `wc`, `file`
- **Buscar:** `find` (`-name -iname -type -maxdepth -user -empty -path -not`…), `grep` (`-i -r -n -c -v -l -w -o -E`…), `which`
- **Archivos y carpetas:** `touch`, `mkdir`, `rmdir`, `rm`, `cp`, `mv`
- **Permisos y usuarios:** `chmod` (octal y simbólico), `chown`, `whoami`, `id`, `groups`, `sudo`, `su`, `passwd`, `userdel`
- **Texto:** `echo`, `sort`, `uniq`, `cut`, `tr`, `awk` (básico), `tee`, `base64`
- **Procesos y sistema:** `ps`, `top`, `kill`, `pgrep`, `pkill`/`killall`, `hostname`, `uname`, `date`, `uptime`, `df`, `free`
- **Shell:** `history`, `alias`, `type`, `env`, `export`, `unset`, `bash`/`sh`, `man`, `help`, `clear`, `exit`

Y lo que hace bash por ti: tuberías `|`, redirecciones `>` `>>` `<` `2>` `2>&1` `&>`, operadores `;` `&&` `||`, comillas simples y dobles, variables (`$HOME`, `$?`…), comodines `*` `?` `[...]`, `~`, alias (`ll`, `la`), `!!` y `!n`, y scripts con `#!/bin/bash`.

Si te equivocas, la terminal te orienta: `cd..` → «quizá quisiste decir `cd ..`», `dir` → «en Linux se usa `ls`», `LS` → «Linux distingue mayúsculas», etc.

## 🏆 Puntuación y logros

- **De 50 a 150 puntos** por objetivo cumplido, según el nivel.
- **Bonus de tiempo:** 1 punto por cada 10 segundos que te sobren.
- **Velocista** (+100): completa la misión rápido (menos de 2 minutos en Fácil, hasta 4 en Experto).
- **Experto** (+150): complétala sin usar pistas.
- **Perfección** (+200): complétala sin que ningún comando termine en error.

## 🗂️ Estructura del proyecto

```
index.html            Pantalla de inicio y terminal
style.css             Estilos
assets/favicon.svg
js/
  vfs.js              Sistema de archivos virtual con dueños y permisos
  shell.js            Intérprete tipo bash (parser, expansión, redirecciones, sudo…)
  commands.js         Los comandos de Linux
  mission.js          Motor de misiones: objetivos, pistas, puntuación, guardado
  terminal.js         La terminal en pantalla (teclado, historial, Tab)
  game.js             Flujo del juego: temporizador, victoria, ventanas
  main.js             Arranque
data/
  filesystem.js       El sistema de archivos base (/etc, /var/log, /home/agente…)
  missions.js         Las misiones
  manual.js           Páginas de manual y ayuda en español
tests/                Pruebas automáticas (Node.js)
```

No usa librerías ni paso de compilación: son scripts normales, por eso funciona abriendo el archivo directamente.

## ➕ Crear una misión nueva

Añade un objeto a la lista de `data/missions.js`. Cada misión tiene:

- `setup(m)`: crea sus archivos (`m.add(ruta, contenido, {mode, owner})`), procesos (`m.proc`) y secretos aleatorios (`m.vars`).
- `briefing`: el texto inicial (`{clave}` se sustituye por `m.vars.clave`).
- `difficulty`: `Fácil`, `Normal`, `Difícil` o `Experto`; fija las pistas, los puntos y el tiempo (ver `LEVELS` en `js/mission.js`).
- `objectives`: cada uno con `text`, `nudge` (pista que orienta sin dar la solución), `hint` (el comando), `learn` y `check(s)`, que recibe el estado (`s.ran('ls')`, `s.read(ruta)`, `s.exists(ruta)`, `s.content(ruta)`, `s.proc(pid)`…).
- `programs` (opcional): programas propios de la misión.
- `learned`: las etiquetas de «Has practicado» de la pantalla de victoria.

Después añade su solución a `tests/missions.test.js` para comprobar que se puede completar.

## 🧪 Pruebas

Con Node.js 18 o superior:

```
npm test
```

Comprueban que todas las misiones se pueden completar con varias semillas, que ningún objetivo se cumple por casualidad y que la shell se comporta como bash (rutas, comillas, comodines, tuberías, permisos, sudo…).

## 📝 Licencia

MIT. Consulta el archivo [LICENSE](LICENSE).

## 👨‍💻 Autor

Roberto Cano Estévez - 2025

## 🤝 Contribuciones

Las contribuciones son bienvenidas. Por favor, abre un issue primero para discutir los cambios que te gustaría hacer.
