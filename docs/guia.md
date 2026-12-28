# Guía del juego

Cómo se juega, de la pantalla de inicio a la última misión.

- [Empezar](#empezar)
- [Una misión](#una-misión)
- [Si te atascas](#si-te-atascas)
- [Completar una misión](#completar-una-misión)
- [Comandos del juego](#comandos-del-juego)
- [Teclado](#teclado)
- [En el móvil](#en-el-móvil)
- [Tu progreso](#tu-progreso)

## Empezar

<img src="capturas/inicio.webp" width="760" alt="Pantalla de inicio, con el aviso de seguridad y el botón INICIAR MISIÓN">

Pulsa **INICIAR MISIÓN** o la tecla Intro. La primera vez, una ventana resume cómo se juega; el tiempo no corre mientras la lees.

## Una misión

<img src="capturas/mision.webp" width="760" alt="Primera misión: la dificultad, el tiempo, el encargo y la lista de objetivos">

Cada misión empieza con un encargo y una lista de **objetivos**. Arriba ves el tiempo que queda, los objetivos cumplidos, las pistas y los puntos.

Escribe comandos como en cualquier terminal. Los objetivos se comprueban mirando cómo ha quedado el sistema (archivos, procesos, permisos) y no comparando lo que escribes, así que **vale cualquier forma correcta de resolverlos**.

<img src="capturas/objetivos.webp" width="760" alt="Objetivos cumplidos, cada uno con una explicación de lo aprendido y el siguiente paso">

Al cumplir uno, el juego explica en azul qué acabas de aprender y te dice cuál es el siguiente.

Cada misión se juega en una copia limpia del servidor: lo que rompas en una no afecta a las demás. Las claves cambian en cada partida, así que hay que encontrarlas de verdad.

## Si te atascas

| Escribe | Y tendrás |
| --- | --- |
| `pista` | Ayuda para el objetivo actual. Volver a ver una ya gastada es gratis |
| `mision` | El encargo y los objetivos, otra vez |
| `help` | Los comandos que hay |
| `man ls` | El manual de un comando, en español y con ejemplos |
| `ls --help` | Un resumen |
| `man hier` | Para qué sirve cada carpeta de Linux |

| La lista de misiones y una pista | El manual |
| :---: | :---: |
| <img src="capturas/pistas.webp" width="440" alt="La lista de las ocho misiones y una pista que orienta sin dar el comando"> | <img src="capturas/manual.webp" width="440" alt="Página del manual de uniq, con su descripción, sus opciones y un ejemplo"> |

Las pistas dan menos ayuda según avanzas: en Fácil dan el comando; en Experto solo orientan. En [niveles](misiones.md#niveles) está el detalle.

La terminal también echa una mano con los errores típicos: si escribes `cd..`, `dir` o `LS`, te dice qué se usa en Linux.

## Completar una misión

<img src="capturas/victoria.webp" width="760" alt="Misión completada: tiempo, puntos, logros y los comandos practicados">

| Puntos | Cuántos |
| --- | --- |
| Cada objetivo | De 50 a 150, según el nivel |
| Tiempo que sobra | 1 por cada 10 segundos |
| **Velocista** | +100 si la completas rápido: 2 minutos en Fácil, hasta 4 en Experto |
| **Experto** | +150 si no usas pistas |
| **Perfección** | +200 si ningún comando termina en error |

Si se acaba el tiempo, puedes reintentarla desde el principio, con claves nuevas.

## Comandos del juego

| Comando | Qué hace |
| --- | --- |
| `mision` | Vuelve a enseñar el encargo y los objetivos |
| `mision N` | Salta a la misión N |
| `misiones` | Lista todas, con tu mejor puntuación |
| `pista` (o `hint`) | Da una pista del objetivo actual |
| `reiniciar` | Empieza la misión de cero, con claves nuevas |
| `salir` | Vuelve a la pantalla de inicio. La partida queda guardada |

## Teclado

| Tecla | Qué hace |
| --- | --- |
| Tab | Completa comandos, archivos y carpetas. Dos veces, enseña las opciones |
| ↑ y ↓ | Recorren los comandos anteriores |
| Ctrl+C | Cancela la línea |
| Ctrl+L | Limpia la pantalla |
| Ctrl+U, Ctrl+A y Ctrl+E | Borran la línea, van al principio y van al final |

Al pulsar sobre un comando ya escrito, se copia en la línea de entrada.

## En el móvil

<p align="center"><img src="capturas/movil.webp" width="300" alt="El juego en un móvil, con los objetivos y la línea de comandos"></p>

La terminal se adapta a la pantalla y todo funciona igual, aunque con un teclado de verdad se juega mejor.

## Tu progreso

Se guarda solo, en tu navegador: puedes cerrar la pestaña a mitad de una misión y seguir otro día donde la dejaste. No hay cuentas y nada sale de tu ordenador. Si borras los datos del navegador, se borra también la partida.
