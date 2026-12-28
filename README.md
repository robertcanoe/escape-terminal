<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/capturas/portada-dark.webp">
    <img src="docs/capturas/portada-light.webp" alt="Escape Terminal: aprende Linux jugando, con comandos de verdad. Una misión en marcha y otra completada">
  </picture>
</p>

# Escape Terminal

Un juego de escape room en el navegador para aprender a manejar Linux. Entras en un servidor comprometido y resuelves cada misión escribiendo comandos reales en una terminal, antes de que se acabe el tiempo.

[![CI](https://github.com/robertcanoe/escape-terminal/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/robertcanoe/escape-terminal/actions/workflows/ci.yml)
[![Versión](https://img.shields.io/github/v/release/robertcanoe/escape-terminal?label=versi%C3%B3n&color=0A8F2F)](https://github.com/robertcanoe/escape-terminal/releases/latest)
![JavaScript](https://img.shields.io/badge/JavaScript-sin_librer%C3%ADas-F7DF1E)
[![Licencia MIT](https://img.shields.io/badge/licencia-MIT-38B28A)](LICENSE)

Versión actual: **2.1.0** · [Jugar ahora](https://robertcanoe.github.io/escape-terminal/) · [Novedades](CHANGELOG.md) · [Documentación](docs/README.md)

<p align="center">
  <a href="https://robertcanoe.github.io/escape-terminal/"><img src="docs/capturas/partida.gif" width="760" alt="Los primeros comandos de una partida: pwd, ls, cat bienvenida.txt, ls -a y cat .nota_admin, con los objetivos que van cumpliendo"></a>
</p>

## Qué se aprende

| | Misión | Nivel | Con qué te quedas |
| :-: | --- | --- | --- |
| 1 | **Primer acceso** | Fácil | Saber dónde estás, mirar y moverte |
| 2 | **Ordenar las pruebas** | Fácil | Crear, mover y borrar, con comodines |
| 3 | **Recuperación de datos** | Normal | Archivos ocultos, el PATH y las redirecciones |
| 4 | **Caza del virus** | Normal | Registros, procesos y señales |
| 5 | **Hackear el kernel** | Difícil | Buscar archivos, permisos y ejecución |
| 6 | **Escalada de privilegios** | Difícil | Usuarios, root y `sudo` |
| 7 | **Rastreo del intruso** | Difícil | Tuberías y filtros de texto |
| 8 | **El mensaje fragmentado** | Experto | Todo junto, y por tu cuenta |

La terminal se comporta como bash en un Ubuntu en español: permisos, tuberías, comodines, variables, historial, autocompletado con Tab y los mismos mensajes de error. Lo que aprendes aquí sirve en un sistema de verdad.

## Empezar

1. **Abre [el juego](https://robertcanoe.github.io/escape-terminal/)** y pulsa **INICIAR MISIÓN**. Funciona también en el móvil.
2. **Lee los objetivos** y escribe comandos para cumplirlos. Cada uno explica lo que acabas de aprender.
3. **¿Atascado?** Escribe `pista`, o `man` y el nombre del comando.

El progreso se guarda solo en tu navegador. ¿Sin internet? Descarga el repositorio y abre `index.html`: no hay nada que instalar.

## Documentación

| Para jugar | Por dentro |
| --- | --- |
| [Guía del juego](docs/guia.md), con capturas | [Arquitectura](docs/arquitectura.md) |
| [Misiones, niveles y comandos](docs/misiones.md) | [Desarrollo, pruebas y publicación](docs/desarrollo.md) |
| [Historial de versiones](CHANGELOG.md) | [Crear una misión](docs/desarrollo.md#crear-una-misión) |

Hecho por [Roberto Cano Estévez](https://robertcanoe.dev), con una aportación de [Angel Ortiz](https://github.com/AngelOrtizTorres). Se publica con licencia [MIT](LICENSE). Si quieres proponer un cambio, abre antes un *issue* para comentarlo.
