# Arquitectura

Cómo está hecho Escape Terminal por dentro y por qué. Para abrirlo, probarlo y publicarlo, mira [Desarrollo](desarrollo.md).

- [De un vistazo](#de-un-vistazo)
- [Carpetas](#carpetas)
- [De una línea a un objetivo cumplido](#de-una-línea-a-un-objetivo-cumplido)
- [El sistema de archivos](#el-sistema-de-archivos)
- [La shell](#la-shell)
- [Las misiones](#las-misiones)
- [La interfaz](#la-interfaz)
- [Decisiones que conviene conocer](#decisiones-que-conviene-conocer)

## De un vistazo

HTML, CSS y JavaScript, sin librerías ni paso de compilación. El juego por dentro no sabe que está en un navegador: el sistema de archivos, la shell y las misiones funcionan igual en Node, y así se prueban.

```mermaid
flowchart LR
    subgraph Navegador
        T[terminal.js<br/>teclado y pantalla]
        G[game.js<br/>tiempo, puntos y guardado]
    end
    subgraph Juego[Juego, sin navegador]
        M[mission.js<br/>objetivos y pistas]
        S[shell.js<br/>intérprete de órdenes]
        C[commands.js<br/>ls, grep, chmod…]
        V[vfs.js<br/>archivos y permisos]
    end
    D[data/<br/>misiones, servidor y manual]
    P[Pruebas con Node]
    T <--> G
    G --> M --> S --> C --> V
    D --> M
    P -.-> M
    P -.-> S
```

## Carpetas

```text
index.html            Pantalla de inicio y terminal
style.css             Estilos
js/
├── vfs.js            Sistema de archivos virtual, con dueños y permisos
├── shell.js          Intérprete de órdenes, como un bash reducido
├── commands.js       Los comandos de Linux
├── mission.js        Motor de una misión: objetivos, pistas y puntos
├── terminal.js       La terminal en pantalla: teclado, historial y Tab
├── game.js           Flujo del juego: tiempo, ventanas, victoria y guardado
└── main.js           Arranque
data/
├── filesystem.js     El servidor de partida: /etc, /var/log, /home/agente…
├── missions.js       Las misiones
└── manual.js         El manual en español
tests/                Pruebas con Node
scripts/capturas/     Las capturas de esta documentación
```

## De una línea a un objetivo cumplido

```mermaid
sequenceDiagram
    actor J as Jugador
    participant T as Terminal
    participant G as Juego
    participant M as Misión
    participant S as Shell
    J->>T: grep Failed /var/log/auth.log | wc -l
    T->>G: línea escrita
    G->>M: ejecutar
    M->>S: interpretar
    S->>S: separa, expande y encadena los comandos
    S-->>M: salida, errores y código de salida
    M->>M: mira el estado del servidor y los comandos usados
    M-->>G: objetivos cumplidos
    G-->>T: salida, explicación y siguiente objetivo
```

## El sistema de archivos

`vfs.js` guarda un árbol de nodos con tipo, dueño, permisos, fecha y contenido. Los permisos se comprueban en cada operación, y los errores son los de Linux en español: «Permiso denegado», «No existe el archivo o el directorio».

Los nodos son objetos planos, así que el servidor entero se guarda como JSON. Por eso se puede cerrar la pestaña a mitad de una misión.

## La shell

`shell.js` trabaja en tres pasos, como bash:

1. **Separa** la línea en palabras y operadores, recordando qué partes iban entre comillas.
2. **Expande** variables, `~` y comodines.
3. **Ejecuta** las tuberías, las redirecciones y las listas con `;`, `&&` y `||`.

Cada comando recibe un contexto con sus argumentos, su entrada, su salida y el usuario, y devuelve un código de salida, igual que un programa de verdad. Las órdenes internas (`cd`, `export`, `history`…) están separadas de los programas, que «viven» en `/usr/bin` y se encuentran por el PATH.

## Las misiones

`MissionRun` prepara una copia limpia del servidor, le añade lo de esa misión y genera las claves al azar. Tras cada comando repasa los objetivos.

- **Se comprueba el resultado, no el texto.** Un objetivo mira si el archivo está donde debe, si el proceso ha muerto o si el permiso ha cambiado. En los que enseñan un comando concreto se mira que se haya usado y que haya ido bien.
- **El sistema reacciona.** Una misión puede cambiar cosas después de cada comando: el virus, por ejemplo, vuelve a copiarse si borras el archivo sin matar antes su proceso.
- **La ayuda depende del nivel.** Las reglas de cada uno (pistas, puntos y tiempo) están juntas, en `LEVELS`.

## La interfaz

`terminal.js` solo sabe pintar líneas y leer el teclado; quien manda es `game.js`, que lleva el tiempo, la puntuación, las ventanas y el guardado en `localStorage`. Todo lo que sale por pantalla se escribe como texto y nunca como HTML: un archivo del juego no puede meter código en la página.

## Decisiones que conviene conocer

- **Scripts normales y no módulos.** Con módulos, el navegador se negaría a cargar el juego abriendo `index.html` desde una carpeta. Cada archivo añade lo suyo a un único objeto global, `ET`.
- **Todo es síncrono** en la shell: una partida se puede repetir igual en una prueba.
- **Las claves salen de un generador con semilla.** En el juego cambian siempre; en las pruebas se fija la semilla.
- **El manual sale del mismo sitio** para `man`, `--help` y `help`, y así no se contradicen.
