import { Snowflake } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef } from 'react';
import { css } from 'styled-system/css';
import { useStoredFlag } from '../lib/storedFlag';
import { IconButton } from './ui';

const SNOW_KEY = 'faelchess:snow';

/** De 1º de dezembro a 10 de janeiro, na data do aparelho. */
export function isXmasSeason(d = new Date()): boolean {
  return d.getMonth() === 11 || (d.getMonth() === 0 && d.getDate() <= 10);
}

interface Flake {
  x: number;
  y: number;
  r: number;
  /** Pixels por segundo. */
  fall: number;
  sway: number;
  phase: number;
  alpha: number;
  /** Os maiores são desenhados como floco de seis pontas; os outros, como bolinha. */
  star: boolean;
}

function newFlake(w: number, h: number, anywhere: boolean): Flake {
  const depth = Math.random();
  const r = 1 + depth * 2.6;
  return {
    x: Math.random() * w,
    y: anywhere ? Math.random() * h : -12,
    r,
    fall: 22 + depth * 48,
    sway: 8 + Math.random() * 18,
    phase: Math.random() * Math.PI * 2,
    alpha: 0.35 + depth * 0.5,
    star: r > 2.9,
  };
}

function drawFlake(ctx: CanvasRenderingContext2D, f: Flake, t: number) {
  const x = f.x + Math.sin(t * 0.6 + f.phase) * f.sway;
  ctx.globalAlpha = f.alpha;
  ctx.beginPath();
  if (f.star) {
    const len = f.r * 2;
    for (let i = 0; i < 3; i++) {
      const a = f.phase + t * 0.3 + (i * Math.PI) / 3;
      ctx.moveTo(x - Math.cos(a) * len, f.y - Math.sin(a) * len);
      ctx.lineTo(x + Math.cos(a) * len, f.y + Math.sin(a) * len);
    }
    ctx.stroke();
  } else {
    ctx.arc(x, f.y, f.r, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** Neve num canvas só, atrás de tudo: nunca passa na frente do tabuleiro. Para sozinha com a aba escondida. */
function SnowCanvas() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    let w = 0;
    let h = 0;
    let flakes: Flake[] = [];
    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = window.innerWidth;
      h = window.innerHeight;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = ctx.strokeStyle = '#fff';
      ctx.lineWidth = 1;
      const count = Math.min(140, Math.round((w * h) / 9000));
      flakes = Array.from({ length: count }, (_, i) => flakes[i] ?? newFlake(w, h, true));
    };
    resize();
    window.addEventListener('resize', resize);

    let raf = 0;
    let last = performance.now();
    const frame = (now: number) => {
      // Limite: ao voltar para a aba, a neve não dá um salto.
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      ctx.clearRect(0, 0, w, h);
      for (let i = 0; i < flakes.length; i++) {
        flakes[i].y += flakes[i].fall * dt;
        if (flakes[i].y > h + 12) flakes[i] = newFlake(w, h, false);
        drawFlake(ctx, flakes[i], now / 1000);
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
    };
  }, []);

  return (
    <canvas
      ref={ref}
      aria-hidden="true"
      className={css({ position: 'fixed', inset: '0', w: 'full', h: 'full', pointerEvents: 'none', zIndex: 'hide' })}
    />
  );
}

/** Botão de Natal no canto: liga a neve e o fundo verde (html[data-xmas] no styles.css). A escolha fica no navegador. */
function SnowToggle() {
  const [on, setOn] = useStoredFlag(SNOW_KEY, false);
  useLayoutEffect(() => {
    document.documentElement.dataset.xmas = on ? 'on' : 'off';
  }, [on]);
  const label = on ? 'Desligar o Natal' : 'Ligar o Natal';
  return (
    <>
      {on && <SnowCanvas />}
      <IconButton
        variant="surface"
        color={on ? 'jade.11' : 'fg.muted'}
        size={{ base: 'sm', md: 'md' }}
        aria-label={label}
        aria-pressed={on}
        title={label}
        onClick={() => setOn(!on)}
        position="fixed"
        right={{ base: '3', md: '5' }}
        bottom={{ base: '3', md: '5' }}
        zIndex="docked"
        borderRadius="full"
      >
        <Snowflake />
      </IconButton>
    </>
  );
}

/** Fora da época o botão some, e a neve e o verde não ligam nem para quem deixou ligado. */
export function Snow() {
  return isXmasSeason() ? <SnowToggle /> : null;
}
