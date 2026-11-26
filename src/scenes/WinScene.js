import Phaser from 'phaser'
import { gameEvents, GAME_EVENTS } from '../events/gameEvents.js'
import { tocarSonido } from './sonidos.js'
import { crearTableroResuelto } from './tableroResuelto.js'
import {
  CLAVE_CHISPA,
  COLOR_FONDO,
  COLORES,
  FUENTE_TEXTO,
  FUENTE_TIPO,
  medidasTablero,
  dibujarMarco,
  limpiarAlSalir
} from './piezas.js'

// Win: celebración al resolver. Muestra la meta completa (imagen o
// fichas en orden), una cinta de papel con «¡Resuelto!» y virutas de
// colores. Si Vue manda un tablero nuevo (botón «Nueva partida»),
// vuelve a la escena Puzzle.
export default class WinScene extends Phaser.Scene {
  constructor() {
    super({ key: 'Win' })
  }

  create() {
    this.cameras.main.setBackgroundColor(COLOR_FONDO)

    const { tamano, jugadorId } = this.registry.get('config')
    const conImagen = this.registry.get('conImagen') === true
    const medidas = medidasTablero(this, tamano)
    const cx = medidas.ancho / 2
    const cy = medidas.alto / 2

    this.jugadorId = jugadorId

    dibujarMarco(this, medidas)

    const completo = crearTableroResuelto(this, medidas, tamano, conImagen)

    completo.setAlpha(0.35)
    this.tweens.add({ targets: completo, alpha: 1, duration: 450 })

    // Cinta de papel con dos líneas de tinta, como un sello de imprenta
    const cinta = this.add.container(0, 0)
    const ancho = medidas.lado - 40

    cinta.add([
      this.add.rectangle(cx, cy + 4, ancho, 104, 0x140a04, 0.25),
      this.add.rectangle(cx, cy, ancho, 104, COLORES.papel),
      this.add.rectangle(cx, cy - 44, ancho - 28, 2, COLORES.tinta),
      this.add.rectangle(cx, cy + 44, ancho - 28, 2, COLORES.tinta),
      this.add.text(cx, cy - 10, '¡Resuelto!', {
        fontFamily: FUENTE_TIPO,
        fontSize: '44px',
        color: '#221A14'
      }).setOrigin(0.5),
      this.add.text(cx, cy + 26, 'Tu resultado está en el panel', {
        fontFamily: FUENTE_TEXTO,
        fontSize: '16px',
        color: '#4A3B2E'
      }).setOrigin(0.5)
    ])

    cinta.setAlpha(0)
    this.tweens.add({ targets: cinta, alpha: 1, delay: 350, duration: 300 })

    const virutas = this.add.particles(0, 0, CLAVE_CHISPA, {
      speed: { min: 140, max: 360 },
      angle: { min: 200, max: 340 },
      scale: { start: 0.85, end: 0 },
      lifespan: { min: 800, max: 1400 },
      gravityY: 420,
      tint: [COLORES.bermellon, COLORES.ocre, COLORES.arce, COLORES.papel],
      emitting: false
    })

    const rafaga = (x, y) => virutas.explode(30, x, y)

    tocarSonido(this, 'ganar')
    rafaga(cx, cy - 40)
    this.time.delayedCall(260, () => rafaga(medidas.inicioX + 60, medidas.inicioY + 40))
    this.time.delayedCall(480, () => rafaga(medidas.inicioX + medidas.lado - 60, medidas.inicioY + 40))

    limpiarAlSalir(this, gameEvents, [
      [GAME_EVENTS.PUZZLE_START, this.recibirTablero]
    ])
  }

  recibirTablero(datos = {}) {
    if (datos.jugadorId !== this.jugadorId) return

    this.scene.start('Puzzle', datos)
  }
}
