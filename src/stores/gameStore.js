import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import puzzles from '../data/puzzles.json'
import { movimientosMezclaDe } from '../utils/dificultades.js'
import {
  claveDelDia,
  semillaDelDia,
  tamanoDelDia,
  registrarDesafio,
  calcularRacha,
  leerHistorial,
  guardarHistorial
} from '../utils/desafio.js'
import {
  actualizarRecords,
  leerRecords,
  guardarRecords
} from '../utils/records.js'

const CLAVE_AJUSTES = 'slide-puzzle:ajustes'
const CLAVE_FOTO = 'slide-puzzle:foto'
// (el historial del desafío del día usa su propia clave, en utils/desafio.js)

export const useGameStore = defineStore('game', () => {
  const dificultadesValidas = computed(() => {
    if (!Array.isArray(puzzles.dificultades)) return []

    const ids = new Set()

    return puzzles.dificultades.filter((nivel) => {
      const filas = Number(nivel?.filas)
      const columnas = Number(nivel?.columnas)
      const cantidadFichas = Number(nivel?.cantidadFichas)
      const espaciosVacios = Number(nivel?.espaciosVacios)

      if (
        typeof nivel?.id !== 'string' ||
        nivel.id.length === 0 ||
        typeof nivel?.nombre !== 'string' ||
        nivel.nombre.length === 0 ||
        !Number.isInteger(filas) ||
        !Number.isInteger(columnas) ||
        filas < 2 ||
        filas !== columnas ||
        !Number.isInteger(cantidadFichas) ||
        cantidadFichas !== filas * columnas - 1 ||
        !Number.isInteger(espaciosVacios) ||
        espaciosVacios !== 1 ||
        ids.has(nivel.id)
      ) {
        return false
      }

      ids.add(nivel.id)
      return true
    })
  })

  const dificultadInicial = dificultadesValidas.value.find(
    (nivel) => nivel.id === 'facil' && nivel.filas === 3
  )

  const dificultad = ref(dificultadInicial?.id ?? dificultadesValidas.value[0]?.id ?? '')
  const tamano = ref(dificultadInicial?.filas ?? dificultadesValidas.value[0]?.filas ?? 3)
  const movimientos = ref(0)
  const segundos = ref(0)
  const estado = ref('menu')
  const resultado = ref(null)

  const modo = ref('casual')

  // Ajustes y récords: la interfaz de Vue los muestra siempre,
  // por eso viven en Pinia. Se guardan en el navegador.
  const almacen = typeof localStorage === 'undefined' ? null : localStorage
  const ajustesGuardados = leerAjustes()
  const mostrarNumeros = ref(ajustesGuardados.mostrarNumeros !== false)
  const sonido = ref(ajustesGuardados.sonido !== false)

  // Imagen del tablero: 'numeros', 'tienda' (la elegida en Supabase),
  // 'foto' (tu propia foto) o el id de una lámina de puzzles.json
  const imagenElegida = ref(
    typeof ajustesGuardados.imagenElegida === 'string' ? ajustesGuardados.imagenElegida : 'tienda'
  )
  const foto = ref(leerFoto())

  function leerFoto() {
    try {
      const guardada = almacen?.getItem(CLAVE_FOTO) ?? null
      return guardada?.startsWith('data:image/') ? guardada : null
    } catch {
      return null
    }
  }

  function elegirImagen(id) {
    imagenElegida.value = id
    guardarAjustes()
  }

  // Devuelve false si el navegador no tuvo espacio para guardarla:
  // igual se usa en esta sesión.
  function guardarFoto(dataUrl) {
    foto.value = dataUrl
    imagenElegida.value = 'foto'
    guardarAjustes()

    try {
      almacen?.setItem(CLAVE_FOTO, dataUrl)
      return true
    } catch {
      return false
    }
  }
  const records = ref(leerRecords(almacen))

  function leerAjustes() {
    try {
      return JSON.parse(almacen?.getItem(CLAVE_AJUSTES) ?? '{}') ?? {}
    } catch {
      return {}
    }
  }

  function guardarAjustes() {
    try {
      almacen?.setItem(CLAVE_AJUSTES, JSON.stringify({
        mostrarNumeros: mostrarNumeros.value,
        sonido: sonido.value,
        imagenElegida: imagenElegida.value
      }))
    } catch {
      // Sin almacenamiento: el ajuste dura solo esta sesión.
    }
  }

  function cambiarMostrarNumeros(valor = !mostrarNumeros.value) {
    mostrarNumeros.value = Boolean(valor)
    guardarAjustes()
  }

  function cambiarSonido(valor = !sonido.value) {
    sonido.value = Boolean(valor)
    guardarAjustes()
  }

  const recordActual = computed(() => records.value[tamano.value] ?? null)

  let intervalo = null

  const tiempoFormateado = computed(() => {
    const minutos = Math.floor(segundos.value / 60)
    const resto = segundos.value % 60

    return `${String(minutos).padStart(2, '0')}:${String(resto).padStart(2, '0')}`
  })

  
  const dificultadActual = computed(() => {
    return dificultadesValidas.value.find(
      (nivel) => nivel.id === dificultad.value
    ) ?? null
  })

  const esCompetitivo = computed(() => {
    return modo.value === 'competitivo'
  })

  // Si una dificultad cuenta para el ranking lo dice puzzles.json.
  const esDificultadCompetitiva = computed(() => {
    return dificultadActual.value?.competitiva === true
  })

  const dificultadesCompetitivas = computed(() => {
    return dificultadesValidas.value.filter(
      (nivel) => nivel.competitiva === true
    )
  })

  const movimientosMezcla = computed(() => {
    return movimientosMezclaDe(tamano.value)
  })

  
  // En el desafío del día se puede volver a la mezcla del día, pero no
  // pedir otra mezcla (sería otro tablero, distinto al de los demás).
  const puedeReiniciar = computed(() => {
    return modo.value === 'casual' || modo.value === 'desafio'
  })

  const puedeMezclar = computed(() => {
    return modo.value === 'casual'
  })

  
  function seleccionarModo(nuevoModo) {
   
    if (estado.value !== 'menu') return

    const modosValidos = ['casual', 'competitivo']

    if (!modosValidos.includes(nuevoModo)) return

    if (nuevoModo === 'competitivo' && !esDificultadCompetitiva.value) return

    modo.value = nuevoModo
  }

  
  // ── Desafío del día: el mismo tablero para todos, un resultado por día ──

  const historialDesafios = ref(leerHistorial(almacen))
  const claveHoy = ref(claveDelDia())

  const desafioDeHoy = computed(() => {
    const clave = claveHoy.value

    return {
      clave,
      tamano: tamanoDelDia(clave),
      semilla: semillaDelDia(clave),
      resultado: historialDesafios.value[clave] ?? null,
      racha: calcularRacha(historialDesafios.value, clave)
    }
  })

  function prepararDesafio() {
    if (estado.value !== 'menu') return false

    claveHoy.value = claveDelDia()

    const nivel = dificultadesValidas.value.find((n) => n.filas === desafioDeHoy.value.tamano)
    if (!nivel) return false

    dificultad.value = nivel.id
    tamano.value = nivel.filas
    modo.value = 'desafio'
    return true
  }

  function registrarResultadoDesafio() {
    const { historial, nuevo } = registrarDesafio(
      historialDesafios.value,
      claveHoy.value,
      { movimientos: movimientos.value, segundos: segundos.value }
    )

    historialDesafios.value = historial
    if (nuevo) guardarHistorial(almacen, historial)

    return { nuevo, racha: calcularRacha(historial, claveHoy.value) }
  }

  function seleccionarDificultad(id) {
    const nivel = dificultadesValidas.value.find(
      (item) => item.id === id
    )

    if (!nivel) return

    dificultad.value = nivel.id
    tamano.value = nivel.filas

    if (nivel.competitiva !== true && modo.value === 'competitivo') {
      modo.value = 'casual'
    }
  }

  
  function detenerCronometro() {
    if (intervalo !== null) {
      clearInterval(intervalo)
      intervalo = null
    }
  }

  
  function iniciarPartida() {
    
    if (
      modo.value === 'competitivo' &&
      estado.value === 'jugando'
    ) {
      return
    }

    detenerCronometro()

    movimientos.value = 0
    segundos.value = 0
    estado.value = 'jugando'
    resultado.value = null

    intervalo = setInterval(() => {
      if (estado.value === 'jugando') {
        segundos.value++
      }
    }, 1000)
  }


  function registrarMovimiento() {
    if (estado.value === 'jugando') {
      movimientos.value++
    }
  }

  
  function registrarVictoria() {
    if (estado.value !== 'jugando') return

    detenerCronometro()
    estado.value = 'ganado'

    const actualizacion = actualizarRecords(
      records.value,
      tamano.value,
      movimientos.value,
      segundos.value
    )

    records.value = actualizacion.records
    guardarRecords(almacen, records.value)

    resultado.value = {
      dificultad: dificultad.value,
      movimientos: movimientos.value,
      tiempo: tiempoFormateado.value,
      nuevoRecordMovimientos: actualizacion.nuevoMovimientos,
      nuevoRecordTiempo: actualizacion.nuevoTiempo,
      segundos: segundos.value,
      desafio: modo.value === 'desafio' ? registrarResultadoDesafio() : null
    }
  }

  
  function reiniciarPartida() {
    if (!puedeReiniciar.value) return

    iniciarPartida()
  }

 
  function volverAlMenu() {
    detenerCronometro()
    estado.value = 'menu'
    movimientos.value = 0
    segundos.value = 0
    resultado.value = null
  }

  return {
   
    dificultad,
    tamano,
    movimientos,
    segundos,
    estado,
    resultado,

    
    modo,
    esCompetitivo,
    esDificultadCompetitiva,
    dificultadesCompetitivas,
    movimientosMezcla,
    puedeReiniciar,
    puedeMezclar,

    tiempoFormateado,
    dificultadActual,
    dificultadesValidas,

    seleccionarDificultad,
    iniciarPartida,
    detenerCronometro,
    registrarMovimiento,
    registrarVictoria,
    reiniciarPartida,
    volverAlMenu,

    seleccionarModo,

    mostrarNumeros,
    sonido,
    records,
    recordActual,
    cambiarMostrarNumeros,
    cambiarSonido,
    imagenElegida,
    foto,
    elegirImagen,
    guardarFoto,

    desafioDeHoy,
    prepararDesafio
  }
})
