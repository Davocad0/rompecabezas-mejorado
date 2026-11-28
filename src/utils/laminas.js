import puzzles from '../data/puzzles.json'
import { azarConSemilla } from './duelo.js'

// «Láminas»: imágenes que el juego dibuja a partir de datos del JSON
// (estilo, colores y semilla). Agregar una imagen nueva es agregar una
// entrada en puzzles.json; no hace falta ningún archivo de imagen.
// Dibuja en cualquier contexto 2D de Canvas: lo usan Phaser (textura
// del tablero) y Vue (miniaturas del menú).

const ESTILOS = ['paisaje', 'mosaico', 'ondas']

export function imagenesDisponibles(datos = puzzles) {
  return (Array.isArray(datos?.imagenesDisponibles) ? datos.imagenesDisponibles : [])
    .filter((imagen) => typeof imagen?.id === 'string' && typeof imagen?.nombre === 'string')
}

export function laminas(datos = puzzles) {
  return imagenesDisponibles(datos).filter(esLaminaValida)
}

export function laminaPorId(id, datos = puzzles) {
  return laminas(datos).find((lamina) => lamina.id === id) ?? null
}

export function esLaminaValida(imagen) {
  return imagen?.tipo === 'lamina' &&
    ESTILOS.includes(imagen.estilo) &&
    Array.isArray(imagen.colores) &&
    imagen.colores.length >= 3 &&
    imagen.colores.every((c) => /^#[0-9a-f]{6}$/i.test(c))
}

export function dibujarLamina(g, lado, lamina) {
  const azar = azarConSemilla(Number(lamina.semilla) || 1)
  const colores = lamina.colores

  g.save()

  if (lamina.estilo === 'paisaje') dibujarPaisaje(g, lado, colores, azar)
  else if (lamina.estilo === 'mosaico') dibujarMosaico(g, lado, colores, azar)
  else dibujarOndas(g, lado, colores, azar)

  g.restore()
}

// Cielo en degradado, sol, tres cordilleras y un lago que refleja.
// colores: [cielo arriba, cielo abajo, sol, montaña lejana, media, cercana, agua]
function dibujarPaisaje(g, lado, c, azar) {
  const color = (i) => c[Math.min(i, c.length - 1)]
  const horizonte = lado * 0.68

  const cielo = g.createLinearGradient(0, 0, 0, horizonte)
  cielo.addColorStop(0, color(0))
  cielo.addColorStop(1, color(1))
  g.fillStyle = cielo
  g.fillRect(0, 0, lado, horizonte)

  g.fillStyle = color(2)
  g.beginPath()
  g.arc(lado * (0.3 + azar() * 0.4), horizonte * 0.55, lado * 0.11, 0, Math.PI * 2)
  g.fill()

  const capas = [
    { alto: 0.32, aspereza: 0.08, color: color(3) },
    { alto: 0.22, aspereza: 0.06, color: color(4) },
    { alto: 0.12, aspereza: 0.04, color: color(5) }
  ]

  for (const capa of capas) {
    g.fillStyle = capa.color
    g.beginPath()
    g.moveTo(0, horizonte)

    const pasos = 9
    for (let i = 0; i <= pasos; i++) {
      const x = (lado / pasos) * i
      const y = horizonte - lado * capa.alto + (azar() - 0.5) * lado * capa.aspereza * 4
      g.lineTo(x, y)
    }

    g.lineTo(lado, horizonte)
    g.closePath()
    g.fill()
  }

  const agua = g.createLinearGradient(0, horizonte, 0, lado)
  agua.addColorStop(0, color(6))
  agua.addColorStop(1, color(5))
  g.fillStyle = agua
  g.fillRect(0, horizonte, lado, lado - horizonte)

  // Reflejos: líneas cortas claras sobre el agua
  g.strokeStyle = 'rgba(255, 255, 255, .35)'
  g.lineWidth = Math.max(2, lado * 0.006)
  for (let i = 0; i < 14; i++) {
    const y = horizonte + (lado - horizonte) * (0.1 + azar() * 0.85)
    const x = lado * azar()
    g.beginPath()
    g.moveTo(x, y)
    g.lineTo(x + lado * (0.05 + azar() * 0.12), y)
    g.stroke()
  }
}

// Vitral: triángulos de colores con líneas de plomo.
function dibujarMosaico(g, lado, c, azar) {
  const filas = 6
  const celda = lado / filas
  const puntos = []

  // Vértices de una cuadrícula movidos un poco al azar (los bordes, no)
  for (let fila = 0; fila <= filas; fila++) {
    puntos.push([])
    for (let col = 0; col <= filas; col++) {
      const borde = fila === 0 || col === 0 || fila === filas || col === filas
      const mover = borde ? 0 : celda * 0.32
      puntos[fila].push({
        x: col * celda + (azar() - 0.5) * 2 * mover,
        y: fila * celda + (azar() - 0.5) * 2 * mover
      })
    }
  }

  const triangulo = (a, b, d) => {
    g.fillStyle = c[Math.floor(azar() * c.length)]
    g.beginPath()
    g.moveTo(a.x, a.y)
    g.lineTo(b.x, b.y)
    g.lineTo(d.x, d.y)
    g.closePath()
    g.fill()
    g.stroke()
  }

  g.strokeStyle = '#221a14'
  g.lineWidth = Math.max(3, lado * 0.008)
  g.lineJoin = 'round'

  for (let fila = 0; fila < filas; fila++) {
    for (let col = 0; col < filas; col++) {
      const a = puntos[fila][col]
      const b = puntos[fila][col + 1]
      const d = puntos[fila + 1][col]
      const e = puntos[fila + 1][col + 1]

      if (azar() < 0.5) {
        triangulo(a, b, e)
        triangulo(a, e, d)
      } else {
        triangulo(a, b, d)
        triangulo(b, e, d)
      }
    }
  }
}

// Ondas concéntricas desde un punto descentrado, en bandas de color.
function dibujarOndas(g, lado, c, azar) {
  const cx = lado * (0.2 + azar() * 0.25)
  const cy = lado * (0.25 + azar() * 0.25)
  const ancho = lado * 0.07
  const radioMax = Math.hypot(lado, lado)

  g.fillStyle = c[0]
  g.fillRect(0, 0, lado, lado)

  for (let r = radioMax, i = 0; r > 0; r -= ancho, i++) {
    g.fillStyle = c[i % c.length]
    g.beginPath()
    g.arc(cx, cy, r, 0, Math.PI * 2)
    g.fill()
  }

  // Una franja diagonal que corta las ondas, para que ninguna ficha se repita
  g.globalAlpha = 0.18
  g.fillStyle = '#221a14'
  g.beginPath()
  g.moveTo(lado * 0.55, 0)
  g.lineTo(lado, 0)
  g.lineTo(lado, lado * 0.45)
  g.lineTo(lado * 0.1, lado)
  g.lineTo(0, lado)
  g.lineTo(0, lado * 0.9)
  g.closePath()
  g.fill()
  g.globalAlpha = 1
}
