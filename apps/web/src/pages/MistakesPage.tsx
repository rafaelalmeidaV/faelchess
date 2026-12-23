import { formatEval, playUci, type Mistake, type MistakeStats } from '@faelchess/shared';
import { Chess } from 'chess.js';
import type { DrawShape } from 'chessground/draw';
import type { Key } from 'chessground/types';
import { ArrowRight, KeyRound, Lightbulb } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Box, HStack, Stack } from 'styled-system/jsx';
import { Board, type BoardColor } from '../components/Board';
import { Clock } from '../components/Clock';
import { GameLayout } from '../components/GameLayout';
import { Muted, Panel } from '../components/kit';
import { HIT_MOODS, MISS_MOODS, MascotSays } from '../components/Mascot';
import { Alert, Button, Heading, Link, Spinner, Text } from '../components/ui';
import { api } from '../lib/api';
import { capturedFor, materialFromFen } from '../lib/material';
import { getAccessKey, type Profile } from '../lib/profile';
import { playSound, soundForSan } from '../lib/sound';
import { useMistakeJudge } from '../lib/useMistakeJudge';

const day = (iso: string) => new Date(iso).toLocaleDateString('pt-BR', { day: 'numeric', month: 'long', year: 'numeric' });
const moveLabel = (m: Mistake, san: string) => `${Math.ceil(m.ply / 2)}${m.color === 'w' ? '.' : '...'} ${san}`;

export function MistakesPage({ profile }: { profile: Profile }) {
  if (!getAccessKey())
    return (
      <Panel maxW="lg">
        <HStack gap="2">
          <KeyRound />
          <Heading as="h2" textStyle="lg">
            Precisa da chave de acesso
          </Heading>
        </HStack>
        <Muted>Esta área usa as partidas salvas e analisadas, que só existem para quem tem a chave.</Muted>
        <Box>
          <Button asChild variant="surface">
            <a href="#/settings">Abrir o perfil</a>
          </Button>
        </Box>
      </Panel>
    );
  return <Trainer profile={profile} />;
}

