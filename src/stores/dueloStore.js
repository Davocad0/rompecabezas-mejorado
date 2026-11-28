import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import { configDuelo, formatearTiempoDuelo } from '../utils/duelo.js'

// Datos del duelo que la interfaz de Vue muestra siempre: quién juega,
// cuántos movimientos lleva cada uno, el tiempo de carrera y quién ganó.
// Las posiciones de las fichas NO están aquí: viven en Phaser.
export const useDueloStore = defineStore('duelo', () => {
  const config = configDuelo()

  const modo = ref(null)          // 'local' | 'linea'
  const estado = ref('lobby')     // 'lobby' | 'sala' | 'cuenta' | 'jugando' | 'terminado'
  const tamano = ref(config.tamanoInicial)
  const codigo = ref('')
  const soyAnfitrion = ref(false)
  const cuenta = ref(0)
  const tiempoMs = ref(0)
  const jugadores = ref({})       // jugadorId → { nombre, movimientos, enLugar, tiempoMs, termino }
  const orden = ref([])           // jugadorIds en el orden en que se muestran
  const ganador = ref(null)
  const motivo = ref('')          // 'resolvio' | 'abandono'
  const serie = ref({})           // jugadorId → victorias en esta sesión
  const batalla = ref(true)       // modo batalla: completar una fila manda niebla al rival
  const imagen = ref('numeros')   // 'numeros', id de una lámina del JSON o 'foto' (solo en la misma pantalla)

  let intervalo = null
  let inicio = 0

  const tiempoFormateado = computed(() => formatearTiempoDuelo(tiempoMs.value))
  const totalFichas = computed(() => tamano.value * tamano.value - 1)

  function prepararJugadores(lista) {
    orden.value = lista.map((j) => j.id)
    jugadores.value = Object.fromEntries(
      lista.map((j) => [j.id, nuevoJugador(j.nombre)])
    )

    for (const j of lista) {
      if (serie.value[j.id] === undefined) serie.value[j.id] = 0
    }
  }

  function nuevoJugador(nombre) {
    return { nombre, movimientos: 0, enLugar: 0, tiempoMs: null, termino: false }
  }

  function renombrar(id, nombre) {
    if (jugadores.value[id]) jugadores.value[id].nombre = nombre
  }

  function detenerReloj() {
    if (intervalo !== null) {
      clearInterval(intervalo)
      intervalo = null
    }
  }

  // Cuenta regresiva: llama a alTerminar cuando llega a cero.
  function empezarCuenta(alTerminar) {
    detenerReloj()

    for (const id of orden.value) {
      jugadores.value[id] = nuevoJugador(jugadores.value[id]?.nombre ?? id)
    }

    ganador.value = null
    motivo.value = ''
    tiempoMs.value = 0
    cuenta.value = config.cuentaRegresivaSeg
    estado.value = 'cuenta'

    intervalo = setInterval(() => {
      cuenta.value--

      if (cuenta.value <= 0) {
        detenerReloj()
        empezarCarrera()
        alTerminar?.()
      }
    }, 1000)
  }

  function empezarCarrera() {
    estado.value = 'jugando'
    inicio = performance.now()
    tiempoMs.value = 0

    intervalo = setInterval(() => {
      tiempoMs.value = performance.now() - inicio
    }, 100)
  }

  function tiempoActual() {
    return estado.value === 'jugando' ? performance.now() - inicio : tiempoMs.value
  }

  // Tiempo real desde la salida, aunque la carrera ya haya terminado aquí
  function tiempoDesdeSalida() {
    return inicio > 0 ? performance.now() - inicio : NaN
  }

  function registrarMovimiento(id, enLugar) {
    const jugador = jugadores.value[id]

    if (!jugador || estado.value !== 'jugando' || jugador.termino) return

    jugador.movimientos++
    if (Number.isInteger(enLugar)) jugador.enLugar = enLugar
  }

  function actualizarEnLugar(id, enLugar) {
    if (jugadores.value[id] && Number.isInteger(enLugar)) {
      jugadores.value[id].enLugar = enLugar
    }
  }

  // Un jugador resolvió su tablero. Gana el de menor tiempo: si los dos
  // terminan casi juntos en línea, los dos llegan a la misma conclusión.
  function registrarResultado(id, tiempo, movimientos) {
    const jugador = jugadores.value[id]

    if (!jugador) return

    jugador.termino = true
    jugador.tiempoMs = tiempo
    if (Number.isInteger(movimientos)) jugador.movimientos = movimientos

    const anterior = ganador.value
    const terminados = orden.value.filter((j) => jugadores.value[j].termino)
    const mejor = terminados.reduce((a, b) =>
      jugadores.value[b].tiempoMs < jugadores.value[a].tiempoMs ? b : a
    )

    ganador.value = mejor
    motivo.value = 'resolvio'

    if (anterior !== mejor) {
      if (anterior) serie.value[anterior]--
      serie.value[mejor]++
    }

    terminar()
  }

  function ganarPorAbandono(id) {
    if (estado.value === 'terminado' || !jugadores.value[id]) return

    ganador.value = id
    motivo.value = 'abandono'
    serie.value[id]++
    terminar()
  }

  function terminar() {
    detenerReloj()
    tiempoMs.value = jugadores.value[ganador.value]?.tiempoMs ?? tiempoMs.value
    estado.value = 'terminado'
  }

  function volverAlLobby() {
    detenerReloj()
    modo.value = null
    estado.value = 'lobby'
    codigo.value = ''
    soyAnfitrion.value = false
    jugadores.value = {}
    orden.value = []
    ganador.value = null
    serie.value = {}
  }

  return {
    modo,
    estado,
    tamano,
    codigo,
    soyAnfitrion,
    cuenta,
    tiempoMs,
    jugadores,
    orden,
    ganador,
    motivo,
    serie,
    batalla,
    imagen,
    tiempoFormateado,
    totalFichas,
    prepararJugadores,
    renombrar,
    empezarCuenta,
    tiempoActual,
    tiempoDesdeSalida,
    registrarMovimiento,
    actualizarEnLugar,
    registrarResultado,
    ganarPorAbandono,
    detenerReloj,
    volverAlLobby
  }
})
