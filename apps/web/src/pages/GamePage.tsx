import {
  CLASSIFICATIONS,
  CLASSIFICATION_LABELS_PT,
  START_FEN,
  formatEval,
  uciLineToSan,
  winPctWhite,
  type Eval,
  playInSandbox,
  sandboxFen,
  selectInSandbox,
  startSandbox,
  type Sandbox,
  undoSandbox,
} from '@faelchess/shared';
import type { DrawShape } from 'chessground/draw';
import type { Key } from 'chessground/types';
import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, Copy, RefreshCw, Repeat2, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Box, Divider, Flex, HStack } from 'styled-system/jsx';
import { Board, type BoardColor } from '../components/Board';
import { Clock } from '../components/Clock';
import { EvalGraph } from '../components/EvalGraph';
import { GameLayout } from '../components/GameLayout';
import { Muted, Panel } from '../components/kit';
import { FavoriteStar } from '../components/FavoriteStar';
import { MoveCardButton } from '../components/MoveCardButton';
import { MoveFeedback, San } from '../components/MoveFeedback';
import { MoveList } from '../components/MoveList';
import { Alert, Badge, Button, Checkbox, Heading, IconButton, Link, Spinner, Table, Text, toaster } from '../components/ui';
import { api, type Game } from '../lib/api';
import { capturedFor, materialFromFen } from '../lib/material';
import { playSound, soundForSan } from '../lib/sound';
import { sandboxMoveLabel, useSandboxEngine } from '../lib/useSandboxEngine';
import { useMoveSound } from '../lib/useMoveSound';
import type { Profile } from '../lib/profile';
import { navigate } from '../lib/router';
import { resultText } from './PlayPage';
import { PHASE_PT, TAG_PT, badgeSvg } from '../lib/labels';

/** Nome com o rating da plataforma de origem (partidas importadas do chess.com). */
const withRating = (p: { name: string; rating?: number }) => (p.rating ? `${p.name} (${p.rating})` : p.name);

function EvalBar({ value, orientation }: { value?: Eval; orientation: BoardColor }) {
  const white = value ? winPctWhite(value) : 50;
  return (
    <div className={`eval-bar ${orientation === 'black' ? 'flipped' : ''}`} title={formatEval(value)}>
      <div className="eval-white" style={{ height: `${white}%` }} />
      {/* Um traço a cada 1/8 (as fileiras); o do meio marca o equilíbrio. */}
      {[1, 2, 3, 4, 5, 6, 7].map((i) => (
        <div key={i} className={`eval-tick${i === 4 ? ' zero' : ''}`} style={{ top: `${i * 12.5}%` }} />
      ))}
    </div>
  );
}

