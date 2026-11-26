import { describe, it, expect } from 'vitest'
import {
  actualizarRecords,
  leerRecords,
  guardarRecords,
  formatearTiempo,
  CLAVE_RECORDS
} from './records.js'

function almacenFalso(inicial = {}) {
  const datos = { ...inicial }

  return {
    getItem: (clave) => datos[clave] ?? null,
    setItem: (clave, valor) => { datos[clave] = String(valor) }
  }
}

describe('Récords locales', () => {
  it('La primera victoria es récord de movimientos y de tiempo', () => {
    const resultado = actualizarRecords({}, 3, 40, 90)

    expect(resultado.nuevoMovimientos).toBe(true)
    expect(resultado.nuevoTiempo).toBe(true)
    expect(resultado.records[3]).toEqual({ menosMovimientos: 40, mejorTiempo: 90 })
  })

  it('Cada récord se mejora por separado', () => {
    const records = { 3: { menosMovimientos: 40, mejorTiempo: 90 } }
    const resultado = actualizarRecords(records, 3, 35, 120)

    expect(resultado.nuevoMovimientos).toBe(true)
    expect(resultado.nuevoTiempo).toBe(false)
    expect(resultado.records[3]).toEqual({ menosMovimientos: 35, mejorTiempo: 90 })
  })

  it('Un tamaño no pisa los récords de otro', () => {
    const records = { 3: { menosMovimientos: 40, mejorTiempo: 90 } }
    const resultado = actualizarRecords(records, 4, 120, 300)

    expect(resultado.records[3]).toEqual(records[3])
    expect(resultado.records[4]).toEqual({ menosMovimientos: 120, mejorTiempo: 300 })
  })

  it('Guarda y lee del navegador, y tolera datos dañados', () => {
    const almacen = almacenFalso()

    guardarRecords(almacen, { 3: { menosMovimientos: 20, mejorTiempo: 30 } })
    expect(leerRecords(almacen)[3].menosMovimientos).toBe(20)

    expect(leerRecords(almacenFalso({ [CLAVE_RECORDS]: '{roto' }))).toEqual({})
  })

  it('Formatea el tiempo como mm:ss', () => {
    expect(formatearTiempo(75)).toBe('01:15')
  })
})
