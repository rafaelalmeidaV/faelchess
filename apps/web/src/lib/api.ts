import type { CreateGameInput, DailyChallenge, DailyHistory, DailyStatus, GameDoc, GameAnalysisSummary, Jsonified, Mistake, MistakeStats, OpeningInfo, PuzzleDoc } from '@faelchess/shared';
import { getAccessKey } from './profile';

export type Game = Jsonified<GameDoc>;

export interface GameSummary
  extends Pick<
    Game,
    '_id' | 'type' | 'white' | 'black' | 'result' | 'termination' | 'timeControl' | 'startedAt' | 'finishedAt' | 'analysisStatus' | 'favoritedBy'
  > {
  opening?: OpeningInfo;
  analysis?: Pick<Jsonified<GameAnalysisSummary>, 'accuracy' | 'counts'>;
  plyCount: number;
}

export type Puzzle = PuzzleDoc;

export interface PuzzleStats {
  rating: number;
  rd: number;
  attempts: number;
  wins: number;
  recent: { puzzleId: string; win: boolean; puzzleRating: number; ratingAfter: number; at: string }[];
  themes: { theme: string; attempts: number; wins: number }[];
}

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body) headers.set('content-type', 'application/json');
  const key = getAccessKey();
  if (key) headers.set('x-access-key', key);
  const res = await fetch(`/api${path}`, { ...init, headers });
  if (!res.ok) {
    let msg = res.statusText;
    try {
      const body = await res.json();
      msg = Array.isArray(body.message) ? body.message.join('; ') : (body.message ?? msg);
    } catch {
      /* corpo não é JSON */
    }
    throw new ApiError(res.status, msg);
  }
  return res.json() as Promise<T>;
}

export const api = {
  createGame: (input: CreateGameInput) =>
    request<{ id: string; analysisStatus: string }>('/games', { method: 'POST', body: JSON.stringify(input) }),
  listGames: (params: { userId?: string; type?: string; favorite?: 'true'; limit?: number; skip?: number } = {}) => {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) if (v !== undefined) q.set(k, String(v));
    return request<{ items: GameSummary[]; total: number }>(`/games?${q}`);
  },
  setFavorite: (id: string, userId: string, favorite: boolean) =>
    request<{ ok: true; favorite: boolean }>(`/games/${encodeURIComponent(id)}/favorite`, {
      method: 'PUT',
      body: JSON.stringify({ userId, favorite }),
    }),
  getGame: (id: string) => request<Game>(`/games/${encodeURIComponent(id)}`),
  reanalyze: (id: string) => request<{ ok: true }>(`/games/${encodeURIComponent(id)}/reanalyze`, { method: 'POST' }),
  deleteGame: (id: string) => request<{ ok: true }>(`/games/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  queue: () => request<Record<string, number>>('/games/queue'),
  health: () => request<{ ok: boolean }>('/health'),
  /** Com a chave: pelo userId (rating no banco). Sem a chave: pelo rating e ids recentes do navegador. */
  nextPuzzle: (q: { userId?: string; theme?: string; rating?: number; exclude?: string[] }) => {
    const p = new URLSearchParams();
    if (q.userId) p.set('userId', q.userId);
    if (q.theme) p.set('theme', q.theme);
    if (q.rating !== undefined) p.set('rating', String(q.rating));
    if (q.exclude?.length) p.set('exclude', q.exclude.join(','));
    return request<Puzzle>(`/puzzles/next?${p}`);
  },
  getPuzzle: (id: string) => request<Puzzle>(`/puzzles/${encodeURIComponent(id)}`),
  puzzleAttempt: (id: string, userId: string, win: boolean) =>
    request<{ rating: number; delta: number; counted: boolean }>(`/puzzles/${encodeURIComponent(id)}/attempt`, {
      method: 'POST',
      body: JSON.stringify({ userId, win }),
    }),
  puzzleStats: (userId: string) => request<PuzzleStats>(`/puzzles/stats?${new URLSearchParams({ userId })}`),
  daily: (userId?: string) => request<DailyChallenge>(`/puzzles/daily${userId ? `?${new URLSearchParams({ userId })}` : ''}`),
  dailyResult: (userId: string, date: string, index: number, status: DailyStatus) =>
    request<{ history: DailyHistory }>('/puzzles/daily/result', { method: 'POST', body: JSON.stringify({ userId, date, index, status }) }),
  nextMistake: (userId: string) =>
    request<{ mistake: Mistake | null; stats: MistakeStats }>(`/mistakes/next?${new URLSearchParams({ userId })}`),
  mistakeAttempt: (userId: string, gameId: string, ply: number, win: boolean) =>
    request<{ dueAt: string; counted: boolean }>('/mistakes/attempt', { method: 'POST', body: JSON.stringify({ userId, gameId, ply, win }) }),
  setAvatar: (userId: string, image: string) =>
    request<{ ok: true }>(`/profiles/${encodeURIComponent(userId)}/avatar`, { method: 'PUT', body: JSON.stringify({ image }) }),
  removeAvatar: (userId: string) => request<{ ok: true }>(`/profiles/${encodeURIComponent(userId)}/avatar`, { method: 'DELETE' }),
};
