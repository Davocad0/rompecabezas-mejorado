<script setup>
import { ref, computed, onMounted, onBeforeUnmount } from 'vue'
import { useRouter } from 'vue-router'
import Phaser from 'phaser'

import BootScene from '../scenes/BootScene.js'
import MenuScene from '../scenes/MenuScene.js'
import PuzzleScene from '../scenes/PuzzleScene.js'
import WinScene from '../scenes/WinScene.js'
import { gameEvents, GAME_EVENTS } from '../events/gameEvents.js'
import { useGameStore } from '../stores/gameStore.js'
import { useAuthStore } from '../stores/authStore.js'
import { formatearTiempo } from '../utils/records.js'
import { calcularPuntos } from '../utils/puntuacion.js'
import {
  iniciarRonda,
  finalizarRonda,
  abandonarRonda
} from '../services/monedasService.js'
import { obtenerImagenParaJugar } from '../services/imagenesService.js'
import { mezclar } from '../utils/puzzle.js'
import SaldoMonedas from '../components/SaldoMonedas.vue'

const router = useRouter()
const store = useGameStore()
const auth = useAuthStore()
const contenedor = ref(null)
const conImagen = ref(false)
const enLugar = ref(0)
const totalFichas = computed(() => store.tamano * store.tamano - 1)

// La ronda pasa por Supabase solo si la dificultad cuenta para el
// ranking y hay una cuenta; el invitado siempre mezcla en el navegador.
const usaServidor = computed(() =>
  store.esDificultadCompetitiva && auth.autenticado
)
const JUGADOR_ID = 'p1'

const puntosGanados = ref(0)
const monedasGanadas = ref(0)
const guardando = ref(false)
const guardado = ref(false)
const errorGuardado = ref('')
const errorInicio = ref('')
const cargandoInicio = ref(false)
const cargandoMezcla = ref(false)
const versionMonedas = ref(0)

let juego = null
let observador = null
let numeroRonda = 0
let rondaId = null
let historialMovimientos = []
let desmontado = false

// ── Oyentes de eventos que manda Phaser ──────────────────────────

function tableroPreparado(datos) {
  if (datos.jugadorId !== JUGADOR_ID) return

  if (
    store.esCompetitivo &&
    (store.estado === 'jugando' || store.estado === 'ganado')
  ) {
    return
  }

  conImagen.value = datos.conImagen === true
  enLugar.value = datos.enLugar ?? 0
  numeroRonda++
  historialMovimientos = []
  puntosGanados.value = 0
  monedasGanadas.value = 0
  guardando.value = false
  guardado.value = false
  errorGuardado.value = ''
  store.iniciarPartida()
}

function fichaMovida(datos) {
  if (
    datos.jugadorId !== JUGADOR_ID ||
    store.estado !== 'jugando'
  ) {
    return
  }

  historialMovimientos.push(datos.ficha)
  enLugar.value = datos.enLugar ?? enLugar.value
  store.registrarMovimiento()
}

function inicioPedido(datos) {
  if (datos.jugadorId !== JUGADOR_ID) return

  prepararTablero({ inicial: true })
}

function rompecabezasResuelto(datos) {
  if (
    datos.jugadorId !== JUGADOR_ID ||
    store.estado !== 'jugando'
  ) {
    return
  }

  store.registrarVictoria()

  // Los puntos de cada dificultad salen de puzzles.json.
  puntosGanados.value = store.dificultadActual?.puntuacion
    ? calcularPuntos(
        store.tamano,
        store.movimientos,
        store.segundos
      )
    : 0

  if (store.esCompetitivo) {
    guardarResultado()
  }
}

const OYENTES = [
  [GAME_EVENTS.START_REQUESTED, inicioPedido],
  [GAME_EVENTS.BOARD_READY, tableroPreparado],
  [GAME_EVENTS.TILE_MOVED, fichaMovida],
  [GAME_EVENTS.PUZZLE_SOLVED, rompecabezasResuelto]
]

// ── Guardar la victoria en Supabase ──────────────────────────────

