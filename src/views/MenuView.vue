<script setup>
import { ref, computed, onMounted, onBeforeUnmount } from 'vue'
import { useRouter } from 'vue-router'
import { useGameStore } from '../stores/gameStore.js'
import { useAuthStore } from '../stores/authStore.js'
import { formatearTiempo } from '../utils/records.js'
import SaldoMonedas from '../components/SaldoMonedas.vue'

const router = useRouter()
const store = useGameStore()
const auth = useAuthStore()

// Un invitado no puede jugar en competitivo (no hay cuenta para el ranking).
if (auth.esInvitado) {
  store.seleccionarModo('casual')
}

const mostrarInstrucciones = ref(false)

const descripcionModo = computed(() => {
  if (store.modo === 'competitivo') {
    return 'Sin reinicios ni mezclas. Tu resultado entra al ranking y da más monedas.'
  }

  return auth.esInvitado
    ? 'Reinicia y mezcla cuando quieras. Para el ranking necesitas una cuenta.'
    : 'Reinicia y mezcla cuando quieras. No suma al ranking.'
})

function recordDe(nivel) {
  return store.records[nivel.filas] ?? null
}

function jugar() {
  router.push('/jugar')
}

// Enter empieza la partida; Escape cierra la guía.
function alPulsarTecla(evento) {
  if (evento.key === 'Escape' && mostrarInstrucciones.value) {
    mostrarInstrucciones.value = false
    return
  }

  const etiqueta = evento.target?.tagName

  if (
    evento.key === 'Enter' &&
    !mostrarInstrucciones.value &&
    !['BUTTON', 'A', 'INPUT', 'TEXTAREA', 'SELECT'].includes(etiqueta)
  ) {
    jugar()
  }
}

onMounted(() => window.addEventListener('keydown', alPulsarTecla))
onBeforeUnmount(() => window.removeEventListener('keydown', alPulsarTecla))
</script>

