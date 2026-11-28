// Tu propia foto como imagen del rompecabezas. Se recorta el cuadrado
// del centro y se achica a 720 px (JPEG), así se guarda en el navegador
// sin ocupar mucho y las piezas no se deforman.

export const LADO_FOTO = 720
export const CLAVE_FOTO = 'slide-puzzle:foto'

export function cargarImagen(archivo) {
  return new Promise((listo, falla) => {
    const url = URL.createObjectURL(archivo)
    const imagen = new Image()

    imagen.onload = () => {
      URL.revokeObjectURL(url)
      listo(imagen)
    }
    imagen.onerror = () => {
      URL.revokeObjectURL(url)
      falla(new Error('No se pudo leer esa imagen.'))
    }
    imagen.src = url
  })
}

export async function prepararFoto(archivo) {
  if (!archivo || !archivo.type?.startsWith('image/')) {
    throw new Error('Elige un archivo de imagen (JPG, PNG o similar).')
  }

  const imagen = await cargarImagen(archivo)
  const lado = Math.min(imagen.naturalWidth, imagen.naturalHeight)

  if (!(lado > 0)) throw new Error('La imagen está vacía.')

  const lienzo = document.createElement('canvas')
  lienzo.width = LADO_FOTO
  lienzo.height = LADO_FOTO

  lienzo.getContext('2d').drawImage(
    imagen,
    (imagen.naturalWidth - lado) / 2,
    (imagen.naturalHeight - lado) / 2,
    lado,
    lado,
    0,
    0,
    LADO_FOTO,
    LADO_FOTO
  )

  return lienzo.toDataURL('image/jpeg', 0.85)
}

// Phaser carga mejor una URL de tipo blob: que un data: tan largo
export function urlDeFoto(dataUrl) {
  const [cabecera, datos] = dataUrl.split(',')
  const tipo = cabecera.match(/data:(.*?);/)?.[1] ?? 'image/jpeg'
  const bytes = Uint8Array.from(atob(datos), (c) => c.charCodeAt(0))

  return URL.createObjectURL(new Blob([bytes], { type: tipo }))
}
