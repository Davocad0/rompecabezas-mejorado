
import { nivelPorTamano } from './dificultades.js'

// Los números de la fórmula viven en puzzles.json (campo "puntuacion"
// de cada dificultad), no aquí.
export function calcularPuntos(tamano, movimientos, segundos) {
  const config = nivelPorTamano(tamano)?.puntuacion

  if (
    !config ||
    !(config.puntosBase > 0) ||
    !(config.factorMovimientos > 0) ||
    !(config.factorTiempo > 0)
  ) {
    throw new Error('Dificultad no válida')
  }

  if (
    !Number.isInteger(movimientos) ||
    movimientos < 1 ||
    !Number.isInteger(segundos) ||
    segundos < 0
  ) {
    throw new Error('Movimientos o tiempo inválidos')
  }

  const divisor =
    1 +
    movimientos / config.factorMovimientos +
    segundos / config.factorTiempo

  const puntos = config.puntosBase / divisor

  return Math.max(1, Math.round(puntos))
}
