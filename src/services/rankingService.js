
import { supabase } from '../lib/supabaseClient.js'
import { codigoDificultad } from '../utils/dificultades.js'

// Los resultados competitivos se guardan en Supabase con la función
// finalizar_ronda (ver monedasService.js). Aquí solo se lee el ranking.
export async function obtenerRanking(tamano) {
  const { data, error } = await supabase.rpc('ranking', {
    p_dificultad: codigoDificultad(tamano)
  })

  if (error) throw error

  return data ?? []
}
