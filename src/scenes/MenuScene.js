import Phaser from 'phaser'
import { gameEvents, GAME_EVENTS } from '../events/gameEvents.js'
import { tocarSonido } from './sonidos.js'
import { crearTableroResuelto } from './tableroResuelto.js'
import {
  COLOR_FONDO,
  COLORES,
  FUENTE_TEXTO,
  FUENTE_TIPO,
  medidasTablero,
  dibujarMarco,
  limpiarAlSalir
} from './piezas.js'

// Menu: la portada del tablero. Muestra cómo debe quedar el
// rompecabezas resuelto y espera a que el jugador toque «Empezar».
// (Las opciones de modo y dificultad siguen en el menú de Vue.)
// El tiempo no corre aquí: la ronda empieza recién al tocar «Empezar».
export default class MenuScene extends Phaser.Scene {
  constructor() {
    super({ key: 'Menu' })
  }

  create() {
    this.cameras.main.setBackgroundColor(COLOR_FONDO)

    const config = this.registry.get('config')
    const { tamano, jugadorId } = config
    const conImagen = this.registry.get('conImagen')
    const medidas = medidasTablero(this, tamano)
    const cx = medidas.ancho / 2
    const cy = medidas.alto / 2

    this.jugadorId = jugadorId
    this.esperando = false

    dibujarMarco(this, medidas)
    crearTableroResuelto(this, medidas, tamano, conImagen)

    // Velo de nogal para que el botón se lea sobre la meta
    this.add.rectangle(cx, cy, medidas.lado + 8, medidas.lado + 8, COLORES.pozo, 0.62)

    this.add.text(cx, cy - 92, 'ASÍ DEBE QUEDAR', {
      fontFamily: FUENTE_TEXTO,
      fontSize: '17px',
      fontStyle: '600',
      color: '#F2EADB',
      letterSpacing: 3
    }).setOrigin(0.5)

    // En el duelo no hay botón: la carrera empieza con la cuenta
    // regresiva que lleva Vue, y entonces llega el tablero por puzzle-start.
    if (config.inicio === 'espera') {
      this.add.text(cx, cy - 6, config.soloMirar ? 'Rival' : 'Prepárate', {
        fontFamily: FUENTE_TIPO,
        fontSize: '44px',
        color: '#F2EADB'
      }).setOrigin(0.5)

      this.add.text(cx, cy + 44, 'La carrera empieza con la cuenta regresiva', {
        fontFamily: FUENTE_TEXTO,
        fontSize: '16px',
        color: '#E3D3B8'
      }).setOrigin(0.5)

      limpiarAlSalir(this, gameEvents, [
        [GAME_EVENTS.PUZZLE_START, this.recibirTablero]
      ])

      // Avisa a Vue que este tablero ya puede recibir la mezcla
      gameEvents.emit(GAME_EVENTS.START_REQUESTED, {
        jugadorId: this.jugadorId,
        listoParaDuelo: true
      })
      return
    }

    // Botón «Empezar»: la única acción en bermellón
    this.cantoBoton = this.add.rectangle(cx, cy + 3, 240, 64, 0x7d2414)
    this.boton = this.add.rectangle(cx, cy, 240, 64, COLORES.bermellon)
      .setInteractive({ useHandCursor: true })

    this.textoBoton = this.add.text(cx, cy, 'Empezar', {
      fontFamily: FUENTE_TEXTO,
      fontSize: '24px',
      fontStyle: '700',
      color: '#FFFFFF'
    }).setOrigin(0.5)

    this.add.text(cx, cy + 72, 'Toca el botón o pulsa Enter', {
      fontFamily: FUENTE_TEXTO,
      fontSize: '16px',
      color: '#E3D3B8'
    }).setOrigin(0.5)

    this.boton.on('pointerover', () => this.boton.setFillStyle(0xb23a27))
    this.boton.on('pointerout', () => this.boton.setFillStyle(COLORES.bermellon))
    this.boton.on('pointerdown', this.pedirInicio, this)
    this.input.keyboard?.on('keydown-ENTER', this.pedirInicio, this)
    this.input.keyboard?.on('keydown-SPACE', this.pedirInicio, this)

    limpiarAlSalir(this, gameEvents, [
      [GAME_EVENTS.PUZZLE_START, this.recibirTablero],
      [GAME_EVENTS.START_FAILED, this.recibirFallo]
    ])
  }

  pedirInicio() {
    if (this.esperando) return

    this.esperando = true
    tocarSonido(this, 'inicio')
    this.textoBoton.setText('Preparando...')
    this.boton.disableInteractive()

    gameEvents.emit(GAME_EVENTS.START_REQUESTED, {
      jugadorId: this.jugadorId
    })
  }

  recibirFallo(datos = {}) {
    if (datos.jugadorId !== this.jugadorId) return

    this.esperando = false
    this.textoBoton.setText('Reintentar')
    this.boton.setInteractive({ useHandCursor: true })
  }

  recibirTablero(datos = {}) {
    if (datos.jugadorId !== this.jugadorId) return

    this.scene.start('Puzzle', datos)
  }
}
