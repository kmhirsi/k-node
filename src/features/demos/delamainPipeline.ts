import {
  DEMO_H,
  DEMO_W,
  type DemoFactory,
  type DemoSurface,
  MONO,
  type PointerKind,
  SANS,
  createSurfaceCanvas,
  inRect,
  roundRect,
} from './surface';

type DelamainMode = 'plan' | 'swarm';
type TaskStatus = 'waiting' | 'coding' | 'checking' | 'done';

interface PlanStop {
  readonly label: string;
  readonly sub: string;
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

interface SwarmTaskDef {
  readonly label: string;
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly deps: readonly number[];
  readonly coderIdx: 0 | 1;
  readonly checkerIdx: 2 | 3;
  readonly duration: number;
}

interface SwarmTaskState {
  status: TaskStatus;
  progress: number;
  doneAt: number;
}

interface SwarmPersona {
  readonly name: string;
  readonly color: string;
  readonly accent: string;
  readonly homeX: number;
  readonly homeY: number;
  x: number;
  y: number;
  fromX: number;
  fromY: number;
  targetX: number;
  targetY: number;
  hopT: number;
  busy: boolean;
  trail: Array<{ x: number; y: number }>;
}

const PAD = 24;
const TAB_PLAN = { x: PAD, y: 14, w: 122, h: 30 } as const;
const TAB_SWARM = { x: PAD + 132, y: 14, w: 134, h: 30 } as const;

const PLAN_STOPS: readonly PlanStop[] = [
  { label: 'Idea', sub: 'Build k-node.ch', x: 34, y: 132, w: 122, h: 86 },
  { label: 'Style', sub: '3D Foil Cards', x: 198, y: 80, w: 128, h: 68 },
  { label: 'Sections', sub: 'Hub · Deck · CV', x: 198, y: 184, w: 128, h: 68 },
  { label: 'Plan Ready', sub: '4 Site Tasks', x: 368, y: 122, w: 132, h: 96 },
  { label: 'Launch', sub: 'Start Swarm', x: 542, y: 132, w: 112, h: 78 },
];

const SWARM_TASKS: readonly SwarmTaskDef[] = [
  {
    label: 'Server Hub',
    x: 36,
    y: 84,
    w: 158,
    h: 74,
    deps: [],
    coderIdx: 0,
    checkerIdx: 2,
    duration: 1.5,
  },
  {
    label: '3D Cards',
    x: 36,
    y: 190,
    w: 158,
    h: 74,
    deps: [],
    coderIdx: 1,
    checkerIdx: 3,
    duration: 1.8,
  },
  {
    label: 'Live Demos',
    x: 252,
    y: 84,
    w: 158,
    h: 74,
    deps: [0],
    coderIdx: 0,
    checkerIdx: 2,
    duration: 1.6,
  },
  {
    label: 'CV & Ship',
    x: 252,
    y: 190,
    w: 158,
    h: 74,
    deps: [0, 1],
    coderIdx: 1,
    checkerIdx: 3,
    duration: 1.7,
  },
];

const SHIP_NODE = { x: 478, y: 122, w: 168, h: 106 } as const;

function createInitialTasks(): SwarmTaskState[] {
  return Array.from({ length: SWARM_TASKS.length }, () => ({
    status: 'waiting' as TaskStatus,
    progress: 0,
    doneAt: -1,
  }));
}

function createPersonas(): SwarmPersona[] {
  const defs = [
    { name: 'Coder 1', color: '#38bdf8', accent: '#bae6fd', homeX: 116, homeY: 298 },
    { name: 'Coder 2', color: '#2dd4bf', accent: '#99f6e4', homeX: 266, homeY: 298 },
    { name: 'Tester', color: '#fbbf24', accent: '#fde68a', homeX: 416, homeY: 298 },
    { name: 'Reviewer', color: '#a78bfa', accent: '#ddd6fe', homeX: 566, homeY: 298 },
  ] as const;

  return defs.map((d) => ({
    name: d.name,
    color: d.color,
    accent: d.accent,
    homeX: d.homeX,
    homeY: d.homeY,
    x: d.homeX,
    y: d.homeY,
    fromX: d.homeX,
    fromY: d.homeY,
    targetX: d.homeX,
    targetY: d.homeY,
    hopT: 1,
    busy: false,
    trail: [],
  }));
}

function setPersonaTarget(p: SwarmPersona, tx: number, ty: number, busy: boolean): void {
  p.busy = busy;
  if (Math.hypot(p.targetX - tx, p.targetY - ty) > 6) {
    p.fromX = p.x;
    p.fromY = p.y;
    p.targetX = tx;
    p.targetY = ty;
    p.hopT = 0;
  }
}

function stepPersona(p: SwarmPersona, dt: number): void {
  if (p.hopT < 1) {
    p.hopT = Math.min(1, p.hopT + dt * 2.5);
    const t = p.hopT;
    const ease = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
    const dist = Math.hypot(p.targetX - p.fromX, p.targetY - p.fromY);
    const arcHeight = Math.min(48, Math.max(18, dist * 0.22));
    p.x = p.fromX + (p.targetX - p.fromX) * ease;
    p.y = p.fromY + (p.targetY - p.fromY) * ease - Math.sin(t * Math.PI) * arcHeight;

    p.trail.push({ x: p.x, y: p.y });
    if (p.trail.length > 9) {
      p.trail.shift();
    }
  } else {
    p.x = p.targetX;
    p.y = p.targetY;
    if (p.trail.length > 0) {
      p.trail.shift();
    }
  }
}

function drawBackdrop(ctx: CanvasRenderingContext2D): void {
  ctx.fillStyle = '#07110d';
  ctx.fillRect(0, 0, DEMO_W, DEMO_H);

  const glow = ctx.createRadialGradient(DEMO_W * 0.5, 54, 16, DEMO_W * 0.5, 150, 340);
  glow.addColorStop(0, 'rgba(16, 185, 129, 0.16)');
  glow.addColorStop(0.65, 'rgba(15, 108, 74, 0.06)');
  glow.addColorStop(1, 'rgba(7, 17, 13, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, DEMO_W, DEMO_H);

  ctx.fillStyle = 'rgba(52, 211, 153, 0.08)';
  for (let y = 60; y < DEMO_H - 14; y += 24) {
    for (let x = 24; x < DEMO_W - 14; x += 24) {
      ctx.fillRect(x, y, 1.5, 1.5);
    }
  }
}

function drawCurve(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  lit: boolean,
): void {
  const cx = (x1 + x2) * 0.5;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.bezierCurveTo(cx, y1, cx, y2, x2, y2);
  ctx.strokeStyle = lit ? '#34d399' : '#1e3e32';
  ctx.lineWidth = lit ? 2.4 : 1.5;
  ctx.stroke();
}

function drawPersonaAvatar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  name: string,
  color: string,
  accent: string,
  busy: boolean,
  jumping: boolean,
  elapsed: number,
  phaseSeed: number,
  trail: readonly { x: number; y: number }[],
): void {
  // Motion trail while leaping
  for (let i = 0; i < trail.length; i += 1) {
    const pt = trail[i];
    if (!pt) {
      continue;
    }
    const frac = (i + 1) / (trail.length + 1);
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, 4 + frac * 5, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.globalAlpha = frac * 0.32;
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  const bob = jumping ? 0 : Math.sin(elapsed * (busy ? 9 : 3.5) + phaseSeed) * (busy ? 2.8 : 1.5);
  const py = y + bob;

  ctx.save();
  // Soft glow aura
  ctx.beginPath();
  ctx.arc(x, py, busy || jumping ? 18 : 14, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.globalAlpha = busy || jumping ? 0.24 : 0.12;
  ctx.fill();
  ctx.globalAlpha = 1;

  // Bot head body
  ctx.fillStyle = '#091812';
  roundRect(ctx, x - 14, py - 12, 28, 22, 7);
  ctx.fill();
  ctx.strokeStyle = color;
  ctx.lineWidth = 2.2;
  ctx.stroke();

  // Antenna
  ctx.beginPath();
  ctx.moveTo(x, py - 12);
  ctx.lineTo(x, py - 17);
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.8;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x, py - 18.5, 2.3, 0, Math.PI * 2);
  ctx.fillStyle = accent;
  ctx.fill();

  // Visor & glowing eyes
  ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
  roundRect(ctx, x - 9, py - 7, 18, 10, 4);
  ctx.fill();

  ctx.fillStyle = accent;
  const eyeScale = busy ? 2.3 : 1.9;
  ctx.beginPath();
  ctx.arc(x - 4.5, py - 2, eyeScale, 0, Math.PI * 2);
  ctx.arc(x + 4.5, py - 2, eyeScale, 0, Math.PI * 2);
  ctx.fill();

  // Crisp name tag pill under avatar
  ctx.font = `700 10px ${MONO}`;
  const labelW = ctx.measureText(name).width + 12;
  ctx.fillStyle = 'rgba(7, 17, 13, 0.92)';
  roundRect(ctx, x - labelW / 2, py + 12, labelW, 15, 4);
  ctx.fill();
  ctx.strokeStyle = color;
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.fillStyle = accent;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(name, x, py + 19.5);
  ctx.restore();
}

function drawHeader(
  ctx: CanvasRenderingContext2D,
  mode: DelamainMode,
  planStep: number,
  doneCount: number,
  shipped: boolean,
): void {
  const drawTab = (
    rect: { x: number; y: number; w: number; h: number },
    label: string,
    active: boolean,
  ): void => {
    ctx.fillStyle = active ? 'rgba(16, 185, 129, 0.24)' : 'rgba(14, 30, 24, 0.9)';
    roundRect(ctx, rect.x, rect.y, rect.w, rect.h, 7);
    ctx.fill();
    ctx.strokeStyle = active ? '#34d399' : '#1d3c30';
    ctx.lineWidth = active ? 1.8 : 1;
    ctx.stroke();

    ctx.fillStyle = active ? '#ecfdf5' : '#85ab9c';
    ctx.font = `${active ? 700 : 600} 13px ${MONO}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, rect.x + rect.w / 2, rect.y + rect.h / 2 + 0.5);
  };

  drawTab(TAB_PLAN, '01 PLAN', mode === 'plan');
  drawTab(TAB_SWARM, '02 SWARM', mode === 'swarm');

  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  ctx.font = `700 13px ${MONO}`;
  if (mode === 'plan') {
    ctx.fillStyle = '#6ee7b7';
    ctx.fillText(planStep >= 4 ? '✓ PLAN READY' : 'PLANNING FEATURE…', DEMO_W - PAD, 29);
  } else if (shipped) {
    ctx.fillStyle = '#34d399';
    ctx.fillText('✓ SHIPPED BY SWARM', DEMO_W - PAD, 29);
  } else {
    ctx.fillStyle = '#6ee7b7';
    ctx.fillText(`${doneCount}/${SWARM_TASKS.length} DONE · SWARM LIVE`, DEMO_W - PAD, 29);
  }
}

export const createDelamainPipelineSurface: DemoFactory = (): DemoSurface => {
  const { canvas, ctx } = createSurfaceCanvas();

  let mode: DelamainMode = 'swarm';
  let elapsed = 0;
  let lastTime = 0;

  let planTimer = 0;
  let planStep = 0;
  const planner: SwarmPersona = {
    name: 'Planner',
    color: '#34d399',
    accent: '#a7f3d0',
    homeX: 93,
    homeY: 130,
    x: 93,
    y: 130,
    fromX: 93,
    fromY: 130,
    targetX: 93,
    targetY: 130,
    hopT: 1,
    busy: true,
    trail: [],
  };

  let tasks: SwarmTaskState[] = createInitialTasks();
  let personas: SwarmPersona[] = createPersonas();
  let swarmClock = 0;
  let swarmBoost = 0;
  let shipProgress = 0;
  let shipped = false;
  let shippedAt = 0;

  function resetPlan(): void {
    mode = 'plan';
    planTimer = 0;
    planStep = 0;
    const first = PLAN_STOPS[0];
    if (first) {
      planner.x = first.x + first.w / 2;
      planner.y = first.y - 6;
      planner.fromX = planner.x;
      planner.fromY = planner.y;
      planner.targetX = planner.x;
      planner.targetY = planner.y;
      planner.hopT = 1;
      planner.trail = [];
    }
  }

  function resetSwarm(boost: boolean): void {
    mode = 'swarm';
    tasks = createInitialTasks();
    personas = createPersonas();
    swarmClock = 0;
    swarmBoost = boost ? 2.0 : 0;
    shipProgress = 0;
    shipped = false;
    shippedAt = 0;
  }

  function stepPlan(dt: number): void {
    planTimer += dt;
    planStep = Math.min(PLAN_STOPS.length - 1, Math.floor(planTimer / 1.05));
    const stop = PLAN_STOPS[planStep];
    if (stop) {
      setPersonaTarget(planner, stop.x + stop.w / 2, stop.y - 6, true);
    }
    stepPersona(planner, dt);

    if (planTimer > 5.4) {
      resetSwarm(false);
    }
  }

  function stepSwarm(dt: number): void {
    const mult = swarmBoost > 0 ? 1.65 : 1;
    swarmBoost = Math.max(0, swarmBoost - dt);
    const stepDt = dt * mult;
    swarmClock += stepDt;

    const assigned: boolean[] = [false, false, false, false];
    let allDone = true;

    for (let i = 0; i < SWARM_TASKS.length; i += 1) {
      const def = SWARM_TASKS[i];
      const st = tasks[i];
      if (!def || !st) {
        continue;
      }

      if (st.status === 'waiting') {
        const ready = def.deps.every((d) => tasks[d]?.status === 'done');
        if (ready) {
          st.status = 'coding';
          st.progress = 0;
        }
      }

      if (st.status === 'coding') {
        const coder = personas[def.coderIdx];
        if (coder) {
          assigned[def.coderIdx] = true;
          setPersonaTarget(coder, def.x + def.w * 0.5, def.y - 4, true);
          if (coder.hopT > 0.75) {
            st.progress += stepDt / (def.duration * 0.62);
          }
        }
        if (st.progress >= 1) {
          st.status = 'checking';
          st.progress = 0;
        }
      } else if (st.status === 'checking') {
        const checker = personas[def.checkerIdx];
        if (checker) {
          assigned[def.checkerIdx] = true;
          setPersonaTarget(checker, def.x + def.w * 0.5, def.y - 4, true);
          if (checker.hopT > 0.75) {
            st.progress += stepDt / (def.duration * 0.38);
          }
        }
        if (st.progress >= 1) {
          st.status = 'done';
          st.progress = 1;
          st.doneAt = swarmClock;
        }
      }

      if (st.status !== 'done') {
        allDone = false;
      }
    }

    if (allDone) {
      if (!shipped) {
        shipProgress = Math.min(1, shipProgress + stepDt * 1.15);
        if (shipProgress >= 1) {
          shipped = true;
          shippedAt = swarmClock;
        }
      }
      // Swarm celebrates around the Shipped node!
      const offsets = [
        { dx: -44, dy: -10 },
        { dx: 44, dy: -10 },
        { dx: -36, dy: 118 },
        { dx: 36, dy: 118 },
      ] as const;
      for (let i = 0; i < personas.length; i += 1) {
        const p = personas[i];
        const off = offsets[i];
        if (p && off) {
          assigned[i] = true;
          setPersonaTarget(p, SHIP_NODE.x + SHIP_NODE.w / 2 + off.dx, SHIP_NODE.y + off.dy, true);
        }
      }
      if (shipped && swarmClock - shippedAt > 2.8) {
        resetPlan();
      }
    }

    for (let i = 0; i < personas.length; i += 1) {
      const p = personas[i];
      if (!p) {
        continue;
      }
      if (!assigned[i]) {
        setPersonaTarget(p, p.homeX, p.homeY, false);
      }
      stepPersona(p, dt);
    }
  }

  function drawPlanScene(): void {
    if (!ctx) {
      return;
    }

    const s0 = PLAN_STOPS[0];
    const s1 = PLAN_STOPS[1];
    const s2 = PLAN_STOPS[2];
    const s3 = PLAN_STOPS[3];
    const s4 = PLAN_STOPS[4];
    if (s0 && s1 && s2 && s3 && s4) {
      drawCurve(ctx, s0.x + s0.w, s0.y + s0.h / 2, s1.x, s1.y + s1.h / 2, planStep >= 1);
      drawCurve(ctx, s0.x + s0.w, s0.y + s0.h / 2, s2.x, s2.y + s2.h / 2, planStep >= 2);
      drawCurve(ctx, s1.x + s1.w, s1.y + s1.h / 2, s3.x, s3.y + s3.h / 2, planStep >= 3);
      drawCurve(ctx, s2.x + s2.w, s2.y + s2.h / 2, s3.x, s3.y + s3.h / 2, planStep >= 3);
      drawCurve(ctx, s3.x + s3.w, s3.y + s3.h / 2, s4.x, s4.y + s4.h / 2, planStep >= 4);
    }

    for (let i = 0; i < PLAN_STOPS.length; i += 1) {
      const stop = PLAN_STOPS[i];
      if (!stop) {
        continue;
      }
      const reached = i <= planStep;
      const current = i === planStep;

      ctx.fillStyle = reached ? 'rgba(16, 185, 129, 0.18)' : 'rgba(11, 24, 19, 0.94)';
      roundRect(ctx, stop.x, stop.y, stop.w, stop.h, 12);
      ctx.fill();
      ctx.strokeStyle = current ? '#6ee7b7' : reached ? '#34d399' : '#1f3f33';
      ctx.lineWidth = current ? 2.4 : reached ? 1.8 : 1.2;
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = reached ? '#ecfdf5' : '#7ea395';
      ctx.font = `700 16px ${SANS}`;
      ctx.fillText(stop.label, stop.x + stop.w / 2, stop.y + stop.h * 0.42);

      ctx.fillStyle = reached ? '#a7f3d0' : '#587a6c';
      ctx.font = `600 11px ${MONO}`;
      ctx.fillText(
        reached && i > 0 ? `✓ ${stop.sub}` : stop.sub,
        stop.x + stop.w / 2,
        stop.y + stop.h * 0.72,
      );
    }

    drawPersonaAvatar(
      ctx,
      planner.x,
      planner.y,
      planner.name,
      planner.color,
      planner.accent,
      true,
      planner.hopT < 1,
      elapsed,
      0,
      planner.trail,
    );
  }

  function drawSwarmScene(): void {
    if (!ctx) {
      return;
    }

    // Dependency curves
    for (let i = 0; i < SWARM_TASKS.length; i += 1) {
      const target = SWARM_TASKS[i];
      if (!target) {
        continue;
      }
      for (const depIdx of target.deps) {
        const src = SWARM_TASKS[depIdx];
        const srcSt = tasks[depIdx];
        if (!src || !srcSt) {
          continue;
        }
        drawCurve(
          ctx,
          src.x + src.w,
          src.y + src.h / 2,
          target.x,
          target.y + target.h / 2,
          srcSt.status === 'done',
        );
      }
    }

    for (const idx of [2, 3] as const) {
      const src = SWARM_TASKS[idx];
      const srcSt = tasks[idx];
      if (src && srcSt) {
        drawCurve(
          ctx,
          src.x + src.w,
          src.y + src.h / 2,
          SHIP_NODE.x,
          SHIP_NODE.y + SHIP_NODE.h / 2,
          srcSt.status === 'done',
        );
      }
    }

    // Ticket Cards
    for (let i = 0; i < SWARM_TASKS.length; i += 1) {
      const def = SWARM_TASKS[i];
      const st = tasks[i];
      if (!def || !st) {
        continue;
      }

      const accent =
        st.status === 'done'
          ? '#34d399'
          : st.status === 'coding'
            ? '#38bdf8'
            : st.status === 'checking'
              ? '#fbbf24'
              : '#27473b';

      ctx.fillStyle = st.status === 'done' ? 'rgba(16, 185, 129, 0.18)' : 'rgba(11, 24, 19, 0.95)';
      roundRect(ctx, def.x, def.y, def.w, def.h, 11);
      ctx.fill();
      ctx.strokeStyle = accent;
      ctx.lineWidth = st.status === 'waiting' ? 1.2 : 2;
      ctx.stroke();

      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = st.status === 'waiting' ? '#7a9e90' : '#ecfdf5';
      ctx.font = `700 15px ${SANS}`;
      ctx.fillText(def.label, def.x + 14, def.y + 22);

      const badge =
        st.status === 'done'
          ? '✓ Done'
          : st.status === 'coding'
            ? 'Coding…'
            : st.status === 'checking'
              ? 'Testing…'
              : 'Waiting';
      ctx.fillStyle = st.status === 'waiting' ? '#587a6c' : accent;
      ctx.font = `600 11px ${MONO}`;
      ctx.fillText(badge, def.x + 14, def.y + 41);

      const barX = def.x + 14;
      const barY = def.y + 56;
      const barW = def.w - 28;
      ctx.fillStyle = '#122820';
      roundRect(ctx, barX, barY, barW, 7, 3.5);
      ctx.fill();

      const frac =
        st.status === 'done'
          ? 1
          : st.status === 'coding'
            ? st.progress * 0.65
            : st.status === 'checking'
              ? 0.65 + st.progress * 0.35
              : 0;
      if (frac > 0) {
        ctx.fillStyle = accent;
        roundRect(ctx, barX, barY, Math.max(7, barW * frac), 7, 3.5);
        ctx.fill();
      }
    }

    // Shipped Goal Card
    ctx.fillStyle = shipped ? 'rgba(16, 185, 129, 0.26)' : 'rgba(11, 24, 19, 0.94)';
    roundRect(ctx, SHIP_NODE.x, SHIP_NODE.y, SHIP_NODE.w, SHIP_NODE.h, 14);
    ctx.fill();
    ctx.strokeStyle = shipped ? '#34d399' : shipProgress > 0 ? '#6ee7b7' : '#234739';
    ctx.lineWidth = shipped ? 2.4 : 1.4;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = shipped ? '#ecfdf5' : '#94b8aa';
    ctx.font = `700 19px ${SANS}`;
    ctx.fillText(
      shipped ? '✓ k-node.ch' : 'k-node.ch',
      SHIP_NODE.x + SHIP_NODE.w / 2,
      SHIP_NODE.y + 42,
    );

    ctx.fillStyle = shipped ? '#a7f3d0' : '#6c8d80';
    ctx.font = `600 12px ${MONO}`;
    ctx.fillText(
      shipped
        ? 'Live & verified!'
        : shipProgress > 0
          ? `${Math.round(shipProgress * 100)}%`
          : 'Ready to ship',
      SHIP_NODE.x + SHIP_NODE.w / 2,
      SHIP_NODE.y + 72,
    );

    if (shipped) {
      const ringAge = swarmClock - shippedAt;
      if (ringAge < 1.1) {
        ctx.save();
        ctx.strokeStyle = `rgba(52, 211, 153, ${(1 - ringAge / 1.1).toFixed(2)})`;
        ctx.lineWidth = 2.5;
        const pad = ringAge * 14;
        roundRect(
          ctx,
          SHIP_NODE.x - pad,
          SHIP_NODE.y - pad,
          SHIP_NODE.w + pad * 2,
          SHIP_NODE.h + pad * 2,
          16,
        );
        ctx.stroke();
        ctx.restore();
      }
    }

    // Draw all leaping AI Agent Personas on top!
    for (let i = 0; i < personas.length; i += 1) {
      const p = personas[i];
      if (!p) {
        continue;
      }
      drawPersonaAvatar(
        ctx,
        p.x,
        p.y,
        p.name,
        p.color,
        p.accent,
        p.busy,
        p.hopT < 1,
        elapsed,
        i * 1.7,
        p.trail,
      );
    }
  }

  function render(): void {
    if (!ctx) {
      return;
    }
    drawBackdrop(ctx);
    const doneCount = tasks.filter((t) => t.status === 'done').length;
    drawHeader(ctx, mode, planStep, doneCount, shipped);
    if (mode === 'plan') {
      drawPlanScene();
    } else {
      drawSwarmScene();
    }
  }

  render();

  return {
    canvas,
    update(timeMs: number): void {
      const dt = lastTime === 0 ? 0.016 : Math.min(0.05, Math.max(0, (timeMs - lastTime) / 1000));
      lastTime = timeMs;
      elapsed += dt;

      if (mode === 'plan') {
        stepPlan(dt);
      } else {
        stepSwarm(dt);
      }
      render();
    },
    triggerMove(moveIndex: number): void {
      if (moveIndex === 0) {
        resetPlan();
      } else {
        resetSwarm(true);
      }
      render();
    },
    pointer(x: number, y: number, kind: PointerKind): void {
      if (kind !== 'click') {
        return;
      }
      if (inRect(x, y, TAB_PLAN)) {
        resetPlan();
        render();
        return;
      }
      if (inRect(x, y, TAB_SWARM)) {
        resetSwarm(true);
        render();
        return;
      }
      if (mode === 'plan') {
        if (planStep < PLAN_STOPS.length - 1) {
          planStep += 1;
          planTimer = planStep * 1.05;
        } else {
          resetSwarm(false);
        }
        render();
        return;
      }
      for (let i = 0; i < SWARM_TASKS.length; i += 1) {
        const def = SWARM_TASKS[i];
        const st = tasks[i];
        if (def && st && inRect(x, y, def) && st.status !== 'done') {
          st.status = 'done';
          st.progress = 1;
          st.doneAt = swarmClock;
          render();
          return;
        }
      }
    },
    dispose(): void {
      /* nothing to release */
    },
  };
};
