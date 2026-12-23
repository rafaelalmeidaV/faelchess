import type { Color, Eval, GameType } from './types';

/** "Meus erros": posições das próprias partidas em que o jogador entregou material e ainda dava para jogar. */
export const MISTAKE_MIN_LOSS = 20;
export const MISTAKE_MIN_WINPCT_BEFORE = 30;

const DAY_MS = 24 * 60 * 60_000;
/** Dias até a posição voltar depois de cada acerto seguido. */
export const MISTAKE_INTERVALS_DAYS = [7, 21, 60, 180];
/** Errou: volta logo, e a contagem de acertos seguidos recomeça. */
export const MISTAKE_RETRY_DAYS = 2;

/** `box` = acertos seguidos. */
export function scheduleMistake(box: number, win: boolean, now: Date): { box: number; dueAt: Date } {
  const days = win ? MISTAKE_INTERVALS_DAYS[Math.min(box, MISTAKE_INTERVALS_DAYS.length - 1)] : MISTAKE_RETRY_DAYS;
  return { box: win ? box + 1 : 0, dueAt: new Date(now.getTime() + days * DAY_MS) };
}

/** Repetição de uma posição, coleção `mistake_reviews` (_id = userId:gameId:ply). */
export interface MistakeReviewDoc {
  _id: string;
  userId: string;
  gameId: string;
  ply: number;
  box: number;
  attempts: number;
  wins: number;
  dueAt: Date;
  lastAt: Date;
}

export interface Mistake {
  gameId: string;
  ply: number;
  /** Posição antes do erro. */
  fen: string;
  color: Color;
  /** Lance do adversário que levou à posição (UCI). */
  prevUci?: string;
  playedUci: string;
  playedSan: string;
  bestMove: string;
  bestMoveSan: string;
  evalBefore: Eval;
  evalAfter: Eval;
  game: { type: GameType; opponent: string; finishedAt: string };
  /** Vezes que esta posição já apareceu. */
  attempts: number;
}

export interface MistakeStats {
  total: number;
  /** Nunca vistas. */
  fresh: number;
  /** Já vistas e na hora de repetir. */
  due: number;
  /** Acertadas na última vez. */
  learned: number;
  /** Quando a próxima repetição vence (se nada estiver vencido). */
  nextDueAt?: string;
}
