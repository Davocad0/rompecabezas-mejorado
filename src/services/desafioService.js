import { supabase } from '../lib/supabaseClient.js'

// Desafío del día y duelos guardados en Supabase. Usan las funciones de la
// migración supabase/migrations/20261128120000_desafio_y_duelos.sql: el
// servidor reparte el tablero, mide el tiempo y comprueba las jugadas
// (los números de las fichas que se movieron, igual que finalizar_ronda).

export const servidorDisponible = Boolean(supabase)

function revisarTablero(datos, mensaje) {
  const tamano = Number(datos?.tamano)

  if (
    !Number.isInteger(tamano) ||
    !Array.isArray(datos?.tablero) ||
    datos.tablero.length !== tamano * tamano
  ) {
    throw new Error(mensaje)
  }

  return datos
}

async function llamar(funcion, parametros) {
  if (!supabase) throw new Error('Esta copia del juego no tiene Supabase configurado.')

  const { data, error } = await supabase.rpc(funcion, parametros)

  if (error) throw error
  return data
}

// ── Desafío del día ──────────────────────────────────────────────

// Para todos (también invitados): el tablero de hoy
export async function tableroDelDia() {
  return revisarTablero(await llamar('tablero_del_dia'), 'El servidor no devolvió el tablero del día.')
}

// Con cuenta: empieza el intento de hoy (o sigue el que ya empezó)
export async function iniciarDesafio() {
  return revisarTablero(await llamar('iniciar_desafio'), 'El servidor no devolvió el desafío.')
}

export async function finalizarDesafio(rondaId, movimientos) {
  if (!rondaId) throw new Error('No hay un desafío empezado.')
  return llamar('finalizar_desafio', { p_ronda_id: rondaId, p_movimientos: movimientos })
}

export async function rankingDesafio(fecha = null) {
  return (await llamar('ranking_desafio', { p_fecha: fecha })) ?? []
}

// ── Duelos entre dos cuentas ─────────────────────────────────────

export async function crearDuelo(tamano) {
  return revisarTablero(await llamar('crear_duelo', { p_tamano: tamano }), 'El servidor no devolvió el duelo.')
}

export async function unirseDuelo(dueloId) {
  return revisarTablero(await llamar('unirse_duelo', { p_duelo_id: dueloId }), 'El servidor no devolvió el duelo.')
}

export async function finalizarDuelo(dueloId, movimientos) {
  return llamar('finalizar_duelo', { p_duelo_id: dueloId, p_movimientos: movimientos })
}

export async function rankingDuelos() {
  return (await llamar('ranking_duelos')) ?? []
}
