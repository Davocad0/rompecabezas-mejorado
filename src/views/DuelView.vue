<script setup>
import { ref, computed, onMounted, onBeforeUnmount } from 'vue'
import TableroPhaser from '../components/TableroPhaser.vue'
import MiniaturaImagen from '../components/MiniaturaImagen.vue'
import { gameEvents, GAME_EVENTS } from '../events/gameEvents.js'
import { useDueloStore } from '../stores/dueloStore.js'
import { useGameStore } from '../stores/gameStore.js'
import { useAuthStore } from '../stores/authStore.js'
import { unirseASala, abrirVitrina, duelosDisponibles } from '../services/dueloService.js'
import { mezclar } from '../utils/puzzle.js'
import { crearDuelo, unirseDuelo, finalizarDuelo } from '../services/desafioService.js'
import { movimientosMezclaDe } from '../utils/dificultades.js'
import { laminas, laminaPorId } from '../utils/laminas.js'
import { urlDeFoto } from '../utils/foto.js'
import {
  configDuelo,
  azarConSemilla,
  nuevaSemilla,
  generarCodigo,
  normalizarCodigo,
  formatearTiempoDuelo,
  revisarResultado
} from '../utils/duelo.js'

const duelo = useDueloStore()
const game = useGameStore()
const auth = useAuthStore()

const nombre = ref(auth.esInvitado ? '' : auth.nombreJugador)
const codigoEscrito = ref('')
const error = ref('')
const conectando = ref(false)
const enSala = ref([])
const rivalPidioRevancha = ref(false)
const pediRevancha = ref(false)
const copiado = ref(false)
const ronda = ref(0)
const avisos = ref({})
const configBatalla = configDuelo()
const miId = ref(null)
const salaPublica = ref(true)
const salasAbiertas = ref([])
const buscando = ref(false)    // entré con «Buscar rival»
const rivalConCuenta = ref(false)
const oficial = ref(null)      // lo que dijo Supabase de mi resultado: { gano, monedas_ganadas } o { error }

// El duelo cuenta para el ranking y da monedas solo si los dos tienen cuenta
const cuentaParaRanking = computed(() => enLinea.value && auth.autenticado && rivalConCuenta.value)

let sala = null
let vitrina = null          // lista de salas públicas (canal común)
let anotadoEnVitrina = false
let miCreada = 0            // cuándo abrí mi sala: la más vieja tiene prioridad
let reintentos = 0
let semilla = null
let tableroPendiente = null
let misJugadas = []         // las que mando al terminar, para que el rival las compruebe
let misFichas = []          // las mismas jugadas como número de ficha, para Supabase
let dueloId = null          // duelo guardado en Supabase (si los dos tienen cuenta)
let tableroServidor = null  // tablero que repartió Supabase para ese duelo
let empezando = false
const listos = new Set()

const ids = computed(() => (duelo.modo === 'local' ? ['p1', 'p2'] : ['yo', 'rival']))
const enLinea = computed(() => duelo.modo === 'linea')
const rivalPresente = computed(() => enSala.value.some((p) => p.id !== miId.value))
const anfitrionEnSala = computed(() => enSala.value.find((p) => p.anfitrion))
const haySerie = computed(() => ids.value.some((id) => (duelo.serie[id] ?? 0) > 0))

// ── Imagen de los tableros ───────────────────────────────────────
// Las láminas salen del JSON y se dibujan igual en los dos equipos, así
// que sirven en línea. Tu foto solo existe en este navegador: se usa en
// la misma pantalla y en línea se juega con números.
const opcionesImagen = computed(() => [
  { id: 'numeros', tipo: 'numeros', nombre: 'Fichas numeradas' },
  ...laminas().map((l) => ({ id: l.id, tipo: 'lamina', nombre: l.nombre, lamina: l })),
  ...(game.foto ? [{ id: 'foto', tipo: 'foto', nombre: 'Tu foto' }] : [])
])

const imagenElegida = computed(() =>
  opcionesImagen.value.some((o) => o.id === duelo.imagen) ? duelo.imagen : 'numeros'
)

const nombreImagen = computed(() =>
  opcionesImagen.value.find((o) => o.id === imagenElegida.value)?.nombre ?? ''
)

// La que de verdad llevan los tableros en esta carrera
const imagenCarrera = computed(() => {
  if (imagenElegida.value === 'foto') return enLinea.value ? 'numeros' : 'foto'
  return imagenElegida.value
})

const laminaCarrera = computed(() => laminaPorId(imagenCarrera.value))

let urlFoto = null

const urlFotoCarrera = computed(() => {
  if (imagenCarrera.value !== 'foto' || !game.foto) return null
  urlFoto ??= urlDeFoto(game.foto)
  return urlFoto
})

// Lo que manda el anfitrión: solo números o una lámina que exista
function imagenRecibida(id) {
  return laminaPorId(id) ? id : 'numeros'
}

// Si el anfitrión cambió la imagen, los tableros se vuelven a crear
function adoptarImagen(id) {
  const nueva = imagenRecibida(id)
  if (nueva === imagenCarrera.value) return false

  duelo.imagen = nueva
  listos.clear()
  return true
}

const TECLAS = { p1: 'wasd', p2: 'flechas', yo: 'ambas', rival: 'ninguna' }
const AYUDA_TECLAS = { p1: ['W', 'A', 'S', 'D'], p2: ['↑', '←', '↓', '→'] }

// Avisos cortos debajo del nombre de cada jugador («¡Niebla enviada!»)
const temporizadoresAviso = {}

function avisar(id, texto) {
  avisos.value = { ...avisos.value, [id]: texto }
  clearTimeout(temporizadoresAviso[id])
  temporizadoresAviso[id] = setTimeout(() => {
    avisos.value = { ...avisos.value, [id]: '' }
  }, 2600)
}

function otroJugador(id) {
  return ids.value.find((x) => x !== id)
}

function mandarAtaque(victima) {
  gameEvents.emit(GAME_EVENTS.ATTACK_INCOMING, {
    jugadorId: victima,
    avisoMs: configBatalla.avisoMs,
    nieblaMs: configBatalla.nieblaMs
  })
}

