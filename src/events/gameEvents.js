
import Phaser from 'phaser'

// Único puente entre Vue y Phaser. Phaser no lee Pinia y Vue no toca
// sprites: todo lo que uno le avisa al otro pasa por aquí.
export const gameEvents = new Phaser.Events.EventEmitter()

export const GAME_EVENTS = {
  // Phaser → Vue
  START_REQUESTED: 'start-requested', // { jugadorId }  el jugador tocó «Empezar»
  BOARD_READY: 'board-ready',         // { jugadorId, tipo, tamano, conImagen, enLugar }
  TILE_MOVED: 'tile-moved',           // { jugadorId, ficha, desde, hasta, enLugar }
  PUZZLE_SOLVED: 'puzzle-solved',     // { jugadorId, tamano, resuelto }

  // Vue → Phaser
  PUZZLE_START: 'puzzle-start',       // { jugadorId, tablero, permiteReiniciar }
  START_FAILED: 'start-failed',       // { jugadorId }  no se pudo preparar la ronda
  GAME_RESTART: 'game-restart',       // { jugadorId }  volver a la mezcla inicial
  NUMBERS_TOGGLED: 'numbers-toggled', // { jugadorId, visible }  números sobre la imagen
  PREVIEW_TOGGLED: 'preview-toggled', // { jugadorId, visible }  ver la imagen armada
  SOUND_TOGGLED: 'sound-toggled'      // { jugadorId, activo }
}
