// Renueva las capturas, la partida animada y la portada de la documentación.
//
//   node scripts/capturas/capturas.mjs
//
// Juega de verdad: abre index.html y escribe los comandos. La partida animada necesita ffmpeg; si no está, se deja la que hay.
import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { estudio, marco, png } from './estudio.mjs'

const RAIZ = join(import.meta.dirname, '../..')
const DESTINO = join(RAIZ, 'docs/capturas')
const { navegador, pintar, cerrar } = await estudio(DESTINO)

async function abrir(opciones) {
  const contexto = await navegador.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2, locale: 'es-ES', timezoneId: 'Europe/Madrid', ...opciones })
  const pagina = await contexto.newPage()
  await pagina.goto(pathToFileURL(join(RAIZ, 'index.html')).href)
  const empezar = async () => {
    await pagina.getByRole('button', { name: 'INICIAR MISIÓN' }).click()
    await pagina.getByRole('button', { name: 'Entendido' }).click()
  }
  const escribir = async (orden, espera = 250) => {
    await pagina.locator('#command-input').pressSequentially(orden, { delay: 70 })
    await pagina.waitForTimeout(250)
    await pagina.keyboard.press('Enter')
    await pagina.waitForTimeout(espera)
  }
  /** La ventana entera o, con `soloTerminal`, sin el fondo de alrededor. */
  const foto = async (soloTerminal = true) => {
    await pagina.waitForFunction(() => !document.querySelector('#effects-container').children.length)
    return png(await (soloTerminal
      // La firma de la esquina se monta sobre la terminal: aquí sobra.
      ? pagina.locator('#terminal').screenshot({ style: '.author-signature { visibility: hidden }' })
      : pagina.screenshot()))
  }
  return { pagina, empezar, escribir, foto }
}
const ventana = (nombre, foto) => pintar(nombre, marco({ tipo: 'ventana' }, foto, 900), { ancho: 940, alto: 800, escala: 1.6 })

/** De la pantalla de inicio a la primera misión completada. */
async function primeraMision() {
  const { pagina, empezar, escribir, foto } = await abrir()
  await pagina.waitForTimeout(4000)
  await ventana('inicio', await foto(false))
  await empezar()
  const mision = await foto()
  await ventana('mision', mision)
  for (const orden of ['pwd', 'ls', 'cat bienvenida.txt', 'ls -a', 'cat .nota_admin']) await escribir(orden, 700)
  const jugando = await foto()
  await ventana('objetivos', jugando)
  for (const orden of ['cd /opt/emergencia', 'cat protocolo.txt', 'cd ..', 'cd']) await escribir(orden, 700)
  await pagina.getByText('¡MISIÓN COMPLETADA!').waitFor()
  await pagina.waitForTimeout(1200)
  const victoria = await foto()
  await ventana('victoria', victoria)
  return { jugando, victoria }
}

/** El manual y las pistas, en una misión más difícil. */
async function ayudas() {
  const { empezar, escribir, foto } = await abrir()
  await empezar()
  await escribir('mision 7', 700)
  await escribir('man uniq', 300)
  await ventana('manual', await foto())
  await escribir('clear')
  await escribir('misiones')
  await escribir('pista', 300)
  await ventana('pistas', await foto())
}

async function movil() {
  const { empezar, escribir, foto } = await abrir({ viewport: { width: 390, height: 800 }, isMobile: true, hasTouch: true })
  await empezar()
  await escribir('pwd', 300)
  await escribir('ls', 300)
  await pintar('movil', marco({ tipo: 'movil' }, await foto(false), 408), { ancho: 440, alto: 900, escala: 1.4 })
}

