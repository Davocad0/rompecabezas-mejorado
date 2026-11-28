import { crearTablero, mover, estaResuelto } from '../utils/puzzle.js'

// Entidad Tablero: lógica pura, sin Phaser ni Vue.
// Guarda las celdas como una lista: el valor 0 es el espacio vacío
// y el índice de la lista es la posición (fila * tamano + columna).
export default class Tablero {
  constructor(tamano, celdas = crearTablero(tamano)) {
    if (!Tablero.esValido(celdas, tamano)) {
      throw new Error('Tablero inválido')
    }

    this.tamano = tamano
    this.celdas = [...celdas]
  }

  // Un tablero es válido si tiene tamano×tamano celdas
  // y cada número de 0 a tamano×tamano−1 aparece una sola vez.
  static esValido(celdas, tamano) {
    const cantidad = tamano * tamano

    if (
      !Number.isInteger(tamano) ||
      tamano < 2 ||
      !Array.isArray(celdas) ||
      celdas.length !== cantidad
    ) {
      return false
    }

    return new Set(celdas).size === cantidad &&
      celdas.every(
        (valor) =>
          Number.isInteger(valor) &&
          valor >= 0 &&
          valor < cantidad
      )
  }

  get vacio() {
    return this.celdas.indexOf(0)
  }

  indiceDe(valor) {
    return this.celdas.indexOf(valor)
  }

  posicionDe(indice) {
    return {
      fila: Math.floor(indice / this.tamano),
      columna: indice % this.tamano
    }
  }

  puedeMover(indice) {
    return mover(this.celdas, indice, this.tamano) !== this.celdas
  }

  // Mueve la ficha que está en "indice" hacia el vacío.
  // Devuelve qué se movió, o null si no era un movimiento válido.
  mover(indice) {
    const vacio = this.vacio
    const nuevas = mover(this.celdas, indice, this.tamano)

    if (nuevas === this.celdas) return null

    const valor = this.celdas[indice]

    this.celdas = nuevas

    return { valor, desde: indice, hasta: vacio }
  }

  estaResuelto() {
    return estaResuelto(this.celdas)
  }

  // ¿La ficha de esta casilla ya está donde va? (el valor v va en v − 1)
  estaEnSuLugar(indice) {
    const valor = this.celdas[indice]

    return valor !== 0 && valor === indice + 1
  }

  // Filas que ya están completas en su lugar (la última fila incluye
  // el vacío al final, así que solo se completa al resolver).
  filasCompletas() {
    const completas = []

    for (let fila = 0; fila < this.tamano; fila++) {
      let completa = true

      for (let columna = 0; columna < this.tamano; columna++) {
        const indice = fila * this.tamano + columna
        const ultima = indice === this.celdas.length - 1

        if (ultima ? this.celdas[indice] !== 0 : !this.estaEnSuLugar(indice)) {
          completa = false
          break
        }
      }

      if (completa) completas.push(fila)
    }

    return completas
  }

  contarEnSuLugar() {
    return this.celdas.filter((_, indice) => this.estaEnSuLugar(indice)).length
  }

  // Si la casilla está en la misma fila o columna que el vacío,
  // devuelve las casillas que hay que mover, empezando por la que
  // toca el vacío. Así un toque puede deslizar varias fichas.
  fichasHacia(indice) {
    const vacio = this.vacio
    const destino = this.posicionDe(indice)
    const hueco = this.posicionDe(vacio)

    if (indice === vacio || indice < 0 || indice >= this.celdas.length) {
      return []
    }

    let paso

    if (destino.fila === hueco.fila) {
      paso = indice > vacio ? 1 : -1
    } else if (destino.columna === hueco.columna) {
      paso = indice > vacio ? this.tamano : -this.tamano
    } else {
      return []
    }

    const recorrido = []

    for (let i = vacio + paso; ; i += paso) {
      recorrido.push(i)
      if (i === indice) break
    }

    return recorrido
  }

  // Casilla que se mueve con una flecha o un deslizamiento:
  // la dirección es hacia dónde viaja la ficha.
  indiceEnDireccion(direccion) {
    const { fila, columna } = this.posicionDe(this.vacio)
    const ultimo = this.tamano - 1

    switch (direccion) {
      case 'arriba':
        return fila < ultimo ? this.vacio + this.tamano : -1
      case 'abajo':
        return fila > 0 ? this.vacio - this.tamano : -1
      case 'izquierda':
        return columna < ultimo ? this.vacio + 1 : -1
      case 'derecha':
        return columna > 0 ? this.vacio - 1 : -1
      default:
        return -1
    }
  }
}
