
import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import { supabase, supabaseConfigurado } from '../lib/supabaseClient.js'

const CLAVE_INVITADO = 'slide-puzzle:invitado'

function leerInvitado() {
  try {
    return localStorage.getItem(CLAVE_INVITADO) === '1'
  } catch {
    return false
  }
}

function guardarInvitado(valor) {
  try {
    if (valor) localStorage.setItem(CLAVE_INVITADO, '1')
    else localStorage.removeItem(CLAVE_INVITADO)
  } catch {
    // Sin almacenamiento: el modo invitado dura solo esta pestaña.
  }
}

function requerirSupabase() {
  if (!supabase) {
    throw new Error(
      'Las cuentas no están disponibles en esta copia del juego. Puedes jugar como invitado.'
    )
  }

  return supabase
}

export const useAuthStore = defineStore('auth', () => {
  const sesion = ref(null)
  const invitadoElegido = ref(leerInvitado())
  let promesaInicializacion = null

  const usuario = computed(() => sesion.value?.user ?? null)

  const autenticado = computed(() => Boolean(usuario.value))

  // Invitado: juega en modo casual sin cuenta (sin monedas ni ranking).
  const esInvitado = computed(() => !autenticado.value && invitadoElegido.value)

  const puedeJugar = computed(() => autenticado.value || esInvitado.value)

  const nombreJugador = computed(() => {
    if (esInvitado.value) return 'Invitado'

    const datos = usuario.value?.user_metadata
    return datos?.nombre_jugador ||
      usuario.value?.email?.split('@')[0] ||
      'Jugador'
  })

  function inicializar() {
    if (!supabaseConfigurado) return Promise.resolve()

    if (!promesaInicializacion) {
      promesaInicializacion = (async () => {
        const { data, error } = await supabase.auth.getSession()

        if (error) throw error

        sesion.value = data.session

        supabase.auth.onAuthStateChange(
          (_evento, nuevaSesion) => {
            sesion.value = nuevaSesion
          }
        )
      })().catch((error) => {
        promesaInicializacion = null
        throw error
      })
    }

    return promesaInicializacion
  }

  function entrarComoInvitado() {
    invitadoElegido.value = true
    guardarInvitado(true)
  }

  function salirDeInvitado() {
    invitadoElegido.value = false
    guardarInvitado(false)
  }

  // Crear una cuenta
  async function registrar(nombre, correo, clave) {
    const { data, error } = await requerirSupabase().auth.signUp({
      email: correo.trim().toLowerCase(),
      password: clave,
      options: {
        data: {
          nombre_jugador: nombre.trim()
        },
        emailRedirectTo: `${window.location.origin}/login`
      }
    })

    if (error) throw error

    if (data.session) {
      sesion.value = data.session
      salirDeInvitado()
    }

    return {
      requiereConfirmacion: !data.session
    }
  }

  async function iniciarSesion(correo, clave) {
    const { data, error } =
      await requerirSupabase().auth.signInWithPassword({
        email: correo.trim().toLowerCase(),
        password: clave
      })

    if (error) throw error

    sesion.value = data.session
    salirDeInvitado()
  }

  // Cerrar la sesión (o dejar de ser invitado)
  async function cerrarSesion() {
    if (esInvitado.value) {
      salirDeInvitado()
      return
    }

    const { error } = await requerirSupabase().auth.signOut()

    if (error) throw error

    sesion.value = null
  }

  return {
    sesion,
    usuario,
    autenticado,
    esInvitado,
    puedeJugar,
    cuentasDisponibles: supabaseConfigurado,
    nombreJugador,
    inicializar,
    entrarComoInvitado,
    salirDeInvitado,
    registrar,
    iniciarSesion,
    cerrarSesion
  }
})
