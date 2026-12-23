import type { PuzzleDoc } from './types';

/** Desafio diário: os mesmos três problemas longos para todo mundo, trocados à meia-noite de Brasília. */
export const DAILY_KINDS = ['hard', 'expert', 'insane'] as const;
export type DailyKind = (typeof DAILY_KINDS)[number];

/** Pontos de quem resolve sem errar; depois de errar, vale metade. */
export const DAILY_POINTS: Record<DailyKind, number> = { hard: 10, expert: 20, insane: 30 };

/**
 * clean = resolveu sem errar; retry = resolveu depois de errar; error = errou e ainda não resolveu;
 * revealed = pediu a solução.
 */
export const DAILY_STATUSES = ['clean', 'retry', 'error', 'revealed'] as const;
export type DailyStatus = (typeof DAILY_STATUSES)[number];
/** Um por problema do dia (null = ainda não tentou). */
export type DailyResults = (DailyStatus | null)[];
/** Resultados por data (AAAA-MM-DD). */
export type DailyHistory = Record<string, DailyResults>;

export interface DailyChallenge {
  /** AAAA-MM-DD, no horário de Brasília. */
  date: string;
  puzzles: { kind: DailyKind; puzzle: PuzzleDoc }[];
  /** Só com a chave: tudo o que este jogador já fez. */
  history?: DailyHistory;
}

export const emptyDaily = (): DailyResults => DAILY_KINDS.map(() => null);

/** Quem errou ainda pode resolver (vale metade) ou desistir; resolvido e solução vista são definitivos. */
export function mergeDaily(prev: DailyStatus | null, next: DailyStatus): DailyStatus {
  if (prev === null) return next;
  if (prev === 'error') return next === 'clean' ? 'retry' : next;
  return prev;
}

export function dailyPoints(results: DailyResults | undefined): number {
  return (results ?? []).reduce((sum, r, i) => {
    const full = DAILY_POINTS[DAILY_KINDS[i]];
    return sum + (r === 'clean' ? full : r === 'retry' ? full / 2 : 0);
  }, 0);
}

/** Problemas de um dia, coleção `daily_challenges` (na ordem de DAILY_KINDS). */
export interface DailyChallengeDoc {
  _id: string;
  puzzleIds: string[];
  createdAt: Date;
}

/** Resultado de um jogador num dia, coleção `daily_results` (_id = userId:data). */
export interface DailyResultDoc {
  _id: string;
  userId: string;
  date: string;
  results: DailyResults;
  updatedAt: Date;
}

const BRASILIA = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' });

export function brasiliaDate(now = new Date()): string {
  return BRASILIA.format(now);
}

export function previousDay(date: string): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10);
}

/** Tentou os três (acertando ou não). */
export const dailyDone = (results: DailyResults | undefined) =>
  !!results && results.length === DAILY_KINDS.length && results.every((r) => r !== null);

/** Pontos e dias seguidos com os três tentados. Hoje ainda incompleto não quebra a sequência. */
export function dailySummary(history: DailyHistory, today: string) {
  const done = Object.keys(history).filter((d) => dailyDone(history[d])).sort();
  let streak = 0;
  let best = 0;
  let run = 0;
  let last = '';
  for (const day of done) {
    run = last && previousDay(day) === last ? run + 1 : 1;
    best = Math.max(best, run);
    last = day;
  }
  if (last === today || last === previousDay(today)) streak = run;
  const points = Object.values(history).reduce((sum, r) => sum + dailyPoints(r), 0);
  return { points, streak, best };
}