<template>
  <main class="menu">
    <div class="menu-grid">
      <section class="menu-intro" aria-label="Presentación">
        <div class="menu-logo" aria-hidden="true">
          <div class="menu-fila">
            <span
              v-for="(letra, i) in 'SLIDE'"
              :key="`a${i}`"
              class="tipo"
            >{{ letra }}</span>
          </div>

          <div class="menu-fila">
            <span
              v-for="(letra, i) in 'PUZZL'"
              :key="`b${i}`"
              class="tipo"
            >{{ letra }}</span>
            <span class="tipo-hueco"></span>
            <span class="tipo menu-tipo-suelto">E</span>
          </div>
        </div>

        <h1 class="menu-frase">
          Ordena los tipos de madera con la menor cantidad de movimientos.
        </h1>

        <section class="menu-records" aria-labelledby="records-titulo">
          <div class="menu-records-cabeza">
            <h2 id="records-titulo" class="etiqueta">
              Tus récords en este navegador
            </h2>

            <button
              type="button"
              class="enlace"
              @click="mostrarInstrucciones = true"
            >
              Cómo se juega
            </button>
          </div>

          <table class="menu-tabla">
            <thead>
              <tr>
                <th scope="col">Tablero</th>
                <th scope="col">Menos movimientos</th>
                <th scope="col">Mejor tiempo</th>
              </tr>
            </thead>

            <tbody>
              <tr
                v-for="nivel in store.dificultadesValidas"
                :key="nivel.id"
              >
                <th scope="row">
                  {{ nivel.filas }}×{{ nivel.columnas }}
                  <span>{{ nivel.nombre }}</span>
                </th>
                <td>{{ recordDe(nivel)?.menosMovimientos ?? '—' }}</td>
                <td>
                  {{
                    recordDe(nivel)
                      ? formatearTiempo(recordDe(nivel).mejorTiempo)
                      : '—'
                  }}
                </td>
              </tr>
            </tbody>
          </table>
        </section>
      </section>

      <section class="menu-nueva" aria-labelledby="nueva-titulo">
        <div class="menu-nueva-cabeza">
          <h2 id="nueva-titulo" class="etiqueta">Nueva partida</h2>
          <SaldoMonedas v-if="auth.autenticado" />
        </div>

        <div class="menu-grupo">
          <span id="tamano-titulo" class="menu-subtitulo">Tamaño</span>

          <div
            class="menu-tamanos"
            role="group"
            aria-labelledby="tamano-titulo"
          >
            <button
              v-for="nivel in store.dificultadesValidas"
              :key="nivel.id"
              type="button"
              class="menu-tamano"
              :class="{ elegido: store.dificultad === nivel.id }"
              :aria-pressed="store.dificultad === nivel.id"
              @click="store.seleccionarDificultad(nivel.id)"
            >
              <span class="menu-tamano-numero">
                {{ nivel.filas }}×{{ nivel.columnas }}
              </span>
              <span class="menu-tamano-nombre">{{ nivel.nombre }}</span>
              <span class="menu-tamano-record">
                {{
                  recordDe(nivel)
                    ? `Récord ${recordDe(nivel).menosMovimientos} mov`
                    : 'Sin récord'
                }}
              </span>
            </button>
          </div>
        </div>

        <div class="menu-grupo">
          <span id="modo-titulo" class="menu-subtitulo">Modo</span>

          <div
            class="menu-modos"
            role="group"
            aria-labelledby="modo-titulo"
          >
            <button
              type="button"
              :class="{ elegido: store.modo === 'casual' }"
              :aria-pressed="store.modo === 'casual'"
              @click="store.seleccionarModo('casual')"
            >
              Casual
            </button>

            <button
              type="button"
              :class="{ elegido: store.modo === 'competitivo' }"
              :aria-pressed="store.modo === 'competitivo'"
              :disabled="!store.esDificultadCompetitiva || auth.esInvitado"
              :title="
                auth.esInvitado
                  ? 'Necesitas una cuenta para el ranking'
                  : !store.esDificultadCompetitiva
                    ? 'Este tamaño no tiene ranking'
                    : ''
              "
              @click="store.seleccionarModo('competitivo')"
            >
              Competitivo
            </button>
          </div>

          <p class="menu-modo-texto">{{ descripcionModo }}</p>
        </div>

        <button
          type="button"
          class="menu-empezar"
          @click="jugar"
        >
          Empezar partida
          <kbd>Enter</kbd>
        </button>
      </section>
    </div>

    <div
      v-if="mostrarInstrucciones"
      class="guia-fondo"
      @click.self="mostrarInstrucciones = false"
    >
      <section
        class="guia"
        role="dialog"
        aria-modal="true"
        aria-labelledby="guia-titulo"
      >
        <div class="guia-cabeza">
          <h2 id="guia-titulo">Cómo se juega</h2>

          <button
            type="button"
            class="guia-cerrar"
            aria-label="Cerrar la guía"
            @click="mostrarInstrucciones = false"
          >
            <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18" /></svg>
          </button>
        </div>

        <p class="guia-texto">
          Ordena las fichas del 1 en adelante y deja el espacio vacío
          al final. Si elegiste una imagen en la tienda, cada ficha
          lleva su trozo de la imagen.
        </p>

        <ol class="guia-pasos">
          <li>
            <span class="tipo" aria-hidden="true">1</span>
            <p><b>Toca una ficha</b> junto al espacio vacío. Si está en su misma fila o columna, se deslizan todas las del medio.</p>
          </li>
          <li>
            <span class="tipo" aria-hidden="true">2</span>
            <p><b>Desliza el dedo</b> sobre el tablero o usa las <kbd>←</kbd> <kbd>↑</kbd> <kbd>→</kbd> <kbd>↓</kbd>.</p>
          </li>
          <li>
            <span class="tipo" aria-hidden="true">3</span>
            <p><b>Mantén <kbd>V</kbd></b> o el botón «Ver la meta» para ver cómo debe quedar.</p>
          </li>
        </ol>

        <button
          type="button"
          class="btn btn-primary btn-block"
          @click="mostrarInstrucciones = false"
        >
          Entendido
        </button>
      </section>
    </div>
  </main>