async function guardarResultado() {
  if (
    store.estado !== 'ganado' ||
    !rondaId ||
    guardando.value ||
    guardado.value
  ) {
    return
  }

  const idActual = rondaId
  const rondaActual = numeroRonda
  const movimientosActuales = [...historialMovimientos]

  guardando.value = true
  errorGuardado.value = ''

  try {
    const resultado = await finalizarRonda(
      idActual,
      movimientosActuales
    )

    if (
      desmontado ||
      rondaId !== idActual ||
      numeroRonda !== rondaActual
    ) {
      return
    }

    monedasGanadas.value = resultado.monedas_ganadas
    guardado.value = true

    if (store.esCompetitivo) {
      puntosGanados.value = resultado.puntos
    }

    store.segundos = resultado.segundos
    store.movimientos = resultado.movimientos

    const minutos = Math.floor(resultado.segundos / 60)
    const resto = resultado.segundos % 60

    store.resultado = {
      ...store.resultado,
      dificultad: store.dificultad,
      movimientos: resultado.movimientos,
      tiempo: `${String(minutos).padStart(2, '0')}:${String(resto).padStart(2, '0')}`
    }

    versionMonedas.value++
  } catch (error) {
    if (
      !desmontado &&
      rondaId === idActual &&
      numeroRonda === rondaActual
    ) {
      errorGuardado.value =
        error.message || 'No se pudo validar esta partida.'
    }
  } finally {
    if (
      !desmontado &&
      rondaId === idActual &&
      numeroRonda === rondaActual
    ) {
      guardando.value = false
    }
  }
}

// ── Pedidos de Vue a Phaser ──────────────────────────────────────

function reiniciar() {
  if (
    !store.puedeReiniciar ||
    guardando.value ||
    cargandoMezcla.value
  ) {
    return
  }

  if (store.estado === 'ganado') {
    prepararTablero()
    return
  }

  gameEvents.emit(GAME_EVENTS.GAME_RESTART, {
    jugadorId: JUGADOR_ID
  })
}

// Consigue un tablero mezclado (de Supabase si la dificultad cuenta
// para el ranking, o local si no) y se lo manda a Phaser.
// «inicial» es el primer tablero, pedido desde la portada de Phaser.
async function prepararTablero({ inicial = false } = {}) {
  if (
    (!inicial && !store.puedeMezclar) ||
    guardando.value ||
    cargandoMezcla.value
  ) {
    return
  }

  if (inicial && store.estado !== 'menu') return

  cargandoMezcla.value = true
  errorGuardado.value = ''
  errorInicio.value = ''

  try {
    let tablero

    if (usaServidor.value) {
      const ronda = await iniciarRonda(
        store.modo,
        store.tamano
      )

      if (desmontado) {
        await abandonarRonda(ronda.ronda_id)
        return
      }

      rondaId = ronda.ronda_id
      tablero = ronda.tablero
    } else {
      rondaId = null
      tablero = mezclar(store.tamano, store.movimientosMezcla)
    }

    gameEvents.emit(GAME_EVENTS.PUZZLE_START, {
      jugadorId: JUGADOR_ID,
      tablero,
      permiteReiniciar: store.puedeReiniciar
    })
  } catch (error) {
    if (!desmontado) {
      const mensaje = error.message || 'No se pudo generar una mezcla.'

      if (inicial) {
        errorInicio.value = mensaje
        gameEvents.emit(GAME_EVENTS.START_FAILED, {
          jugadorId: JUGADOR_ID
        })
      } else {
        errorGuardado.value = mensaje
      }
    }
  } finally {
    cargandoMezcla.value = false
  }
}

// ── Crear y destruir el juego de Phaser ──────────────────────────

function crearJuego(imagenUrl = null) {
  if (desmontado || !contenedor.value) return

  const instancia = new Phaser.Game({
    type: Phaser.AUTO,
    parent: contenedor.value,
    backgroundColor: '#090e1e',
    scale: {
      mode: Phaser.Scale.FIT,
      autoCenter: Phaser.Scale.CENTER_BOTH,
      width: 600,
      height: 600
    },
    scene: [BootScene, MenuScene, PuzzleScene, WinScene],
    callbacks: {
      // Datos fijos de esta partida para las escenas (no es Pinia:
      // es el almacén interno de Phaser y no cambia mientras se juega).
      // preBoot corre antes de que arranque cualquier escena.
      preBoot: (game) => {
        game.registry.set('config', {
          tamano: store.tamano,
          jugadorId: JUGADOR_ID,
          imagenUrl,
          mostrarNumeros: store.mostrarNumeros,
          sonido: store.sonido
        })
      }
    }
  })

  juego = instancia

  if (typeof ResizeObserver !== 'undefined') {
    observador = new ResizeObserver(() => {
      if (juego === instancia) {
        instancia.scale.refresh()
      }
    })

    observador.observe(contenedor.value)
  }
}

