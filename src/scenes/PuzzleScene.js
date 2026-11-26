
import Phaser from 'phaser'
import Tablero from '../entities/Tablero.js'
import Ficha from '../entities/Ficha.js'
import { gameEvents, GAME_EVENTS } from '../events/gameEvents.js'
import { tocarSonido } from './sonidos.js'
import { crearTableroResuelto } from './tableroResuelto.js'
import {
  COLORES,
  COLOR_FONDO,
  medidasTablero,
  dibujarMarco,
  limpiarAlSalir
} from './piezas.js'

// Distancia mínima (en píxeles del juego) para contar un deslizamiento.
const UMBRAL_DESLIZAR = 28

const TECLAS = {
  UP: 'arriba',
  W: 'arriba',
  DOWN: 'abajo',
  S: 'abajo',
  LEFT: 'izquierda',
  A: 'izquierda',
  RIGHT: 'derecha',
  D: 'derecha'
}

// Puzzle: la partida. Dibuja las fichas, las mueve y avisa a Vue
// con eventos. No lee Pinia: lo que necesita saber llega en los datos
// del evento puzzle-start (tablero mezclado y si se permite reiniciar)
// o en el registry de Phaser (ajustes de números y sonido).
//
// Controles: tocar una ficha (si está en la fila o columna del vacío
// se deslizan todas las del medio), deslizar el dedo o el mouse,
// flechas o WASD. Mantener V muestra la imagen armada.
export default class PuzzleScene extends Phaser.Scene {
  constructor() {
    super({ key: 'Puzzle' })
  }

  init(datos = {}) {
    const { tamano, jugadorId } = this.registry.get('config')

    this.tamano = tamano
    this.jugadorId = jugadorId
    this.conImagen = this.registry.get('conImagen') === true
    this.permiteReiniciar = datos.permiteReiniciar === true
    this.celdasIniciales = Array.isArray(datos.tablero) ? [...datos.tablero] : []
    this.fichas = new Map()
    this.vacioVisual = null
    this.vistaPrevia = null
    this.animando = false
    this.finalizado = false
    this.inicioToque = null
  }

  create() {
    this.cameras.main.setBackgroundColor(COLOR_FONDO)

    if (!Tablero.esValido(this.celdasIniciales, this.tamano)) {
      // Nunca debería pasar: Vue siempre manda un tablero mezclado válido.
      this.scene.start('Menu')
      return
    }

    this.medidas = medidasTablero(this, this.tamano)
    dibujarMarco(this, this.medidas)

    limpiarAlSalir(this, gameEvents, [
      [GAME_EVENTS.PUZZLE_START, this.recibirNuevoTablero],
      [GAME_EVENTS.GAME_RESTART, this.recibirReinicio],
      [GAME_EVENTS.PREVIEW_TOGGLED, this.recibirVistaPrevia]
    ])

    const alCambiarNumeros = (_padre, visible) => this.aplicarNumeros(visible)

    this.registry.events.on('changedata-mostrarNumeros', alCambiarNumeros)
    this.events.once('shutdown', () => {
      this.registry.events.off('changedata-mostrarNumeros', alCambiarNumeros)
    })

    this.prepararControles()
    this.colocarTablero('mezcla')
  }

  prepararControles() {
    this.input.on('pointerdown', (puntero) => {
      this.inicioToque = { x: puntero.x, y: puntero.y }
    })

    this.input.on('pointerup', (puntero) => {
      if (!this.inicioToque) return

      const dx = puntero.x - this.inicioToque.x
      const dy = puntero.y - this.inicioToque.y
      const inicio = this.inicioToque

      this.inicioToque = null

      if (Math.hypot(dx, dy) >= UMBRAL_DESLIZAR) {
        const direccion = Math.abs(dx) > Math.abs(dy)
          ? (dx > 0 ? 'derecha' : 'izquierda')
          : (dy > 0 ? 'abajo' : 'arriba')

        this.moverEnDireccion(direccion)
      } else {
        this.tocarCasilla(this.casillaEn(inicio.x, inicio.y))
      }
    })

    for (const [tecla, direccion] of Object.entries(TECLAS)) {
      this.input.keyboard?.on(`keydown-${tecla}`, () => this.moverEnDireccion(direccion))
    }

    this.input.keyboard?.on('keydown-V', () => this.mostrarVistaPrevia(true))
    this.input.keyboard?.on('keyup-V', () => this.mostrarVistaPrevia(false))
  }

  casillaEn(x, y) {
    const { inicioX, inicioY, lado, celda } = this.medidas

    if (x < inicioX || y < inicioY || x >= inicioX + lado || y >= inicioY + lado) {
      return -1
    }

    return Math.floor((y - inicioY) / celda) * this.tamano + Math.floor((x - inicioX) / celda)
  }

  colocarTablero(tipo) {
    this.tweens.killAll()
    this.animando = false
    this.siguiente = null
    this.finalizado = false
    this.tablero = new Tablero(this.tamano, this.celdasIniciales)

    for (const ficha of this.fichas.values()) ficha.destroy()
    this.fichas.clear()
    this.vacioVisual?.destroy()
    this.vistaPrevia?.destroy()

    const { ladoFicha } = this.medidas
    const posicionVacio = this.medidas.centro(this.tablero.vacio)

    this.vacioVisual = this.add.rectangle(
      posicionVacio.x,
      posicionVacio.y,
      ladoFicha,
      ladoFicha,
      COLORES.pozo,
      1
    )

    this.tablero.celdas.forEach((valor, indice) => {
      if (valor === 0) return

      const { x, y } = this.medidas.centro(indice)

      this.fichas.set(valor, new Ficha(this, {
        valor,
        x,
        y,
        lado: ladoFicha,
        tamano: this.tamano,
        conImagen: this.conImagen
      }))
    })

    this.aplicarNumeros(this.registry.get('mostrarNumeros') !== false)
    this.actualizarFichas()
    this.vistaPrevia = this.crearVistaPrevia()

    gameEvents.emit(GAME_EVENTS.BOARD_READY, {
      jugadorId: this.jugadorId,
      tipo,
      tamano: this.tamano,
      conImagen: this.conImagen,
      enLugar: this.tablero.contarEnSuLugar()
    })
  }