function nombreVisible() {
  return nombre.value.trim().slice(0, 18) || 'Invitado'
}

function textoGanador() {
  const id = duelo.ganador
  if (!id) return ''
  if (enLinea.value) return id === 'yo' ? '¡Ganaste!' : `Ganó ${duelo.jugadores.rival?.nombre ?? 'tu rival'}`
  return `¡Ganó ${duelo.jugadores[id].nombre}!`
}

// ── Preparar el duelo ────────────────────────────────────────────

function jugarLocal() {
  error.value = ''
  duelo.modo = 'local'
  duelo.prepararJugadores([
    { id: 'p1', nombre: 'Jugador 1' },
    { id: 'p2', nombre: 'Jugador 2' }
  ])
  duelo.estado = 'sala'
}

async function entrarASala(codigo, anfitrion) {
  error.value = ''
  conectando.value = true

  try {
    duelo.modo = 'linea'
    duelo.codigo = codigo
    duelo.soyAnfitrion = anfitrion
    duelo.prepararJugadores([
      { id: 'yo', nombre: nombreVisible() },
      { id: 'rival', nombre: 'Rival' }
    ])

    sala = await unirseASala(codigo, {
      nombre: nombreVisible(),
      anfitrion,
      tamano: duelo.tamano,
      imagen: imagenCarrera.value,
      conCuenta: auth.autenticado,
      alMensaje: recibirMensaje,
      alCambiarSala: cambioEnSala
    })

    duelo.estado = 'sala'

    if (anfitrion) {
      miCreada = Date.now()
      anotarEnVitrina()
    }
  } catch (e) {
    error.value = e.message || 'No se pudo entrar a la sala.'
    duelo.volverAlLobby()
  } finally {
    conectando.value = false
  }
}

function crearSala() {
  entrarASala(generarCodigo(), true)
}

function unirse() {
  const codigo = normalizarCodigo(codigoEscrito.value)

  if (!codigo) {
    error.value = 'Ese código no es válido. Son 4 letras, por ejemplo KRTA.'
    return
  }

  entrarASala(codigo, false)
}

async function salirDelDuelo({ seguirBuscando = false } = {}) {
  const salaActual = sala

  retirarDeVitrina()
  if (!seguirBuscando) buscando.value = false

  sala = null
  miId.value = null
  enSala.value = []
  listos.clear()
  tableroPendiente = null
  dueloId = null
  tableroServidor = null
  oficial.value = null
  rivalConCuenta.value = false
  duelo.volverAlLobby()
  await salaActual?.salir()
}

async function copiarCodigo() {
  try {
    await navigator.clipboard.writeText(duelo.codigo)
    copiado.value = true
    setTimeout(() => { copiado.value = false }, 1800)
  } catch {
    copiado.value = false
  }
}

// ── Salas públicas y «Buscar rival» ──────────────────────────────

async function conectarVitrina() {
  if (!duelosDisponibles || vitrina) return

  try {
    vitrina = await abrirVitrina((lista) => {
      salasAbiertas.value = lista
      revisarBusqueda()
    })
  } catch {
    // Sin vitrina igual se puede jugar con el código
    vitrina = null
  }
}

function anotarEnVitrina() {
  if (!vitrina || !duelo.soyAnfitrion || anotadoEnVitrina) return
  if (!salaPublica.value && !buscando.value) return

  anotadoEnVitrina = true
  vitrina.anotar({
    codigo: duelo.codigo,
    nombre: nombreVisible(),
    tamano: duelo.tamano,
    imagen: imagenCarrera.value,
    batalla: duelo.batalla,
    buscando: buscando.value,
    creada: miCreada
  })
}

function retirarDeVitrina() {
  if (!anotadoEnVitrina) return
  anotadoEnVitrina = false
  vitrina?.retirar()
}

// La mejor sala para «Buscar rival»: la más vieja del mismo tamaño; si no
// hay, la de alguien que también está buscando (se juega en su tamaño).
function mejorSala() {
  const lista = salasAbiertas.value
  return lista.find((x) => x.tamano === duelo.tamano) ?? lista.find((x) => x.buscando) ?? null
}

function buscarRival() {
  buscando.value = true
  reintentos = 0
  const libre = mejorSala()

  if (libre) entrarASala(libre.codigo, false)
  else entrarASala(generarCodigo(), true)
}

function unirseA(libre) {
  buscando.value = false
  entrarASala(libre.codigo, false)
}

// Si dos buscan a la vez, cada uno abre su sala. Para que no se queden
// esperando los dos, el de la sala más nueva se pasa a la más vieja.
async function revisarBusqueda() {
  if (!buscando.value || !duelo.soyAnfitrion || duelo.estado !== 'sala' || rivalPresente.value) return

  const otra = salasAbiertas.value.find((x) =>
    x.buscando &&
    x.tamano === duelo.tamano &&
    (x.creada < miCreada || (x.creada === miCreada && x.codigo < duelo.codigo))
  )

  if (!otra) return

  await salirDelDuelo({ seguirBuscando: true })
  entrarASala(otra.codigo, false)
}

// ── La carrera ───────────────────────────────────────────────────

function empezarRonda(nuevaRonda) {
  if (nuevaRonda) {
    // Tableros nuevos: Vue los vuelve a crear y cada uno avisa cuando está listo
    listos.clear()
    ronda.value++
  }

  tableroPendiente = null
  oficial.value = null
  rivalPidioRevancha.value = false
  pediRevancha.value = false
  duelo.empezarCuenta(repartirTablero)
}

// Cuando la cuenta llega a cero, los dos reciben la misma mezcla.
function repartirTablero() {
  misJugadas = []
  misFichas = []
  tableroPendiente = tableroServidor?.length === duelo.tamano * duelo.tamano
    ? [...tableroServidor]
    : mezclar(duelo.tamano, movimientosMezclaDe(duelo.tamano), azarConSemilla(semilla))

  for (const id of ids.value) {
    if (listos.has(id)) enviarTablero(id)
  }
}

function enviarTablero(id) {
  gameEvents.emit(GAME_EVENTS.PUZZLE_START, {
    jugadorId: id,
    tablero: [...tableroPendiente],
    permiteReiniciar: false
  })
}

