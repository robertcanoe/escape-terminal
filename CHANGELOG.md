# Historial de versiones

Cada versión lleva tres números, como **2.1.0**:

- El primero cambia si el juego se rehace.
- El segundo, cuando trae algo nuevo.
- El tercero, cuando solo mejora o arregla lo que ya había.

La ves al pie de la pantalla de inicio.

## 2.1.0 · 19 de diciembre de 2026

Dificultad progresiva: cada nivel ayuda un poco menos que el anterior.

Nuevo:

- Cuatro niveles con sus propias reglas. En **Fácil** la pista da el comando; en **Normal** y **Difícil** va en dos pasos, primero orienta y luego lo da; en **Experto** solo orienta.
- Cuanto más difícil, más puntos por objetivo y más tiempo. El logro **Velocista** se ajusta a cada nivel.
- La primera misión de cada nivel explica qué cambia.

Mejoras:

- A partir de Normal, los objetivos dejan de nombrar el comando, y las pistas remiten a `man` y `--help`.
- `sudo` se aprende antes que las tuberías, que ya lo usan.
- En **Rastreo del intruso** hay un objetivo más, y contar mal ya no lo da por bueno.
- En **El mensaje fragmentado**, la pista ya no revela dónde están los fragmentos.

## 2.0.0 · 19 de diciembre de 2026

El juego se rehace como una terminal de Linux realista.

Nuevo:

- Ocho misiones, de `ls` y `cd` a permisos, procesos, tuberías y `sudo`, con claves que cambian en cada partida.
- Una shell como bash: rutas relativas, comillas, variables, comodines, tuberías, redirecciones, alias, historial y scripts.
- Más de cincuenta comandos con sus opciones de verdad y los mensajes de error de un Linux en español.
- Manual en español, autocompletado con Tab y sugerencias para los errores típicos.
- Los objetivos se comprueban mirando el estado del servidor, y cada uno explica lo que se ha aprendido.
- La partida se guarda sola y se retoma donde se dejó.
- Pruebas automáticas y licencia MIT.

Arreglos:

- En portátiles y móviles, el botón **INICIAR MISIÓN** quedaba fuera de la pantalla.
- El reto que se elegía al cargar no era el que se jugaba.
- La terminal se quedaba bloqueada al perder, y la pantalla de victoria no se cerraba.
- Los logros no sumaban puntos.

## 1.0.0 · 26 de abril de 2025

La primera versión: tres retos en una terminal con una decena de comandos, pistas, logros y puntuación por tiempo. Incluye una mejora de [Angel Ortiz](https://github.com/AngelOrtizTorres) en la descripción de un reto.
