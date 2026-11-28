<script setup>
import { ref, onMounted, onBeforeUnmount } from 'vue'
import Phaser from 'phaser'

import BootScene from '../scenes/BootScene.js'
import MenuScene from '../scenes/MenuScene.js'
import PuzzleScene from '../scenes/PuzzleScene.js'
import WinScene from '../scenes/WinScene.js'

// Un tablero de Phaser listo para el duelo. Vue no toca nada adentro:
// solo lo crea con sus datos fijos y lo destruye al salir. Todo lo
// demás pasa por gameEvents con este jugadorId.
const props = defineProps({
  jugadorId: { type: String, required: true },
  tamano: { type: Number, required: true },
  // 'ambas', 'wasd', 'flechas' o 'ninguna'
  teclas: { type: String, default: 'ambas' },
  // Tablero del rival en línea: no se toca, solo repite sus jugadas
  soloMirar: { type: Boolean, default: false },
  sonido: { type: Boolean, default: true },
  // Imagen del tablero: una lámina del JSON o la dirección de una foto
  lamina: { type: Object, default: null },
  imagenUrl: { type: String, default: null },
  etiqueta: { type: String, default: 'Tablero' }
})

const contenedor = ref(null)

let juego = null
let observador = null

onMounted(() => {
  const instancia = new Phaser.Game({
    type: Phaser.AUTO,
    parent: contenedor.value,
    backgroundColor: '#f2eadb',
    scale: {
      mode: Phaser.Scale.FIT,
      autoCenter: Phaser.Scale.CENTER_BOTH,
      width: 600,
      height: 600
    },
    scene: [BootScene, MenuScene, PuzzleScene, WinScene],
    callbacks: {
      preBoot: (game) => {
        game.registry.set('config', {
          tamano: props.tamano,
          jugadorId: props.jugadorId,
          imagenUrl: props.imagenUrl,
          lamina: props.lamina,
          mostrarNumeros: true,
          sonido: props.sonido,
          teclas: props.teclas,
          soloMirar: props.soloMirar,
          inicio: 'espera'
        })
      }
    }
  })

  juego = instancia

  if (typeof ResizeObserver !== 'undefined') {
    observador = new ResizeObserver(() => {
      if (juego === instancia) instancia.scale.refresh()
    })
    observador.observe(contenedor.value)
  }
})

onBeforeUnmount(() => {
  observador?.disconnect()
  juego?.destroy(true)
  juego = null
})
</script>

<template>
  <div
    ref="contenedor"
    class="tablero-phaser"
    role="img"
    :aria-label="etiqueta"
  ></div>
</template>

<style scoped>
.tablero-phaser {
  width: 100%;
  aspect-ratio: 1;
}

.tablero-phaser :deep(canvas) {
  display: block;
  max-width: 100%;
  max-height: 100%;
  touch-action: none;
}
</style>