/** Los primeros comandos, grabados fotograma a fotograma. */
async function partida() {
  const carpeta = mkdtempSync(join(tmpdir(), 'partida-'))
  const { pagina, empezar, escribir } = await abrir({ viewport: { width: 960, height: 640 }, deviceScaleFactor: 1.5 })
  await empezar()
  await pagina.waitForTimeout(1900)
  const fotogramas = []
  let grabando = true
  const grabacion = (async () => {
    while (grabando) {
      const fichero = join(carpeta, `${String(fotogramas.length).padStart(4, '0')}.png`)
      fotogramas.push({ fichero, en: Date.now() })
      await pagina.screenshot({ path: fichero })
      await pagina.waitForTimeout(Math.max(0, 100 - (Date.now() - fotogramas.at(-1).en)))
    }
  })()
  await pagina.waitForTimeout(1500)
  for (const [orden, espera] of [['pwd', 1500], ['ls', 1500], ['cat bienvenida.txt', 2200], ['ls -a', 1600], ['cat .nota_admin', 3000]]) await escribir(orden, espera)
  grabando = false
  await grabacion
  const lista = fotogramas.map((f, i) => `file '${f.fichero}'\nduration ${((fotogramas[i + 1]?.en ?? f.en + 1500) - f.en) / 1000}`)
  writeFileSync(join(carpeta, 'lista.txt'), `${lista.join('\n')}\nfile '${fotogramas.at(-1).fichero}'\n`)
  try {
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', join(carpeta, 'lista.txt'), '-vf',
      'fps=10,scale=960:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=48:stats_mode=diff[p];[b][p]paletteuse=dither=none:diff_mode=rectangle',
      join(DESTINO, 'partida.gif')])
    console.log('partida.gif')
  } catch (error) {
    if (error.code !== 'ENOENT') throw error
    console.log('Sin ffmpeg: la partida animada no se renueva.')
  }
  rmSync(carpeta, { recursive: true })
}

const [{ jugando, victoria }] = await Promise.all([primeraMision(), ayudas(), movil(), partida()])

for (const [tema, claro] of [['dark', false], ['light', true]]) {
  const [tinta, verde, fondo, rejilla] = claro
    ? ['#0b2413', '#0a8f2f', 'radial-gradient(900px 700px at 96% 100%, #8ff0a9 0%, #fff0 70%), linear-gradient(120deg, #f4fbf5, #dff3e4)', '#0a8f2f1c']
    : ['#eafff0', '#27ff5b', 'radial-gradient(1000px 760px at 96% 106%, #04621d 0%, #0000 68%), linear-gradient(120deg, #030805, #07150b)', '#27ff5b14']
  await pintar(`portada-${tema}`, `
    <div style="position:relative;width:1600px;height:900px;border-radius:36px;overflow:hidden;color:${tinta};background:${fondo}">
      <div style="position:absolute;inset:0;background:repeating-linear-gradient(0deg, ${rejilla} 0 1px, #0000 1px 44px), repeating-linear-gradient(90deg, ${rejilla} 0 1px, #0000 1px 44px);mask:linear-gradient(100deg, #0000 20%, #000 90%)"></div>
      <div style="position:absolute;left:110px;top:214px">
        <svg width="132" height="132" viewBox="0 0 132 132" style="display:block;filter:drop-shadow(0 18px 30px #0007)">
          <rect width="132" height="132" rx="30" fill="#061109"/><rect x="1.5" y="1.5" width="129" height="129" rx="28.5" fill="none" stroke="#27ff5b" stroke-opacity=".55" stroke-width="3"/>
          <path d="M34 44l24 22-24 22M68 92h32" fill="none" stroke="#27ff5b" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/>
        </svg>
        <h1 style="font-size:104px;font-weight:700;line-height:.98;margin:38px 0 26px;letter-spacing:-.01em">Escape<br><span style="color:${verde}">Terminal</span></h1>
        <p style="font-size:38px;line-height:1.32;opacity:.86">Aprende Linux jugando,<br>con comandos de verdad</p>
      </div>
      <div style="position:absolute;left:1010px;top:70px;filter:drop-shadow(0 26px 34px #000a)">${marco({ tipo: 'ventana' }, victoria, 760)}</div>
      <div style="position:absolute;left:690px;top:190px;filter:drop-shadow(0 30px 40px #000c)">${marco({ tipo: 'ventana' }, jugando, 760)}</div>
    </div>`)
}
await cerrar()
