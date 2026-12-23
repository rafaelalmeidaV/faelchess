import {
  DAILY_KINDS,
  DAILY_POINTS,
  dailyDone,
  dailyPoints,
  dailySummary,
  emptyDaily,
  mergeDaily,
  type DailyChallenge,
  type DailyHistory,
  type DailyStatus,
} from '@faelchess/shared';
import { Chess } from 'chess.js';
import { ArrowRight, Check, Eye, Lightbulb, Share2, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Box, Flex, Grid, HStack, Stack } from 'styled-system/jsx';
import { Board } from '../components/Board';
import { Clock } from '../components/Clock';
import { DailyProgress } from '../components/DailyProgress';
import { GameLayout } from '../components/GameLayout';
import { Muted, Panel } from '../components/kit';
import { Alert, Badge, Button, Heading, Spinner, Text, toaster } from '../components/ui';
import { api } from '../lib/api';
import { DAILY_LABEL } from '../lib/labels';
import { loadLocalDaily, saveLocalDaily } from '../lib/localDaily';
import { capturedFor, materialFromFen } from '../lib/material';
import { getAccessKey, type Profile } from '../lib/profile';
import { usePuzzleSolver } from '../lib/usePuzzleSolver';

const formatDate = (date: string) => date.split('-').reverse().join('/');
const days = (n: number) => `${n} ${n === 1 ? 'dia' : 'dias'}`;
const SYMBOL: Record<DailyStatus, string> = { clean: '✓', retry: '½', error: '✗', revealed: '✗' };

/** Resultado sem entregar a solução. */
function shareText(date: string, history: DailyHistory) {
  const results = history[date] ?? emptyDaily();
  const line = DAILY_KINDS.map((k, i) => `${DAILY_LABEL[k]} ${results[i] ? SYMBOL[results[i]] : '–'}`).join(' · ');
  const { streak } = dailySummary(history, date);
  return `Desafio diário do faelchess, ${formatDate(date)}\n${line}\n${dailyPoints(results)} de 60 pontos · sequência de ${days(streak)}\n${window.location.origin}/#/daily`;
}