async function empezar() {
  if (empezando) return
  empezando = true

  try {
    semilla = nuevaSemilla()
    dueloId = null
    tableroServidor = null

    // Con dos cuentas, Supabase reparte el tablero y mide el tiempo
    if (cuentaParaRanking.value) {
      try {
        const datos = await crearDuelo(duelo.tamano)
        dueloId = datos.duelo_id
        tableroServidor = datos.tablero
      } catch (e) {
        avisar('yo', 'Este duelo no contará para el ranking')
        console.warn('No se pudo crear el duelo en Supabase:', e.message)
      }
    }

    if (enLinea.value) {
      sala?.enviar('empezar', {
        semilla,
        tamano: duelo.tamano,
        batalla: duelo.batalla,
        imagen: imagenCarrera.value,
        dueloId,
        tablero: tableroServidor
      })
    }

    empezarRonda(duelo.estado === 'terminado')
  } finally {
    empezando = false
  }
}

function pedirRevancha() {
  pediRevancha.value = true
  sala?.enviar('pedir-revancha')
}

function avisarFin() {
  for (const id of ids.value) {
    gameEvents.emit(GAME_EVENTS.MATCH_OVER, { jugadorId: id, gano: id === duelo.ganador })
  }
}

// ── Lo que avisa Phaser ──────────────────────────────────────────

function tableroListo(datos) {
  if (!datos.listoParaDuelo || !ids.value.includes(datos.jugadorId)) return

  listos.add(datos.jugadorId)

  // Si la carrera ya empezó (el tablero tardó en cargar), recibe la mezcla ahora
  if (tableroPendiente && duelo.estado === 'jugando') enviarTablero(datos.jugadorId)
}

function tableroPreparado(datos) {
  duelo.actualizarEnLugar(datos.jugadorId, datos.enLugar)
}

function fichaMovida(datos) {
  if (!ids.value.includes(datos.jugadorId)) return

  duelo.registrarMovimiento(datos.jugadorId, datos.enLugar)

  if (enLinea.value && datos.jugadorId === 'yo' && duelo.estado === 'jugando' && !duelo.jugadores.yo?.termino) {
    misJugadas.push(datos.desde)
    misFichas.push(datos.ficha)
    sala?.enviar('movida', { desde: datos.desde })
  }
}

function tableroResuelto(datos) {
  const id = datos.jugadorId

  // El tablero del rival se arma solo al repetir sus jugadas: su resultado
  // llega por la red con su propio tiempo, no se cuenta aquí.
  if (!ids.value.includes(id) || id === 'rival' || duelo.estado !== 'jugando') return

  const tiempo = duelo.tiempoActual()
  const movimientos = duelo.jugadores[id].movimientos

  if (enLinea.value) sala?.enviar('resuelto', { tiempoMs: tiempo, movimientos, jugadas: misJugadas })
  if (enLinea.value && dueloId) guardarEnServidor(dueloId)

  duelo.registrarResultado(id, tiempo, movimientos)
  avisarFin()
}

// Supabase repite mis jugadas y decide quién llegó primero: eso es lo que
// cuenta para el ranking de duelos y las monedas.
async function guardarEnServidor(id) {
  try {
    const resultado = await finalizarDuelo(id, [...misFichas])
    if (dueloId === id) oficial.value = resultado
  } catch (e) {
    if (dueloId === id) oficial.value = { error: e.message || 'No se pudo guardar.' }
  }
}

// Modo batalla: completar una fila manda niebla al rival. Si la fila
// bloqueó un ataque que venía, no manda otro (se gasta en defender).
function filaCompletada(datos) {
  const id = datos.jugadorId

  if (!duelo.batalla || duelo.estado !== 'jugando' || !ids.value.includes(id) || id === 'rival') return

  if (datos.bloqueoAtaque) {
    avisar(id, '¡Bloqueaste la niebla!')
    return
  }

  avisar(id, '¡Niebla enviada!')

  if (enLinea.value) sala?.enviar('ataque')
  else mandarAtaque(otroJugador(id))
}

function ataqueResuelto(datos) {
  const id = datos.jugadorId

  if (!ids.value.includes(id) || id === 'rival') return

  if (enLinea.value) {
    sala?.enviar('ataque-resuelto', { bloqueado: datos.bloqueado })
  } else if (!datos.bloqueado) {
    avisar(otroJugador(id), 'La niebla le pegó')
  }
}

const OYENTES = [
  [GAME_EVENTS.ROW_COMPLETED, filaCompletada],
  [GAME_EVENTS.ATTACK_RESOLVED, ataqueResuelto],
  [GAME_EVENTS.START_REQUESTED, tableroListo],
  [GAME_EVENTS.BOARD_READY, tableroPreparado],
  [GAME_EVENTS.TILE_MOVED, fichaMovida],
  [GAME_EVENTS.PUZZLE_SOLVED, tableroResuelto]
]

// ── Lo que llega del rival por la red ────────────────────────────

