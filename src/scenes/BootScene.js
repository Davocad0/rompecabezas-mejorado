import Phaser from 'phaser'
import { gameEvents, GAME_EVENTS } from '../events/gameEvents.js'
import {
  CLAVE_IMAGEN,
  CLAVE_CHISPA,
  COLOR_FONDO,
  COLORES,
  FUENTE_TEXTO,
  FUENTE_TIPO,
  crearTexturasMadera,
  prepararPiezas
} from './piezas.js'
import { dibujarLamina } from '../utils/laminas.js'

// Espera a que el navegador tenga las fuentes (como mucho 2,5 s),
// porque Phaser dibuja el texto una sola vez y no se entera después.
function esperarFuentes() {
  if (typeof document === 'undefined' || !document.fonts?.load) {
    return Promise.resolve()
  }

  const fuentes = Promise.all([
    document.fonts.load(`40px ${FUENTE_TIPO}`),
    document.fonts.load(`16px ${FUENTE_TEXTO}`)
  ]).catch(() => {})

  return Promise.race([fuentes, new Promise((listo) => setTimeout(listo, 2500))])
}

// Boot: carga la imagen del rompecabezas con una barra de progreso,
// la corta en piezas y prepara las texturas que usan las otras escenas.
// La configuración (tamaño, jugador, imagen) llega en el registry de
// Phaser cuando Vue crea el juego.
export default class BootScene extends Phaser.Scene {
  constructor() {
    super({ key: 'Boot' })
  }

  preload() {
    this.cameras.main.setBackgroundColor(COLOR_FONDO)

    const { imagenUrl } = this.registry.get('config') ?? {}

    if (!imagenUrl) return

    const { width, height } = this.scale
    const anchoBarra = Math.min(320, width - 80)

    this.add.text(width / 2, height / 2 - 34, 'Cargando imagen...', {
      fontFamily: FUENTE_TEXTO,
      fontSize: '18px',
      color: '#4A3B2E'
    }).setOrigin(0.5)

    this.add.rectangle(width / 2, height / 2, anchoBarra, 14, 0xe4d8c3)
      .setStrokeStyle(1, 0xcdbfa6)

    const barra = this.add.rectangle(
      width / 2 - anchoBarra / 2,
      height / 2,
      0,
      10,
      COLORES.tinta
    ).setOrigin(0, 0.5)

    this.load.on('progress', (avance) => {
      barra.width = (anchoBarra - 4) * avance
    })

    this.load.setCORS('anonymous')
    this.load.image(CLAVE_IMAGEN, imagenUrl)
  }

  create() {
    const config = this.registry.get('config') ?? {}

    // Lámina: imagen que se dibuja a partir de los datos del JSON
    if (config.lamina && !this.textures.exists(CLAVE_IMAGEN)) {
      const lado = 720
      const lienzo = this.textures.createCanvas(CLAVE_IMAGEN, lado, lado)

      dibujarLamina(lienzo.getContext(), lado, config.lamina)
      lienzo.refresh()
    }

    // Si la imagen no cargó (sin conexión, CORS), se juega con números.
    const conImagen = Boolean(config.imagenUrl || config.lamina) &&
      prepararPiezas(this.textures, config.tamano)

    this.registry.set('conImagen', conImagen)
    this.registry.set('mostrarNumeros', config.mostrarNumeros !== false)
    this.registry.set('sonido', config.sonido !== false)

    // Los ajustes que Vue cambia durante la partida se guardan en el
    // registry de Phaser; cada escena lo lee de ahí. Boot corre una
    // sola vez por juego, así que estos oyentes duran lo que dura el juego.
    const ajustes = [
      [GAME_EVENTS.NUMBERS_TOGGLED, (datos = {}) => {
        if (datos.jugadorId === config.jugadorId) {
          this.registry.set('mostrarNumeros', datos.visible !== false)
        }
      }],
      [GAME_EVENTS.SOUND_TOGGLED, (datos = {}) => {
        if (datos.jugadorId === config.jugadorId) {
          this.registry.set('sonido', datos.activo !== false)
        }
      }]
    ]

    for (const [evento, oyente] of ajustes) gameEvents.on(evento, oyente)

    this.game.events.once(Phaser.Core.Events.DESTROY, () => {
      for (const [evento, oyente] of ajustes) gameEvents.off(evento, oyente)
    })

    if (!this.textures.exists(CLAVE_CHISPA)) {
      const grafico = this.make.graphics({ x: 0, y: 0 }, false)

      grafico.fillStyle(0xffffff, 1)
      grafico.fillCircle(6, 6, 6)
      grafico.generateTexture(CLAVE_CHISPA, 12, 12)
      grafico.destroy()
    }

    crearTexturasMadera(this.textures)

    esperarFuentes().then(() => {
      if (this.sys.isActive()) this.scene.start('Menu')
    })
  }
}