async function prepararJuego() {
  if (cargandoInicio.value || juego) return

  cargandoInicio.value = true
  errorInicio.value = ''

  try {
    const imagenUrl = auth.autenticado
      ? await obtenerImagenParaJugar().catch(() => null)
      : null

    crearJuego(imagenUrl)
  } catch (error) {
    if (!desmontado) {
      errorInicio.value =
        error.message || 'No se pudo iniciar la partida.'
    }
  } finally {
    cargandoInicio.value = false
  }
}

// ── Ajustes que Vue le avisa a Phaser ────────────────────────────

function alternarNumeros() {
  store.cambiarMostrarNumeros()
  gameEvents.emit(GAME_EVENTS.NUMBERS_TOGGLED, {
    jugadorId: JUGADOR_ID,
    visible: store.mostrarNumeros
  })
}

function alternarSonido() {
  store.cambiarSonido()
  gameEvents.emit(GAME_EVENTS.SOUND_TOGGLED, {
    jugadorId: JUGADOR_ID,
    activo: store.sonido
  })
}

function verImagen(visible) {
  gameEvents.emit(GAME_EVENTS.PREVIEW_TOGGLED, {
    jugadorId: JUGADOR_ID,
    visible
  })
}

function reintentarInicio() {
  if (juego) {
    prepararTablero({ inicial: true })
  } else {
    prepararJuego()
  }
}

onMounted(() => {
  for (const [evento, oyente] of OYENTES) {
    gameEvents.on(evento, oyente)
  }

  prepararJuego()
})

onBeforeUnmount(() => {
  desmontado = true

  // Una ronda de Supabase sin terminar se abandona al salir.
  const rondaAbierta = rondaId && store.estado !== 'ganado'

  observador?.disconnect()

  for (const [evento, oyente] of OYENTES) {
    gameEvents.off(evento, oyente)
  }

  if (rondaAbierta) {
    abandonarRonda(rondaId).catch(() => {})
  }

  store.volverAlMenu()

  juego?.destroy(true)
  juego = null
})
</script>