function recibirMensaje(mensaje) {
  switch (mensaje.tipo) {
    case 'empezar': {
      semilla = mensaje.semilla
      const cambiaTamano = mensaje.tamano !== duelo.tamano

      if (cambiaTamano) listos.clear()
      duelo.tamano = mensaje.tamano
      duelo.batalla = mensaje.batalla === true
      const cambiaImagen = adoptarImagen(mensaje.imagen)

      // Duelo que cuenta: el tablero viene de Supabase y me anoto en él
      dueloId = typeof mensaje.dueloId === 'string' ? mensaje.dueloId : null
      tableroServidor = Array.isArray(mensaje.tablero) ? mensaje.tablero : null

      if (dueloId && auth.autenticado) {
        const id = dueloId
        unirseDuelo(id).catch(() => {
          if (dueloId === id) dueloId = null
          avisar('yo', 'Este duelo no contará para el ranking')
        })
      } else {
        dueloId = null
      }
      empezarRonda(duelo.estado === 'terminado' || cambiaTamano || cambiaImagen)
      break
    }

    case 'movida':
      gameEvents.emit(GAME_EVENTS.REMOTE_MOVE, { jugadorId: 'rival', desde: mensaje.desde })
      break

    case 'resuelto': {
      if (!['jugando', 'terminado'].includes(duelo.estado) || duelo.jugadores.rival?.termino) return

      // No se le cree a ciegas: se repiten sus jugadas y se compara su tiempo
      // con el que pasó aquí desde la salida.
      const revision = revisarResultado({
        tablero: tableroPendiente,
        tamano: duelo.tamano,
        jugadas: mensaje.jugadas,
        tiempoMs: mensaje.tiempoMs,
        tiempoVistoMs: duelo.tiempoDesdeSalida(),
        toleranciaMs: configBatalla.toleranciaMs
      })

      if (!revision.valido) {
        avisar('rival', 'Su resultado no se pudo comprobar')
        return
      }

      if (revision.corregido) avisar('rival', 'Se usó el tiempo medido aquí')

      duelo.registrarResultado('rival', revision.tiempoMs, revision.movimientos)
      avisarFin()
      break
    }

    case 'ataque':
      if (duelo.batalla && duelo.estado === 'jugando') {
        avisar('yo', '¡Te mandaron niebla!')
        mandarAtaque('yo')
      }
      break

    case 'ataque-resuelto':
      avisar('rival', mensaje.bloqueado ? 'Bloqueó tu niebla' : 'La niebla le pegó')
      break

    case 'pedir-revancha':
      rivalPidioRevancha.value = true
      break
  }
}

function cambioEnSala(lista, id) {
  miId.value = id
  enSala.value = lista

  const miPuesto = lista.findIndex((p) => p.id === id)

  // Solo caben dos: si entré tercero, salgo
  if (miPuesto >= 2) {
    // Con «Buscar rival», si otro llegó primero se busca otra sala
    if (buscando.value && reintentos < 3) {
      reintentos++
      salirDelDuelo({ seguirBuscando: true }).then(buscarRival)
      return
    }

    error.value = 'Esa sala ya tiene dos jugadores.'
    salirDelDuelo()
    return
  }

  const rival = lista.find((p) => p.id !== id)

  // El invitado juega en el tamaño que eligió el anfitrión
  if (
    rival?.anfitrion &&
    !duelo.soyAnfitrion &&
    duelo.estado === 'sala' &&
    Number.isInteger(rival.tamano) &&
    rival.tamano !== duelo.tamano
  ) {
    listos.clear()
    duelo.tamano = rival.tamano
  }

  if (rival?.anfitrion && !duelo.soyAnfitrion && duelo.estado === 'sala') {
    adoptarImagen(rival.imagen)
  }

  // La sala sale de la vitrina cuando se llena y vuelve si el rival se va
  if (rival) retirarDeVitrina()
  else if (duelo.soyAnfitrion && duelo.estado === 'sala') anotarEnVitrina()

  // Con «Buscar rival» el duelo empieza solo cuando llega alguien
  if (rival && buscando.value && duelo.soyAnfitrion && duelo.estado === 'sala') {
    setTimeout(() => {
      if (buscando.value && rivalPresente.value && duelo.estado === 'sala') empezar()
    }, 1200)
  }

  rivalConCuenta.value = rival?.conCuenta === true

  if (rival) {
    duelo.renombrar('rival', rival.nombre)
  } else if (['cuenta', 'jugando'].includes(duelo.estado)) {
    duelo.ganarPorAbandono('yo')
    avisarFin()
  }
}

onMounted(() => {
  for (const [evento, oyente] of OYENTES) gameEvents.on(evento, oyente)
  conectarVitrina()
})

onBeforeUnmount(() => {
  for (const [evento, oyente] of OYENTES) gameEvents.off(evento, oyente)
  salirDelDuelo()
  if (urlFoto) URL.revokeObjectURL(urlFoto)
  vitrina?.cerrar()
  vitrina = null
})
</script>

