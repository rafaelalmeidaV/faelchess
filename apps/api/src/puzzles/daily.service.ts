import { BadRequestException, Injectable } from '@nestjs/common';
import {
  DAILY_KINDS,
  brasiliaDate,
  emptyDaily,
  mergeDaily,
  previousDay,
  type DailyChallenge,
  type DailyHistory,
  type DailyKind,
  type DailyStatus,
  type PuzzleDoc,
} from '@faelchess/shared';
import type { Filter } from 'mongodb';
import { Collections } from '../database/database.module';

/** Todos com 4 lances ou mais do jogador (tema `veryLong`); o último, com 5 ou mais. */
const FILTERS: Record<DailyKind, Filter<PuzzleDoc>> = {
  hard: { rating: { $gte: 1800, $lt: 2100 }, themes: 'veryLong' },
  expert: { rating: { $gte: 2100, $lt: 2400 }, themes: 'veryLong' },
  insane: { rating: { $gte: 2400 }, themes: 'veryLong', 'moves.9': { $exists: true } },
};
/** Só problemas bem avaliados e já bastante jogados no Lichess. */
const QUALITY: Filter<PuzzleDoc> = { popularity: { $gte: 85 }, plays: { $gte: 300 } };
/** Dias sem repetir problema. */
const NO_REPEAT_DAYS = 1000;

const isDuplicate = (e: unknown) => (e as { code?: number }).code === 11000;

@Injectable()
export class DailyService {
  /** O desafio de hoje fica na memória: o banco só é consultado uma vez por dia. */
  private cache: { date: string; puzzles: Promise<DailyChallenge['puzzles']> } | null = null;

  constructor(private readonly db: Collections) {}

  async today(userId?: string): Promise<DailyChallenge> {
    const date = brasiliaDate();
    if (this.cache?.date !== date) {
      const entry = { date, puzzles: this.load(date) };
      this.cache = entry;
      entry.puzzles.catch(() => {
        if (this.cache === entry) this.cache = null;
      });
    }
    const puzzles = await this.cache!.puzzles;
    return { date, puzzles, ...(userId ? { history: await this.history(userId) } : {}) };
  }

  private async load(date: string): Promise<DailyChallenge['puzzles']> {
    let doc = await this.db.dailyChallenges.findOne({ _id: date });
    if (!doc) {
      try {
        await this.db.dailyChallenges.insertOne({ _id: date, puzzleIds: await this.draw(), createdAt: new Date() });
      } catch (e) {
        // Outro processo sorteou ao mesmo tempo: vale o que ele gravou.
        if (!isDuplicate(e)) throw e;
      }
      doc = await this.db.dailyChallenges.findOne({ _id: date });
    }
    const ids = doc!.puzzleIds;
    const found = new Map((await this.db.puzzles.find({ _id: { $in: ids } }).toArray()).map((p) => [p._id, p]));
    return ids.map((id, i) => {
      const puzzle = found.get(id);
      if (!puzzle) throw new Error(`Problema ${id} do desafio de ${date} não existe mais`);
      return { kind: DAILY_KINDS[i], puzzle };
    });
  }

  private async draw(): Promise<string[]> {
    const past = await this.db.dailyChallenges.find().sort({ _id: -1 }).limit(NO_REPEAT_DAYS).toArray();
    const used = past.flatMap((d) => d.puzzleIds);
    const ids: string[] = [];
    for (const kind of DAILY_KINDS) {
      const [p] = await this.db.puzzles
        .aggregate<{ _id: string }>([
          { $match: { ...FILTERS[kind], ...QUALITY, _id: { $nin: [...used, ...ids] } } },
          { $sample: { size: 1 } },
          { $project: { _id: 1 } },
        ])
        .toArray();
      if (!p) throw new Error(`Sem problema disponível para o desafio (${kind})`);
      ids.push(p._id);
    }
    return ids;
  }

  private async history(userId: string): Promise<DailyHistory> {
    const docs = await this.db.dailyResults.find({ userId }, { projection: { date: 1, results: 1 } }).toArray();
    return Object.fromEntries(docs.map((d) => [d.date, d.results]));
  }

  /** Aceita ontem também: a página pode ter virado a meia-noite aberta. */
  async record(userId: string, date: string, index: number, status: DailyStatus) {
    const today = brasiliaDate();
    if (date !== today && date !== previousDay(today)) throw new BadRequestException('Este desafio já acabou');
    const _id = `${userId}:${date}`;
    const now = new Date();
    try {
      await this.db.dailyResults.updateOne({ _id }, { $setOnInsert: { userId, date, results: emptyDaily(), updatedAt: now } }, { upsert: true });
    } catch (e) {
      if (!isDuplicate(e)) throw e;
    }
    const field = `results.${index}`;
    // O filtro repete o valor lido: se outra resposta gravou no meio, lê de novo e decide outra vez.
    for (let i = 0; i < 5; i++) {
      const prev = (await this.db.dailyResults.findOne({ _id }))?.results[index] ?? null;
      const next = mergeDaily(prev, status);
      if (next === prev) break;
      const { matchedCount } = await this.db.dailyResults.updateOne({ _id, [field]: prev }, { $set: { [field]: next, updatedAt: now } });
      if (matchedCount) break;
    }
    return { history: await this.history(userId) };
  }
}