<template>
  <main class="partida">
    <header class="partida-barra">
      <RouterLink to="/" class="partida-volver">
        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 12H5" /><path d="m12 19-7-7 7-7" /></svg>
        Menú
      </RouterLink>

      <h1 class="partida-titulo">
        {{ store.tamano }}×{{ store.tamano }} · {{ store.dificultadActual?.nombre ?? '' }}
        <span>· {{ store.esCompetitivo ? 'Competitivo' : 'Casual' }}</span>
      </h1>

      <div class="partida-ajustes">
        <SaldoMonedas
          v-if="auth.autenticado"
          :key="versionMonedas"
        />

        <button
          type="button"
          class="partida-icono"
          :aria-pressed="store.sonido"
          :aria-label="store.sonido ? 'Sonido activado' : 'Sonido desactivado'"
          :title="store.sonido ? 'Silenciar' : 'Activar sonido'"
          @click="alternarSonido"
        >
          <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M11 5 6 9H2v6h4l5 4V5z" />
            <template v-if="store.sonido">
              <path d="M15.5 8.5a5 5 0 0 1 0 7" />
              <path d="M19 5a10 10 0 0 1 0 14" />
            </template>
            <path v-else d="m16 9 6 6M22 9l-6 6" />
          </svg>
        </button>

        <button
          v-if="conImagen"
          type="button"
          class="partida-icono"
          :aria-pressed="store.mostrarNumeros"
          :aria-label="store.mostrarNumeros ? 'Ocultar números sobre la imagen' : 'Mostrar números sobre la imagen'"
          :title="store.mostrarNumeros ? 'Ocultar números' : 'Mostrar números'"
          @click="alternarNumeros"
        >
          <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
            <path d="M4 9h16M4 15h16M10 3 8 21M16 3l-2 18" />
            <path v-if="!store.mostrarNumeros" d="M3 3l18 18" />
          </svg>
        </button>
      </div>
    </header>

    <div class="partida-grid">
      <!-- 2 y 3: marcador arriba a la izquierda, donde empieza la lectura -->
      <section class="partida-marcador" aria-label="Marcador">
        <div class="partida-cifras">
          <div>
            <span class="etiqueta">Movimientos</span>
            <strong class="cifra">{{ store.movimientos }}</strong>
          </div>

          <div>
            <span class="etiqueta">Tiempo</span>
            <strong class="cifra">{{ store.tiempoFormateado }}</strong>
          </div>
        </div>

        <dl class="partida-datos">
          <div v-if="store.estado !== 'menu'">
            <dt><span class="punto" aria-hidden="true"></span>En su lugar</dt>
            <dd>{{ enLugar }} de {{ totalFichas }}</dd>
          </div>

          <div>
            <dt>Tu récord</dt>
            <dd>
              {{
                store.recordActual
                  ? `${store.recordActual.menosMovimientos} · ${formatearTiempo(store.recordActual.mejorTiempo)}`
                  : 'Sin récord'
              }}
            </dd>
          </div>

          <div v-if="puntosGanados > 0">
            <dt>Puntos</dt>
            <dd>{{ puntosGanados }}</dd>
          </div>
        </dl>
      </section>

      <!-- 1: el tablero, lo más grande y con más contraste -->
      <section class="partida-tablero" aria-label="Tablero">
        <div ref="contenedor" class="canvas-host"></div>

        <p v-if="cargandoInicio" class="partida-nota">
          Preparando el tablero...
        </p>

        <div v-else-if="errorInicio" class="partida-error" role="alert">
          <p>{{ errorInicio }}</p>
          <button type="button" class="btn btn-outline" @click="reintentarInicio">
            Reintentar
          </button>
        </div>

        <p v-else-if="store.estado === 'menu'" class="partida-nota">
          Mira cómo debe quedar y toca «Empezar». El tiempo corre desde ahí.
        </p>

        <p
          v-if="errorGuardado && store.estado !== 'ganado'"
          class="partida-error"
          role="alert"
        >
          {{ errorGuardado }}
        </p>
      </section>

      <!-- 4 y 5: herramientas, o el resultado cuando se gana -->
      <section
        v-if="store.estado === 'ganado'"
        class="partida-lado partida-victoria"
        aria-labelledby="victoria-titulo"
        aria-live="polite"
      >
        <span class="etiqueta">Resuelto</span>
        <h2 id="victoria-titulo">¡Lo lograste!</h2>

        <dl class="partida-datos">
          <div>
            <dt>Movimientos</dt>
            <dd>{{ store.resultado?.movimientos }}</dd>
          </div>
          <div>
            <dt>Tiempo</dt>
            <dd>{{ store.resultado?.tiempo }}</dd>
          </div>
          <div v-if="puntosGanados > 0">
            <dt>{{ store.esCompetitivo ? 'Puntos competitivos' : 'Puntos de práctica' }}</dt>
            <dd>{{ puntosGanados }}</dd>
          </div>
        </dl>

        <p
          v-if="store.resultado?.nuevoRecordMovimientos || store.resultado?.nuevoRecordTiempo"
          class="partida-record"
        >
          ★ Nuevo récord de
          {{
            store.resultado.nuevoRecordMovimientos && store.resultado.nuevoRecordTiempo
              ? 'movimientos y tiempo'
              : store.resultado.nuevoRecordMovimientos
                ? 'movimientos'
                : 'tiempo'
          }}
        </p>

        <p v-if="guardando" class="partida-estado">
          Validando la victoria...
        </p>

        <template v-else-if="guardado">
          <p class="partida-estado bien">
            {{
              monedasGanadas > 0
                ? `+${monedasGanadas} monedas en tu saldo.`
                : 'Sin monedas extra por el límite de recompensas.'
            }}
          </p>
          <p v-if="store.esCompetitivo" class="partida-estado bien">
            Resultado guardado en el ranking.
          </p>
        </template>

        <div v-else-if="errorGuardado" class="partida-error" role="alert">
          <p>{{ errorGuardado }}</p>
          <button type="button" class="btn btn-outline" @click="guardarResultado">
            Reintentar validación
          </button>
        </div>

        <p v-else-if="auth.esInvitado" class="partida-estado">
          Con una cuenta, cada victoria da monedas y puede entrar al ranking.
        </p>

        <div class="partida-acciones">
          <button
            v-if="!store.esCompetitivo"
            type="button"
            class="btn btn-primary btn-block"
            :disabled="cargandoMezcla || guardando"
            @click="reiniciar"
          >
            {{ cargandoMezcla ? 'Mezclando...' : 'Nueva partida' }}
          </button>

          <button
            v-if="auth.autenticado"
            type="button"
            class="btn btn-block"
            :class="store.esCompetitivo ? 'btn-primary' : 'btn-outline'"
            @click="router.push('/ranking')"
          >
            Ver clasificación
          </button>

          <RouterLink v-else to="/login" class="enlace">
            Crear una cuenta
          </RouterLink>
        </div>
      </section>

      <section
        v-else
        class="partida-lado"
        aria-label="Herramientas"
      >
        <button
          type="button"
          class="herramienta"
          :disabled="store.estado !== 'jugando'"
          @pointerdown.prevent="verImagen(true)"
          @pointerup="verImagen(false)"
          @pointerleave="verImagen(false)"
          @pointercancel="verImagen(false)"
          @keydown.space.prevent="verImagen(true)"
          @keyup.space="verImagen(false)"
        >
          <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></svg>
          <span class="herramienta-nombre">Ver la meta</span>
          <span class="herramienta-extra">mantener</span>
          <kbd>V</kbd>
        </button>

        <template v-if="!store.esCompetitivo">
          <button
            type="button"
            class="herramienta"
            :disabled="cargandoMezcla || guardando || cargandoInicio || store.estado === 'menu'"
            @click="reiniciar"
          >
            <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 3-6.7L3 8" /><path d="M3 3v5h5" /></svg>
            <span class="herramienta-nombre">Volver a la mezcla inicial</span>
          </button>

          <button
            type="button"
            class="btn btn-outline btn-block partida-mezcla"
            :disabled="cargandoMezcla || guardando || cargandoInicio || store.estado === 'menu'"
            @click="prepararTablero()"
          >
            {{ cargandoMezcla ? 'Mezclando...' : 'Nueva mezcla' }}
          </button>
        </template>

        <p v-else class="partida-nota-lado">
          En competitivo no hay reinicios ni mezclas: cada movimiento cuenta.
          Si sales, la ronda se pierde.
        </p>
      </section>
    </div>

    <p class="partida-ayuda">
      Toca una ficha, desliza o usa las flechas del teclado.
    </p>
  </main>
