import { parseUci } from '@faelchess/shared';
import { Chess } from 'chess.js';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { BoardColor } from '../components/Board';
import type { Puzzle } from './api';
import { useMoveSound } from './useMoveSound';

/** Espera antes do lance do adversário (para dar tempo de ver a posição). */
const OPPONENT_DELAY = 600;

/**
 * Resolver um problema do Lichess no tabuleiro (telas Problemas e Desafio diário).
 * `onFirstTry` é chamado uma vez por problema: true = resolveu sem errar, false = errou ou pediu a solução.
 * `onEnd` (opcional) é chamado quando o problema acaba: resolvido ou com a solução pedida.
 */
export function usePuzzleSolver(onFirstTry: (puzzle: Puzzle, win: boolean) => void, onEnd?: (outcome: 'solved' | 'revealed') => void) {
  const [puzzle, setPuzzle] = useState<Puzzle | null>(null);
  /** Quantos lances da linha já estão no tabuleiro (o 1º é do adversário). */
  const [step, setStep] = useState(0);
  /** Errou ao menos uma vez (a tentativa já foi registrada como erro). */
  const [failed, setFailed] = useState(false);
  const [outcome, setOutcome] = useState<'solved' | 'revealed' | null>(null);
  const [wrong, setWrong] = useState(false);
  /** Mate alternativo aceito no último lance: posição final diferente da linha do Lichess. */
  const [altEnd, setAltEnd] = useState<{ fen: string; uci: string } | null>(null);
  const [syncKey, setSyncKey] = useState(0);
  const timers = useRef<number[]>([]);

  const later = (fn: () => void, ms: number) => {
    timers.current.push(window.setTimeout(fn, ms));
  };
  const clearTimers = () => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
  };
  useEffect(() => clearTimers, []);

  const start = useCallback((p: Puzzle | null) => {
    clearTimers();
    setPuzzle(p);
    setStep(0);
    setFailed(false);
    setOutcome(null);
    setWrong(false);
    setAltEnd(null);
    if (p) later(() => setStep(1), OPPONENT_DELAY);
  }, []);

  /** Posições e SAN de cada lance da solução. */
  const line = useMemo(() => {
    if (!puzzle) return null;
    const chess = new Chess(puzzle.fen);
    const fens = [puzzle.fen];
    const sans: string[] = [];
    for (const uci of puzzle.moves) {
      sans.push(chess.move(parseUci(uci)).san);
      fens.push(chess.fen());
    }
    return { fens, sans };
  }, [puzzle]);

  // Quem resolve é o lado que joga DEPOIS do lance do adversário.
  const userColor: 'w' | 'b' = puzzle ? (new Chess(puzzle.fen).turn() === 'w' ? 'b' : 'w') : 'w';
  const orientation: BoardColor = userColor === 'w' ? 'white' : 'black';
  const total = puzzle?.moves.length ?? 0;
  const userTurn = !!puzzle && !outcome && step % 2 === 1 && step < total;

  const fail = () => {
    if (!puzzle || failed) return;
    setFailed(true);
    onFirstTry(puzzle, false);
  };

  const onMove = (uci: string) => {
    if (!puzzle || !line || !userTurn) return;
    const chess = new Chess(line.fens[step]);
    try {
      chess.move(parseUci(uci));
    } catch {
      setSyncKey((k) => k + 1);
      return;
    }
    const expected = puzzle.moves[step];
    // Como no Lichess: qualquer mate vale, mesmo que não seja o lance da linha.
    const mate = chess.isCheckmate();
    if (uci !== expected && !mate) {
      setWrong(true);
      setSyncKey((k) => k + 1);
      fail();
      return;
    }
    setWrong(false);
    const next = step + 1;
    if (uci !== expected) setAltEnd({ fen: chess.fen(), uci });
    setStep(next);
    if (next >= total || mate) {
      setOutcome('solved');
      if (!failed) onFirstTry(puzzle, true);
      onEnd?.('solved');
      return;
    }
    later(() => setStep(next + 1), OPPONENT_DELAY / 2);
  };

  const reveal = () => {
    if (!puzzle || outcome) return;
    clearTimers();
    fail();
    setWrong(false);
    setOutcome('revealed');
    onEnd?.('revealed');
    for (let s = step + 1, i = 0; s <= total; s++, i++) {
      const target = s;
      later(() => setStep(target), 600 * (i + 1));
    }
  };

  const playedSans = useMemo(() => (line ? line.sans.slice(0, step).map((san) => ({ san })) : []), [line, step]);
  useMoveSound(playedSans, step - 1, outcome === 'solved' && !failed);

  const ended = altEnd && outcome === 'solved' ? altEnd : null;
  const lastUci = ended ? ended.uci : puzzle && step > 0 ? puzzle.moves[step - 1] : undefined;
  return {
    puzzle,
    start,
    step,
    failed,
    outcome,
    wrong,
    userColor,
    userTurn,
    orientation,
    /** SAN de todos os lances (o 1º é do adversário). */
    sans: line?.sans ?? [],
    fen: ended?.fen ?? line?.fens[Math.min(step, total)] ?? '',
    lastMove: lastUci ? ([lastUci.slice(0, 2), lastUci.slice(2, 4)] as [string, string]) : undefined,
    syncKey,
    onMove,
    reveal,
  };
}
