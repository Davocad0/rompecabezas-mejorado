import { supabase } from '../lib/supabaseClient.js'

// Salas del duelo en línea con Supabase Realtime. No usa tablas: solo
// «presence» (quién está en la sala) y «broadcast» (mensajes al rival),
// así funciona sin cambiar la base de datos y también para invitados.
//
// Mensajes que se mandan (todos con { tipo, de }):
//   empezar      { semilla, tamano, batalla, imagen, dueloId?, tablero? }
//                el anfitrión arranca la carrera; si los dos tienen cuenta,
//                dueloId y tablero vienen de Supabase (crear_duelo)
//   movida       { desde }             una jugada en mi tablero
//   resuelto     { tiempoMs, movimientos, jugadas }
//   ataque       {}                    modo batalla: completé una fila
//   ataque-resuelto { bloqueado }      cómo terminó el ataque que me mandaron
//   pedir-revancha {}

export const duelosDisponibles = Boolean(supabase)

function idAlAzar() {
  return Math.random().toString(36).slice(2, 10)
}

export function unirseASala(codigo, { nombre, anfitrion, tamano, imagen, conCuenta = false, alMensaje, alCambiarSala }) {
  if (!supabase) {
    return Promise.reject(new Error('El duelo en línea necesita Supabase configurado.'))
  }

  const miId = idAlAzar()
  const entro = Date.now()
  const canal = supabase.channel(`slide-puzzle-duelo-${codigo}`, {
    config: {
      broadcast: { self: false },
      presence: { key: miId }
    }
  })

  function presentes() {
    const estado = canal.presenceState()

    return Object.entries(estado)
      .map(([id, entradas]) => ({ id, ...entradas[0] }))
      .sort((a, b) => a.entro - b.entro)
  }

  canal.on('broadcast', { event: 'duelo' }, ({ payload }) => {
    if (payload?.de && payload.de !== miId) alMensaje(payload)
  })

  canal.on('presence', { event: 'sync' }, () => {
    alCambiarSala(presentes(), miId)
  })

  return new Promise((listo, falla) => {
    canal.subscribe(async (estado, error) => {
      if (estado === 'SUBSCRIBED') {
        await canal.track({ nombre, anfitrion, tamano, imagen, conCuenta, entro })
        listo({
          miId,
          enviar(tipo, datos = {}) {
            return canal.send({
              type: 'broadcast',
              event: 'duelo',
              payload: { tipo, de: miId, ...datos }
            })
          },
          async salir() {
            await canal.untrack().catch(() => {})
            await supabase.removeChannel(canal)
          }
        })
      } else if (estado === 'CHANNEL_ERROR' || estado === 'TIMED_OUT') {
        supabase.removeChannel(canal)
        falla(new Error(error?.message || 'No se pudo conectar a la sala.'))
      }
    })
  })
}

// ── Vitrina de salas públicas ────────────────────────────────────
// Un canal común donde cada anfitrión de una sala pública se anota con
// «presence». Los que están en el lobby lo escuchan y ven la lista; al
// unirse se entra con el código, igual que si lo hubieran escrito.
// Cuando la sala se llena, el anfitrión se borra de la vitrina.
const CANAL_VITRINA = 'slide-puzzle-salas'

export function abrirVitrina(alCambiar) {
  if (!supabase) return Promise.reject(new Error('La vitrina necesita Supabase configurado.'))

  const miId = idAlAzar()
  const canal = supabase.channel(CANAL_VITRINA, {
    config: { presence: { key: miId } }
  })

  let anotado = false

  function salas() {
    return Object.entries(canal.presenceState())
      .filter(([id]) => id !== miId)
      .map(([, entradas]) => entradas[0])
      .filter((sala) => typeof sala?.codigo === 'string')
      .sort((a, b) => a.creada - b.creada || a.codigo.localeCompare(b.codigo))
  }

  canal.on('presence', { event: 'sync' }, () => alCambiar(salas()))

  return new Promise((listo, falla) => {
    canal.subscribe((estado, error) => {
      if (estado === 'SUBSCRIBED') {
        listo({
          salas,
          // datos: { codigo, nombre, tamano, imagen, batalla, buscando, creada }
          async anotar(datos) {
            anotado = true
            await canal.track(datos)
          },
          async retirar() {
            if (!anotado) return
            anotado = false
            await canal.untrack().catch(() => {})
          },
          async cerrar() {
            await canal.untrack().catch(() => {})
            await supabase.removeChannel(canal)
          }
        })
      } else if (estado === 'CHANNEL_ERROR' || estado === 'TIMED_OUT') {
        supabase.removeChannel(canal)
        falla(new Error(error?.message || 'No se pudo abrir la lista de salas.'))
      }
    })
  })
}