</template>

<style scoped>
.partida {
  max-width: 1280px;
  margin: 0 auto;
  padding: 0 64px 32px;
}

.partida-barra {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  align-items: center;
  gap: 16px;
  min-height: 64px;
  border-bottom: 1px solid var(--linea);
}

.partida-volver {
  justify-self: start;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  min-height: 44px;
  color: var(--tinta);
  font-weight: 500;
  text-decoration: none;
}

.partida-volver:hover {
  text-decoration: underline;
  text-underline-offset: 3px;
}

.partida-titulo {
  justify-self: center;
  margin: 0;
  font-family: var(--fuente-texto);
  font-size: 17px;
  font-weight: 600;
  white-space: nowrap;
}

.partida-titulo span {
  font-weight: 400;
  color: var(--tinta-3);
}

.partida-ajustes {
  justify-self: end;
  display: flex;
  align-items: center;
  gap: 4px;
}

.partida-icono {
  width: 44px;
  height: 44px;
  display: grid;
  place-items: center;
  border: 1px solid transparent;
  border-radius: 8px;
  background: transparent;
  color: var(--tinta);
}

.partida-icono:hover {
  border-color: var(--linea);
  background: var(--papel-claro);
}

.partida-grid {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  justify-content: center;
  gap: 32px 64px;
  padding-top: 36px;
}

.etiqueta {
  display: block;
  font-size: 13px;
  font-weight: 600;
  letter-spacing: 2px;
  text-transform: uppercase;
  color: var(--tinta-3);
}

/* Marcador */

.partida-marcador {
  flex: 1 1 180px;
  max-width: 220px;
  display: flex;
  flex-direction: column;
  gap: 24px;
  padding-top: 8px;
}