export function DailyPage({ profile }: { profile: Profile }) {
  const [challenge, setChallenge] = useState<DailyChallenge | null>(null);
  const [history, setHistory] = useState<DailyHistory>({});
  const [index, setIndex] = useState(0);
  const [error, setError] = useState('');
  // Sempre o mais recente: errar e pedir a solução registram dois resultados no mesmo clique.
  const latest = useRef(history);
  const sent = useRef(0);
  // Sem a chave, o histórico fica só neste navegador.
  const guest = !getAccessKey();

  const update = useCallback((h: DailyHistory) => {
    latest.current = h;
    setHistory(h);
  }, []);

  const record = (status: DailyStatus) => {
    if (!challenge) return;
    const { date } = challenge;
    const results = [...(latest.current[date] ?? emptyDaily())];
    const next = mergeDaily(results[index], status);
    // Já terminado: refazer é só treino.
    if (next === results[index]) return;
    results[index] = next;
    update({ ...latest.current, [date]: results });
    if (guest) {
      saveLocalDaily(latest.current);
      return;
    }
    const n = ++sent.current;
    api
      .dailyResult(profile.userId, date, index, status)
      .then((r) => n === sent.current && update(r.history))
      .catch((e) => setError(`O resultado não foi salvo: ${(e as Error).message}`));
  };

  const solver = usePuzzleSolver(
    (_, win) => record(win ? 'clean' : 'error'),
    (outcome) => record(outcome === 'solved' ? 'retry' : 'revealed'),
  );
  const { start } = solver;

  const load = useCallback(async () => {
    setError('');
    try {
      const c = await api.daily(guest ? undefined : profile.userId);
      const h = c.history ?? loadLocalDaily();
      const first = Math.max(0, (h[c.date] ?? emptyDaily()).indexOf(null));
      setChallenge(c);
      update(h);
      setIndex(first);
      start(c.puzzles[first].puzzle);
    } catch (e) {
      setError((e as Error).message);
    }
  }, [guest, profile.userId, start, update]);

  useEffect(() => {
    void load();
  }, [load]);

  const errorBox = error && (
    <Alert.Root colorPalette="red" variant="subtle">
      <Alert.Content>
        <Alert.Description>{error}</Alert.Description>
      </Alert.Content>
    </Alert.Root>
  );

  if (!challenge || !solver.puzzle)
    return error ? (
      <Stack gap="4" maxW="lg">
        {errorBox}
        <Box>
          <Button variant="surface" onClick={() => void load()}>
            Tentar de novo
          </Button>
        </Box>
      </Stack>
    ) : (
      <HStack gap="2" color="fg.muted">
        <Spinner size="sm" /> Carregando o desafio de hoje…
      </HStack>
    );

  const { outcome, failed, wrong, step, fen, orientation, userColor, userTurn } = solver;
  const choose = (i: number) => {
    setIndex(i);
    start(challenge.puzzles[i].puzzle);
  };
  const results = history[challenge.date] ?? emptyDaily();
  const status = results[index];
  const done = dailyDone(results);
  const nextIndex = results.indexOf(null);
  const kind = DAILY_KINDS[index];
  const yourMoves = Math.floor(solver.puzzle.moves.length / 2);
  const material = materialFromFen(fen);
  const opponent = userColor === 'w' ? 'b' : 'w';
  const sideName = userColor === 'w' ? 'brancas' : 'pretas';

  const share = async () => {
    const text = shareText(challenge.date, history);
    try {
      // No celular abre o menu de compartilhar; no computador copia.
      if (navigator.share && window.matchMedia('(pointer: coarse)').matches) await navigator.share({ text });
      else {
        await navigator.clipboard.writeText(text);
        toaster.create({ title: 'Resultado copiado', type: 'success' });
      }
    } catch (e) {
      if ((e as Error).name !== 'AbortError') toaster.create({ title: 'Não deu para compartilhar', type: 'error' });
    }
  };

  const board = (
    <>
      <Clock name="Adversário" sub={opponent === 'w' ? 'Brancas' : 'Pretas'} active={!userTurn && !outcome} captured={capturedFor(material, opponent)} />
      <Board
        fen={fen}
        orientation={orientation}
        movable={userTurn ? orientation : undefined}
        lastMove={solver.lastMove}
        check={new Chess(fen).inCheck()}
        onMove={solver.onMove}
        syncKey={solver.syncKey}
      />
      <Clock name={profile.name} userId={profile.userId} sub={`Você · ${sideName}`} active={userTurn} captured={capturedFor(material, userColor)} />
    </>
  );

  const side = (
    <>
      {errorBox}
      <Panel gap="3">
        <HStack justify="space-between" gap="3">
          <Stack gap="0">
            <Heading as="h2" textStyle="lg">
              Desafio diário
            </Heading>
            <Muted>{formatDate(challenge.date)} · igual para todos</Muted>
          </Stack>
          <Stack gap="0" textAlign="right">
            <Text fontWeight="bold" textStyle="xl" fontVariantNumeric="tabular-nums">
              {dailyPoints(results)}
            </Text>
            <Muted whiteSpace="nowrap">de 60 pontos</Muted>
          </Stack>
        </HStack>
        <Grid columns={3} gap="2">
          {challenge.puzzles.map(({ kind: k }, i) => {
            const r = results[i];
            return (
              <Button key={k} variant={i === index ? 'surface' : 'outline'} colorPalette={i === index ? 'jade' : 'gray'} aria-pressed={i === index} onClick={() => choose(i)} px="2">
                {(r === 'clean' || r === 'retry') && <Check aria-label={r === 'clean' ? 'resolvido' : 'resolvido depois de errar'} />}
                {r === 'error' && <X aria-label="errou" />}
                {r === 'revealed' && <Eye aria-label="solução vista" />}
                {DAILY_LABEL[k]}
              </Button>
            );
          })}
        </Grid>
      </Panel>

      <Panel gap="3" borderColor={outcome === 'solved' ? 'jade.7' : wrong ? 'red.7' : undefined}>
        {outcome === 'solved' ? (
          <HStack gap="2" color="jade.11">
            <Check />
            <Heading as="h3" textStyle="lg" color="jade.11">
              {failed ? 'Resolvido (depois de errar)' : 'Resolvido!'}
            </Heading>
          </HStack>
        ) : outcome === 'revealed' ? (
          <Stack gap="1">
            <Heading as="h3" textStyle="lg">
              Solução
            </Heading>
            <Text fontFamily="mono" textStyle="sm">
              {solver.sans.slice(1).join(' ')}
            </Text>
          </Stack>
        ) : wrong ? (
          <HStack gap="2" color="red.11">
            <X />
            <Stack gap="0">
              <Heading as="h3" textStyle="md" color="red.11">
                Não é esse lance
              </Heading>
              <Text textStyle="sm" color="fg.muted">
                {status === 'error' ? `Tente de novo: resolver ainda vale ${DAILY_POINTS[kind] / 2} pontos.` : 'Tente de novo.'}
              </Text>
            </Stack>
          </HStack>
        ) : (
          <Stack gap="0">
            <Heading as="h3" textStyle="md">
              {step === 0 ? 'Observe a posição…' : step > 1 ? 'Isso! Continue.' : 'Sua vez'}
            </Heading>
            <Muted>
              Encontre a sequência para as {sideName}: {yourMoves} lances.{' '}
              {status === null
                ? `Vale ${DAILY_POINTS[kind]} pontos, ou ${DAILY_POINTS[kind] / 2} se errar no caminho.`
                : status === 'error'
                  ? `Resolver ainda vale ${DAILY_POINTS[kind] / 2} pontos.`
                  : 'Este já contou: agora é treino.'}
            </Muted>
          </Stack>
        )}
        {outcome && <Badge size="lg" alignSelf="flex-start">Rating {solver.puzzle.rating}</Badge>}
        {outcome && nextIndex >= 0 && (
          <Button colorPalette="jade" size="lg" onClick={() => choose(nextIndex)}>
            Próximo: {DAILY_LABEL[DAILY_KINDS[nextIndex]]} <ArrowRight />
          </Button>
        )}
        {!outcome && (
          <Flex>
            <Button variant="surface" onClick={solver.reveal} disabled={step === 0}>
              <Lightbulb /> Ver solução
            </Button>
          </Flex>
        )}
      </Panel>

      {done && (
        <Panel gap="3">
          <Stack gap="0">
            <Heading as="h3" textStyle="md">
              {dailyPoints(results)} pontos hoje
            </Heading>
            <Muted>Amanhã tem outros três. Se quiser, refaça os de hoje para treinar.</Muted>
          </Stack>
          <Flex>
            <Button variant="surface" onClick={() => void share()}>
              <Share2 /> Compartilhar resultado
            </Button>
          </Flex>
        </Panel>
      )}

      <DailyProgress history={history} today={challenge.date} />
    </>
  );

  return <GameLayout board={board} side={side} />;
}