<template>
  <main class="duelo">
    <header class="duelo-cabeza">
      <RouterLink v-if="duelo.estado === 'lobby'" to="/" class="duelo-volver">
        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 12H5" /><path d="m12 19-7-7 7-7" /></svg>
        Menú
      </RouterLink>
      <button v-else type="button" class="duelo-volver" @click="salirDelDuelo">
        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 12H5" /><path d="m12 19-7-7 7-7" /></svg>
        Salir del duelo
      </button>

      <h1>Duelo 1 contra 1</h1>

      <span class="duelo-cabeza-dato">
        {{ duelo.tamano }}×{{ duelo.tamano }}
        <template v-if="enLinea && duelo.codigo"> · sala {{ duelo.codigo }}</template>
      </span>
    </header>

    <!-- ── Lobby: elegir cómo jugar ─────────────────────────── -->
    <section v-if="duelo.estado === 'lobby'" class="lobby" aria-labelledby="lobby-titulo">
      <div class="lobby-intro">
        <h2 id="lobby-titulo">La misma mezcla para los dos. Gana el primero que ordena su tablero.</h2>

        <div class="lobby-tamano">
          <span id="duelo-tamano" class="etiqueta">Tamaño</span>
          <div class="lobby-tamanos" role="group" aria-labelledby="duelo-tamano">
            <button
              v-for="nivel in game.dificultadesValidas"
              :key="nivel.id"
              type="button"
              :class="{ elegido: duelo.tamano === nivel.filas }"
              :aria-pressed="duelo.tamano === nivel.filas"
              @click="duelo.tamano = nivel.filas"
            >
              <span class="lobby-tam">{{ nivel.filas }}×{{ nivel.columnas }}</span>
              <span>{{ nivel.nombre }}</span>
            </button>
          </div>
        </div>
      </div>

      <div class="lobby-imagen">
        <span id="duelo-imagen" class="etiqueta">
          Imagen · <span class="lobby-imagen-nombre">{{ nombreImagen }}</span>
        </span>
        <div class="lobby-imagenes" role="group" aria-labelledby="duelo-imagen">
          <button
            v-for="opcion in opcionesImagen"
            :key="opcion.id"
            type="button"
            class="lobby-miniatura"
            :class="{ elegido: imagenElegida === opcion.id }"
            :aria-pressed="imagenElegida === opcion.id"
            :aria-label="opcion.nombre"
            :title="opcion.nombre"
            @click="duelo.imagen = opcion.id"
          >
            <MiniaturaImagen
              :tipo="opcion.tipo"
              :lamina="opcion.lamina"
              :foto="opcion.tipo === 'foto' ? game.foto : null"
            />
          </button>
        </div>
        <p class="lobby-nota">
          {{
            imagenElegida === 'foto'
              ? 'Tu foto se usa en la misma pantalla. En línea se juega con números, porque tu rival no la tiene.'
              : 'En línea, los dos juegan con la imagen que elige quien crea la sala.'
          }}
        </p>
      </div>

      <label class="lobby-batalla">
        <input v-model="duelo.batalla" type="checkbox">
        <span>
          <strong>Modo batalla</strong>
          Cada fila que completas le manda «niebla» a tu rival: sus fichas
          se ven lisas por {{ configBatalla.nieblaMs / 1000 }} segundos. Se bloquea
          completando una fila durante el aviso.
        </span>
      </label>

      <div class="lobby-opciones">
        <section class="lobby-opcion" aria-labelledby="op-local">
          <h3 id="op-local">En la misma pantalla</h3>
          <p>
            Jugador 1 con <kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd>,
            jugador 2 con las flechas. También se puede tocar cada tablero.
            No necesita internet.
          </p>
          <button type="button" class="btn btn-outline btn-block" @click="jugarLocal">
            Jugar aquí
          </button>
        </section>

        <section class="lobby-opcion" aria-labelledby="op-linea">
          <h3 id="op-linea">En línea</h3>

          <template v-if="duelosDisponibles">
            <label class="campo">
              Tu nombre
              <input
                v-model="nombre"
                type="text"
                maxlength="18"
                autocomplete="nickname"
                placeholder="Cómo te verá tu rival"
              >
            </label>

            <button
              type="button"
              class="btn btn-primary btn-block"
              :disabled="conectando"
              @click="buscarRival"
            >
              {{ conectando && buscando ? 'Buscando...' : 'Buscar rival' }}
            </button>
            <p class="lobby-ayuda">
              Te junta con alguien que esté esperando en {{ duelo.tamano }}×{{ duelo.tamano }}.
              Si no hay nadie, abre una sala pública y el duelo empieza solo cuando llega alguien.
            </p>

            <div class="lobby-crear">
              <button
                type="button"
                class="btn btn-outline btn-block"
                :disabled="conectando"
                @click="crearSala"
              >
                {{ conectando && !buscando ? 'Conectando...' : 'Crear sala' }}
              </button>
              <label class="lobby-check">
                <input v-model="salaPublica" type="checkbox">
                Que aparezca en «Salas abiertas»
              </label>
            </div>

            <form class="lobby-unirse" @submit.prevent="unirse">
              <label class="campo">
                O únete con un código
                <input
                  v-model="codigoEscrito"
                  type="text"
                  maxlength="6"
                  autocomplete="off"
                  autocapitalize="characters"
                  placeholder="KRTA"
                  class="campo-codigo"
                >
              </label>
              <button type="submit" class="btn btn-outline" :disabled="conectando">
                Unirse
              </button>
            </form>
          </template>

          <p v-else>
            Esta copia del juego no tiene Supabase configurado, así que el duelo
            en línea no está disponible. Juega en la misma pantalla.
          </p>
        </section>
      </div>

      <section v-if="duelosDisponibles" class="lobby-salas" aria-labelledby="salas-titulo">
        <h3 id="salas-titulo">Salas abiertas</h3>

        <p v-if="!salasAbiertas.length" class="lobby-ayuda">
          No hay nadie esperando ahora. Busca rival o crea una sala, y aparecerá aquí para los demás.
        </p>

        <ul v-else class="salas-lista">
          <li v-for="libre in salasAbiertas" :key="libre.codigo">
            <MiniaturaImagen
              :tipo="laminaPorId(libre.imagen) ? 'lamina' : 'numeros'"
              :lamina="laminaPorId(libre.imagen)"
            />
            <span class="salas-datos">
              <strong>{{ libre.nombre }}</strong>
              <span>
                {{ libre.tamano }}×{{ libre.tamano }}
                · {{ libre.batalla ? 'modo batalla' : 'carrera simple' }}
                <template v-if="libre.buscando"> · busca rival</template>
              </span>
            </span>
            <button
              type="button"
              class="btn btn-outline"
              :disabled="conectando"
              @click="unirseA(libre)"
            >
              Unirse
            </button>
          </li>
        </ul>
      </section>

      <p v-if="error" class="duelo-error" role="alert">{{ error }}</p>
    </section>

    <!-- ── Sala, carrera y resultado ───────────────────────── -->
    <template v-else>
      <div class="carrera-barra" aria-live="polite">
        <template v-if="duelo.estado === 'sala'">
          <template v-if="enLinea">
            <div class="sala-codigo">
              <span class="etiqueta">Código de la sala</span>
              <div class="sala-letras" aria-hidden="true">
                <span v-for="(letra, i) in duelo.codigo" :key="i" class="tipo">{{ letra }}</span>
              </div>
              <span class="sr-solo">{{ duelo.codigo.split('').join(' ') }}</span>
              <button type="button" class="enlace" @click="copiarCodigo">
                {{ copiado ? 'Copiado' : 'Copiar código' }}
              </button>
            </div>

            <div class="sala-estado">
              <p v-if="!rivalPresente">
                {{
                  duelo.soyAnfitrion && buscando
                    ? 'Buscando rival... Tu sala está en «Salas abiertas». Cuando alguien entre, el duelo empieza solo.'
                    : duelo.soyAnfitrion && salaPublica
                    ? 'Tu sala aparece en «Salas abiertas». También puedes pasarle el código a alguien.'
                    : duelo.soyAnfitrion
                    ? 'Pásale el código a tu rival. Cuando entre, aparece aquí.'
                    : anfitrionEnSala
                      ? 'Conectando con el anfitrión...'
                      : 'Nadie creó esta sala todavía. Revisa el código o espera.'
                }}
              </p>
              <p v-else-if="!duelo.soyAnfitrion">
                Entraste a la sala de {{ duelo.jugadores.rival?.nombre }}.
                El duelo empieza cuando el anfitrión lo diga.
              </p>
              <p v-else>
                {{ duelo.jugadores.rival?.nombre }} ya está en la sala.
              </p>
              <p v-if="rivalPresente" class="sala-cuenta">
                {{
                  cuentaParaRanking
                    ? 'Los dos tienen cuenta: este duelo cuenta para el ranking y el ganador recibe monedas.'
                    : 'No cuenta para el ranking: para eso los dos necesitan entrar con su cuenta.'
                }}
              </p>

              <button
                v-if="duelo.soyAnfitrion"
                type="button"
                class="btn btn-primary"
                :disabled="!rivalPresente"
                @click="empezar"
              >
                Empezar duelo
              </button>
            </div>
          </template>

          <div v-else class="sala-estado">
            <p>Cuando los dos estén listos, empiecen. La cuenta regresiva es igual para ambos.</p>
            <button type="button" class="btn btn-primary" @click="empezar">
              Empezar duelo
            </button>
          </div>
        </template>

        <div v-else class="carrera-reloj">
          <span class="etiqueta">
            {{ duelo.estado === 'terminado' ? 'Tiempo del ganador' : 'Tiempo de carrera' }}
          </span>
          <strong class="cifra">{{ duelo.tiempoFormateado }}</strong>
        </div>
      </div>

      <div class="carrera" :class="{ 'en-linea': enLinea }">
        <section
          v-for="id in ids"
          :key="id"
          class="carrera-lado"
          :class="{ rival: id === 'rival', gano: duelo.ganador === id, perdio: duelo.ganador && duelo.ganador !== id }"
          :aria-label="duelo.jugadores[id]?.nombre"
        >
          <div class="lado-cabeza">
            <div class="lado-nombre">
              <strong>{{ duelo.jugadores[id]?.nombre }}</strong>
              <span v-if="id === 'yo'" class="lado-tu">tú</span>
              <span v-if="avisos[id]" class="lado-aviso" role="status">{{ avisos[id] }}</span>
              <span v-else-if="AYUDA_TECLAS[id]" class="lado-teclas">
                <kbd v-for="t in AYUDA_TECLAS[id]" :key="t">{{ t }}</kbd>
              </span>
            </div>

            <dl class="lado-datos">
              <div>
                <dt>Mov.</dt>
                <dd>{{ duelo.jugadores[id]?.movimientos ?? 0 }}</dd>
              </div>
              <div v-if="haySerie">
                <dt>Victorias</dt>
                <dd>{{ duelo.serie[id] ?? 0 }}</dd>
              </div>
            </dl>
          </div>

          <div
            class="lado-progreso"
            role="progressbar"
            :aria-valuenow="duelo.jugadores[id]?.enLugar ?? 0"
            aria-valuemin="0"
            :aria-valuemax="duelo.totalFichas"
            :aria-label="`Fichas en su lugar de ${duelo.jugadores[id]?.nombre}`"
          >
            <span :style="{ width: `${((duelo.jugadores[id]?.enLugar ?? 0) / duelo.totalFichas) * 100}%` }"></span>
          </div>

          <TableroPhaser
            :key="`${id}-${duelo.tamano}-${imagenCarrera}-${ronda}`"
            :jugador-id="id"
            :tamano="duelo.tamano"
            :teclas="TECLAS[id]"
            :solo-mirar="id === 'rival'"
            :sonido="id !== 'rival' && game.sonido"
            :lamina="laminaCarrera"
            :imagen-url="urlFotoCarrera"
            :etiqueta="`Tablero de ${duelo.jugadores[id]?.nombre}`"
          />
        </section>

        <div v-if="duelo.estado === 'cuenta'" class="carrera-cuenta" aria-live="assertive">
          <span :key="duelo.cuenta">{{ duelo.cuenta }}</span>
        </div>

        <section
          v-if="duelo.estado === 'terminado'"
          class="resultado"
          aria-labelledby="resultado-titulo"
        >
          <span class="etiqueta">
            {{ duelo.motivo === 'abandono' ? 'Tu rival salió' : 'Fin de la carrera' }}
          </span>
          <h2 id="resultado-titulo">{{ textoGanador() }}</h2>

          <dl class="resultado-tabla">
            <div v-for="id in ids" :key="id">
              <dt>{{ duelo.jugadores[id]?.nombre }}</dt>
              <dd>
                {{
                  duelo.jugadores[id]?.termino
                    ? `${formatearTiempoDuelo(duelo.jugadores[id].tiempoMs)} · ${duelo.jugadores[id].movimientos} mov`
                    : 'sin terminar'
                }}
              </dd>
            </div>
          </dl>

          <p class="resultado-serie">
            Serie: {{ ids.map((id) => duelo.serie[id] ?? 0).join(' – ') }}
          </p>

          <p v-if="oficial" class="resultado-oficial" role="status">
            {{
              oficial.error
                ? `No quedó guardado para el ranking: ${oficial.error}`
                : oficial.gano
                  ? `Guardado en el ranking de duelos: ganaste${oficial.monedas_ganadas > 0 ? ` · +${oficial.monedas_ganadas} monedas` : ' (ya llegaste al límite de monedas de hoy)'}`
                  : 'Guardado en el ranking de duelos: tu rival llegó primero al servidor.'
            }}
          </p>

          <div class="resultado-acciones">
            <template v-if="!enLinea || duelo.soyAnfitrion">
              <p v-if="rivalPidioRevancha" class="resultado-aviso">
                {{ duelo.jugadores.rival?.nombre }} quiere la revancha.
              </p>
              <button
                type="button"
                class="btn btn-primary btn-block"
                :disabled="enLinea && !rivalPresente"
                @click="empezar"
              >
                Revancha
              </button>
            </template>

            <template v-else>
              <button
                type="button"
                class="btn btn-primary btn-block"
                :disabled="pediRevancha || !rivalPresente"
                @click="pedirRevancha"
              >
                {{ pediRevancha ? 'Esperando al anfitrión...' : 'Pedir revancha' }}
              </button>
            </template>

            <button type="button" class="btn btn-outline btn-block" @click="salirDelDuelo">
              Salir del duelo
            </button>
          </div>
        </section>
      </div>

      <p v-if="error" class="duelo-error" role="alert">{{ error }}</p>
    </template>
  </main>
