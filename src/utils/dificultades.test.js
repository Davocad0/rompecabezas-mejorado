import { describe, it, expect } from 'vitest'
import puzzles from '../data/puzzles.json'
import Tablero from '../entities/Tablero.js'
import { mezclar } from './puzzle.js'
import { calcularPuntos } from './puntuacion.js'
import {
  nivelPorTamano,
  esTamanoCompetitivo,
  tamanosCompetitivos,
  codigoDificultad,
  movimientosMezclaDe
} from './dificultades.js'

describe('Datos de puzzles.json', () => {
  it('Cada dificultad tiene todos sus campos', () => {
    for (const nivel of puzzles.dificultades) {
      expect(nivel.filas).toBe(nivel.columnas)
      expect(nivel.cantidadFichas).toBe(nivel.filas * nivel.columnas - 1)
      expect(nivel.movimientosMezcla).toBeGreaterThan(0)
      expect(typeof nivel.competitiva).toBe('boolean')
      expect(nivel.puntuacion.puntosBase).toBeGreaterThan(0)
    }
  })

  it('Cada dificultad genera una mezcla válida y sin resolver', () => {
    for (const nivel of puzzles.dificultades) {
      const celdas = mezclar(nivel.filas, movimientosMezclaDe(nivel.filas))

      expect(Tablero.esValido(celdas, nivel.filas)).toBe(true)
      expect(new Tablero(nivel.filas, celdas).estaResuelto()).toBe(false)
    }
  })

  it('El ranking usa solo las dificultades marcadas como competitivas', () => {
    expect(tamanosCompetitivos()).toEqual([3, 4])
    expect(esTamanoCompetitivo(5)).toBe(false)
    expect(codigoDificultad(4)).toBe('4x4')
    expect(() => codigoDificultad(5)).toThrow('Dificultad no válida')
  })

  it('Un tamaño nuevo se agrega solo con datos', () => {
    const datos = {
      dificultades: [
        ...puzzles.dificultades,
        { id: 'gigante', nombre: 'Gigante', filas: 6, columnas: 6, competitiva: true, movimientosMezcla: 300 }
      ]
    }

    expect(nivelPorTamano(6, datos).nombre).toBe('Gigante')
    expect(codigoDificultad(6, datos)).toBe('6x6')
    expect(movimientosMezclaDe(6, datos)).toBe(300)
  })
})

describe('Puntuación', () => {
  it('Da los mismos puntos que antes en 3x3', () => {
    // 5000 / (1 + 30/30 + 60/300) = 2272.7…
    expect(calcularPuntos(3, 30, 60)).toBe(2273)
  })

  it('Menos movimientos dan más puntos', () => {
    expect(calcularPuntos(4, 60, 120)).toBeGreaterThan(calcularPuntos(4, 120, 120))
  })

  it('Rechaza datos inválidos', () => {
    expect(() => calcularPuntos(9, 10, 10)).toThrow('Dificultad no válida')
    expect(() => calcularPuntos(3, 0, 10)).toThrow('Movimientos o tiempo inválidos')
  })
})
