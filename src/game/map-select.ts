// Pure rules for the map select screen (ADR 0014), so unit tests can reach them.
import { MAP_ORDER } from '../constants';
import type { MapId } from '../constants';

/** Cards per row on map select. The six worlds make two rows of three. */
export const MAP_SELECT_COLUMNS = 3;

export type CardMove = 'left' | 'right' | 'up' | 'down';

/** The card selected first: the first world not yet cleared, or the first card when all are. */
export function firstOpenIndex(cleared: readonly MapId[]): number {
  const open = MAP_ORDER.findIndex((m) => !cleared.includes(m));
  return open === -1 ? 0 : open;
}

/** Moves the selection. Left and right wrap within a row, up and down swap between rows. */
export function moveCard(index: number, move: CardMove): number {
  const cols = MAP_SELECT_COLUMNS;
  const row = Math.floor(index / cols);
  const col = index % cols;
  switch (move) {
    case 'left':
      return row * cols + ((col + cols - 1) % cols);
    case 'right':
      return row * cols + ((col + 1) % cols);
    case 'up':
    case 'down': {
      const rows = Math.ceil(MAP_ORDER.length / cols);
      const next = (row + (move === 'down' ? 1 : rows - 1)) % rows;
      return next * cols + col;
    }
  }
}

/** The Game Over choices. King Karrot's arena has no MAP SELECT (decision 2). */
export type GameOverChoice = 'again' | 'select' | 'title';

/** The Game Over choices for a map, in menu order. */
export function gameOverChoices(map: MapId | 'king'): GameOverChoice[] {
  return map === 'king' ? ['again', 'title'] : ['again', 'select', 'title'];
}