</template>

<style scoped>
.duelo {
  max-width: 1280px;
  margin: 0 auto;
  padding: 0 64px 48px;
}

.duelo-cabeza {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  align-items: center;
  gap: 16px;
  min-height: 64px;
  border-bottom: 1px solid var(--linea);
}

.duelo-cabeza h1 {
  justify-self: center;
  margin: 0;
  font-family: var(--fuente-tipo);
  font-size: 22px;
  font-weight: 400;
  white-space: nowrap;
}

.duelo-cabeza-dato {
  justify-self: end;
  font-size: 15px;
  color: var(--tinta-3);
}

.duelo-volver {
  justify-self: start;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  min-height: 44px;
  padding: 0;
  border: 0;
  background: none;
  color: var(--tinta);
  font-weight: 500;
  text-decoration: none;
}

.duelo-volver:hover {
  text-decoration: underline;
  text-underline-offset: 3px;
}

.etiqueta {
  display: block;
  font-size: 13px;
  font-weight: 600;
  letter-spacing: 2px;
  text-transform: uppercase;
  color: var(--tinta-3);
}

.cifra {
  font-family: var(--fuente-tipo);
  font-weight: 400;
  font-variant-numeric: tabular-nums;
}

.enlace {
  min-height: 44px;
  padding: 0;
  border: 0;
  background: none;
  color: var(--tinta);
  font-weight: 600;
  text-decoration: underline;
  text-underline-offset: 3px;
}

