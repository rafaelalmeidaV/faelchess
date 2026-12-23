import type { Classification } from '@faelchess/shared';
import type { ReactNode } from 'react';
import { Box, HStack } from 'styled-system/jsx';

export type Mood = 'idle' | 'thinking' | 'happy' | 'wink' | 'cool' | 'sad' | 'shocked' | 'dizzy' | 'brilliant';

/** Caras de acerto e de erro: a cada resposta entra a próxima da fila, para não repetir. */
export const HIT_MOODS: Mood[] = ['happy', 'wink', 'cool'];
export const MISS_MOODS: Mood[] = ['sad', 'shocked', 'dizzy'];

/** Cara para a nota de um lance; `turn` faz as caras se revezarem. */
export function moodFor(cls: Classification, turn: number): Mood {
  if (cls === 'brilliant') return 'brilliant';
  if (cls === 'great' || cls === 'best' || cls === 'excellent') return HIT_MOODS[turn % HIT_MOODS.length];
  if (cls === 'mistake' || cls === 'blunder') return MISS_MOODS[turn % MISS_MOODS.length];
  return cls === 'inaccuracy' ? 'thinking' : 'idle';
}

/**
 * Peãozinho, o mascote do faelchess: um peão com a coroa do logo, porque todo peão quer virar rei.
 * Desenho próprio, um caractere por pixel: c/C coroa, o contorno, b corpo, s sombra.
 */
const BODY = [
  '.....c..cc..c.....',
  '.....cc.cc.cc.....',
  '.....cCccccCc.....',
  '....occcccccco....',
  '...obbbbbbbbbbo...',
  '..obbbbbbbbbbbbo..',
  '..obbbbbbbbbbbso..',
  '..obbbbbbbbbbbso..',
  '..obbbbbbbbbbbso..',
  '..obbbbbbbbbbbso..',
  '..obbbbbbbbbbsso..',
  '...obbbbbbbbsso...',
  '....oossssssoo....',
  '...obbbbbbbbsso...',
  '....obbbbbbsso....',
  '....obbbbbbsso....',
  '...obbbbbbbbsso...',
  '..obbbbbbbbbbsso..',
  '..oooooooooooooo..',
];
const COLORS: Record<string, string> = { c: '#29a383', C: '#9ff5d6', o: '#80593c', b: '#f6e7c8', s: '#dcc194' };
/** No lance brilhante a coroa vira ouro. */
const GOLD: Record<string, string> = { ...COLORS, c: '#f5b921', C: '#fff3b8' };
const INK = '#2b1d14';
const WHITE = '#ffffff';
const TEAR = '#5aaee0';
const TONGUE = '#d9695f';
const STAR = '#0f9d80';

type Px = [x: number, y: number, w?: number, h?: number, color?: string];
const OPEN_EYES: Px[] = [
  [5, 6, 2, 3],
  [11, 6, 2, 3],
  [5, 6, 1, 1, WHITE],
  [11, 6, 1, 1, WHITE],
];
const star = (x: number): Px[] => [[x + 2, 4, 1, 5, STAR], [x, 6, 5, 1, STAR], [x + 1, 5, 3, 3, STAR], [x + 2, 6, 1, 1, WHITE]];
const cross = (x: number): Px[] => [[x, 6], [x + 2, 6], [x + 1, 7], [x, 8], [x + 2, 8]];