.partida-cifras {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.cifra {
  display: block;
  font-family: var(--fuente-tipo);
  font-size: 40px;
  font-weight: 400;
  line-height: 1.15;
  font-variant-numeric: tabular-nums;
}

.partida-datos {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin: 0;
  padding-top: 18px;
  border-top: 1px solid var(--linea);
  font-size: 15px;
  font-variant-numeric: tabular-nums;
}

.partida-datos div {
  display: flex;
  justify-content: space-between;
  gap: 12px;
}

.partida-datos dt {
  display: flex;
  align-items: center;
  gap: 8px;
  color: var(--tinta-2);
}

.partida-datos dd {
  margin: 0;
  font-weight: 600;
}

.punto {
  width: 9px;
  height: 9px;
  border-radius: 50%;
  background: var(--bermellon);
}

/* Tablero */

.partida-tablero {
  flex: 0 1 560px;
  min-width: 0;
}

.canvas-host {
  width: 100%;
  aspect-ratio: 1;
  min-height: 0;
  border: 0;
  border-radius: 0;
  background: transparent;
  box-shadow: none;
}

.partida-nota,
.partida-ayuda {
  margin: 14px 0 0;
  text-align: center;
  font-size: 14px;
  color: var(--tinta-3);
}

.partida-ayuda {
  margin-top: 8px;
}

.partida-error {
  margin: 14px 0 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
  color: #9b2c1c;
  font-size: 14px;
  text-align: center;
}

.partida-error p {
  margin: 0;
}

/* Herramientas y victoria */

.partida-lado {
  flex: 1 1 220px;
  max-width: 260px;
  display: flex;
  flex-direction: column;
}

.herramienta {
  display: flex;
  align-items: center;
  gap: 14px;
  min-height: 56px;
  padding: 0 4px;
  border: 0;
  border-bottom: 1px solid var(--linea);
  background: transparent;
  color: var(--tinta);
  font-size: 16px;
  font-weight: 500;
  text-align: left;
  user-select: none;
  -webkit-user-select: none;
  touch-action: none;
}

.herramienta:first-child {
  border-top: 1px solid var(--linea);
}

.herramienta:hover:not(:disabled) {
  background: var(--papel-claro);
}

.herramienta:disabled {
  color: var(--tinta-3);
  opacity: 1;
}

.herramienta-nombre {
  flex: 1;
}

.herramienta-extra {
  font-size: 13px;
  color: var(--tinta-3);
}

.partida-mezcla {
  margin-top: 24px;
}

.partida-nota-lado {
  margin: 18px 0 0;
  font-size: 14px;
  line-height: 1.55;
  color: var(--tinta-2);
}

.partida-victoria {
  gap: 14px;
}

.partida-victoria h2 {
  margin: 0;
  font-family: var(--fuente-tipo);
  font-size: 32px;
  font-weight: 400;
  line-height: 1.1;
}

.partida-victoria .partida-datos {
  padding-top: 14px;
}

.partida-record {
  margin: 0;
  padding: 10px 12px;
  border: 1px solid rgba(138, 95, 18, .4);
  border-radius: 8px;
  background: rgba(138, 95, 18, .08);
  color: var(--ocre);
  font-size: 14px;
  font-weight: 600;
}

.partida-estado {
  margin: 0;
  font-size: 14px;
  line-height: 1.5;
  color: var(--tinta-2);
}

.partida-estado.bien {
  color: var(--salvia);
}

.partida-acciones {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin-top: 8px;
}

.enlace {
  align-self: center;
  min-height: 44px;
  display: inline-flex;
  align-items: center;
  color: var(--tinta);
  font-weight: 600;
  text-decoration: underline;
  text-underline-offset: 3px;
}

@media (max-width: 1020px) {
  .partida-marcador,
  .partida-lado {
    max-width: 560px;
    flex-basis: 100%;
  }

  .partida-marcador {
    order: -1;
    flex-direction: row;
    flex-wrap: wrap;
    align-items: flex-end;
    justify-content: space-between;
    gap: 12px 24px;
    padding-top: 0;
  }

  .partida-cifras {
    flex-direction: row;
    gap: 28px;
  }

  .partida-datos {
    flex: 1 1 200px;
    padding-top: 0;
    border-top: 0;
  }
}

@media (max-width: 760px) {
  .partida {
    padding: 0 16px 24px;
  }

  .partida-barra {
    grid-template-columns: auto 1fr auto;
  }

  .partida-titulo {
    font-size: 15px;
  }

  .partida-titulo span {
    display: none;
  }

  .partida-grid {
    padding-top: 18px;
    gap: 20px;
  }

  .cifra {
    font-size: 30px;
  }
}
</style>
