import { Injectable, NotFoundException } from '@nestjs/common';
import {
  MISTAKE_MIN_LOSS,
  MISTAKE_MIN_WINPCT_BEFORE,
  scheduleMistake,
  type Mistake,
  type MistakeReviewDoc,
  type MistakeStats,
} from '@faelchess/shared';
import type { Document } from 'mongodb';
import { Collections } from '../database/database.module';

interface Position {
  gameId: string;
  ply: number;
}

const reviewId = (userId: string, p: Position) => `${userId}:${p.gameId}:${p.ply}`;

@Injectable()
export class MistakesService {
  constructor(private readonly db: Collections) {}

  /** Só ids e números dos lances: o filtro roda no banco e os lances em si não passam pela VM. */
  private positions(userId: string, gameId?: string): Promise<Position[]> {
    const mine: Document = {
      $or: [
        { $and: [{ $eq: ['$$m.color', 'w'] }, { $eq: ['$white.userId', userId] }] },
        { $and: [{ $eq: ['$$m.color', 'b'] }, { $eq: ['$black.userId', userId] }] },
      ],
    };
    return this.db.games
      .aggregate<Position>([
        { $match: { ...(gameId ? { _id: gameId } : {}), userIds: userId, analysisStatus: 'done', 'moves.tags': 'hung_piece' } },
        {
          $project: {
            m: {
              $filter: {
                input: '$moves',
                as: 'm',
                cond: {
                  $and: [
                    mine,
                    { $in: ['hung_piece', { $ifNull: ['$$m.tags', []] }] },
                    { $gte: ['$$m.winPctLoss', MISTAKE_MIN_LOSS] },
                    { $gte: ['$$m.winPctBefore', MISTAKE_MIN_WINPCT_BEFORE] },
                  ],
                },
              },
            },
          },
        },
        { $unwind: '$m' },
        { $project: { _id: 0, gameId: '$_id', ply: '$m.ply' } },
      ])
      .toArray();
  }

  private async load(userId: string) {
    const [positions, reviews] = await Promise.all([
      this.positions(userId),
      this.db.mistakeReviews.find({ userId }).toArray(),
    ]);
    return { positions, reviews: new Map(reviews.map((r) => [r._id, r])) };
  }

  private statsOf(userId: string, positions: Position[], reviews: Map<string, MistakeReviewDoc>, now: Date): MistakeStats {
    const seen = positions.map((p) => reviews.get(reviewId(userId, p))).filter((r): r is MistakeReviewDoc => !!r);
    const next = seen.reduce<Date | undefined>((min, r) => (!min || r.dueAt < min ? r.dueAt : min), undefined);
    return {
      total: positions.length,
      fresh: positions.length - seen.length,
      due: seen.filter((r) => r.dueAt <= now).length,
      learned: seen.filter((r) => r.box > 0).length,
      nextDueAt: next?.toISOString(),
    };
  }

  /** Primeiro as repetições vencidas (a mais atrasada na frente); depois uma nova, sorteada. */
  async next(userId: string): Promise<{ mistake: Mistake | null; stats: MistakeStats }> {
    const now = new Date();
    const { positions, reviews } = await this.load(userId);
    const stats = this.statsOf(userId, positions, reviews, now);
    const withReview = positions.map((p) => ({ p, r: reviews.get(reviewId(userId, p)) }));
    const due = withReview.filter((x) => x.r && x.r.dueAt <= now).sort((a, b) => +a.r!.dueAt - +b.r!.dueAt);
    const fresh = withReview.filter((x) => !x.r);
    const pick = due[0] ?? fresh[Math.floor(Math.random() * fresh.length)];
    return { mistake: pick ? await this.describe(userId, pick.p, pick.r?.attempts ?? 0) : null, stats };
  }

  private async describe(userId: string, { gameId, ply }: Position, attempts: number): Promise<Mistake> {
    // ply começa em 1: traz só o lance do erro e o do adversário antes dele.
    const from = Math.max(0, ply - 2);
    const game = await this.db.games.findOne(
      { _id: gameId },
      { projection: { type: 1, white: 1, black: 1, finishedAt: 1, moves: { $slice: [from, ply - from] } } },
    );
    const move = game?.moves.at(-1);
    if (!game || !move?.bestMove || !move.bestMoveSan || !move.evalBefore || !move.evalAfter) {
      throw new NotFoundException('Posição não encontrada');
    }
    return {
      gameId,
      ply,
      fen: move.fenBefore,
      color: move.color,
      prevUci: game.moves.length > 1 ? game.moves[0].uci : undefined,
      playedUci: move.uci,
      playedSan: move.san,
      bestMove: move.bestMove,
      bestMoveSan: move.bestMoveSan,
      evalBefore: move.evalBefore,
      evalAfter: move.evalAfter,
      game: {
        type: game.type,
        opponent: (move.color === 'w' ? game.black : game.white).name,
        finishedAt: game.finishedAt.toISOString(),
      },
      attempts,
    };
  }

  /** Registra a primeira resposta de cada aparição e marca quando a posição volta. */
  async attempt(userId: string, gameId: string, ply: number, win: boolean) {
    const now = new Date();
    if (!(await this.positions(userId, gameId)).some((p) => p.ply === ply)) {
      throw new NotFoundException('Posição não encontrada');
    }
    const _id = reviewId(userId, { gameId, ply });
    const before = await this.db.mistakeReviews.findOne({ _id });
    // Ainda não venceu: resposta repetida (dois envios, outra aba). Não conta de novo.
    if (before && before.dueAt > now) return { dueAt: before.dueAt.toISOString(), counted: false };
    const next = scheduleMistake(before?.box ?? 0, win, now);
    try {
      // O filtro repete o que foi lido: de duas respostas simultâneas, só uma grava.
      const { matchedCount, upsertedCount } = await this.db.mistakeReviews.updateOne(
        before ? { _id, lastAt: before.lastAt } : { _id, lastAt: { $exists: false } },
        { $set: { userId, gameId, ply, ...next, lastAt: now }, $inc: { attempts: 1, wins: win ? 1 : 0 } },
        { upsert: !before },
      );
      if (!matchedCount && !upsertedCount) return { dueAt: next.dueAt.toISOString(), counted: false };
    } catch (e) {
      if ((e as { code?: number }).code !== 11000) throw e;
      return { dueAt: next.dueAt.toISOString(), counted: false };
    }
    return { dueAt: next.dueAt.toISOString(), counted: true };
  }
}
