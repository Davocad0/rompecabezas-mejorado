import puzzles from '../data/puzzles.json'

const CLAVE_ALMACEN = 'slide-puzzle:desafios'
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']

const dos = (n) => String(n).padStart(2, '0')

// Se usa la fecha local (no UTC) para que el día cambie a medianoche del jugador
export function claveDelDia(fecha = new Date()) {
  return `${fecha.getFullYear()}-${dos(fecha.getMonth() + 1)}-${dos(fecha.getDate())}`
}

// FNV-1a de 32 bits: simple, determinista y sin dependencias
export function semillaDelDia(clave) {
  let hash = 0x811c9dc5
  for (let i = 0; i < clave.length; i++) {
    hash ^= clave.charCodeAt(i)
    hash = Math.imul(hash, 0x01000193)
  }
  return hash >>> 0
}

// Convierte la clave en una fecha local; así el día de la semana no depende de la hora actual
function fechaDeClave(clave) {
  const [a, m, d] = clave.split('-').map(Number)
  return new Date(a, m - 1, d)
}

export function tamanoDelDia(clave, datos = puzzles) {
  const tamanos = datos?.desafioDiario?.tamanosPorDia
  if (!Array.isArray(tamanos) || tamanos.length !== 7) return 3
  const tamano = tamanos[fechaDeClave(clave).getDay()]
  return Number.isFinite(tamano) && tamano > 0 ? tamano : 3
}

// Solo cuenta el primer resultado del día, para que reintentar no mejore la marca
export function registrarDesafio(historial, clave, resultado) {
  if (historial && Object.hasOwn(historial, clave)) return { historial, nuevo: false }
  const { movimientos, segundos } = resultado
  return { historial: { ...historial, [clave]: { movimientos, segundos } }, nuevo: true }
}

export function calcularRacha(historial, claveHoy) {
  if (!historial) return 0
  const dia = fechaDeClave(claveHoy)
  // Si hoy aún no se jugó, la racha sigue viva desde ayer
  if (!Object.hasOwn(historial, claveHoy)) dia.setDate(dia.getDate() - 1)
  let racha = 0
  while (Object.hasOwn(historial, claveDelDia(dia))) {
    racha++
    dia.setDate(dia.getDate() - 1)
  }
  return racha
}

export function leerHistorial(almacen) {
  try {
    const dato = JSON.parse(almacen.getItem(CLAVE_ALMACEN))
    return dato && typeof dato === 'object' && !Array.isArray(dato) ? dato : {}
  } catch {
    return {}
  }
}

export function guardarHistorial(almacen, historial) {
  try {
    almacen.setItem(CLAVE_ALMACEN, JSON.stringify(historial))
  } catch {
    // Almacenamiento lleno o bloqueado: el juego sigue sin guardar
  }
}

// Estilo Wordle: comparte el resultado sin revelar la mezcla
export function textoParaCompartir({ clave, tamano, movimientos, segundos, racha, url }) {
  const [, mes, dia] = clave.split('-').map(Number)
  const tiempo = `${dos(Math.floor(segundos / 60))}:${dos(segundos % 60)}`
  const lineas = [
    `Slide Puzzle · Desafío del ${dia} ${MESES[mes - 1]}`,
    `▦ ${tamano}×${tamano} en ${tiempo} con ${movimientos} movimientos`
  ]
  if (racha > 0) lineas.push(`Racha: ${racha} ${racha === 1 ? 'día' : 'días'}`)
  if (url) lineas.push(url)
  return lineas.join('\n')
}