function Trainer({ profile }: { profile: Profile }) {
  const [mistake, setMistake] = useState<Mistake | null>(null);
  const [stats, setStats] = useState<MistakeStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  /** Lance na tela: sendo conferido ou já aceito. */
  const [tried, setTried] = useState<{ uci: string; san: string; fen: string } | null>(null);
  const [checking, setChecking] = useState(false);
  /** Muda a cada lance recusado: redesenha a posição, senão a peça ficaria onde foi solta. */
  const [syncKey, setSyncKey] = useState(0);
  /** Último lance recusado; `same` = repetiu o erro da partida. */
  const [wrong, setWrong] = useState<{ san: string; same: boolean } | null>(null);
  const [outcome, setOutcome] = useState<'solved' | 'revealed' | null>(null);
  const [failed, setFailed] = useState(false);
  const [dueAt, setDueAt] = useState('');
  const [brilliant, setBrilliant] = useState(false);
  /** Quantas respostas já houve: escolhe a próxima cara do mascote. */
  const [hits, setHits] = useState(0);
  const { prepare, isGood, isBrilliant } = useMistakeJudge();
  // Posição atual fora do closure: descarta respostas que chegam depois de trocar de posição ou sair.
  const current = useRef<Mistake | null>(null);

  const loadNext = useCallback(async () => {
    current.current = null;
    setLoading(true);
    setError('');
    try {
      const { mistake: m, stats: s } = await api.nextMistake(profile.userId);
      current.current = m;
      setMistake(m);
      setStats(s);
      setTried(null);
      setChecking(false);
      setWrong(null);
      setOutcome(null);
      setBrilliant(false);
      setFailed(false);
      setDueAt('');
      if (m) void prepare(m.fen).catch(() => {});
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [profile.userId, prepare]);

  useEffect(() => {
    void loadNext();
    return () => {
      current.current = null;
    };
  }, [loadNext]);

  const record = (m: Mistake, win: boolean) => {
    api
      .mistakeAttempt(profile.userId, m.gameId, m.ply, win)
      .then((r) => current.current === m && setDueAt(r.dueAt))
      .catch((e) => current.current === m && setError(`A resposta não foi salva: ${(e as Error).message}`));
  };

  const onMove = async (uci: string) => {
    const m = mistake;
    if (!m || outcome || checking) return;
    const chess = new Chess(m.fen);
    const mv = playUci(chess, uci);
    if (!mv) return;
    playSound(soundForSan(mv.san));
    setError('');
    setWrong(null);
    setTried({ uci, san: mv.san, fen: chess.fen() });
    const same = uci === m.playedUci;
    let good = uci === m.bestMove;
    if (!good && !same) {
      setChecking(true);
      try {
        good = await isGood(m.fen, uci);
      } catch {
        // Sem conferência não dá para dizer se acertou: devolve a peça e não registra nada.
        if (current.current !== m) return;
        setChecking(false);
        setTried(null);
        setSyncKey((k) => k + 1);
        setError('Não deu para conferir esse lance. Tente de novo.');
        return;
      }
      if (current.current !== m) return;
      setChecking(false);
    }
    if (good) {
      setOutcome('solved');
      setHits((n) => n + 1);
      void isBrilliant(m.fen, uci, m.ply)
        .then((b) => b && current.current === m && setBrilliant(true))
        .catch(() => {});
      if (!failed) record(m, true);
      return;
    }
    setTried(null);
    setSyncKey((k) => k + 1);
    setWrong({ san: mv.san, same });
    if (!failed) {
      setFailed(true);
      record(m, false);
    }
  };

  const reveal = () => {
    if (!mistake || outcome || checking) return;
    setTried(null);
    setWrong(null);
    setOutcome('revealed');
    if (!failed) {
      setFailed(true);
      record(mistake, false);
    }
  };

  // Só ao mostrar a resposta: verde = melhor lance, vermelho = o que foi jogado.
  const shapes = useMemo<DrawShape[]>(() => {
    if (!mistake || outcome !== 'revealed') return [];
    const arrow = (uci: string, brush: string) => ({ orig: uci.slice(0, 2) as Key, dest: uci.slice(2, 4) as Key, brush });
    return [arrow(mistake.playedUci, 'red'), arrow(mistake.bestMove, 'green')];
  }, [mistake, outcome]);

  const errorBox = error && (
    <Alert.Root colorPalette="red" variant="subtle">
      <Alert.Content>
        <Alert.Description>{error}</Alert.Description>
      </Alert.Content>
    </Alert.Root>
  );

  if (loading && !mistake)
    return (
      <HStack gap="2" color="fg.muted">
        <Spinner size="sm" /> Procurando nas suas partidas…
      </HStack>
    );

  if (!mistake)
    return (
      <Stack gap="4" maxW="lg">
        {errorBox || (
          <Panel gap="2">
            <MascotSays mood={stats?.total ? 'happy' : 'idle'} speech="empty">
              <Heading as="h2" textStyle="lg">
                {stats?.total ? 'Tudo em dia!' : 'Nenhuma posição ainda'}
              </Heading>
              <Muted>
                {stats?.total
                  ? `Você já passou pelas ${stats.total} posições.${stats.nextDueAt ? ` A próxima volta em ${day(stats.nextDueAt)}.` : ''}`
                  : 'Quando uma partida sua for analisada e tiver peça entregue, a posição aparece aqui.'}
              </Muted>
            </MascotSays>
          </Panel>
        )}
        <Box>
          <Button variant="surface" onClick={() => void loadNext()}>
            Procurar de novo
          </Button>
        </Box>
      </Stack>
    );

  const orientation: BoardColor = mistake.color === 'w' ? 'white' : 'black';
  const opponent = mistake.color === 'w' ? 'b' : 'w';
  const sideName = mistake.color === 'w' ? 'brancas' : 'pretas';
  const fen = tried?.fen ?? mistake.fen;
  const lastUci = tried?.uci ?? mistake.prevUci;
  const material = materialFromFen(fen);
  const canMove = !outcome && !checking && !loading;

  const board = (
    <>
      <Clock name={mistake.game.opponent} sub={opponent === 'w' ? 'Brancas' : 'Pretas'} active={false} captured={capturedFor(material, opponent)} />
      <Board
        fen={fen}
        orientation={orientation}
        movable={canMove ? orientation : undefined}
        lastMove={lastUci ? [lastUci.slice(0, 2), lastUci.slice(2, 4)] : undefined}
        check={new Chess(fen).inCheck()}
        shapes={shapes}
        syncKey={syncKey}
        onMove={(uci) => void onMove(uci)}
      />
      <Clock name={profile.name} userId={profile.userId} sub={`Você · ${sideName}`} active={canMove} captured={capturedFor(material, mistake.color)} />
    </>
  );

  const nextButton = (
    <Button colorPalette="jade" size="lg" onClick={() => void loadNext()} disabled={loading}>
      Próxima posição <ArrowRight />
    </Button>
  );

  const side = (
    <>
      {errorBox}
      {outcome ? (
        <Panel gap="3" borderColor={outcome === 'solved' ? 'jade.7' : undefined}>
          <MascotSays mood={outcome === 'revealed' ? 'idle' : brilliant ? 'brilliant' : HIT_MOODS[(hits - 1) % HIT_MOODS.length]} speech={brilliant ? 'brilliant' : outcome}>
            <Heading as="h3" textStyle="md" color={outcome === 'solved' ? 'jade.11' : undefined}>
              {outcome === 'revealed' ? 'O lance era este' : brilliant ? 'Lance brilhante!!' : failed ? 'Achou! Errar faz parte' : 'Desta vez você acertou!'}
            </Heading>
            {outcome === 'revealed' && <Muted>A seta verde é o melhor lance. A vermelha é o que você jogou.</Muted>}
          </MascotSays>
          <Stack gap="1.5">
            {tried && tried.uci !== mistake.bestMove && <Answer label="Seu lance agora" san={moveLabel(mistake, tried.san)} />}
            <Answer label="Melhor lance" san={moveLabel(mistake, mistake.bestMoveSan)} value={formatEval(mistake.evalBefore)} color="jade.11" />
            <Answer label="Na partida você jogou" san={moveLabel(mistake, mistake.playedSan)} value={formatEval(mistake.evalAfter)} color="red.11" />
          </Stack>
          {dueAt && <Muted>Esta posição volta em {day(dueAt)}.</Muted>}
          {nextButton}
        </Panel>
      ) : (
        <Panel gap="3" borderColor={wrong ? 'red.7' : undefined}>
          {checking ? (
            <MascotSays mood="thinking" speech="checking">
              <Text>Deixa eu conferir {tried?.san}…</Text>
            </MascotSays>
          ) : wrong ? (
            <MascotSays mood={MISS_MOODS[(syncKey - 1) % MISS_MOODS.length]} speech={`wrong-${syncKey}`}>
              <Heading as="h3" textStyle="md" color="red.11">
                {wrong.same ? `${wrong.san} foi o erro da partida` : `${wrong.san} não resolve`}
              </Heading>
              <Muted>Tente outro lance.</Muted>
            </MascotSays>
          ) : (
            <MascotSays speech={`${mistake.gameId}-${mistake.ply}`}>
              <Heading as="h3" textStyle="md">
                Aqui você entregou material
              </Heading>
              <Muted>Encontre um lance bom para as {sideName}. Não precisa ser o melhor.</Muted>
            </MascotSays>
          )}
          <Box>
            <Button variant="surface" onClick={reveal} disabled={checking || loading}>
              <Lightbulb /> Ver resposta
            </Button>
          </Box>
        </Panel>
      )}

      <Panel gap="1">
        <Text fontWeight="semibold">Contra {mistake.game.opponent}</Text>
        <Muted>
          {day(mistake.game.finishedAt)}
          {mistake.attempts > 0 ? ' · repetição' : ' · primeira vez'}
        </Muted>
        {/* Só depois de responder: a partida mostra o lance e a análise. */}
        {outcome && (
          <Link href={`#/game/${mistake.gameId}?ply=${mistake.ply}`} textStyle="sm" color="jade.11">
            Ver na partida <ArrowRight size={14} />
          </Link>
        )}
      </Panel>

      {stats && (
        <Panel flexDirection="row" justifyContent="space-between" gap="3">
          <Count n={stats.fresh} label="novas" />
          <Count n={stats.due} label="para repetir" />
          <Count n={stats.learned} label="acertadas" />
          <Count n={stats.total} label="no total" />
        </Panel>
      )}
    </>
  );

  return <GameLayout board={board} side={side} />;
}

function Answer({ label, san, value, color }: { label: string; san: string; value?: string; color?: string }) {
  return (
    <HStack justify="space-between" gap="3">
      <Muted>{label}</Muted>
      <HStack gap="2">
        <Text fontWeight="semibold" style={color ? { color: `var(--colors-${color.replace('.', '-')})` } : undefined}>
          {san}
        </Text>
        {value && (
          <Text textStyle="sm" color="fg.muted" fontVariantNumeric="tabular-nums">
            {value}
          </Text>
        )}
      </HStack>
    </HStack>
  );
}

function Count({ n, label }: { n: number; label: string }) {
  return (
    <Stack gap="0">
      <Text fontWeight="bold" textStyle="xl" fontVariantNumeric="tabular-nums">
        {n}
      </Text>
      <Muted>{label}</Muted>
    </Stack>
  );
}
