// Sonidos del juego, sintetizados con Web Audio (no hay archivos de audio).
// Cada sonido es una lista de notas: [frecuencia inicial, final, duración, onda].
const SONIDOS = {
  mover: { volumen: 0.18, notas: [[520, 330, 0.07, 'triangle']] },
  invalido: { volumen: 0.10, notas: [[150, 110, 0.09, 'square']] },
  fila: { volumen: 0.14, notas: [[660, 660, 0.07, 'triangle'], [880, 880, 0.12, 'triangle']] },
  ataque: { volumen: 0.12, notas: [[220, 160, 0.16, 'sawtooth'], [200, 140, 0.2, 'sawtooth']] },
  bloqueo: { volumen: 0.14, notas: [[520, 780, 0.1, 'square'], [780, 1040, 0.12, 'triangle']] },
  inicio: { volumen: 0.14, notas: [[440, 440, 0.08, 'triangle'], [660, 660, 0.12, 'triangle']] },
  ganar: {
    volumen: 0.16,
    notas: [
      [523, 523, 0.11, 'triangle'],
      [659, 659, 0.11, 'triangle'],
      [784, 784, 0.11, 'triangle'],
      [1047, 1047, 0.32, 'triangle']
    ]
  }
}

export function tocarSonido(scene, nombre) {
  const sonido = SONIDOS[nombre]
  const contexto = scene.sound?.context

  if (!sonido || !contexto || scene.registry.get('sonido') === false) return

  if (contexto.state === 'suspended') {
    contexto.resume().catch(() => {})
  }

  let inicio = contexto.currentTime + 0.01

  for (const [desde, hasta, duracion, onda] of sonido.notas) {
    const oscilador = contexto.createOscillator()
    const volumen = contexto.createGain()

    oscilador.type = onda
    oscilador.frequency.setValueAtTime(desde, inicio)
    oscilador.frequency.exponentialRampToValueAtTime(hasta, inicio + duracion)

    volumen.gain.setValueAtTime(0.0001, inicio)
    volumen.gain.exponentialRampToValueAtTime(sonido.volumen, inicio + 0.01)
    volumen.gain.exponentialRampToValueAtTime(0.0001, inicio + duracion)

    oscilador.connect(volumen).connect(contexto.destination)
    oscilador.start(inicio)
    oscilador.stop(inicio + duracion + 0.02)

    inicio += duracion * 0.9
  }
}
