import { LOSS_THRESHOLDS, boardOutcome, classifyMove, playUci, terminalEval, winPctFor, type PvLine } from '@faelchess/shared';
import { Chess } from 'chess.js';
import { useCallback, useEffect, useRef } from 'react';
import { BrowserEngine } from './engine';

/** A mesma profundidade da dica: rápida no navegador e forte o bastante para ver peça entregue. */
const DEPTH = 14;

/**
 * Diz se um lance é bom na posição: vale qualquer um que perca menos que uma imprecisão para o melhor.
 * O Stockfish do navegador compara as duas avaliações (nada roda no servidor) e já começa a pensar em `prepare`.
 */
export function useMistakeJudge() {
  const engine = useRef<BrowserEngine | null>(null);
  const base = useRef<{ fen: string; lines: Promise<PvLine[]> } | null>(null);

  useEffect(
    () => () => {
      engine.current?.destroy();
      engine.current = null;
      base.current = null;
    },
    [],
  );

  const prepare = useCallback((fen: string) => {
    if (base.current?.fen === fen) return base.current.lines;
    engine.current ??= new BrowserEngine();
    engine.current.stop();
    const lines = engine.current.analyse(fen, DEPTH, 2);
    lines.catch(() => {});
    base.current = { fen, lines };
    return lines;
  }, []);

  const isGood = useCallback(
    async (fen: string, uci: string): Promise<boolean> => {
      const chess = new Chess(fen);
      const color = chess.turn();
      if (!playUci(chess, uci)) return false;
      if (chess.isCheckmate()) return true;
      const lines = await prepare(fen);
      if (!lines[0]) throw new Error('O Stockfish não respondeu');
      const known = lines.find((l) => l.pv[0] === uci);
      const over = boardOutcome(chess) || chess.isGameOver();
      const after = known?.eval ?? (over ? terminalEval('draw', chess.turn()) : (await engine.current!.analyse(chess.fen(), DEPTH, 1))[0]?.eval);
      if (!after) throw new Error('O Stockfish não respondeu');
      return winPctFor(lines[0].eval, color) - winPctFor(after, color) < LOSS_THRESHOLDS.good;
    },
    [prepare],
  );

  /** Lance brilhante, pela mesma regra da análise. Só enfeita a resposta: na dúvida, não é. */
  const isBrilliant = useCallback(
    async (fen: string, uci: string, ply: number): Promise<boolean> => {
      const chess = new Chess(fen);
      if (!playUci(chess, uci) || chess.isGameOver()) return false;
      const lines = await prepare(fen);
      const after = (await engine.current!.analyse(chess.fen(), DEPTH, 1))[0];
      if (!lines[0] || !after) return false;
      return classifyMove({ fenBefore: fen, playedUci: uci, ply, linesBefore: lines, evalAfter: after.eval, lineAfter: after.pv }).classification === 'brilliant';
    },
    [prepare],
  );

  return { prepare, isGood, isBrilliant };
}
