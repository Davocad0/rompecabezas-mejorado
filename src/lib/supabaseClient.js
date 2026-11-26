
import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const clave = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY

// Sin .env.local el juego ya no se cae: se puede jugar como invitado
// (modo casual, sin monedas ni ranking).
export const supabaseConfigurado = Boolean(url && clave)

export const supabase = supabaseConfigurado
  ? createClient(url, clave)
  : null
