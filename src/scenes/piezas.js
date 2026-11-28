// Ayudas que comparten las escenas: medidas del tablero y recorte
// de la imagen en piezas.

export const CLAVE_IMAGEN = 'imagen-rompecabezas'
export const FRAME_COMPLETA = 'completa'
export const CLAVE_CHISPA = 'chispa'
export const CLAVE_MADERA = 'ficha-madera'
export const CLAVE_NOGAL = 'bandeja-nogal'

// Paleta «imprenta de madera» (la misma que imprenta.css)
export const COLOR_FONDO = '#F2EADB'
export const COLORES = {
  papel: 0xf2eadb,
  tinta: 0x221a14,
  bermellon: 0xc2412d,
  ocre: 0xb07a1f,
  arce: 0xd9b183,
  canto: 0x6e421e,
  pozo: 0x2b190e,
  salvia: 0x3c6b45
}
export const FUENTE_TIPO = '"Alfa Slab One", Rockwell, Georgia, serif'
export const FUENTE_TEXTO = '"Schibsted Grotesk", "Segoe UI", Arial, sans-serif'

// Dibuja con Canvas 2D las texturas de madera: el tipo (arce con veta
// y relieve) y la bandeja (nogal). Así no hacen falta archivos de imagen.
export function crearTexturasMadera(textures) {
  if (!textures.exists(CLAVE_MADERA)) {
    const lado = 256
    const lienzo = textures.createCanvas(CLAVE_MADERA, lado, lado)
    const g = lienzo.getContext()
    const radio = 18

    g.save()
    g.beginPath()
    g.roundRect(0, 0, lado, lado, radio)
    g.clip()

    const fondo = g.createLinearGradient(0, 0, lado * 0.6, lado)
    fondo.addColorStop(0, '#e6c597')
    fondo.addColorStop(1, '#cc9f69')
    g.fillStyle = fondo
    g.fillRect(0, 0, lado, lado)

    // Veta: líneas casi verticales, un poco onduladas
    for (let x = -20; x < lado + 20; x += 9) {
      g.strokeStyle = 'rgba(120, 72, 30, .13)'
      g.lineWidth = 2
      g.beginPath()
      g.moveTo(x, 0)
      g.bezierCurveTo(x + 5, lado * 0.35, x - 4, lado * 0.65, x + 6, lado)
      g.stroke()
    }

    for (let x = 4; x < lado; x += 14) {
      g.strokeStyle = 'rgba(255, 255, 255, .10)'
      g.lineWidth = 1
      g.beginPath()
      g.moveTo(x, 0)
      g.lineTo(x - 6, lado)
      g.stroke()
    }

    // Relieve: luz arriba, canto oscuro abajo
    g.fillStyle = 'rgba(255, 255, 255, .5)'
    g.fillRect(0, 0, lado, 6)
    g.fillStyle = 'rgba(110, 66, 30, .35)'
    g.fillRect(0, lado - 12, lado, 12)
    g.restore()
    lienzo.refresh()
  }

  if (!textures.exists(CLAVE_NOGAL)) {
    const lado = 512
    const lienzo = textures.createCanvas(CLAVE_NOGAL, lado, lado)
    const g = lienzo.getContext()

    g.save()
    g.beginPath()
    g.roundRect(0, 0, lado, lado, 26)
    g.clip()

    const fondo = g.createLinearGradient(0, 0, 0, lado)
    fondo.addColorStop(0, '#553521')
    fondo.addColorStop(1, '#3f2617')
    g.fillStyle = fondo
    g.fillRect(0, 0, lado, lado)

    for (let x = 0; x < lado; x += 11) {
      g.strokeStyle = 'rgba(0, 0, 0, .12)'
      g.lineWidth = 2
      g.beginPath()
      g.moveTo(x, 0)
      g.bezierCurveTo(x + 8, lado * 0.3, x - 6, lado * 0.7, x + 4, lado)
      g.stroke()
    }

    g.fillStyle = 'rgba(255, 255, 255, .12)'
    g.fillRect(0, 0, lado, 3)
    g.fillStyle = 'rgba(0, 0, 0, .35)'
    g.fillRect(0, lado - 5, lado, 5)
    g.restore()
    lienzo.refresh()
  }
}

