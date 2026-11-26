import Ficha from '../entities/Ficha.js'
import { CLAVE_IMAGEN, FRAME_COMPLETA, COLORES } from './piezas.js'

// Dibuja el tablero ya resuelto (la «meta»): la imagen completa, o las
// fichas de madera en orden. Lo usan la portada (Menu), la vista previa
// de la partida y la victoria (Win). Devuelve un contenedor.
export function crearTableroResuelto(scene, medidas, tamano, conImagen) {
  const { ancho, alto, lado, ladoFicha } = medidas
  const grupo = scene.add.container(0, 0)

  // Pozo opaco debajo, para que no se vea lo que haya detrás
  grupo.add(scene.add.rectangle(ancho / 2, alto / 2, lado + 8, lado + 8, COLORES.pozo))

  if (conImagen) {
    grupo.add(
      scene.add.image(ancho / 2, alto / 2, CLAVE_IMAGEN, FRAME_COMPLETA)
        .setDisplaySize(lado, lado)
    )

    return grupo
  }

  for (let indice = 0; indice < tamano * tamano - 1; indice++) {
    const { x, y } = medidas.centro(indice)
    const ficha = new Ficha(scene, {
      valor: indice + 1,
      x,
      y,
      lado: ladoFicha,
      tamano,
      conImagen: false
    })

    ficha.disableInteractive()
    ficha.marcarEnLugar(true)
    grupo.add(ficha)
  }

  return grupo
}
