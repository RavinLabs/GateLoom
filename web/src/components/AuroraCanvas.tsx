import { useEffect, useRef } from 'react';

interface Star {
  x: number;
  y: number;
  r: number;
  phase: number;
  speed: number;
  hue: string;
}

interface Meteor {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
}

function buildRidge(width: number, baseY: number, amp: number, seed: number, points = 42): Array<[number, number]> {
  const pts: Array<[number, number]> = [];
  for (let i = 0; i <= points; i++) {
    const t = i / points;
    const x = t * width;
    const h =
      Math.sin(t * Math.PI * 3.1 + seed) * amp * 0.55 +
      Math.sin(t * Math.PI * 7.4 + seed * 1.9) * amp * 0.28 +
      Math.sin(t * Math.PI * 15.7 + seed * 3.1) * amp * 0.17;
    pts.push([x, baseY - Math.abs(h) * 0.9 - h * 0.35]);
  }
  return pts;
}

export function AuroraCanvas() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    let raf = 0;
    let w = 0;
    let h = 0;
    let dpr = 1;

    const stars: Star[] = Array.from({ length: 140 }, (_, i) => ({
      x: Math.random(),
      y: Math.random() * 0.62,
      r: 0.5 + Math.pow(Math.random(), 2.4) * 1.9,
      phase: Math.random() * Math.PI * 2,
      speed: 0.6 + Math.random() * 1.8,
      hue: i % 5 === 0 ? '#a5f3fc' : i % 7 === 0 ? '#ddd6fe' : '#f8fafc',
    }));

    let meteor: Meteor | null = null;
    let nextMeteorAt = performance.now() + 2600;

    let farRidge: Array<[number, number]> = [];
    let midRidge: Array<[number, number]> = [];
    let nearRidge: Array<[number, number]> = [];

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = Math.max(300, Math.round(rect.width));
      h = Math.max(300, Math.round(rect.height));
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      farRidge = buildRidge(w, h * 0.72, h * 0.19, 1.3, 46);
      midRidge = buildRidge(w, h * 0.79, h * 0.15, 4.2, 40);
      nearRidge = buildRidge(w, h * 0.85, h * 0.08, 7.8, 32);
    };

    const drawRidge = (pts: Array<[number, number]>, fill: string, rimColor?: string) => {
      if (pts.length === 0) return;
      ctx.beginPath();
      ctx.moveTo(0, h);
      for (const [x, y] of pts) ctx.lineTo(x, y);
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
      if (rimColor) {
        ctx.beginPath();
        pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
        ctx.strokeStyle = rimColor;
        ctx.lineWidth = 1.25;
        ctx.stroke();
      }
    };

    const drawPineLine = (yBase: number) => {
      ctx.fillStyle = '#040911';
      const step = 18;
      for (let x = 0; x < w + step; x += step) {
        const seed = Math.sin(x * 12.9898) * 43758.5453;
        const frac = seed - Math.floor(seed);
        const treeH = 16 + frac * 28;
        const halfW = 5 + frac * 4;
        const y = yBase + Math.sin(x * 0.008) * 6;
        ctx.beginPath();
        ctx.moveTo(x, y - treeH);
        ctx.lineTo(x - halfW, y + 6);
        ctx.lineTo(x + halfW, y + 6);
        ctx.closePath();
        ctx.fill();
      }
    };

    const drawAuroraBand = (t: number, yCenter: number, amp: number, height: number, c1: string, c2: string, speed: number, offset: number) => {
      const cols = 48;
      ctx.save();
      ctx.filter = 'blur(26px)';
      ctx.beginPath();
      for (let i = 0; i <= cols; i++) {
        const u = i / cols;
        const x = u * w;
        const wave =
          Math.sin(u * 4.5 + t * speed + offset) * amp +
          Math.cos(u * 9.2 - t * speed * 0.6 + offset) * (amp * 0.35);
        const top = yCenter + wave - height * (0.48 + 0.35 * Math.sin(u * 6.2 + t * 0.45 + offset));
        if (i === 0) ctx.moveTo(x, top);
        else ctx.lineTo(x, top);
      }
      for (let i = cols; i >= 0; i--) {
        const u = i / cols;
        const x = u * w;
        const wave =
          Math.sin(u * 4.5 + t * speed + offset) * amp +
          Math.cos(u * 9.2 - t * speed * 0.6 + offset) * (amp * 0.35);
        const bot = yCenter + wave + height * 0.22;
        ctx.lineTo(x, bot);
      }
      ctx.closePath();
      const g = ctx.createLinearGradient(0, yCenter + height * 0.3, 0, yCenter - height * 0.7);
      g.addColorStop(0, 'rgba(0,0,0,0)');
      g.addColorStop(0.35, c1.replace('ALPHA', '0.32'));
      g.addColorStop(0.75, c2.replace('ALPHA', '0.24'));
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fill();
      ctx.restore();
    };

    const render = (now: number) => {
      const t = now * 0.001;

      // Sky gradient
      const sky = ctx.createLinearGradient(0, 0, 0, h);
      sky.addColorStop(0, '#040814');
      sky.addColorStop(0.42, '#08142b');
      sky.addColorStop(0.72, '#0a2234');
      sky.addColorStop(1, '#06101c');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h);

      // Crescent moon glow in upper right
      const mx = w * 0.8;
      const my = h * 0.16;
      const halo = ctx.createRadialGradient(mx, my, 4, mx, my, 120);
      halo.addColorStop(0, 'rgba(224,242,254,0.38)');
      halo.addColorStop(0.25, 'rgba(56,189,248,0.14)');
      halo.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(mx, my, 120, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#e0f2fe';
      ctx.beginPath();
      ctx.arc(mx, my, 15, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#071226';
      ctx.beginPath();
      ctx.arc(mx + 6, my - 4, 13, 0, Math.PI * 2);
      ctx.fill();

      // Twinkling stars
      for (const s of stars) {
        const tw = 0.35 + 0.65 * Math.sin(t * s.speed + s.phase);
        ctx.globalAlpha = tw;
        ctx.fillStyle = s.hue;
        ctx.beginPath();
        ctx.arc(s.x * w, s.y * h, s.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // Animated aurora curtains
      ctx.globalCompositeOperation = 'screen';
      drawAuroraBand(t, h * 0.28, 36, h * 0.32, 'rgba(52,211,153,ALPHA)', 'rgba(56,189,248,ALPHA)', 0.42, 0.2);
      drawAuroraBand(t, h * 0.34, 28, h * 0.26, 'rgba(56,189,248,ALPHA)', 'rgba(167,139,250,ALPHA)', 0.31, 2.4);
      ctx.globalCompositeOperation = 'source-over';

      // Shooting star
      if (!reduceMotion && now > nextMeteorAt && !meteor) {
        meteor = {
          x: w * (0.15 + Math.random() * 0.55),
          y: h * (0.04 + Math.random() * 0.2),
          vx: 360 + Math.random() * 180,
          vy: 140 + Math.random() * 70,
          life: 0,
          maxLife: 0.7,
        };
        nextMeteorAt = now + 4500 + Math.random() * 5000;
      }
      if (meteor) {
        meteor.life += 0.016;
        const p = meteor.life / meteor.maxLife;
        const mx2 = meteor.x + meteor.vx * meteor.life;
        const my2 = meteor.y + meteor.vy * meteor.life;
        const grad = ctx.createLinearGradient(mx2, my2, mx2 - meteor.vx * 0.14, my2 - meteor.vy * 0.14);
        grad.addColorStop(0, `rgba(224,242,254,${Math.max(0, 1 - p)})`);
        grad.addColorStop(1, 'rgba(56,189,248,0)');
        ctx.strokeStyle = grad;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(mx2, my2);
        ctx.lineTo(mx2 - meteor.vx * 0.14, my2 - meteor.vy * 0.14);
        ctx.stroke();
        if (p >= 1) meteor = null;
      }

      // Layered misty mountain ridges with moonlight rim highlight
      drawRidge(farRidge, '#0c1d34', 'rgba(125,211,252,0.22)');
      drawRidge(midRidge, '#071324', 'rgba(52,211,153,0.16)');
      drawRidge(nearRidge, '#050c17');

      // Lake shimmer reflecting aurora colors
      const lakeY = h * 0.87;
      const lake = ctx.createLinearGradient(0, lakeY, 0, h);
      lake.addColorStop(0, 'rgba(16, 42, 62, 0.85)');
      lake.addColorStop(1, 'rgba(4, 9, 18, 0.98)');
      ctx.fillStyle = lake;
      ctx.fillRect(0, lakeY, w, h - lakeY);
      ctx.globalCompositeOperation = 'screen';
      for (let i = 0; i < 18; i++) {
        const y = lakeY + 5 + i * ((h - lakeY) / 18);
        const shift = Math.sin(t * 0.9 + i * 0.8) * 18;
        ctx.fillStyle = i % 2 === 0 ? 'rgba(52,211,153,0.09)' : 'rgba(56,189,248,0.09)';
        ctx.fillRect(w * 0.15 + shift, y, w * 0.7, 1.5);
      }
      ctx.globalCompositeOperation = 'source-over';

      // Foreground pine tree ridge
      drawPineLine(h * 0.92);

      if (!reduceMotion) raf = requestAnimationFrame(render);
    };

    resize();
    window.addEventListener('resize', resize);
    render(performance.now());
    return () => {
      window.removeEventListener('resize', resize);
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      style={{
        position: 'absolute',
        inset: 0,
        width: '100%',
        height: '100%',
        display: 'block',
        pointerEvents: 'none',
        zIndex: 0,
      }}
    />
  );
}