export function nombrePieza(tamano, valor) {
  return `pieza-${tamano}-${valor}`
}

// Corta la imagen cargada en tamano×tamano piezas (frames de la textura).
// Usa el cuadrado central de la imagen para que no se deforme.
export function prepararPiezas(textures, tamano) {
  if (!textures.exists(CLAVE_IMAGEN)) return false

  const textura = textures.get(CLAVE_IMAGEN)
  const fuente = textura.getSourceImage()
  const lado = Math.min(fuente.width, fuente.height)

  if (!(lado > 0)) return false

  const inicioX = Math.floor((fuente.width - lado) / 2)
  const inicioY = Math.floor((fuente.height - lado) / 2)
  const celda = lado / tamano

  if (!textura.has(FRAME_COMPLETA)) {
    textura.add(FRAME_COMPLETA, 0, inicioX, inicioY, lado, lado)
  }

  for (let valor = 1; valor < tamano * tamano; valor++) {
    const nombre = nombrePieza(tamano, valor)

    if (textura.has(nombre)) continue

    // La ficha con valor v va, resuelta, en la casilla v − 1.
    const fila = Math.floor((valor - 1) / tamano)
    const columna = (valor - 1) % tamano

    textura.add(
      nombre,
      0,
      Math.floor(inicioX + columna * celda),
      Math.floor(inicioY + fila * celda),
      Math.floor(celda),
      Math.floor(celda)
    )
  }

  return true
}

export function medidasTablero(scene, tamano) {
  const ancho = scene.scale.width
  const alto = scene.scale.height
  const lado = Math.min(ancho - 40, alto - 40, 520)
  const inicioX = (ancho - lado) / 2
  const inicioY = (alto - lado) / 2
  const celda = lado / tamano
  const separacion = Math.max(4, celda * 0.052)

  return {
    ancho,
    alto,
    lado,
    inicioX,
    inicioY,
    celda,
    ladoFicha: celda - separacion * 2,
    centro(indice) {
      const fila = Math.floor(indice / tamano)
      const columna = indice % tamano

      return {
        x: inicioX + columna * celda + celda / 2,
        y: inicioY + fila * celda + celda / 2
      }
    }
  }
}

// Bandeja de nogal con su sombra y el pozo oscuro donde van las fichas.
export function dibujarMarco(scene, medidas) {
  const { ancho, alto, lado } = medidas
  const bandeja = lado + 40
  const x = ancho / 2
  const y = alto / 2
  const sombra = scene.add.graphics()

  // Sombra suave: varias capas transparentes, más anchas hacia afuera
  for (let i = 0; i < 6; i++) {
    sombra.fillStyle(0x281608, 0.05)
    sombra.fillRoundedRect(
      x - bandeja / 2 - i * 2,
      y - bandeja / 2 + 8 + i * 1.5,
      bandeja + i * 4,
      bandeja + i * 3,
      18 + i
    )
  }

  scene.add.image(x, y, CLAVE_NOGAL).setDisplaySize(bandeja, bandeja)

  const pozo = scene.add.graphics()
  pozo.fillStyle(COLORES.pozo, 1)
  pozo.fillRoundedRect(x - lado / 2 - 4, y - lado / 2 - 4, lado + 8, lado + 8, 10)
  pozo.lineStyle(3, 0x000000, 0.35)
  pozo.lineBetween(x - lado / 2 + 6, y - lado / 2 - 2, x + lado / 2 - 6, y - lado / 2 - 2)

  return pozo
}

// Quita los oyentes de gameEvents cuando la escena se apaga,
// para que no se acumulen al volver a jugar.
export function limpiarAlSalir(scene, gameEvents, oyentes) {
  for (const [evento, funcion] of oyentes) {
    gameEvents.on(evento, funcion, scene)
  }

  const limpiar = () => {
    for (const [evento, funcion] of oyentes) {
      gameEvents.off(evento, funcion, scene)
    }
  }

  scene.events.once('shutdown', limpiar)
  scene.events.once('destroy', limpiar)
}
