import puzzles from '../data/puzzles.json'
import { mover, estaResuelto } from './puzzle.js'

// Ayudas del duelo 1 contra 1. Lógica pura: sin Vue, Phaser ni red.

// Generador de números al azar con semilla (mulberry32). Con la misma
// semilla da siempre la misma secuencia, así los dos jugadores reciben
// exactamente la misma mezcla sin mandarse el tablero entero.
export function azarConSemilla(semilla) {
  let estado = semilla >>> 0

  return () => {
    estado = (estado + 0x6d2b79f5) >>> 0
    let t = estado
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function nuevaSemilla(azar = Math.random) {
  return Math.floor(azar() * 4294967296) >>> 0
}

export function configDuelo(datos = puzzles) {
  const duelo = datos?.duelo ?? {}

  return {
    cuentaRegresivaSeg: Number(duelo.cuentaRegresivaSeg) > 0 ? Number(duelo.cuentaRegresivaSeg) : 3,
    tamanoInicial: Number(duelo.tamanoInicial) || 3,
    letrasCodigo: typeof duelo.letrasCodigo === 'string' && duelo.letrasCodigo.length > 1
      ? duelo.letrasCodigo
      : 'ABCDEFGHJKLMNPQRSTUVWXYZ',
    largoCodigo: Number(duelo.largoCodigo) >= 3 ? Number(duelo.largoCodigo) : 4,
    // Modo batalla: cuánto avisa el ataque y cuánto dura la niebla
    avisoMs: Number(duelo.batalla?.avisoMs) > 0 ? Number(duelo.batalla.avisoMs) : 1800,
    nieblaMs: Number(duelo.batalla?.nieblaMs) > 0 ? Number(duelo.batalla.nieblaMs) : 3000,
    // Cuánto puede adelantarse el tiempo del rival al que vimos pasar aquí
    // (la red tarda un poco en traer el aviso de que terminó)
    toleranciaMs: Number.isFinite(duelo.toleranciaMs) && duelo.toleranciaMs >= 0 ? duelo.toleranciaMs : 1500
  }
}

// Código corto para compartir la sala (sin letras que se confundan, como I y O)
export function generarCodigo(azar = Math.random, config = configDuelo()) {
  let codigo = ''

  for (let i = 0; i < config.largoCodigo; i++) {
    codigo += config.letrasCodigo[Math.floor(azar() * config.letrasCodigo.length)]
  }

  return codigo
}

export function normalizarCodigo(texto, config = configDuelo()) {
  const limpio = String(texto ?? '').toUpperCase().replace(/[^A-Z]/g, '')

  if (limpio.length !== config.largoCodigo) return null
  if ([...limpio].some((letra) => !config.letrasCodigo.includes(letra))) return null

  return limpio
}

// Tiempo de carrera con décimas: 83400 ms → «01:23.4»
export function formatearTiempoDuelo(ms) {
  const total = Math.max(0, Math.floor(Number(ms) || 0))
  const minutos = Math.floor(total / 60000)
  const segundos = Math.floor((total % 60000) / 1000)
  const decimas = Math.floor((total % 1000) / 100)

  return `${String(minutos).padStart(2, '0')}:${String(segundos).padStart(2, '0')}.${decimas}`
}

// Revisa el resultado que manda el rival en línea. Cada uno mide su propio
// tiempo, así que no basta con creerle:
// 1. Se repiten sus jugadas sobre la mezcla que recibieron los dos y el
//    tablero tiene que quedar ordenado (no se puede «decir» que terminó).
// 2. Su tiempo no puede ser mucho menor que el que vimos pasar aquí desde
//    la salida; si lo es, se usa el nuestro (menos la tolerancia de la red).
export function revisarResultado({ tablero, tamano, jugadas, tiempoMs, tiempoVistoMs, toleranciaMs = 1500 }) {
  if (!Array.isArray(tablero) || tablero.length !== tamano * tamano) {
    return { valido: false, motivo: 'sin-tablero' }
  }

  if (!Array.isArray(jugadas) || jugadas.length === 0 || !Number.isFinite(tiempoMs) || tiempoMs < 0) {
    return { valido: false, motivo: 'datos' }
  }

  let actual = tablero

  for (const desde of jugadas) {
    const siguiente = mover(actual, desde, tamano)

    // mover devuelve el mismo tablero si la jugada no es posible
    if (siguiente === actual) return { valido: false, motivo: 'jugada' }
    actual = siguiente
  }

  if (!estaResuelto(actual)) return { valido: false, motivo: 'sin-resolver' }

  const minimo = Number.isFinite(tiempoVistoMs) ? Math.max(0, tiempoVistoMs - toleranciaMs) : 0

  return {
    valido: true,
    tiempoMs: Math.max(tiempoMs, minimo),
    corregido: tiempoMs < minimo,
    movimientos: jugadas.length
  }
}
