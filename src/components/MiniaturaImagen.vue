<script setup>
import { ref, onMounted, watch } from 'vue'
import { dibujarLamina } from '../utils/laminas.js'

// Miniatura de una imagen del tablero para el menú. Las láminas se
// dibujan con la misma función que usa Phaser, así se ven iguales.
const props = defineProps({
  tipo: { type: String, required: true }, // 'numeros' | 'lamina' | 'foto' | 'tienda'
  lamina: { type: Object, default: null },
  foto: { type: String, default: null }
})

const lienzo = ref(null)

function dibujar() {
  if (props.tipo !== 'lamina' || !props.lamina || !lienzo.value) return

  const lado = lienzo.value.width
  const g = lienzo.value.getContext('2d')

  g.clearRect(0, 0, lado, lado)
  dibujarLamina(g, lado, props.lamina)
}

onMounted(dibujar)
watch(() => props.lamina, dibujar)
</script>

<template>
  <span class="miniatura" aria-hidden="true">
    <canvas v-if="tipo === 'lamina'" ref="lienzo" width="112" height="112"></canvas>

    <img v-else-if="tipo === 'foto' && foto" :src="foto" alt="">

    <span v-else-if="tipo === 'foto'" class="miniatura-icono">
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8h3l2-3h6l2 3h3v11H4z" /><circle cx="12" cy="13" r="3.5" /></svg>
    </span>

    <span v-else-if="tipo === 'tienda'" class="miniatura-icono">
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9h16l-1 11H5z" /><path d="M9 9V7a3 3 0 0 1 6 0v2" /></svg>
    </span>

    <span v-else class="miniatura-numeros">
      <span v-for="n in 8" :key="n">{{ n }}</span>
    </span>
  </span>
</template>

<style scoped>
.miniatura {
  display: block;
  width: 48px;
  height: 48px;
  overflow: hidden;
  border-radius: 6px;
  background: var(--papel-hundido);
}

.miniatura canvas,
.miniatura img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.miniatura-icono {
  display: grid;
  place-items: center;
  width: 100%;
  height: 100%;
  color: var(--tinta-2);
}

.miniatura-numeros {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 2px;
  width: 100%;
  height: 100%;
  padding: 4px;
  box-sizing: border-box;
  background: var(--nogal);
}

.miniatura-numeros span {
  display: grid;
  place-items: center;
  border-radius: 2px;
  background: var(--arce);
  font-family: var(--fuente-tipo);
  font-size: 10px;
  color: var(--tinta);
}
</style>
