
import Phaser from 'phaser'
import Tablero from '../entities/Tablero.js'
import Ficha from '../entities/Ficha.js'
import { gameEvents, GAME_EVENTS } from '../events/gameEvents.js'
import { tocarSonido } from './sonidos.js'
import { crearTableroResuelto } from './tableroResuelto.js'
import {
  COLORES,
  COLOR_FONDO,
  FUENTE_TEXTO,
  medidasTablero,
  dibujarMarco,
  limpiarAlSalir
} from './piezas.js'

// Distancia mínima (en píxeles del juego) para contar un deslizamiento.
const UMBRAL_DESLIZAR = 28

const TECLAS_FLECHAS = { UP: 'arriba', DOWN: 'abajo', LEFT: 'izquierda', RIGHT: 'derecha' }
const TECLAS_WASD = { W: 'arriba', S: 'abajo', A: 'izquierda', D: 'derecha' }

// Qué teclas mueve cada tablero. En el duelo en la misma pantalla,
// el jugador 1 usa WASD y el jugador 2 las flechas.
const TECLAS_POR_MODO = {
  ambas: { ...TECLAS_FLECHAS, ...TECLAS_WASD },
  flechas: TECLAS_FLECHAS,
  wasd: TECLAS_WASD,
  ninguna: {}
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
    const { tamano, jugadorId, teclas, soloMirar } = this.registry.get('config')

    this.tamano = tamano
    this.jugadorId = jugadorId
    this.teclas = TECLAS_POR_MODO[teclas] ? teclas : 'ambas'
    // Tablero del rival en línea: no se toca, solo repite sus jugadas
    this.soloMirar = soloMirar === true
    this.colaRemota = []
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
      [GAME_EVENTS.PREVIEW_TOGGLED, this.recibirVistaPrevia],
      [GAME_EVENTS.REMOTE_MOVE, this.recibirMovidaRemota],
      [GAME_EVENTS.MATCH_OVER, this.recibirFinDuelo],
      [GAME_EVENTS.ATTACK_INCOMING, this.recibirAtaque]
    ])

    const alCambiarNumeros = (_padre, visible) => this.aplicarNumeros(visible)

    this.registry.events.on('changedata-mostrarNumeros', alCambiarNumeros)
    this.events.once('shutdown', () => {
      this.registry.events.off('changedata-mostrarNumeros', alCambiarNumeros)
    })

    if (!this.soloMirar) this.prepararControles()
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

    const teclas = TECLAS_POR_MODO[this.teclas]

    for (const [tecla, direccion] of Object.entries(teclas)) {
      this.input.keyboard?.on(`keydown-${tecla}`, () => this.moverEnDireccion(direccion))
    }

    // Phaser se queda con las flechas: mueven fichas y no desplazan la página
    if ('UP' in teclas) this.input.keyboard?.addCapture('UP,DOWN,LEFT,RIGHT')

    // La tecla V solo cuando hay un jugador (en el duelo local la usarían los dos)
    if (this.teclas === 'ambas') {
      this.input.keyboard?.on('keydown-V', () => this.mostrarVistaPrevia(true))
      this.input.keyboard?.on('keyup-V', () => this.mostrarVistaPrevia(false))
    }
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
    this.terminarAtaque()
    this.tablero = new Tablero(this.tamano, this.celdasIniciales)
    // Las filas que ya vienen completas en la mezcla no cuentan
    this.filasPremiadas = new Set(this.tablero.filasCompletas())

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

    if (this.soloMirar) {
      for (const ficha of this.fichas.values()) ficha.disableInteractive()
    }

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

      // El tablero del rival se anima más rápido para no quedarse atrás
      this.fichas.get(movimiento.valor).deslizarA(destino.x, destino.y, () => {
        pendientes--
        if (pendientes === 0) this.alTerminarMovimiento(movimientos)
      }, this.soloMirar ? 90 : 180)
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
    } else {
      this.revisarFilas()
    }
  }

  // ── Filas completas: festejo y, en modo batalla, ataque ─────────

  // Cada fila cuenta una sola vez por ronda (desarmarla y volver a
  // armarla no sirve para mandar más ataques).
  revisarFilas() {
    for (const fila of this.tablero.filasCompletas()) {
      if (this.filasPremiadas.has(fila)) continue

      this.filasPremiadas.add(fila)

      for (let columna = 0; columna < this.tamano; columna++) {
        const valor = this.tablero.celdas[fila * this.tamano + columna]
        this.fichas.get(valor)?.festejar(columna * 45)
      }

      tocarSonido(this, 'fila')

      // Completar una fila mientras viene un ataque lo bloquea
      const bloqueoAtaque = this.ataque?.fase === 'aviso'
      if (bloqueoAtaque) this.bloquearAtaque()

      gameEvents.emit(GAME_EVENTS.ROW_COMPLETED, {
        jugadorId: this.jugadorId,
        fila,
        bloqueoAtaque
      })
    }
  }

  // Modo batalla: primero un aviso (se puede bloquear completando una
  // fila) y después la «niebla»: las fichas se ven lisas, sin número.
  // Nunca cambia el tablero, así que siempre se puede resolver.
  recibirAtaque(datos = {}) {
    if (datos.jugadorId !== this.jugadorId || this.finalizado || this.soloMirar || this.ataque) return

    const avisoMs = Number(datos.avisoMs) || 1800
    const nieblaMs = Number(datos.nieblaMs) || 3000

    this.ataque = { fase: 'aviso' }
    this.mostrarCartel('¡Niebla en camino! Completa una fila para bloquearla', COLORES.bermellon, avisoMs)
    tocarSonido(this, 'ataque')
    this.cameras.main.shake(180, 0.004)

    this.ataque.temporizador = this.time.delayedCall(avisoMs, () => {
      this.ataque.fase = 'niebla'

      for (const ficha of this.fichas.values()) ficha.cubrir(true)
      this.mostrarCartel('Niebla', COLORES.tinta, nieblaMs)

      this.ataque.temporizador = this.time.delayedCall(nieblaMs, () => {
        this.terminarAtaque()
        gameEvents.emit(GAME_EVENTS.ATTACK_RESOLVED, { jugadorId: this.jugadorId, bloqueado: false })
      })
    })
  }

  bloquearAtaque() {
    this.terminarAtaque()
    tocarSonido(this, 'bloqueo')
    this.mostrarCartel('¡Bloqueado!', COLORES.salvia, 900)
    this.time.delayedCall(900, () => { if (!this.ataque) this.quitarCartel() })
    gameEvents.emit(GAME_EVENTS.ATTACK_RESOLVED, { jugadorId: this.jugadorId, bloqueado: true })
  }

  terminarAtaque() {
    this.ataque?.temporizador?.remove(false)
    this.ataque = null
    for (const ficha of this.fichas?.values() ?? []) ficha.cubrir(false)
    this.quitarCartel()
  }

  // Cartel arriba del tablero con una barra que se va vaciando
  mostrarCartel(texto, color, duracionMs) {
    this.quitarCartel()

    const { ancho, inicioY, lado } = this.medidas
    const y = inicioY + 30
    const fondo = this.add.rectangle(ancho / 2, y, lado - 16, 52, color, 0.94)
    const etiqueta = this.add.text(ancho / 2, y - 4, texto, {
      fontFamily: FUENTE_TEXTO,
      fontSize: '17px',
      fontStyle: '700',
      color: '#FFFFFF'
    }).setOrigin(0.5)
    const barra = this.add.rectangle(ancho / 2 - (lado - 16) / 2, y + 22, lado - 16, 4, 0xffffff, 0.7)
      .setOrigin(0, 0.5)

    this.cartel = this.add.container(0, 0, [fondo, etiqueta, barra]).setDepth(30)
    this.tweens.add({ targets: barra, width: 0, duration: duracionMs })
  }

  quitarCartel() {
    this.cartel?.destroy()
    this.cartel = null
  }

  hacerSiguiente() {
    // Primero las jugadas del rival que llegaron mientras se animaba
    if (this.colaRemota.length > 0) {
      this.procesarColaRemota()
      return
    }

    const jugada = this.siguiente

    this.siguiente = null
    if (jugada && !this.finalizado && !this.animando) jugada()
  }

  // ── Duelo ──────────────────────────────────────────────────────

  // Jugada del rival que llega por la red: se repite en su tablero.
  recibirMovidaRemota(datos = {}) {
    if (datos.jugadorId !== this.jugadorId || !this.soloMirar) return

    this.colaRemota.push(datos.desde)
    this.procesarColaRemota()
  }

  procesarColaRemota() {
    if (this.animando || this.finalizado || this.colaRemota.length === 0) return

    this.moverCasillas([this.colaRemota.shift()])
  }

  // Se terminó la carrera: el que perdió queda quieto y apagado.
  recibirFinDuelo(datos = {}) {
    if (datos.jugadorId !== this.jugadorId || datos.gano || this.finalizado) return

    this.finalizado = true
    this.colaRemota = []
    this.siguiente = null
    this.terminarAtaque()

    for (const ficha of this.fichas.values()) {
      ficha.disableInteractive()
      ficha.levantar(false)
    }

    const { ancho, alto, lado } = this.medidas

    this.add.rectangle(ancho / 2, alto / 2, lado + 8, lado + 8, COLORES.papel, 0.45).setDepth(20)
  }

  terminar() {
    this.finalizado = true
    this.terminarAtaque()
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