  // Punto bermellón en las fichas que ya están en su lugar, y las que
  // se pueden mover se ven levantadas.
  actualizarFichas() {
    for (const [valor, ficha] of this.fichas) {
      const indice = this.tablero.indiceDe(valor)

      ficha.marcarEnLugar(this.tablero.estaEnSuLugar(indice))
      ficha.levantar(!this.finalizado && this.tablero.puedeMover(indice))
    }
  }

  aplicarNumeros(visible) {
    for (const ficha of this.fichas.values()) ficha.mostrarNumero(visible)
  }

  // La meta (imagen o fichas en orden), encima del tablero y oculta.
  crearVistaPrevia() {
    return crearTableroResuelto(this, this.medidas, this.tamano, this.conImagen)
      .setDepth(10)
      .setAlpha(0)
      .setVisible(false)
  }

  mostrarVistaPrevia(visible) {
    if (!this.vistaPrevia || this.finalizado) return

    this.tweens.killTweensOf(this.vistaPrevia)
    this.vistaPrevia.setVisible(true)
    this.tweens.add({
      targets: this.vistaPrevia,
      alpha: visible ? 0.95 : 0,
      duration: 140,
      onComplete: () => this.vistaPrevia?.setVisible(visible)
    })
  }

  // Si llega una jugada mientras una ficha todavía se desliza, se guarda
  // la última y se hace apenas termine (así no se pierden jugadas rápidas).
  guardarSiguiente(jugada) {
    if (!this.animando || this.finalizado) return false

    this.siguiente = jugada
    return true
  }

  moverEnDireccion(direccion) {
    if (this.guardarSiguiente(() => this.moverEnDireccion(direccion))) return

    const indice = this.tablero?.indiceEnDireccion(direccion) ?? -1

    if (indice >= 0) this.moverCasillas([indice])
  }

  tocarCasilla(indice) {
    if (indice < 0 || !this.tablero) return
    if (this.guardarSiguiente(() => this.tocarCasilla(indice))) return
    if (indice === this.tablero.vacio) return

    const recorrido = this.tablero.fichasHacia(indice)

    if (recorrido.length > 0) {
      this.moverCasillas(recorrido)
    } else if (!this.animando && !this.finalizado) {
      this.fichas.get(this.tablero.celdas[indice])?.sacudir()
      tocarSonido(this, 'invalido')
    }
  }

  // Mueve una o varias fichas (en orden, empezando por la que toca el
  // vacío). Cada ficha movida cuenta como un movimiento para Vue.
  moverCasillas(indices) {
    if (this.animando || this.finalizado || indices.length === 0) return

    const movimientos = []

    for (const indice of indices) {
      const movimiento = this.tablero.mover(indice)

      if (!movimiento) break
      movimientos.push(movimiento)
    }

    if (movimientos.length === 0) return

    this.animando = true
    tocarSonido(this, 'mover')

    const ultimo = movimientos.at(-1)
    const nuevoVacio = this.medidas.centro(ultimo.desde)

    this.vacioVisual.setPosition(nuevoVacio.x, nuevoVacio.y)

    let pendientes = movimientos.length

    for (const movimiento of movimientos) {
      const destino = this.medidas.centro(movimiento.hasta)

      this.fichas.get(movimiento.valor).deslizarA(destino.x, destino.y, () => {
        pendientes--
        if (pendientes === 0) this.alTerminarMovimiento(movimientos)
      })
    }
  }

  alTerminarMovimiento(movimientos) {
    this.animando = false
    this.actualizarFichas()
    this.time.delayedCall(0, () => this.hacerSiguiente())

    const enLugar = this.tablero.contarEnSuLugar()

    for (const movimiento of movimientos) {
      gameEvents.emit(GAME_EVENTS.TILE_MOVED, {
        jugadorId: this.jugadorId,
        ficha: movimiento.valor,
        desde: movimiento.desde,
        hasta: movimiento.hasta,
        enLugar
      })
    }

    if (this.tablero.estaResuelto()) {
      this.terminar()
    }
  }

  hacerSiguiente() {
    const jugada = this.siguiente

    this.siguiente = null
    if (jugada && !this.finalizado && !this.animando) jugada()
  }

  terminar() {
    this.finalizado = true
    this.vistaPrevia?.setVisible(false)

    for (const ficha of this.fichas.values()) {
      ficha.disableInteractive()
      ficha.levantar(false)
    }

    gameEvents.emit(GAME_EVENTS.PUZZLE_SOLVED, {
      jugadorId: this.jugadorId,
      tamano: this.tamano,
      resuelto: true
    })

    this.time.delayedCall(350, () => this.scene.start('Win'))
  }

  recibirNuevoTablero(datos = {}) {
    if (datos.jugadorId !== this.jugadorId) return

    this.scene.start('Puzzle', datos)
  }

  recibirReinicio(datos = {}) {
    if (
      datos.jugadorId !== this.jugadorId ||
      !this.permiteReiniciar ||
      this.finalizado
    ) {
      return
    }

    this.colocarTablero('reinicio')
  }

  recibirVistaPrevia(datos = {}) {
    if (datos.jugadorId !== this.jugadorId) return

    this.mostrarVistaPrevia(datos.visible === true)
  }
}
