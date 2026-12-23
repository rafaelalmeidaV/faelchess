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
  const x = swayX(f, t);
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

/** Largura de cada coluna do monte de neve, em pixels. */
const COL = 3;
/** Alcance de um floco que pousa, em colunas para cada lado. */
const SPREAD = 7;

/**
 * Neve acumulada embaixo da tela. Cada coluna tem um teto (ondulado, para o monte não ficar reto) e
 * cresce cada vez mais devagar perto dele: pode ficar ligado para sempre sem encher a tela.
 */
class SnowBank {
  private heights = new Float32Array(0);
  private limits = new Float32Array(0);
  private readonly seed = Math.random() * 100;

  resize(w: number) {
    const n = Math.ceil(w / COL) + 1;
    if (n === this.heights.length) return;
    const old = this.heights;
    this.heights = Float32Array.from({ length: n }, (_, i) => (old.length ? old[Math.floor((i * old.length) / n)] : 0));
    const base = w < 600 ? 22 : 32;
    this.limits = Float32Array.from({ length: n }, (_, i) => {
      const x = i * COL + this.seed * 50;
      return base * (1 + 0.28 * Math.sin(x / 130) + 0.16 * Math.sin(x / 47 + 1));
    });
  }

  heightAt(x: number): number {
    return this.heights[Math.max(0, Math.min(this.heights.length - 1, Math.round(x / COL)))] ?? 0;
  }

  land(x: number, r: number) {
    const center = Math.round(x / COL);
    for (let d = -SPREAD; d <= SPREAD; d++) {
      const i = center + d;
      if (i < 0 || i >= this.heights.length) continue;
      const bump = r * 0.9 * (0.5 + 0.5 * Math.cos((Math.PI * d) / (SPREAD + 1)));
      this.heights[i] += bump * Math.max(0, 1 - this.heights[i] / this.limits[i]);
    }
  }

  draw(ctx: CanvasRenderingContext2D, w: number, h: number) {
    ctx.globalAlpha = 0.82;
    ctx.beginPath();
    ctx.moveTo(0, h);
    for (let i = 0; i < this.heights.length; i++) ctx.lineTo(i * COL, h - this.heights[i]);
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fill();
  }
}

const swayX = (f: Flake, t: number) => f.x + Math.sin(t * 0.6 + f.phase) * f.sway;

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
    const bank = new SnowBank();
    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = window.innerWidth;
      h = window.innerHeight;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = ctx.strokeStyle = '#fff';
      ctx.lineWidth = 1;
      bank.resize(w);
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
        const x = swayX(flakes[i], now / 1000);
        if (flakes[i].y >= h - bank.heightAt(x)) {
          bank.land(x, flakes[i].r);
          flakes[i] = newFlake(w, h, false);
        }
        drawFlake(ctx, flakes[i], now / 1000);
      }
      bank.draw(ctx, w, h);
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
        // Flutua sobre o conteúdo: o desfoque mantém o ícone legível com o fundo transparente.
        backdropFilter="blur(10px)"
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
