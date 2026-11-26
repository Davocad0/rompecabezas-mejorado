// Récords locales por tamaño de tablero, guardados en el navegador.
// Lógica pura: recibe los récords y devuelve los nuevos, sin tocar nada.
//
// Forma de los datos:
// { "3": { "menosMovimientos": 24, "mejorTiempo": 41 }, "4": { ... } }

export const CLAVE_RECORDS = 'slide-puzzle:records'

export function actualizarRecords(records, tamano, movimientos, segundos) {
  const anterior = records?.[tamano] ?? {}
  const nuevoMovimientos =
    !(anterior.menosMovimientos > 0) || movimientos < anterior.menosMovimientos
  const nuevoTiempo =
    !(anterior.mejorTiempo >= 0) || segundos < anterior.mejorTiempo

  return {
    records: {
      ...records,
      [tamano]: {
        menosMovimientos: nuevoMovimientos ? movimientos : anterior.menosMovimientos,
        mejorTiempo: nuevoTiempo ? segundos : anterior.mejorTiempo
      }
    },
    nuevoMovimientos,
    nuevoTiempo
  }
}

// Lee los récords guardados; si están dañados, empieza de cero.
export function leerRecords(almacen) {
  try {
    const datos = JSON.parse(almacen?.getItem(CLAVE_RECORDS) ?? '{}')

    return datos && typeof datos === 'object' && !Array.isArray(datos) ? datos : {}
  } catch {
    return {}
  }
}

export function guardarRecords(almacen, records) {
  try {
    almacen?.setItem(CLAVE_RECORDS, JSON.stringify(records))
  } catch {
    // Sin espacio o en modo privado: el récord solo dura esta sesión.
  }
}

export function formatearTiempo(segundos) {
  const total = Math.max(0, Number(segundos) || 0)
  const minutos = Math.floor(total / 60)
  const resto = total % 60

  return `${String(minutos).padStart(2, '0')}:${String(resto).padStart(2, '0')}`
}
