
import Phaser from 'phaser'

// Único puente entre Vue y Phaser. Phaser no lee Pinia y Vue no toca
// sprites: todo lo que uno le avisa al otro pasa por aquí.
// Cada evento lleva jugadorId, así en el duelo cada tablero solo hace
// caso a lo suyo ('p1' y 'p2' en la misma pantalla; 'yo' y 'rival' en línea).
export const gameEvents = new Phaser.Events.EventEmitter()

export const GAME_EVENTS = {
  // Phaser → Vue
  START_REQUESTED: 'start-requested', // { jugadorId, listoParaDuelo? }  tocó «Empezar» (o, en el duelo, el tablero ya puede recibir la mezcla)
  BOARD_READY: 'board-ready',         // { jugadorId, tipo, tamano, conImagen, enLugar }
  TILE_MOVED: 'tile-moved',           // { jugadorId, ficha, desde, hasta, enLugar }
  PUZZLE_SOLVED: 'puzzle-solved',     // { jugadorId, tamano, resuelto }
  ROW_COMPLETED: 'row-completed',     // { jugadorId, fila, bloqueoAtaque }  completó una fila en su lugar
  ATTACK_RESOLVED: 'attack-resolved', // { jugadorId, bloqueado }  el ataque recibido se bloqueó o pegó

  // Vue → Phaser
  PUZZLE_START: 'puzzle-start',       // { jugadorId, tablero, permiteReiniciar }
  START_FAILED: 'start-failed',       // { jugadorId }  no se pudo preparar la ronda
  GAME_RESTART: 'game-restart',       // { jugadorId }  volver a la mezcla inicial
  NUMBERS_TOGGLED: 'numbers-toggled', // { jugadorId, visible }  números sobre la imagen
  PREVIEW_TOGGLED: 'preview-toggled', // { jugadorId, visible }  ver la imagen armada
  SOUND_TOGGLED: 'sound-toggled',     // { jugadorId, activo }

  // Vue → Phaser, solo en el duelo
  REMOTE_MOVE: 'remote-move',         // { jugadorId, desde }  jugada del rival en línea
  MATCH_OVER: 'match-over',           // { jugadorId, gano }  se terminó la carrera
  ATTACK_INCOMING: 'attack-incoming'  // { jugadorId, avisoMs, nieblaMs }  modo batalla: niebla en camino
}
