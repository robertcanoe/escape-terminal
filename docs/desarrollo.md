# Desarrollo

Cómo abrir, probar, ampliar, documentar y publicar Escape Terminal. El diseño del código está en [Arquitectura](arquitectura.md).

- [Abrirlo](#abrirlo)
- [Pruebas](#pruebas)
- [Crear una misión](#crear-una-misión)
- [Añadir un comando](#añadir-un-comando)
- [Integración continua](#integración-continua)
- [Versiones](#versiones)
- [Capturas de la documentación](#capturas-de-la-documentación)
- [Normas](#normas)

## Abrirlo

```bash
git clone https://github.com/robertcanoe/escape-terminal.git
```

Abre `index.html` en el navegador. No hay que instalar ni compilar nada.

## Pruebas

Con Node.js 18 o posterior:

```bash
npm test
```

| Fichero | Qué comprueba |
| --- | --- |
| `tests/missions.test.js` | Que todas las misiones se pueden completar, con varias semillas; que ningún objetivo se cumple por casualidad; que las pistas orientan sin destripar; los puntos y el guardado |
| `tests/shell.test.js` | Que la shell se comporta como bash: rutas, comillas, comodines, tuberías, permisos, `sudo`… |

## Crear una misión

Añade un objeto a la lista de `data/missions.js`:

| Campo | Qué es |
| --- | --- |
| `id`, `title`, `topic` | Identificador, nombre y tema |
| `difficulty` | `Fácil`, `Normal`, `Difícil` o `Experto`. Fija las pistas, los puntos y el tiempo |
| `setup(m)` | Prepara el servidor: archivos (`m.add(ruta, contenido, {mode, owner})`), procesos (`m.proc`) y claves al azar (`m.vars`) |
| `briefing` | El encargo. `{clave}` se sustituye por `m.vars.clave` |
| `objectives` | Los objetivos, en orden |
| `programs` | Programas propios de la misión, si los tiene |
| `afterCommand(s)` | Lo que reacciona tras cada comando, si hace falta |
| `learned` | Las etiquetas de «Has practicado» de la pantalla de victoria |

Cada objetivo lleva `id`, `text`, `nudge` (una pista que orienta), `hint` (el comando), `learn` (lo que se explica al cumplirlo) y `check(s)`, que recibe el estado:

```js
check: s => s.exists('/home/agente/rescate/datos.txt') && s.ran('cp')
```

Después añade su solución a `tests/missions.test.js`: así queda comprobado que se puede completar.

## Añadir un comando

1. Escríbelo en `js/commands.js`. Recibe un contexto y devuelve su código de salida: 0 si todo ha ido bien.
2. Dale su página en `data/manual.js`: explicación corta, opciones y ejemplos que se puedan copiar.
3. Pruébalo en `tests/shell.test.js`, comparándolo con lo que hace en un Linux de verdad.

## Integración continua

| Trabajo | Cuándo | Qué hace |
| --- | --- | --- |
| Pruebas | En cada *push* | `npm test` |
| Documentación y versión | En cada *push* | Enlaces, capturas y que la versión sea la misma en todas partes |
| Publicar la versión | En `main`, si lo anterior pasa | Crea la versión, si su número es nuevo |

El juego está en [GitHub Pages](https://robertcanoe.github.io/escape-terminal/) y se actualiza solo con lo que llega a `main`.

## Versiones

Tres números, como **2.1.0**: principal, novedades y arreglos. El [historial](../CHANGELOG.md) explica cuándo sube cada uno.

Para publicar una:

1. Sube `version` en `package.json` y el número de la pantalla de inicio, en `index.html`.
2. Añade la versión al principio de `CHANGELOG.md`, con su fecha. Escríbelo para quien juega: es lo que saldrá como novedades.
3. Cambia **Versión actual** en el `README.md`.
4. Comprueba que todo coincide:

   ```bash
   .github/scripts/version.py check
   ```

5. Llévalo a `main`. Cada número se publica una sola vez, y un cambio que solo toca la documentación no crea una versión.

## Capturas de la documentación

```bash
node scripts/capturas/capturas.mjs
```

Juega la primera misión escribiendo los comandos, hace las capturas, graba la partida animada y compone la portada. La primera vez descarga Playwright en una carpeta temporal; el proyecto sigue sin dependencias. La partida animada necesita `ffmpeg`.

`.github/scripts/check-docs.py` avisa de enlaces rotos y de imágenes que sobran.

## Normas

- Sin librerías ni compilación: tiene que funcionar abriendo `index.html`.
- Los mensajes, como en un Linux en español.
- Lo que sale por pantalla se escribe como texto, nunca como HTML.
- La documentación no destripa las misiones.
