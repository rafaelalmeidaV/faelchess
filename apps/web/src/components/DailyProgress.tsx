import { dailyDone, dailyPoints, dailySummary, type DailyHistory } from '@faelchess/shared';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useState } from 'react';
import { css, cx } from 'styled-system/css';
import { Grid, HStack, Stack } from 'styled-system/jsx';
import { Muted, Panel } from './kit';
import { IconButton, Text } from './ui';

const WEEKDAYS = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];
const pad = (n: number) => String(n).padStart(2, '0');

const cell = css({
  aspectRatio: '1',
  borderRadius: 'l2',
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  justifyContent: 'center',
  lineHeight: '1.15',
  textStyle: 'xs',
  fontVariantNumeric: 'tabular-nums',
  borderWidth: '1px',
  borderColor: 'transparent',
});
// Quanto mais pontos no dia, mais forte o verde.
const tone = {
  high: css({ bg: 'jade.9', color: 'white' }),
  mid: css({ bg: 'jade.7', color: 'white' }),
  low: css({ bg: 'jade.5', color: 'fg.default' }),
  zero: css({ bg: 'red.5', color: 'fg.default' }),
  started: css({ borderColor: 'jade.7', borderStyle: 'dashed', color: 'fg.default' }),
  missed: css({ borderColor: 'border', color: 'fg.subtle' }),
  none: css({ color: 'fg.subtle' }),
};
const todayRing = css({ outlineWidth: '2px', outlineStyle: 'solid', outlineColor: 'fg.default', outlineOffset: '1px' });

function describe(history: DailyHistory, date: string, first: string | undefined, today: string): { tone: keyof typeof tone; text: string; mark?: string } {
  const results = history[date];
  if (results?.some((r) => r !== null)) {
    const p = dailyPoints(results);
    if (!dailyDone(results)) return { tone: 'started', text: `começou, ${p} pontos`, mark: String(p) };
    return { tone: p >= 40 ? 'high' : p >= 20 ? 'mid' : p > 0 ? 'low' : 'zero', text: `${p} pontos`, mark: String(p) };
  }
  if (first && date > first && date < today) return { tone: 'missed', text: 'não fez', mark: '–' };
  return { tone: 'none', text: date === today ? 'ainda não fez' : '' };
}

/** Pontos, sequência e calendário do desafio diário. */
export function DailyProgress({ history, today }: { history: DailyHistory; today: string }) {
  const [month, setMonth] = useState(today.slice(0, 7));
  const { points, streak, best } = dailySummary(history, today);
  const first = Object.keys(history).sort()[0];
  const firstMonth = (first ?? today).slice(0, 7);

  const [y, m] = month.split('-').map(Number);
  const move = (delta: number) => {
    const d = new Date(Date.UTC(y, m - 1 + delta, 1));
    setMonth(`${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}`);
  };
  const blanks = new Date(Date.UTC(y, m - 1, 1)).getUTCDay();
  const total = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const title = new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric', timeZone: 'UTC' });
  const monthPoints = Object.entries(history).reduce((sum, [d, r]) => sum + (d.startsWith(month) ? dailyPoints(r) : 0), 0);

  return (
    <Panel gap="4">
      <HStack justify="space-between" gap="3">
        {[
          [points, 'pontos no total'],
          [streak, streak === 1 ? 'dia seguido' : 'dias seguidos'],
          [best, 'melhor sequência'],
        ].map(([n, label]) => (
          <Stack key={label} gap="0">
            <Text fontWeight="bold" textStyle="xl" fontVariantNumeric="tabular-nums">
              {n}
            </Text>
            <Muted>{label}</Muted>
          </Stack>
        ))}
      </HStack>
      <Stack gap="2" w="full" maxW="xs">
        <HStack justify="space-between">
          <IconButton size="xs" variant="plain" aria-label="Mês anterior" onClick={() => move(-1)} disabled={month <= firstMonth}>
            <ChevronLeft />
          </IconButton>
          <Text textStyle="sm" fontWeight="semibold">
            {title} · {monthPoints} pontos
          </Text>
          <IconButton size="xs" variant="plain" aria-label="Próximo mês" onClick={() => move(1)} disabled={month >= today.slice(0, 7)}>
            <ChevronRight />
          </IconButton>
        </HStack>
        <Grid columns={7} gap="1.5">
          {WEEKDAYS.map((d, i) => (
            <Text key={i} textStyle="xs" color="fg.subtle" textAlign="center" aria-hidden="true">
              {d}
            </Text>
          ))}
          {Array.from({ length: blanks }, (_, i) => (
            <span key={`b${i}`} />
          ))}
          {Array.from({ length: total }, (_, i) => {
            const date = `${month}-${pad(i + 1)}`;
            const d = describe(history, date, first, today);
            const label = `${i + 1}${d.text ? `: ${d.text}` : ''}`;
            return (
              <div key={date} role="img" className={cx(cell, tone[d.tone], date === today && todayRing)} aria-label={label} title={label}>
                <span>{i + 1}</span>
                {d.mark && <strong>{d.mark}</strong>}
              </div>
            );
          })}
        </Grid>
        <Muted textStyle="xs">O número em negrito são os pontos do dia. Traço: dia sem fazer.</Muted>
      </Stack>
    </Panel>
  );
}
