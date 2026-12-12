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
type TaskStatus = 'waiting' | 'working' | 'done';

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
  readonly botIdx: 0 | 1 | 2;
  readonly duration: number;
}

interface SwarmTaskState {
  status: TaskStatus;
  progress: number;
  doneAt: number;
}

interface BotAvatar {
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

const PLAN_STOPS: readonly PlanStop[] = [
  { label: 'IDEA', sub: 'New App', x: 36, y: 126, w: 170, h: 108 },
  { label: 'PLAN', sub: 'Split Tasks', x: 257, y: 126, w: 170, h: 108 },
  { label: 'BUILD', sub: 'Start Bots', x: 478, y: 126, w: 170, h: 108 },
];

const SWARM_TASKS: readonly SwarmTaskDef[] = [
  {
    label: 'Build App',
    x: 28,
    y: 78,
    w: 184,
    h: 58,
    deps: [],
    botIdx: 0,
    duration: 1.5,
  },
  {
    label: 'Run Tests',
    x: 28,
    y: 192,
    w: 184,
    h: 58,
    deps: [],
    botIdx: 1,
    duration: 1.7,
  },
  {
    label: 'Review',
    x: 266,
    y: 134,
    w: 168,
    h: 64,
    deps: [0, 1],
    botIdx: 2,
    duration: 1.3,
  },
];

const SHIP_NODE = { x: 488, y: 108, w: 164, h: 114 } as const;

function createInitialTasks(): SwarmTaskState[] {
  return Array.from({ length: SWARM_TASKS.length }, () => ({
    status: 'waiting' as TaskStatus,
    progress: 0,
    doneAt: -1,
  }));
}

function createBots(): BotAvatar[] {
  const defs = [
    { name: 'Coder', color: '#38bdf8', accent: '#bae6fd', homeX: 162, homeY: 288 },
    { name: 'Tester', color: '#fbbf24', accent: '#fde68a', homeX: 342, homeY: 288 },
    { name: 'Reviewer', color: '#a78bfa', accent: '#ddd6fe', homeX: 522, homeY: 288 },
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

function setBotTarget(b: BotAvatar, tx: number, ty: number, busy: boolean): void {
  b.busy = busy;
  if (Math.hypot(b.targetX - tx, b.targetY - ty) > 6) {
    b.fromX = b.x;
    b.fromY = b.y;
    b.targetX = tx;
    b.targetY = ty;
    b.hopT = 0;
  }
}

function stepBot(b: BotAvatar, dt: number): void {
  if (b.hopT < 1) {
    b.hopT = Math.min(1, b.hopT + dt * 2.5);
    const t = b.hopT;
    const ease = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
    const dist = Math.hypot(b.targetX - b.fromX, b.targetY - b.fromY);
    const arcH = Math.min(52, Math.max(20, dist * 0.24));
    b.x = b.fromX + (b.targetX - b.fromX) * ease;
    b.y = b.fromY + (b.targetY - b.fromY) * ease - Math.sin(t * Math.PI) * arcH;

    b.trail.push({ x: b.x, y: b.y });
    if (b.trail.length > 8) {
      b.trail.shift();
    }
  } else {
    b.x = b.targetX;
    b.y = b.targetY;
    if (b.trail.length > 0) {
      b.trail.shift();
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
  ctx.strokeStyle = lit ? '#34d399' : '#1f4437';
  ctx.lineWidth = lit ? 3 : 2;
  ctx.stroke();
}

function drawBot(
  ctx: CanvasRenderingContext2D,
  bot: BotAvatar,
  elapsed: number,
  phaseSeed: number,
): void {
  const jumping = bot.hopT < 1;

  for (let i = 0; i < bot.trail.length; i += 1) {
    const pt = bot.trail[i];
    if (!pt) {
      continue;
    }
    const frac = (i + 1) / (bot.trail.length + 1);
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, 4 + frac * 5.5, 0, Math.PI * 2);
    ctx.fillStyle = bot.color;
    ctx.globalAlpha = frac * 0.34;
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  const bob = jumping
    ? 0
    : Math.sin(elapsed * (bot.busy ? 8.5 : 3.2) + phaseSeed) * (bot.busy ? 3 : 1.6);
  const py = bot.y + bob;

  ctx.save();
  // Glow aura
  ctx.beginPath();
  ctx.arc(bot.x, py, bot.busy || jumping ? 22 : 16, 0, Math.PI * 2);
  ctx.fillStyle = bot.color;
  ctx.globalAlpha = bot.busy || jumping ? 0.25 : 0.12;
  ctx.fill();
  ctx.globalAlpha = 1;

  // Cute rounded bot head (compact vertical footprint so perched bots never touch cards)
  ctx.fillStyle = '#091812';
  roundRect(ctx, bot.x - 15, py - 12, 30, 22, 7);
  ctx.fill();
  ctx.strokeStyle = bot.color;
  ctx.lineWidth = 2.4;
  ctx.stroke();

  // Antenna
  ctx.beginPath();
  ctx.moveTo(bot.x, py - 12);
  ctx.lineTo(bot.x, py - 17);
  ctx.strokeStyle = bot.color;
  ctx.lineWidth = 1.8;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(bot.x, py - 18.5, 2.4, 0, Math.PI * 2);
  ctx.fillStyle = bot.accent;
  ctx.fill();

  // Visor & expressive glowing eyes
  ctx.fillStyle = 'rgba(255, 255, 255, 0.1)';
  roundRect(ctx, bot.x - 10, py - 7, 20, 10, 4);
  ctx.fill();

  ctx.fillStyle = bot.accent;
  const eyeR = bot.busy ? 2.5 : 2.1;
  ctx.beginPath();
  ctx.arc(bot.x - 5, py - 2, eyeR, 0, Math.PI * 2);
  ctx.arc(bot.x + 5, py - 2, eyeR, 0, Math.PI * 2);
  ctx.fill();

  // Clean readable name badge below avatar
  ctx.font = `700 11px ${MONO}`;
  const lw = ctx.measureText(bot.name).width + 12;
  ctx.fillStyle = 'rgba(7, 17, 13, 0.94)';
  roundRect(ctx, bot.x - lw / 2, py + 12, lw, 16, 4);
  ctx.fill();
  ctx.strokeStyle = bot.color;
  ctx.lineWidth = 1.2;
  ctx.stroke();

  ctx.fillStyle = bot.accent;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(bot.name, bot.x, py + 20.5);
  ctx.restore();
}

export const createDelamainPipelineSurface: DemoFactory = (): DemoSurface => {
  const { canvas, ctx } = createSurfaceCanvas();

  let mode: DelamainMode = 'swarm';
  let elapsed = 0;
  let lastTime = 0;

  let planTimer = 0;
  let planStep = 0;
  const planner: BotAvatar = {
    name: 'Planner',
    color: '#34d399',
    accent: '#a7f3d0',
    homeX: 121,
    homeY: 96,
    x: 121,
    y: 96,
    fromX: 121,
    fromY: 96,
    targetX: 121,
    targetY: 96,
    hopT: 1,
    busy: true,
    trail: [],
  };

  let tasks: SwarmTaskState[] = createInitialTasks();
  let bots: BotAvatar[] = createBots();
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
      planner.y = first.y - 26;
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
    bots = createBots();
    swarmClock = 0;
    swarmBoost = boost ? 2.0 : 0;
    shipProgress = 0;
    shipped = false;
    shippedAt = 0;
  }

  function stepPlan(dt: number): void {
    planTimer += dt;
    planStep = Math.min(PLAN_STOPS.length - 1, Math.floor(planTimer / 1.2));
    const stop = PLAN_STOPS[planStep];
    if (stop) {
      setBotTarget(planner, stop.x + stop.w / 2, stop.y - 26, true);
    }
    stepBot(planner, dt);

    if (planTimer > 4.2) {
      resetSwarm(false);
    }
  }

  function stepSwarm(dt: number): void {
    const mult = swarmBoost > 0 ? 1.7 : 1;
    swarmBoost = Math.max(0, swarmBoost - dt);
    const stepDt = dt * mult;
    swarmClock += stepDt;

    const assigned: boolean[] = [false, false, false];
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
          st.status = 'working';
          st.progress = 0;
        }
      }

      if (st.status === 'working') {
        const bot = bots[def.botIdx];
        if (bot) {
          assigned[def.botIdx] = true;
          // Perch cleanly above card center so bot & name tag sit in clear open air!
          setBotTarget(bot, def.x + def.w / 2, def.y - 32, true);
          if (bot.hopT > 0.72) {
            st.progress += stepDt / def.duration;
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
        shipProgress = Math.min(1, shipProgress + stepDt * 1.4);
        if (shipProgress >= 1) {
          shipped = true;
          shippedAt = swarmClock;
        }
      }
      const cheerOffsets = [
        { dx: -44, dy: -26 },
        { dx: 44, dy: -26 },
        { dx: 0, dy: 140 },
      ] as const;
      for (let i = 0; i < bots.length; i += 1) {
        const b = bots[i];
        const off = cheerOffsets[i];
        if (b && off) {
          assigned[i] = true;
          setBotTarget(b, SHIP_NODE.x + SHIP_NODE.w / 2 + off.dx, SHIP_NODE.y + off.dy, true);
        }
      }
      if (shipped && swarmClock - shippedAt > 2.6) {
        resetPlan();
      }
    }

    for (let i = 0; i < bots.length; i += 1) {
      const b = bots[i];
      if (!b) {
        continue;
      }
      if (!assigned[i]) {
        setBotTarget(b, b.homeX, b.homeY, false);
      }
      stepBot(b, dt);
    }
  }

  function render(): void {
    if (!ctx) {
      return;
    }

    // Deep emerald backdrop
    const bg = ctx.createLinearGradient(0, 0, 0, DEMO_H);
    bg.addColorStop(0, '#071c15');
    bg.addColorStop(1, '#040c09');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, DEMO_W, DEMO_H);

    const glow = ctx.createRadialGradient(DEMO_W * 0.5, 140, 20, DEMO_W * 0.5, 160, 320);
    glow.addColorStop(0, 'rgba(16, 185, 129, 0.16)');
    glow.addColorStop(1, 'rgba(4, 12, 9, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, DEMO_W, DEMO_H);

    // Single clean top status label (no cramped tab bar)
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = '#6ee7b7';
    ctx.font = `700 13.5px ${MONO}`;
    const headline =
      mode === 'plan'
        ? 'AI PLANNER · MAPPING TASKS'
        : shipped
          ? '✓ APP BUILT & SHIPPED BY AI TEAM'
          : 'AI BOT TEAM · WORKING IN PARALLEL';
    ctx.fillText(headline, 32, 34);

    if (mode === 'plan') {
      for (let i = 0; i < PLAN_STOPS.length - 1; i += 1) {
        const a = PLAN_STOPS[i]!;
        const b = PLAN_STOPS[i + 1]!;
        drawCurve(ctx, a.x + a.w, a.y + a.h / 2, b.x, b.y + b.h / 2, planStep > i);
      }

      for (let i = 0; i < PLAN_STOPS.length; i += 1) {
        const stop = PLAN_STOPS[i]!;
        const reached = i <= planStep;
        const current = i === planStep;

        roundRect(ctx, stop.x, stop.y, stop.w, stop.h, 14);
        ctx.fillStyle = reached ? 'rgba(16, 185, 129, 0.2)' : 'rgba(11, 24, 19, 0.94)';
        ctx.fill();
        ctx.strokeStyle = current ? '#6ee7b7' : reached ? '#34d399' : '#214537';
        ctx.lineWidth = current ? 2.8 : 1.6;
        ctx.stroke();

        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = reached ? '#ffffff' : '#7ea395';
        ctx.font = `700 20px ${SANS}`;
        ctx.fillText(stop.label, stop.x + stop.w / 2, stop.y + 42);

        ctx.fillStyle = reached ? '#a7f3d0' : '#587a6c';
        ctx.font = `600 13px ${MONO}`;
        ctx.fillText(reached ? `✓ ${stop.sub}` : stop.sub, stop.x + stop.w / 2, stop.y + 76);
      }

      drawBot(ctx, planner, elapsed, 0);
      return;
    }

    // Swarm Mode Connections
    const t0 = SWARM_TASKS[0]!;
    const t1 = SWARM_TASKS[1]!;
    const t2 = SWARM_TASKS[2]!;
    drawCurve(
      ctx,
      t0.x + t0.w,
      t0.y + t0.h / 2,
      t2.x,
      t2.y + t2.h / 2,
      tasks[0]?.status === 'done',
    );
    drawCurve(
      ctx,
      t1.x + t1.w,
      t1.y + t1.h / 2,
      t2.x,
      t2.y + t2.h / 2,
      tasks[1]?.status === 'done',
    );
    drawCurve(
      ctx,
      t2.x + t2.w,
      t2.y + t2.h / 2,
      SHIP_NODE.x,
      SHIP_NODE.y + SHIP_NODE.h / 2,
      tasks[2]?.status === 'done',
    );

    // 3 Roomy Task Cards
    for (let i = 0; i < SWARM_TASKS.length; i += 1) {
      const def = SWARM_TASKS[i]!;
      const st = tasks[i]!;
      const bot = bots[def.botIdx]!;
      const accent =
        st.status === 'done' ? '#34d399' : st.status === 'working' ? bot.color : '#284a3d';

      roundRect(ctx, def.x, def.y, def.w, def.h, 13);
      ctx.fillStyle = st.status === 'done' ? 'rgba(16, 185, 129, 0.2)' : 'rgba(10, 24, 19, 0.95)';
      ctx.fill();
      ctx.strokeStyle = accent;
      ctx.lineWidth = st.status === 'waiting' ? 1.4 : 2.4;
      ctx.stroke();

      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = st.status === 'waiting' ? '#7a9e90' : '#ffffff';
      ctx.font = `700 16px ${SANS}`;
      ctx.fillText(def.label, def.x + 15, def.y + 22);

      // Clean thick progress bar
      const barX = def.x + 15;
      const barY = def.y + def.h - 19;
      const barW = def.w - 30;
      roundRect(ctx, barX, barY, barW, 9, 4.5);
      ctx.fillStyle = '#122a22';
      ctx.fill();

      const frac = st.status === 'done' ? 1 : st.status === 'working' ? st.progress : 0;
      if (frac > 0) {
        roundRect(ctx, barX, barY, Math.max(9, barW * frac), 9, 4.5);
        ctx.fillStyle = accent;
        ctx.fill();
      }
    }

    // Right Hero: Shipped Goal Card
    roundRect(ctx, SHIP_NODE.x, SHIP_NODE.y, SHIP_NODE.w, SHIP_NODE.h, 16);
    ctx.fillStyle = shipped ? 'rgba(16, 185, 129, 0.28)' : 'rgba(10, 24, 19, 0.95)';
    ctx.fill();
    ctx.strokeStyle = shipped ? '#34d399' : shipProgress > 0 ? '#6ee7b7' : '#264b3c';
    ctx.lineWidth = shipped ? 2.8 : 1.6;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = shipped ? '#ffffff' : '#94b8aa';
    ctx.font = `700 22px ${SANS}`;
    ctx.fillText(shipped ? '✓ LIVE!' : 'SHIP', SHIP_NODE.x + SHIP_NODE.w / 2, SHIP_NODE.y + 46);

    ctx.fillStyle = shipped ? '#a7f3d0' : '#6c8d80';
    ctx.font = `700 13px ${MONO}`;
    ctx.fillText(
      shipped ? 'VERIFIED' : shipProgress > 0 ? `${Math.round(shipProgress * 100)}%` : 'WAITING',
      SHIP_NODE.x + SHIP_NODE.w / 2,
      SHIP_NODE.y + 82,
    );

    if (shipped) {
      const ringAge = swarmClock - shippedAt;
      if (ringAge < 1.1) {
        ctx.save();
        ctx.strokeStyle = `rgba(52, 211, 153, ${(1 - ringAge / 1.1).toFixed(2)})`;
        ctx.lineWidth = 3;
        const pad = ringAge * 18;
        roundRect(
          ctx,
          SHIP_NODE.x - pad,
          SHIP_NODE.y - pad,
          SHIP_NODE.w + pad * 2,
          SHIP_NODE.h + pad * 2,
          18,
        );
        ctx.stroke();
        ctx.restore();
      }
    }

    // Draw all 3 leaping bots on top!
    bots.forEach((b, idx) => {
      drawBot(ctx, b, elapsed, idx * 1.9);
    });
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
      if (mode === 'plan') {
        if (planStep < PLAN_STOPS.length - 1) {
          planStep += 1;
          planTimer = planStep * 1.2;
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
      resetSwarm(true);
      render();
    },
    dispose(): void {
      /* nothing to release */
    },
  };
};
