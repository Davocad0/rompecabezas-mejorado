import puzzles from '../data/puzzles.json'

// Todo lo que depende del tamaño del tablero sale de puzzles.json.
// Para agregar un tamaño nuevo basta con agregar una dificultad allí.

export function obtenerDificultades(datos = puzzles) {
  return Array.isArray(datos?.dificultades) ? datos.dificultades : []
}

export function nivelPorTamano(tamano, datos = puzzles) {
  return obtenerDificultades(datos).find(
    (nivel) => nivel.filas === tamano && nivel.columnas === tamano
  ) ?? null
}

export function esTamanoCompetitivo(tamano, datos = puzzles) {
  return nivelPorTamano(tamano, datos)?.competitiva === true
}

export function tamanosCompetitivos(datos = puzzles) {
  return obtenerDificultades(datos)
    .filter((nivel) => nivel.competitiva === true)
    .map((nivel) => nivel.filas)
}

// Código que usa Supabase para la dificultad, por ejemplo "3x3".
export function codigoDificultad(tamano, datos = puzzles) {
  if (!esTamanoCompetitivo(tamano, datos)) {
    throw new Error('Dificultad no válida')
  }

  return `${tamano}x${tamano}`
}

export function movimientosMezclaDe(tamano, datos = puzzles) {
  const propios = Number(nivelPorTamano(tamano, datos)?.movimientosMezcla)

  if (Number.isInteger(propios) && propios > 0) return propios

  const general = Number(datos?.movimientosMezcla)

  return Number.isInteger(general) && general > 0 ? general : 30
}
