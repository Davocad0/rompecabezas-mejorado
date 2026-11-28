import { describe, it, expect } from 'vitest'
import {
  claveDelDia,
  semillaDelDia,
  tamanoDelDia,
  registrarDesafio,
  calcularRacha,
  leerHistorial,
  guardarHistorial,
  textoParaCompartir
} from './desafio.js'

const almacenFalso = (inicial = {}) => {
  const datos = { ...inicial }
  return {
    datos,
    getItem: (k) => (k in datos ? datos[k] : null),
    setItem: (k, v) => {
      datos[k] = v
    }
  }
}
const res = { movimientos: 10, segundos: 30 }

describe('claveDelDia', () => {
  it('usa la fecha local con ceros a la izquierda', () => {
    expect(claveDelDia(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05')
    expect(claveDelDia(new Date(2026, 10, 27, 0, 1))).toBe('2026-11-27')
  })
})

describe('semillaDelDia', () => {
  it('misma clave da la misma semilla y claves distintas dan otra', () => {
    expect(semillaDelDia('2026-11-27')).toBe(semillaDelDia('2026-11-27'))
    expect(semillaDelDia('2026-11-27')).not.toBe(semillaDelDia('2026-11-28'))
  })
  it('es un entero sin signo de 32 bits', () => {
    const s = semillaDelDia('2026-11-27')
    expect(Number.isInteger(s)).toBe(true)
    expect(s).toBeGreaterThanOrEqual(0)
    expect(s).toBeLessThanOrEqual(0xffffffff)
  })
})

describe('tamanoDelDia', () => {
  const datos = { desafioDiario: { tamanosPorDia: [5, 4, 3, 4, 3, 4, 6] } }
  it('depende del día de la semana (domingo = 0)', () => {
    expect(tamanoDelDia('2026-11-29', datos)).toBe(5)
    expect(tamanoDelDia('2026-11-30', datos)).toBe(4)
    expect(tamanoDelDia('2026-12-05', datos)).toBe(6)
  })
  it('usa 3 si faltan datos o son inválidos', () => {
    expect(tamanoDelDia('2026-11-29', {})).toBe(3)
    expect(tamanoDelDia('2026-11-29', { desafioDiario: { tamanosPorDia: [4, 4] } })).toBe(3)
    expect(tamanoDelDia('2026-11-29', { desafioDiario: { tamanosPorDia: Array(7).fill('x') } })).toBe(3)
  })
  it('lee los datos reales por defecto', () => {
    expect(tamanoDelDia('2026-11-29')).toBe(3)
  })
})

describe('registrarDesafio', () => {
  it('guarda el primer resultado sin mutar el historial', () => {
    const antes = {}
    const { historial, nuevo } = registrarDesafio(antes, '2026-11-27', res)
    expect(nuevo).toBe(true)
    expect(historial['2026-11-27']).toEqual(res)
    expect(antes).toEqual({})
  })
  it('el primer resultado del día gana', () => {
    const base = { '2026-11-27': res }
    const { historial, nuevo } = registrarDesafio(base, '2026-11-27', { movimientos: 1, segundos: 1 })
    expect(nuevo).toBe(false)
    expect(historial).toBe(base)
    expect(historial['2026-11-27']).toEqual(res)
  })
})

describe('calcularRacha', () => {
  it('sin resultados es 0', () => {
    expect(calcularRacha({}, '2026-11-27')).toBe(0)
  })
  it('cuenta días seguidos incluyendo hoy', () => {
    const h = { '2026-11-25': res, '2026-11-26': res, '2026-11-27': res }
    expect(calcularRacha(h, '2026-11-27')).toBe(3)
  })
  it('cruza el fin de mes y de año', () => {
    const h = { '2026-12-30': res, '2026-12-31': res, '2027-01-01': res }
    expect(calcularRacha(h, '2027-01-01')).toBe(3)
    const m = { '2026-10-31': res, '2026-11-01': res }
    expect(calcularRacha(m, '2026-11-01')).toBe(2)
  })
  it('sigue viva si hoy no se jugó', () => {
    const h = { '2026-11-25': res, '2026-11-26': res }
    expect(calcularRacha(h, '2026-11-27')).toBe(2)
  })
  it('se corta si falta ayer y hoy', () => {
    expect(calcularRacha({ '2026-11-24': res }, '2026-11-27')).toBe(0)
  })
  it('se corta ante un hueco', () => {
    const h = { '2026-11-24': res, '2026-11-26': res, '2026-11-27': res }
    expect(calcularRacha(h, '2026-11-27')).toBe(2)
  })
})

describe('leerHistorial y guardarHistorial', () => {
  it('guarda y vuelve a leer', () => {
    const almacen = almacenFalso()
    guardarHistorial(almacen, { '2026-11-27': res })
    expect(typeof almacen.datos['slide-puzzle:desafios']).toBe('string')
    expect(leerHistorial(almacen)).toEqual({ '2026-11-27': res })
  })
  it('devuelve {} si está vacío o dañado', () => {
    expect(leerHistorial(almacenFalso())).toEqual({})
    expect(leerHistorial(almacenFalso({ 'slide-puzzle:desafios': '{roto' }))).toEqual({})
    expect(leerHistorial(almacenFalso({ 'slide-puzzle:desafios': '[1]' }))).toEqual({})
  })
  it('no lanza si el almacenamiento falla', () => {
    const roto = {
      getItem: () => {
        throw new Error('bloqueado')
      },
      setItem: () => {
        throw new Error('lleno')
      }
    }
    expect(leerHistorial(roto)).toEqual({})
    expect(() => guardarHistorial(roto, {})).not.toThrow()
  })
})

describe('textoParaCompartir', () => {
  const base = {
    clave: '2026-11-27',
    tamano: 4,
    movimientos: 87,
    segundos: 83,
    racha: 3,
    url: 'https://ejemplo.com'
  }
  it('arma las 4 líneas con el formato exacto', () => {
    expect(textoParaCompartir(base)).toBe(
      'Slide Puzzle · Desafío del 27 nov\n▦ 4×4 en 01:23 con 87 movimientos\nRacha: 3 días\nhttps://ejemplo.com'
    )
  })
  it('usa singular con racha 1 y plural con más', () => {
    expect(textoParaCompartir({ ...base, racha: 1 }).split('\n')[2]).toBe('Racha: 1 día')
    expect(textoParaCompartir({ ...base, racha: 2 }).split('\n')[2]).toBe('Racha: 2 días')
  })
  it('omite la racha si es 0 o falta y la url si no viene', () => {
    expect(textoParaCompartir({ ...base, racha: 0, url: undefined }).split('\n')).toHaveLength(2)
    const sinRacha = { ...base }
    delete sinRacha.racha
    expect(textoParaCompartir(sinRacha).split('\n')).toEqual([
      'Slide Puzzle · Desafío del 27 nov',
      '▦ 4×4 en 01:23 con 87 movimientos',
      'https://ejemplo.com'
    ])
  })
  it('toma día y mes de la clave', () => {
    expect(textoParaCompartir({ ...base, clave: '2026-01-05' }).split('\n')[0]).toBe(
      'Slide Puzzle · Desafío del 5 ene'
    )
  })
})