/** `ply` abre a partida já naquele lance (link vindo de "Meus erros"). */
export function GamePage({ id, profile, ply }: { id: string; profile: Profile; ply?: number }) {
  const [game, setGame] = useState<Game | null>(null);
  const [error, setError] = useState('');
  const [index, setIndex] = useState(-1);
  const [orientation, setOrientation] = useState<BoardColor>('white');
  const [showBest, setShowBest] = useState(true);
  // Sandbox: ramificação a partir de um lance real, só na memória. Qualquer navegação pela partida a apaga.
  const [sandbox, setSandbox] = useState<Sandbox | null>(null);
  const sandboxRef = useRef(sandbox);
  sandboxRef.current = sandbox;
  const go = useCallback((v: number | ((i: number) => number)) => {
    setSandbox(null);
    setIndex(v);
  }, []);

  const favorite = !!game?.favoritedBy?.includes(profile.userId);
  // Otimista: a estrela muda na hora e volta se a API recusar.
  const toggleFavorite = async () => {
    if (!game) return;
    const was = favorite;
    const set = (fav: boolean) =>
      setGame((g) =>
        g ? { ...g, favoritedBy: fav ? [...new Set([...(g.favoritedBy ?? []), profile.userId])] : (g.favoritedBy ?? []).filter((u) => u !== profile.userId) } : g,
      );
    set(!was);
    try {
      await api.setFavorite(game._id, profile.userId, !was);
    } catch (e) {
      set(was);
      toaster.create({ title: 'Não deu para favoritar', description: (e as Error).message, type: 'error' });
    }
  };

  const load = useCallback(async () => {
    try {
      const g = await api.getGame(id);
      setGame(g);
      return g;
    } catch (e) {
      setError((e as Error).message);
      return null;
    }
  }, [id]);

  useEffect(() => {
    void load().then((g) => {
      if (!g) return;
      setOrientation(g.black.userId === profile.userId && g.white.userId !== profile.userId ? 'black' : 'white');
      setIndex(ply && ply <= g.moves.length ? ply - 1 : g.moves.length - 1);
    });
  }, [load, profile.userId, ply]);

  // Enquanto o worker não termina, consulta de novo a cada 4 s.
  useEffect(() => {
    if (!game || game.analysisStatus === 'done' || game.analysisStatus === 'failed') return;
    const t = setInterval(() => void load(), 4000);
    return () => clearInterval(t);
  }, [game, load]);

  const moves = game?.moves ?? [];
  const n = moves.length;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'ArrowLeft') go((i) => Math.max(-1, i - 1));
      else if (e.key === 'ArrowRight') go((i) => Math.min(n - 1, i + 1));
      else if (e.key === 'Home') go(-1);
      else if (e.key === 'End') go(n - 1);
      else if (e.key === 'Escape' && sandboxRef.current) setSandbox(null);
      else if (e.key === 'f') setOrientation((o) => (o === 'white' ? 'black' : 'white'));
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [n, go]);

  useMoveSound(moves, index);
  const move = index >= 0 ? moves[index] : undefined;
  const startFen = game?.startFen ?? START_FEN;
  const fen = move ? move.fenAfter : startFen;
  const shownFen = sandbox ? sandboxFen(sandbox) : fen;
  // O lance real anterior ao desvio: só para saber se o primeiro lance do sandbox é uma recaptura.
  const realPrev = useMemo(() => (sandbox && sandbox.base >= 0 ? moves[sandbox.base] : undefined), [sandbox?.base, moves]);
  const { eval: sbEval, best: sbBest, thinking: sbThinking, classes: sbClasses } = useSandboxEngine(sandbox, realPrev);
  const sbCurrent = sandbox ? sbClasses[sandbox.cursor] : null;
  const sandboxShapes = useMemo<DrawShape[]>(() => {
    const out: DrawShape[] = [];
    // Selo do lance (!, ?, ??...) na casa de destino, como na partida real.
    if (sandbox && sbCurrent) {
      out.push({ orig: sandbox.moves[sandbox.cursor].uci.slice(2, 4) as Key, customSvg: { html: badgeSvg(sbCurrent.classification) } });
    }
    if (showBest && sbBest) out.push({ orig: sbBest.slice(0, 2) as Key, dest: sbBest.slice(2, 4) as Key, brush: 'blue' });
    return out;
  }, [sandbox, sbCurrent, sbBest, showBest]);

  // Estável entre renderizações (o sandbox renderiza a tela mais vezes): o gráfico não recalcula à toa.
  const graphPoints = useMemo(
    () =>
      moves.map((m) => ({
        san: m.san,
        label: `${Math.ceil(m.ply / 2)}${m.color === 'w' ? '.' : '...'} ${m.san}`,
        eval: m.evalAfter,
        classification: m.classification,
      })),
    [moves],
  );

  // Mexer uma peça: se for o lance que realmente aconteceu, segue a partida; se for outro, abre (ou continua) o sandbox.
  const onBoardMove = (uci: string) => {
    const next = sandbox
      ? playInSandbox(sandbox, uci)
      : moves[index + 1]?.uci === uci
        ? null
        : startSandbox(fen, index, uci);
    if (next) {
      setSandbox(next);
      playSound(soundForSan(next.moves[next.cursor].san));
    } else if (!sandbox && moves[index + 1]?.uci === uci) {
      setIndex(index + 1);
    }
  };

  const shapes = useMemo<DrawShape[]>(() => {
    if (!move?.classification) return [];
    const out: DrawShape[] = [{ orig: move.uci.slice(2, 4) as Key, customSvg: { html: badgeSvg(move.classification) } }];
    const isTop = ['best', 'great', 'brilliant'].includes(move.classification);
    if (showBest && !isTop && move.bestMove) {
      out.push({ orig: move.bestMove.slice(0, 2) as Key, dest: move.bestMove.slice(2, 4) as Key, brush: 'green' });
    }
    return out;
  }, [move, showBest]);

  if (error)
    return (
      <Alert.Root colorPalette="red" variant="subtle">
        <Alert.Content>
          <Alert.Description>{error}</Alert.Description>
        </Alert.Content>
      </Alert.Root>
    );
  if (!game)
    return (
      <HStack gap="2" color="fg.muted">
        <Spinner size="sm" /> Carregando…
      </HStack>
    );

  const analysis = game.analysis;
  const status = game.analysisStatus;
  const evalNow: Eval | undefined = move?.evalAfter ?? moves[0]?.evalBefore;

  const players = [
    { side: 'white' as const, p: game.white },
    { side: 'black' as const, p: game.black },
  ];
  const STATUS = {
    pending: { label: 'Na fila', palette: 'gray' },
    processing: { label: 'Analisando', palette: 'gray' },
    done: { label: 'Analisada', palette: 'jade' },
    failed: { label: 'Falhou', palette: 'red' },
  } as const;
  const shortName = (p: { name: string; userId?: string }) => (p.userId === profile.userId ? 'Você' : p.name);
  const num = (v: number | null | undefined) => (typeof v === 'number' ? v.toLocaleString('pt-BR', { maximumFractionDigits: 1 }) : '–');
  const cell = { textAlign: 'center', w: '16', px: '1' } as const;

  // Sempre embaixo do tabuleiro, que não se mexe: o mouse fica em cima da seta de um lance para outro.
  const navButtons = (size: 'sm' | 'md') => (
    <HStack gap={size === 'sm' ? '1.5' : '2'} justify="center" flexShrink="0">
      <IconButton size={size} variant="outline" aria-label="Início" title="Início (Home)" onClick={() => go(-1)}>
        <ChevronsLeft />
      </IconButton>
      <IconButton size={size} variant="outline" aria-label="Anterior" title="Anterior (←)" onClick={() => go((i) => Math.max(-1, i - 1))}>
        <ChevronLeft />
      </IconButton>
      <IconButton size={size} variant="outline" aria-label="Próximo" title="Próximo (→)" onClick={() => go((i) => Math.min(n - 1, i + 1))}>
        <ChevronRight />
      </IconButton>
      <IconButton size={size} variant="outline" aria-label="Fim" title="Fim (End)" onClick={() => go(n - 1)}>
        <ChevronsRight />
      </IconButton>
      <IconButton size={size} variant="outline" aria-label="Virar o tabuleiro" title="Virar o tabuleiro (f)" onClick={() => setOrientation((o) => (o === 'white' ? 'black' : 'white'))}>
        <Repeat2 />
      </IconButton>
    </HStack>
  );

  const material = materialFromFen(shownFen);
  const topColor = orientation === 'white' ? 'b' : 'w';
  const bottomColor = orientation === 'white' ? 'w' : 'b';

  const board = (
    <>
      <Clock name={withRating(orientation === 'white' ? game.black : game.white)} userId={(orientation === 'white' ? game.black : game.white).userId} active={false} captured={capturedFor(material, topColor)} />
      <HStack gap="2" alignItems="stretch">
        <EvalBar value={sandbox ? sbEval : status === 'done' ? evalNow : undefined} orientation={orientation} />
        <Board
          fen={shownFen}
          orientation={orientation}
          movable="both"
          onMove={onBoardMove}
          lastMove={
            sandbox
              ? [sandbox.moves[sandbox.cursor].uci.slice(0, 2), sandbox.moves[sandbox.cursor].uci.slice(2, 4)]
              : move
                ? [move.uci.slice(0, 2), move.uci.slice(2, 4)]
                : undefined
          }
          shapes={sandbox ? sandboxShapes : shapes}
        />
      </HStack>
      <Clock name={withRating(orientation === 'white' ? game.white : game.black)} userId={(orientation === 'white' ? game.white : game.black).userId} active={false} captured={capturedFor(material, bottomColor)} end={<Box hideBelow="lg">{navButtons('sm')}</Box>} />
      <Box hideFrom="lg">{navButtons('md')}</Box>
    </>
  );

  const side = (
    <>
      <Panel gap="1.5">
        <HStack justify="space-between" alignItems="flex-start" gap="3">
          <Heading as="h2" textStyle={{ base: 'lg', md: 'xl' }}>
            {resultText(game.result, game.termination, game.white.name, game.black.name)}
          </Heading>
          <HStack gap="1" flexShrink="0">
            <FavoriteStar active={favorite} onToggle={toggleFavorite} />
            <Badge colorPalette={STATUS[status].palette} size="lg" borderRadius="full">
              {status === 'processing' && <Spinner size="xs" />}
              {STATUS[status].label}
            </Badge>
          </HStack>
        </HStack>
        <Muted>
          {new Date(game.finishedAt).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}
          {game.opening && ` · ${game.opening.eco} ${game.opening.name}`} · {Math.ceil(n / 2)} lances
          {game.externalUrl && (
            <>
              {' · '}
              <Link href={game.externalUrl} target="_blank" rel="noreferrer" colorPalette="jade" color="jade.11">
                Ver no chess.com
              </Link>
            </>
          )}
        </Muted>
        {status !== 'done' && (
          <Text textStyle="sm" color={status === 'failed' ? 'error' : 'fg.muted'} mt="1">
            {status === 'pending' && 'Na fila de análise… (o worker em casa precisa estar ligado)'}
            {status === 'processing' && 'Analisando com o Stockfish…'}
            {status === 'failed' && `A análise falhou: ${game.analysisError ?? 'erro desconhecido'}`}
          </Text>
        )}
      </Panel>

      {/* O que se usa ao estudar vem primeiro; o resumo da partida, que não muda de lance para lance, por último. */}
      {sandbox ? (
        sbCurrent ? (
          <MoveFeedback
            fixed
            cls={sbCurrent.classification}
            title={sandboxMoveLabel(sandbox, sandbox.cursor)}
            subtitle={
              <>
                {formatEval(sbCurrent.evalAfter)} · precisão {sbCurrent.accuracy} · sandbox
              </>
            }
            best={
              sbCurrent.bestMoveSan && (
                <>
                  Melhor era <San>{sbCurrent.bestMoveSan}</San> ({formatEval(sbCurrent.bestEval)}) · perdeu {sbCurrent.winPctLoss}%
                </>
              )
            }
            tags={(sbCurrent.tags ?? []).map((t) => TAG_PT[t] ?? t)}
          />
        ) : (
          <Panel h={{ lg: '48' }}>
            <Muted>{sbThinking ? 'Analisando o seu lance…' : 'Sem avaliação para este lance.'}</Muted>
          </Panel>
        )
      ) : move?.classification ? (
        <MoveFeedback
          fixed
          cls={move.classification}
          action={(() => {
            // Só o lance brilhante de quem está vendo a partida (é o nome e a foto dessa pessoa que saem na imagem).
            const mover = move.color === 'w' ? game.white : game.black;
            if (move.classification !== 'brilliant' || !mover.userId || mover.userId !== profile.userId) return undefined;
            return (
              <MoveCardButton
                fenAfter={move.fenAfter}
                uci={move.uci}
                san={move.san}
                orientation={move.color === 'w' ? 'white' : 'black'}
                name={mover.name}
                userId={mover.userId}
              />
            );
          })()}
          title={`${Math.ceil(move.ply / 2)}${move.color === 'w' ? '.' : '...'} ${move.san}`}
          subtitle={
            <>
              {formatEval(move.evalAfter)} · precisão {move.accuracy}
              {move.phase && ` · ${PHASE_PT[move.phase]}`}
              {move.timeSpentMs !== undefined && ` · ${(move.timeSpentMs / 1000).toFixed(1)} s`}
            </>
          }
          best={
            move.bestMoveSan && (
              <>
                Melhor era <San>{move.bestMoveSan}</San> ({formatEval(move.bestEval)}) · perdeu {move.winPctLoss}%
                <Box mt="1" fontFamily="mono" textStyle="xs" color="fg.subtle" truncate title={uciLineToSan(move.fenBefore, move.bestLine ?? [], 12).join(' ')}>
                  {uciLineToSan(move.fenBefore, move.bestLine ?? [], 8).join(' ')}
                </Box>
              </>
            )
          }
          tags={(move.tags ?? []).map((t) => TAG_PT[t] ?? t)}
        />
      ) : (
        analysis && (
          <Panel h={{ lg: '48' }}>
            <Muted>Escolha um lance na lista ou no gráfico para ver a avaliação dele.</Muted>
          </Panel>
        )
      )}

      <Panel p="2" gap="2">
        <MoveList
          moves={moves}
          current={index}
          onSelect={go}
          startsWithBlack={moves[0]?.color === 'b'}
          branch={
            sandbox
              ? {
                  base: sandbox.base,
                  // Aparece depois do lance real que foi substituído (se o desvio foi no fim, depois do último).
                  at: sandbox.base + 1 < n ? sandbox.base + 1 : sandbox.base,
                  moves: sandbox.moves.map((m, i) => ({ san: m.san, classification: sbClasses[i]?.classification })),
                  current: sandbox.cursor,
                  thinking: sbThinking,
                  onSelect: (i) => setSandbox(selectInSandbox(sandbox, i)),
                  onUndo: () => setSandbox(undoSandbox(sandbox)),
                  onExit: () => setSandbox(null),
                }
              : undefined
          }
        />
        <Divider />
        <Flex gap="2" flexWrap="wrap" align="center" justify="space-between" px="2" pb="1">
          <Checkbox.Root size="sm" colorPalette="jade" checked={showBest} onCheckedChange={(d) => setShowBest(d.checked === true)}>
            <Checkbox.HiddenInput />
            <Checkbox.Control>
              <Checkbox.Indicator />
            </Checkbox.Control>
            <Checkbox.Label textStyle="sm">Seta do melhor lance</Checkbox.Label>
          </Checkbox.Root>
          <Flex gap="2" flexWrap="wrap">
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                void navigator.clipboard.writeText(game.pgn);
                toaster.create({ title: 'PGN copiado', type: 'success' });
              }}
            >
              <Copy /> PGN
            </Button>
            {(status === 'done' || status === 'failed') && (
              <Button variant="outline" size="sm" onClick={() => api.reanalyze(game._id).then(load)}>
                <RefreshCw /> Reanalisar
              </Button>
            )}
            <Button
              variant="surface"
              colorPalette="red"
              size="sm"
              onClick={async () => {
                if (!confirm('Apagar esta partida?')) return;
                await api.deleteGame(game._id);
                navigate('/history');
              }}
            >
              <Trash2 /> Apagar
            </Button>
          </Flex>
        </Flex>
      </Panel>

      {status === 'done' && (
        <Panel gap="2">
          <HStack justify="space-between">
            <Muted>Vantagem ao longo da partida</Muted>
            {move && (
              <Muted>
                Lance {Math.ceil(move.ply / 2)} · {formatEval(move.evalAfter)}
              </Muted>
            )}
          </HStack>
          <EvalGraph
            points={graphPoints}
            current={index}
            onSelect={go}
          />
        </Panel>
      )}

      {analysis && (
        <Panel gap="0" px="4" py="3">
          <Table.Root variant="plain" css={{ '& td, & th': { py: '1', px: '1' } }}>
            <Table.Head>
              <Table.Row>
                <Table.Header />
                {players.map(({ side, p }) => (
                  <Table.Header key={side} {...cell} color="fg.default" fontWeight="bold" textStyle="xs" truncate maxW="16">
                    {shortName(p)}
                  </Table.Header>
                ))}
              </Table.Row>
            </Table.Head>
            <Table.Body>
              <Table.Row>
                <Table.Cell fontWeight="semibold">Precisão</Table.Cell>
                {players.map(({ side }) => (
                  <Table.Cell key={side} {...cell} textStyle="xl" fontWeight="bold">
                    {num(analysis.accuracy[side])}
                  </Table.Cell>
                ))}
              </Table.Row>
              {(['opening', 'middlegame', 'endgame'] as const).map((ph) => (
                <Table.Row key={ph} color="fg.muted">
                  <Table.Cell textStyle="xs">{PHASE_PT[ph]}</Table.Cell>
                  {players.map(({ side }) => (
                    <Table.Cell key={side} {...cell} textStyle="xs">
                      {num(analysis.phaseAccuracy?.[ph]?.[side])}
                    </Table.Cell>
                  ))}
                </Table.Row>
              ))}
              {CLASSIFICATIONS.map((c, i) => (
                <Table.Row key={c} borderTopWidth={i === 0 ? '1px' : undefined}>
                  <Table.Cell>
                    <HStack gap="0">
                      <span className={`chip cls-bg-${c}`} />
                      {CLASSIFICATION_LABELS_PT[c]}
                    </HStack>
                  </Table.Cell>
                  {players.map(({ side }) => (
                    <Table.Cell key={side} {...cell} fontWeight="semibold" color={analysis.counts[side][c] ? 'fg.default' : 'fg.subtle'}>
                      {analysis.counts[side][c]}
                    </Table.Cell>
                  ))}
                </Table.Row>
              ))}
            </Table.Body>
          </Table.Root>
        </Panel>
      )}
    </>
  );

  return <GameLayout kind="analysis" board={board} side={side} />;
}