const FACE: Record<Mood, { eyes: Px[]; mouth: Px[]; blinks?: boolean }> = {
  idle: { eyes: OPEN_EYES, mouth: [[8, 9, 2, 1]], blinks: true },
  // Olhando para cima e para o lado.
  thinking: {
    eyes: [[5, 5, 2, 3], [11, 5, 2, 3], [6, 5, 1, 1, WHITE], [12, 5, 1, 1, WHITE]],
    mouth: [[9, 9, 2, 1]],
  },
  happy: {
    eyes: [[4, 7], [5, 6], [6, 7], [11, 7], [12, 6], [13, 7]],
    mouth: [[7, 8, 4, 1], [7, 9, 4, 1, TONGUE], [8, 10, 2, 1]],
  },
  wink: {
    eyes: [[5, 6, 2, 3], [5, 6, 1, 1, WHITE], [11, 7, 3, 1]],
    mouth: [[7, 9, 3, 1], [10, 8]],
  },
  // Óculos escuros.
  cool: {
    eyes: [[3, 6, 12, 1], [4, 7, 4, 1], [5, 8, 2, 1], [10, 7, 4, 1], [11, 8, 2, 1], [5, 6, 1, 1, WHITE], [11, 6, 1, 1, WHITE]],
    mouth: [[7, 10, 3, 1], [10, 9]],
  },
  sad: {
    eyes: [...OPEN_EYES, [6, 5], [11, 5], [4, 5, 1, 1], [13, 5, 1, 1], [5, 9, 1, 2, TEAR]],
    mouth: [[8, 9, 2, 1], [7, 10], [10, 10]],
    blinks: true,
  },
  shocked: {
    eyes: [[4, 5, 3, 4, WHITE], [11, 5, 3, 4, WHITE], [5, 6, 1, 2], [12, 6, 1, 2], [15, 3, 1, 2, TEAR]],
    mouth: [[8, 9, 2, 2]],
  },
  dizzy: {
    eyes: [...cross(4), ...cross(11)],
    mouth: [[7, 10], [8, 9], [9, 10], [10, 9]],
  },
  brilliant: {
    eyes: [...star(3), ...star(10)],
    mouth: [[7, 9, 4, 1], [8, 10, 2, 1, TONGUE]],
  },
};
/** Brilhos em volta, só no lance brilhante. */
const SPARKS: [x: number, y: number][] = [[0, 3], [17, 1], [-1, 12], [18, 10]];

const px = ([x, y, w = 1, h = 1, color = INK]: Px, i: number) => <rect key={i} x={x} y={y} width={w} height={h} fill={color} />;

export function Mascot({ mood = 'idle', size = 72 }: { mood?: Mood; size?: number }) {
  const { eyes, mouth, blinks } = FACE[mood];
  const colors = mood === 'brilliant' ? GOLD : COLORS;
  return (
    <svg className={`mascot mascot-${mood}`} viewBox="0 -2 18 21" width={size} height={(size * 21) / 18} shapeRendering="crispEdges" aria-hidden>
      {mood === 'brilliant' &&
        SPARKS.map(([x, y], i) => (
          <path key={i} className="mascot-spark" style={{ animationDelay: `${i * 0.2}s` }} d={`M${x} ${y - 1}h1v1h1v1h-1v1h-1v-1h-1v-1h1z`} fill={i % 2 ? '#f5b921' : '#3fe0bd'} />
        ))}
      <g className="mascot-body">
        {BODY.flatMap((row, y) => [...row].map((c, x) => (c === '.' ? null : px([x, y, 1, 1, colors[c]], y * 18 + x))))}
        <g>{eyes.map(px)}</g>
        {blinks && (
          <g className="mascot-lids">
            <path d="M5 6h2v3H5zM11 6h2v3h-2z" fill={COLORS.b} />
            <path d="M5 8h2v1H5zM11 8h2v1h-2z" fill={INK} />
          </g>
        )}
        <g className="mascot-mouth">{mouth.map(px)}</g>
      </g>
    </svg>
  );
}

/** Peãozinho falando (desligado nas configurações, fica só o texto): `speech` identifica a frase, e ele mexe a boca quando ela muda. */
export function MascotSays({ mood, speech, children }: { mood?: Mood; speech: string; children: ReactNode }) {
  return (
    <HStack gap="4" alignItems="center">
      <Box className="mascot-slot" flexShrink="0">
        <Mascot key={speech} mood={mood} />
      </Box>
      <Box className="mascot-bubble" flex="1" minW="0" minH="20" display="flex" flexDirection="column" justifyContent="center" gap="0.5" px="3.5" py="2.5" aria-live="polite">
        {children}
      </Box>
    </HStack>
  );
}
