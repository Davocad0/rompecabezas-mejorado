import { describe, it, expect } from 'vitest'
import Tablero from './Tablero.js'

describe('Entidad Tablero', () => {
  it('Empieza resuelto si no se le pasan celdas', () => {
    const tablero = new Tablero(3)

    expect(tablero.estaResuelto()).toBe(true)
    expect(tablero.vacio).toBe(8)
  })

  it('Mueve una ficha vecina del vacío y dice qué movió', () => {
    const tablero = new Tablero(3)
    const movimiento = tablero.mover(7)

    expect(movimiento).toEqual({ valor: 8, desde: 7, hasta: 8 })
    expect(tablero.celdas).toEqual([1, 2, 3, 4, 5, 6, 7, 0, 8])
    expect(tablero.estaResuelto()).toBe(false)
  })

  it('No mueve una ficha lejos del vacío', () => {
    const tablero = new Tablero(3)

    expect(tablero.puedeMover(0)).toBe(false)
    expect(tablero.mover(0)).toBeNull()
    expect(tablero.estaResuelto()).toBe(true)
  })

  it('Rechaza tableros con números repetidos o de otro tamaño', () => {
    expect(Tablero.esValido([1, 1, 2, 3, 4, 5, 6, 7, 0], 3)).toBe(false)
    expect(Tablero.esValido([1, 2, 3, 0], 3)).toBe(false)
    expect(() => new Tablero(3, [1, 2, 3, 0])).toThrow('Tablero inválido')
  })

  it('Un toque en la misma fila desliza varias fichas en orden', () => {
    const tablero = new Tablero(3)

    // Vacío en la casilla 8; tocar la casilla 6 mueve primero la 7 y luego la 6.
    expect(tablero.fichasHacia(6)).toEqual([7, 6])
    expect(tablero.fichasHacia(2)).toEqual([5, 2])
    expect(tablero.fichasHacia(0)).toEqual([])

    for (const indice of tablero.fichasHacia(6)) tablero.mover(indice)

    expect(tablero.celdas).toEqual([1, 2, 3, 4, 5, 6, 0, 7, 8])
  })

  it('Las flechas mueven la ficha que viaja en esa dirección', () => {
    const tablero = new Tablero(3)

    expect(tablero.indiceEnDireccion('derecha')).toBe(7)
    expect(tablero.indiceEnDireccion('abajo')).toBe(5)
    expect(tablero.indiceEnDireccion('arriba')).toBe(-1)
    expect(tablero.indiceEnDireccion('izquierda')).toBe(-1)
  })

  it('Cuenta las fichas que ya están en su lugar', () => {
    const tablero = new Tablero(3, [1, 8, 2, 3, 0, 6, 4, 5, 7])

    expect(tablero.estaEnSuLugar(0)).toBe(true)
    expect(tablero.estaEnSuLugar(1)).toBe(false)
    expect(tablero.contarEnSuLugar()).toBe(2)
    expect(new Tablero(3).contarEnSuLugar()).toBe(8)
  })

  it('Sabe qué filas están completas en su lugar', () => {
    expect(new Tablero(3, [1, 2, 3, 4, 0, 6, 7, 5, 8]).filasCompletas()).toEqual([0])
    expect(new Tablero(3, [1, 2, 3, 4, 5, 6, 7, 0, 8]).filasCompletas()).toEqual([0, 1])
    expect(new Tablero(3).filasCompletas()).toEqual([0, 1, 2])
    expect(new Tablero(3, [2, 1, 3, 4, 5, 6, 7, 8, 0]).filasCompletas()).toEqual([1, 2])
  })

  it('Ubica fila y columna de un índice', () => {
    const tablero = new Tablero(4)

    expect(tablero.posicionDe(6)).toEqual({ fila: 1, columna: 2 })
  })
})
