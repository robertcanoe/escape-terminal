# Misiones, niveles y comandos

Qué enseña cada misión y con qué cuentas para resolverla. Aquí no están las soluciones.

- [Misiones](#misiones)
- [Niveles](#niveles)
- [Comandos de Linux](#comandos-de-linux)
- [Lo que hace la shell](#lo-que-hace-la-shell)
- [En qué se diferencia de un Linux de verdad](#en-qué-se-diferencia-de-un-linux-de-verdad)

## Misiones

Cada una se apoya en las anteriores.

| | Misión | Nivel | Objetivos | Qué se practica |
| :-: | --- | --- | :-: | --- |
| 1 | Primer acceso | Fácil | 8 | `pwd`, `ls`, `ls -a`, `cat`, `cd` con rutas absolutas y relativas |
| 2 | Ordenar las pruebas | Fácil | 5 | `mkdir -p`, `mv`, `rm`, el comodín `*`, `tree` |
| 3 | Recuperación de datos | Normal | 5 | Archivos ocultos, `which` y el PATH, la redirección `>`, `cp` |
| 4 | Caza del virus | Normal | 5 | `grep -r`, `ps aux`, `kill` y las señales, `./programa` |
| 5 | Hackear el kernel | Difícil | 5 | `find`, `2>/dev/null`, `ls -l`, `chmod +x`, argumentos |
| 6 | Escalada de privilegios | Difícil | 6 | `whoami`, `id`, `/etc/passwd`, `sudo`, `userdel` |
| 7 | Rastreo del intruso | Difícil | 6 | `head`, `grep`, tuberías, `wc`, `awk` o `cut`, `sort`, `uniq`, `sudo tee` |
| 8 | El mensaje fragmentado | Experto | 4 | Todo lo anterior y `base64` |

## Niveles

La ayuda disminuye en cada uno.

| Nivel | Los objetivos dicen | Pistas | Puntos por objetivo | Tiempo |
| --- | --- | --- | :-: | :-: |
| **Fácil** | Qué comando usar | 3, y dan el comando | 50 | 10 min |
| **Normal** | Qué hacer, no siempre con qué | 3, en dos pasos: primero orientan y luego dan el comando | 75 | 10 min |
| **Difícil** | Solo qué hay que conseguir | 2, en dos pasos | 100 | 12 min |
| **Experto** | Solo qué hay que conseguir | 2, y nunca dan el comando | 150 | 15 min |

A partir de Difícil, la idea es que te acostumbres a consultar `man` y `--help`, como hace cualquier administrador.

## Comandos de Linux

Más de sesenta, con sus opciones más usadas y su página de manual en español.

| Para | Comandos |
| --- | --- |
| Moverse y mirar | `cd` `pwd` `ls` `tree` `cat` `less` `more` `head` `tail` `wc` `file` |
| Buscar | `find` `grep` `which` |
| Archivos y carpetas | `touch` `mkdir` `rmdir` `rm` `cp` `mv` |
| Permisos y usuarios | `chmod` `chown` `whoami` `id` `groups` `sudo` `su` `passwd` `userdel` |
| Texto | `echo` `sort` `uniq` `cut` `tr` `awk` `tee` `base64` |
| Procesos | `ps` `top` `kill` `pgrep` `pkill` `killall` |
| Sistema | `hostname` `uname` `date` `uptime` `df` `free` |
| Shell | `history` `alias` `unalias` `type` `env` `printenv` `export` `unset` `bash` `sh` `man` `apropos` `help` `clear` `exit` |

## Lo que hace la shell

- **Tuberías** `|` y **redirecciones** `>` `>>` `<` `2>` `2>>` `2>&1` `&>`.
- **Listas** con `;`, `&&` y `||`.
- **Comillas** simples y dobles, y escapes con `\`.
- **Variables**: `$HOME`, `${USER}`, `$?` y las tuyas.
- **Comodines** `*` `?` `[abc]`, y `~` para tu carpeta.
- **Historial** con `!!` y `!n`, y **alias**.
- **Scripts** que empiezan por `#!/bin/bash`.

## En qué se diferencia de un Linux de verdad

- Es una simulación en el navegador: no hay red ni se puede instalar nada.
- Los editores (`nano`, `vim`) no abren. Los archivos se crean con redirecciones.
- `awk` entiende lo básico, como quedarse con una columna.
- `sudo` no pide contraseña.
