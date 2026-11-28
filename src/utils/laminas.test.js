import { describe, it, expect } from 'vitest'
import puzzles from '../data/puzzles.json'
import { laminas, laminaPorId, esLaminaValida, imagenesDisponibles } from './laminas.js'

describe('Láminas del JSON', () => {
  it('Todas las láminas de puzzles.json son válidas', () => {
    const declaradas = puzzles.imagenesDisponibles.filter((i) => i.tipo === 'lamina')

    expect(declaradas.length).toBeGreaterThan(0)
    for (const lamina of declaradas) expect(esLaminaValida(lamina)).toBe(true)
  })

  it('Los ids de las imágenes no se repiten', () => {
    const ids = imagenesDisponibles().map((i) => i.id)

    expect(new Set(ids).size).toBe(ids.length)
  })

  it('Una lámina nueva se agrega solo con datos', () => {
    const datos = {
      imagenesDisponibles: [
        { id: 'bosque', nombre: 'Bosque', tipo: 'lamina', estilo: 'paisaje', semilla: 5, colores: ['#112233', '#445566', '#778899'] },
        { id: 'rota', nombre: 'Rota', tipo: 'lamina', estilo: 'inventado', colores: ['#112233', '#445566', '#778899'] }
      ]
    }

    expect(laminas(datos).map((l) => l.id)).toEqual(['bosque'])
    expect(laminaPorId('bosque', datos).nombre).toBe('Bosque')
    expect(laminaPorId('numeros', datos)).toBeNull()
  })
})