</template>

<style scoped>
.menu {
  max-width: 1280px;
  margin: 0 auto;
  padding: 48px 64px 56px;
}

.menu-grid {
  display: flex;
  flex-wrap: wrap;
  align-items: stretch;
  gap: 48px 80px;
}

/* Columna izquierda: logo, frase y récords (lectura en Z: 1, 2 y 6) */

.menu-intro {
  flex: 999 1 540px;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 28px;
}

.menu-logo {
  --tipo: 84px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.menu-fila {
  display: flex;
  align-items: center;
  gap: 10px;
}

.menu-tipo-suelto {
  transform: translate(12px, -4px) rotate(3deg);
  box-shadow:
    inset 0 2px 0 rgba(255, 255, 255, .5),
    inset 0 -4px 0 rgba(110, 66, 30, .35),
    0 6px 0 #6e421e,
    0 16px 22px rgba(20, 10, 4, .3);
}

.menu-frase {
  max-width: 560px;
  margin: 0;
  font-size: 30px;
  font-weight: 600;
  line-height: 1.25;
  letter-spacing: -.2px;
  color: var(--tinta);
}

.etiqueta {
  margin: 0;
  font-family: var(--fuente-texto);
  font-size: 13px;
  font-weight: 600;
  letter-spacing: 2px;
  text-transform: uppercase;
  color: var(--tinta-3);
}

.menu-records {
  margin-top: auto;
  padding-top: 22px;
  border-top: 1px solid var(--linea);
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.menu-records-cabeza {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 16px;
}

.enlace {
  min-height: 44px;
  padding: 0;
  border: 0;
  background: none;
  color: var(--tinta);
  font-size: 15px;
  font-weight: 600;
  text-decoration: underline;
  text-underline-offset: 3px;
}

.menu-tabla {
  width: 100%;
  border-collapse: collapse;
  font-size: 15px;
  font-variant-numeric: tabular-nums;
}

.menu-tabla th,
.menu-tabla td {
  padding: 9px 0;
  border-bottom: 1px solid var(--linea);
  text-align: left;
  color: var(--tinta);
}

.menu-tabla thead th {
  padding-top: 0;
  font-size: 13px;
  font-weight: 500;
  color: var(--tinta-3);
}

.menu-tabla tbody th {
  font-weight: 600;
}

.menu-tabla tbody th span {
  margin-left: 6px;
  font-weight: 400;
  color: var(--tinta-3);
}

/* Columna derecha: decisiones y la acción (lectura en Z: 3, 4 y 5) */

.menu-nueva {
  flex: 1 1 360px;
  display: flex;
  flex-direction: column;
  gap: 26px;
  padding-left: 40px;
  border-left: 1px solid var(--linea);
}

.menu-nueva-cabeza {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  min-height: 44px;
}

.menu-grupo {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.menu-subtitulo {
  font-size: 15px;
  font-weight: 600;
}

.menu-tamanos {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
}

.menu-tamano {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 2px;
  padding: 14px 14px 12px;
  border: 1px solid var(--linea);
  border-radius: 8px;
  background: transparent;
  color: var(--tinta);
  text-align: left;
}

.menu-tamano:hover {
  border-color: var(--tinta-3);
}

.menu-tamano.elegido {
  border: 2px solid var(--tinta);
  padding: 13px 13px 11px;
  background: var(--papel-claro);
}

.menu-tamano-numero {
  font-family: var(--fuente-tipo);
  font-size: 26px;
  line-height: 1.15;
}

.menu-tamano-nombre {
  font-size: 14px;
  font-weight: 600;
}

.menu-tamano-record {
  font-size: 13px;
  color: var(--tinta-3);
  font-variant-numeric: tabular-nums;
}

.menu-modos {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  border: 2px solid var(--tinta);
  border-radius: 8px;
  overflow: hidden;
}

.menu-modos button {
  min-height: 46px;
  border: 0;
  background: transparent;
  color: var(--tinta);
  font-weight: 600;
}

.menu-modos button.elegido {
  background: var(--tinta);
  color: var(--papel);
}

.menu-modos button:disabled {
  color: var(--tinta-3);
  opacity: 1;
}

.menu-modo-texto {
  margin: 0;
  font-size: 14px;
  line-height: 1.5;
  color: var(--tinta-2);
}

.menu-empezar {
  margin-top: auto;
  display: flex;
  align-items: center;
  justify-content: space-between;
  min-height: 60px;
  padding: 0 24px;
  border: 0;
  border-radius: 8px;
  background: var(--bermellon);
  box-shadow: 0 3px 0 var(--bermellon-oscuro);
  color: #fff;
  font-size: 18px;
  font-weight: 700;
  transition: transform .15s, background .15s;
}

.menu-empezar:hover {
  background: #b23a27;
  transform: translateY(-1px);
}

.menu-empezar:active {
  transform: translateY(2px);
  box-shadow: 0 1px 0 var(--bermellon-oscuro);
}

.menu-empezar kbd {
  border: 0;
  background: rgba(255, 255, 255, .18);
  color: #fff;
}

/* Guía «Cómo se juega» */

.guia-fondo {
  position: fixed;
  inset: 0;
  z-index: 50;
  display: grid;
  place-items: center;
  padding: 20px;
  background: rgba(34, 26, 20, .55);
}

.guia {
  width: min(520px, 100%);
  max-height: calc(100vh - 40px);
  overflow-y: auto;
  padding: 32px;
  border-radius: 12px;
  background: var(--papel);
  box-shadow: 0 24px 60px rgba(34, 26, 20, .35);
  color: var(--tinta);
}

.guia-cabeza {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
}

.guia-cabeza h2 {
  margin: 0;
  font-family: var(--fuente-tipo);
  font-weight: 400;
  font-size: 30px;
}

.guia-cerrar {
  width: 44px;
  height: 44px;
  display: grid;
  place-items: center;
  border: 1px solid var(--linea);
  border-radius: 8px;
  background: transparent;
  color: var(--tinta);
}

.guia-texto {
  margin: 14px 0 20px;
  font-size: 16px;
  line-height: 1.55;
  color: var(--tinta-2);
}

.guia-pasos {
  --tipo: 40px;
  display: flex;
  flex-direction: column;
  gap: 16px;
  margin: 0 0 26px;
  padding: 0;
  list-style: none;
}

.guia-pasos li {
  display: flex;
  align-items: flex-start;
  gap: 14px;
}

.guia-pasos p {
  margin: 0;
  font-size: 15px;
  line-height: 1.55;
}

@media (max-width: 760px) {
  .menu {
    padding: 28px 20px 40px;
  }

  .menu-grid {
    flex-direction: column;
    gap: 28px;
  }

  /* En el celular: logo y frase, después la partida, al final los récords */
  .menu-intro {
    display: contents;
  }

  .menu-logo {
    /* 7 tipos tienen que caber en el ancho del celular */
    --tipo: min(42px, calc((100vw - 40px - 36px - 8px) / 7));
    gap: 6px;
    order: 1;
  }

  .menu-fila {
    gap: 6px;
  }

  .menu-tipo-suelto {
    transform: translate(4px, -3px) rotate(3deg);
  }

  .menu-frase {
    order: 2;
    font-size: 24px;
  }

  .menu-nueva {
    order: 3;
    padding-left: 0;
    padding-top: 28px;
    border-left: 0;
    border-top: 1px solid var(--linea);
  }

  .menu-records {
    order: 4;
  }
}

/* Sin teclado (pantallas táctiles) no tiene sentido mostrar «Enter» */
@media (hover: none) {
  .menu-empezar kbd {
    display: none;
  }
}

@media (prefers-reduced-motion: reduce) {
  .menu-empezar,
  .menu-empezar:hover {
    transition: none;
    transform: none;
  }
}
</style>