.sr-solo {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip: rect(0 0 0 0);
}

/* ── Lobby ── */

.lobby {
  display: flex;
  flex-direction: column;
  gap: 32px;
  padding-top: 40px;
}

.lobby-intro {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  justify-content: space-between;
  gap: 24px 48px;
}

.lobby-intro h2 {
  flex: 1 1 420px;
  max-width: 620px;
  margin: 0;
  font-size: 30px;
  font-weight: 600;
  line-height: 1.25;
}

.lobby-tamano {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.lobby-tamanos {
  display: flex;
  gap: 10px;
}

.lobby-tamanos button {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  min-width: 96px;
  padding: 12px 14px;
  border: 1px solid var(--linea);
  border-radius: 8px;
  background: transparent;
  color: var(--tinta);
  font-size: 14px;
  font-weight: 600;
  text-align: left;
}

.lobby-tamanos button.elegido {
  border: 2px solid var(--tinta);
  padding: 11px 13px;
  background: var(--papel-claro);
}

.lobby-tam {
  font-family: var(--fuente-tipo);
  font-size: 24px;
  font-weight: 400;
}

.resultado-oficial,
.sala-cuenta {
  margin: 0;
  font-size: 14px;
  color: var(--tinta-2);
}

.lobby-ayuda {
  margin: 0;
  font-size: 14px;
  line-height: 1.5;
  color: var(--tinta-3);
}

.lobby-crear {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.lobby-check {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 14px;
  color: var(--tinta-2);
}

.lobby-salas {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding-top: 24px;
  border-top: 1px solid var(--linea);
}

.lobby-salas h3 {
  margin: 0;
  font-family: var(--fuente-tipo);
  font-size: 22px;
  font-weight: 400;
}

.salas-lista {
  display: flex;
  flex-direction: column;
  margin: 0;
  padding: 0;
  list-style: none;
}

.salas-lista li {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 10px 0;
  border-bottom: 1px solid var(--linea);
}

.salas-datos {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-width: 0;
  font-size: 14px;
  color: var(--tinta-3);
}

.salas-datos strong {
  overflow: hidden;
  font-size: 16px;
  color: var(--tinta);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.lobby-imagen {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.lobby-imagen-nombre {
  font-weight: 400;
  color: var(--tinta-3);
}

.lobby-imagenes {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.lobby-miniatura {
  padding: 3px;
  border: 1px solid var(--linea);
  border-radius: 9px;
  background: transparent;
  line-height: 0;
}

.lobby-miniatura:hover {
  border-color: var(--tinta-3);
}

.lobby-miniatura.elegido {
  padding: 2px;
  border: 2px solid var(--tinta);
}

.lobby-nota {
  margin: 0;
  max-width: 620px;
  font-size: 14px;
  color: var(--tinta-3);
}

.lobby-batalla {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  max-width: 720px;
  font-size: 15px;
  line-height: 1.55;
  color: var(--tinta-2);
  cursor: pointer;
}

.lobby-batalla input {
  width: 20px;
  height: 20px;
  margin-top: 2px;
  accent-color: var(--tinta);
}

.lobby-batalla strong {
  display: block;
  color: var(--tinta);
}

.lado-aviso {
  padding: 3px 10px;
  border-radius: 20px;
  background: var(--tinta);
  color: var(--papel);
  font-size: 13px;
  font-weight: 600;
}

.lobby-opciones {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  border-top: 1px solid var(--linea);
}

.lobby-opcion {
  display: flex;
  flex-direction: column;
  gap: 16px;
  padding: 28px 40px 8px 0;
}

.lobby-opcion + .lobby-opcion {
  padding: 28px 0 8px 40px;
  border-left: 1px solid var(--linea);
}

.lobby-opcion h3 {
  margin: 0;
  font-family: var(--fuente-tipo);
  font-size: 26px;
  font-weight: 400;
}

.lobby-opcion p {
  margin: 0;
  font-size: 15px;
  line-height: 1.6;
  color: var(--tinta-2);
}

.lobby-opcion kbd {
  margin-right: 2px;
}

.lobby-opcion > .btn {
  margin-top: auto;
}

.campo {
  display: flex;
  flex-direction: column;
  gap: 6px;
  font-size: 14px;
  font-weight: 600;
  color: var(--tinta-2);
}

.campo input {
  min-height: 48px;
  padding: 0 14px;
  border: 1px solid var(--linea);
  border-radius: 8px;
  background: var(--papel-claro);
  color: var(--tinta);
  font: inherit;
  font-weight: 500;
}

.campo input:focus {
  outline: 2px solid var(--tinta);
  outline-offset: 1px;
}

.campo-codigo::placeholder {
  color: var(--tinta-3);
  opacity: .5;
}

.campo-codigo {
  font-family: var(--fuente-tipo) !important;
  font-size: 20px !important;
  letter-spacing: 6px;
  text-transform: uppercase;
}

.lobby-unirse {
  display: flex;
  align-items: flex-end;
  gap: 10px;
  padding-top: 16px;
  border-top: 1px solid var(--linea);
}

.lobby-unirse .campo {
  flex: 1;
  min-width: 0;
}

.campo input {
  width: 100%;
  box-sizing: border-box;
}

.duelo-error {
  margin: 16px 0 0;
  color: #9b2c1c;
  font-size: 15px;
}

/* ── Barra de la carrera ── */

.carrera-barra {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 20px 40px;
  min-height: 112px;
  padding: 20px 0;
  border-bottom: 1px solid var(--linea);
}

.sala-codigo {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px 20px;
}

.sala-codigo .etiqueta {
  flex-basis: 100%;
}

.sala-letras {
  --tipo: 56px;
  display: flex;
  gap: 8px;
}

.sala-estado {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 16px 24px;
  margin-left: auto;
}

.sala-estado p {
  max-width: 380px;
  margin: 0;
  font-size: 15px;
  line-height: 1.5;
  color: var(--tinta-2);
}

.carrera-reloj {
  display: flex;
  align-items: baseline;
  gap: 16px;
  margin: 0 auto;
}

.carrera-reloj .cifra {
  font-size: 44px;
}

/* ── Los dos tableros ── */

.carrera {
  position: relative;
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 48px;
  padding-top: 28px;
}

.carrera.en-linea {
  grid-template-columns: minmax(0, 1.55fr) minmax(0, 1fr);
  align-items: start;
}

.carrera-lado {
  display: flex;
  flex-direction: column;
  gap: 12px;
  min-width: 0;
  transition: opacity .3s;
}

.carrera-lado.perdio {
  opacity: .7;
}

.lado-cabeza {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
}

.lado-nombre {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  min-width: 0;
  font-size: 18px;
}

.lado-nombre strong {
  overflow-wrap: anywhere;
}

.lado-tu {
  padding: 2px 8px;
  border: 1px solid var(--linea);
  border-radius: 20px;
  font-size: 12px;
  color: var(--tinta-3);
}

.lado-teclas kbd {
  margin-right: 2px;
}

.lado-datos {
  display: flex;
  gap: 20px;
  margin: 0;
  font-variant-numeric: tabular-nums;
}

.lado-datos div {
  display: flex;
  align-items: baseline;
  gap: 6px;
}

.lado-datos dt {
  font-size: 13px;
  color: var(--tinta-3);
}

.lado-datos dd {
  margin: 0;
  font-family: var(--fuente-tipo);
  font-size: 24px;
}

.lado-progreso {
  height: 8px;
  border-radius: 4px;
  background: var(--papel-hundido);
  overflow: hidden;
}

.lado-progreso span {
  display: block;
  height: 100%;
  background: var(--tinta);
  transition: width .2s;
}

.carrera-lado.gano .lado-progreso span {
  background: var(--salvia);
}

/* Cuenta regresiva gigante, como un tipo de madera */

.carrera-cuenta {
  position: absolute;
  inset: 0;
  z-index: 5;
  display: grid;
  place-items: center;
  pointer-events: none;
}

.carrera-cuenta span {
  display: grid;
  place-items: center;
  width: 180px;
  height: 180px;
  border-radius: 16px;
  background-color: var(--arce);
  background-image: var(--madera);
  box-shadow: var(--relieve), 0 30px 60px rgba(34, 26, 20, .35);
  font-family: var(--fuente-tipo);
  font-size: 120px;
  color: var(--tinta);
  animation: golpe .45s ease-out;
}

@keyframes golpe {
  from {
    transform: scale(1.35);
    opacity: 0;
  }
}

/* Resultado */

.resultado {
  position: absolute;
  top: 120px;
  left: 50%;
  z-index: 6;
  width: min(380px, 92%);
  transform: translateX(-50%);
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding: 28px;
  border: 1px solid var(--linea);
  border-radius: 12px;
  background: var(--papel);
  box-shadow: 0 24px 60px rgba(34, 26, 20, .28);
}

.resultado h2 {
  margin: 0;
  font-family: var(--fuente-tipo);
  font-size: 34px;
  font-weight: 400;
  line-height: 1.1;
}

.resultado-tabla {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin: 0;
  padding-top: 12px;
  border-top: 1px solid var(--linea);
  font-size: 15px;
  font-variant-numeric: tabular-nums;
}

.resultado-tabla div {
  display: flex;
  justify-content: space-between;
  gap: 12px;
}

.resultado-tabla dt {
  color: var(--tinta-2);
}

.resultado-tabla dd {
  margin: 0;
  font-weight: 600;
}

.resultado-serie,
.resultado-aviso {
  margin: 0;
  font-size: 14px;
  color: var(--tinta-2);
}

.resultado-aviso {
  color: var(--ocre);
  font-weight: 600;
}

.resultado-acciones {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

@media (max-width: 900px) {
  .duelo {
    padding: 0 16px 32px;
  }

  .duelo-cabeza {
    grid-template-columns: auto 1fr;
  }

  .duelo-cabeza h1 {
    justify-self: end;
    font-size: 18px;
  }

  .duelo-cabeza-dato {
    display: none;
  }

  .lobby-opciones,
  .carrera,
  .carrera.en-linea {
    grid-template-columns: minmax(0, 1fr);
  }

  .lobby-opcion,
  .lobby-opcion + .lobby-opcion {
    padding: 24px 0 8px;
    border-left: 0;
  }

  .lobby-opcion + .lobby-opcion {
    border-top: 1px solid var(--linea);
  }

  .lobby-intro h2 {
    font-size: 24px;
  }

  .sala-letras {
    --tipo: 46px;
  }

  .carrera {
    gap: 28px;
  }

  /* En línea, el tablero del rival va chico arriba del propio */
  .carrera.en-linea .rival {
    order: -1;
    width: 55%;
  }

  .resultado {
    position: fixed;
    top: auto;
    bottom: 16px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .carrera-cuenta span {
    animation: none;
  }
}
</style>
