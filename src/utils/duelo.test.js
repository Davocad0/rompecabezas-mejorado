import { describe, it, expect } from 'vitest'
import Tablero from '../entities/Tablero.js'
import { mezclar, mover, crearTablero } from './puzzle.js'
import {
  azarConSemilla,
  generarCodigo,
  normalizarCodigo,
  formatearTiempoDuelo,
  configDuelo,
  revisarResultado
} from './duelo.js'

describe('Duelo: misma mezcla para los dos', () => {
  it('La misma semilla da la misma mezcla', () => {
    const a = mezclar(4, 80, azarConSemilla(12345))
    const b = mezclar(4, 80, azarConSemilla(12345))

    expect(a).toEqual(b)
  })

  it('Semillas distintas dan mezclas distintas', () => {
    const a = mezclar(4, 80, azarConSemilla(1))
    const b = mezclar(4, 80, azarConSemilla(2))

    expect(a).not.toEqual(b)
  })

  it('La mezcla con semilla es válida y no viene resuelta', () => {
    for (let semilla = 0; semilla < 20; semilla++) {
      const celdas = mezclar(3, 30, azarConSemilla(semilla))

      expect(Tablero.esValido(celdas, 3)).toBe(true)
      expect(new Tablero(3, celdas).estaResuelto()).toBe(false)
    }
  })
})

describe('Duelo: código de sala y tiempo', () => {
  it('El código tiene el largo del JSON y solo letras permitidas', () => {
    const config = configDuelo()
    const codigo = generarCodigo(azarConSemilla(7))

    expect(codigo).toHaveLength(config.largoCodigo)
    expect(normalizarCodigo(codigo)).toBe(codigo)
  })

  it('Acepta minúsculas y espacios, y rechaza letras confusas', () => {
    expect(normalizarCodigo(' abcd ')).toBe('ABCD')
    expect(normalizarCodigo('AB1O')).toBeNull()
    expect(normalizarCodigo('ABC')).toBeNull()
  })

  it('Formatea el tiempo de carrera con décimas', () => {
    expect(formatearTiempoDuelo(83400)).toBe('01:23.4')
    expect(formatearTiempoDuelo(0)).toBe('00:00.0')
  })
})

// Desordena un tablero resuelto con jugadas conocidas y devuelve
// las jugadas que lo vuelven a ordenar (el camino al revés)
function desordenar(tamano, pasos) {
  let tablero = crearTablero(tamano)
  const solucion = []

  for (const desde of pasos) {
    const vacio = tablero.indexOf(0)
    tablero = mover(tablero, desde, tamano)
    solucion.unshift(vacio)
  }

  return { tablero, solucion }
}

describe('Duelo: revisar el resultado del rival', () => {
  const { tablero, solucion } = desordenar(3, [7, 4, 3])

  it('Acepta un resultado cuyas jugadas ordenan el tablero', () => {
    const r = revisarResultado({ tablero, tamano: 3, jugadas: solucion, tiempoMs: 5000, tiempoVistoMs: 5300 })

    expect(r.valido).toBe(true)
    expect(r.tiempoMs).toBe(5000)
    expect(r.corregido).toBe(false)
    expect(r.movimientos).toBe(3)
  })

  it('Rechaza jugadas que no dejan el tablero ordenado', () => {
    const r = revisarResultado({ tablero, tamano: 3, jugadas: solucion.slice(0, 2), tiempoMs: 5000 })

    expect(r).toEqual({ valido: false, motivo: 'sin-resolver' })
  })

  it('Rechaza una jugada imposible (una ficha que no está junto al hueco)', () => {
    const r = revisarResultado({ tablero, tamano: 3, jugadas: [0, ...solucion], tiempoMs: 5000 })

    expect(r.motivo).toBe('jugada')
  })

  it('Rechaza un resultado sin jugadas o sin tiempo', () => {
    expect(revisarResultado({ tablero, tamano: 3, jugadas: [], tiempoMs: 10 }).valido).toBe(false)
    expect(revisarResultado({ tablero, tamano: 3, jugadas: solucion }).valido).toBe(false)
    expect(revisarResultado({ tablero: null, tamano: 3, jugadas: solucion, tiempoMs: 10 }).valido).toBe(false)
  })

  it('No deja que el rival diga un tiempo mucho menor al que pasó', () => {
    const r = revisarResultado({
      tablero,
      tamano: 3,
      jugadas: solucion,
      tiempoMs: 1000,
      tiempoVistoMs: 20000,
      toleranciaMs: 1500
    })

    expect(r.valido).toBe(true)
    expect(r.corregido).toBe(true)
    expect(r.tiempoMs).toBe(18500)
  })

  it('Lee la tolerancia desde el JSON', () => {
    expect(configDuelo({ duelo: { toleranciaMs: 800 } }).toleranciaMs).toBe(800)
    expect(configDuelo({ duelo: {} }).toleranciaMs).toBe(1500)
  })
})
