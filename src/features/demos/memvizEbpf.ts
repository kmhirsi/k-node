import {
  DEMO_H,
  DEMO_W,
  type DemoFactory,
  type DemoSurface,
  MONO,
  type PointerKind,
  createSurfaceCanvas,
  inRect,
  roundRect,
} from './surface';

interface SyscallEntry {
  readonly call: 'mmap' | 'brk' | 'mremap' | 'munmap';
  readonly pid: number;
  readonly detail: string;
  readonly latencyUs: number;
}

interface VmaBlock {
  readonly id: number;
  readonly addr: string;
  readonly perm: string;
  sizeKb: number;
  highlight: number;
}

const LOG_RECT = { x: 14, y: 14, w: 312, h: 306 };
const VMA_RECT = { x: 340, y: 14, w: 330, h: 306 };

const CALL_COLORS: Record<SyscallEntry['call'], string> = {
  mmap: '#34d399',
  brk: '#2dd4bf',
  mremap: '#fbbf24',
  munmap: '#f87171',
};

function vmaBlockRect(idx: number): { x: number; y: number; w: number; h: number } {
  return { x: VMA_RECT.x + 14, y: VMA_RECT.y + 82 + idx * 29, w: VMA_RECT.w - 28, h: 23 };
}

export const createMemvizEbpfSurface: DemoFactory = (): DemoSurface => {
  const { canvas, ctx } = createSurfaceCanvas();
  let lastTimeMs = 0;
  let tickAccum = 0;
  let nextId = 6;
  let heapKb = 224;
  let totalEvents = 184;
  let hoveredVma = -1;
  let burstMode: 'none' | 'mmap' | 'heap' = 'none';
  let burstUntil = -10;

  const logs: SyscallEntry[] = [
    { call: 'mmap', pid: 4102, detail: '0x7f42a000 · 96KB', latencyUs: 4.1 },
    { call: 'brk', pid: 4102, detail: '+32KB → 224KB', latencyUs: 1.8 },
    { call: 'mremap', pid: 4102, detail: '64KB → 128KB', latencyUs: 5.2 },
    { call: 'mmap', pid: 4108, detail: '0x7f44c000 · 64KB', latencyUs: 3.6 },
    { call: 'munmap', pid: 4108, detail: '0x7f491000 freed', latencyUs: 2.3 },
    { call: 'mmap', pid: 4102, detail: '0x7f461000 · 48KB', latencyUs: 3.9 },
    { call: 'brk', pid: 4102, detail: '+48KB → 192KB', latencyUs: 1.9 },
    { call: 'mmap', pid: 4102, detail: '0x7f478000 · 128KB', latencyUs: 4.5 },
  ];

  const vmas: VmaBlock[] = [
    { id: 1, addr: '0x7f42a000', perm: 'rw-p', sizeKb: 96, highlight: 0.55 },
    { id: 2, addr: '0x7f44c000', perm: 'rw-p', sizeKb: 160, highlight: 0.25 },
    { id: 3, addr: '0x7f461000', perm: 'r-xp', sizeKb: 64, highlight: 0.2 },
    { id: 4, addr: '0x7f478000', perm: 'rw-p', sizeKb: 128, highlight: 0.35 },
    { id: 5, addr: '0x7f490000', perm: 'r--p', sizeKb: 48, highlight: 0.15 },
  ];

  function pushEvent(forced?: SyscallEntry['call']): void {
    totalEvents += 1;
    const pool: readonly SyscallEntry['call'][] = ['mmap', 'brk', 'mremap', 'munmap'];
    const call = forced ?? pool[totalEvents % pool.length] ?? 'mmap';
    const pid = totalEvents % 3 === 0 ? 4108 : 4102;
    let detail = '';

    if (call === 'brk') {
      const delta = heapKb > 360 ? -96 : 48;
      heapKb = Math.max(96, heapKb + delta);
      detail = `${delta > 0 ? '+' : ''}${delta}KB → ${heapKb}KB`;
    } else if (call === 'mmap') {
      const size = [48, 64, 96, 128, 160][totalEvents % 5] ?? 64;
      const addr = `0x7f4${(((totalEvents * 7) % 85) + 10).toString(16)}000`;
      vmas.unshift({ id: nextId, addr, perm: 'rw-p', sizeKb: size, highlight: 1 });
      nextId += 1;
      if (vmas.length > 5) {
        vmas.pop();
      }
      detail = `${addr} · ${size}KB`;
    } else if (call === 'mremap' && vmas.length > 0) {
      const target = vmas[0]!;
      const nextSize = Math.min(256, target.sizeKb + 32);
      detail = `${target.sizeKb}KB → ${nextSize}KB`;
      target.sizeKb = nextSize;
      target.highlight = 1;
    } else if (vmas.length > 3) {
      const removed = vmas.pop()!;
      detail = `${removed.addr} freed`;
    } else {
      detail = `0x7f480000 · 32KB`;
    }

    logs.unshift({
      call,
      pid,
      detail,
      latencyUs: Number((1.4 + ((totalEvents * 13) % 42) * 0.1).toFixed(1)),
    });
    if (logs.length > 8) {
      logs.pop();
    }
  }

  function draw(timeMs: number): void {
    const dt =
      lastTimeMs > 0 ? Math.min(0.06, Math.max(0.001, (timeMs - lastTimeMs) / 1000)) : 0.016;
    lastTimeMs = timeMs;
    const tSec = timeMs / 1000;
    const activeBurst = tSec < burstUntil;

    tickAccum += dt * (activeBurst ? 3.2 : 1.05);
    if (tickAccum >= 1) {
      tickAccum = 0;
      if (activeBurst && burstMode === 'mmap') {
        pushEvent(totalEvents % 2 === 0 ? 'mmap' : 'mremap');
      } else if (activeBurst && burstMode === 'heap') {
        pushEvent('brk');
      } else {
        pushEvent();
      }
    }

    for (const v of vmas) {
      v.highlight = Math.max(0, v.highlight - dt * 1.0);
    }

    if (!ctx) {
      return;
    }

    const bg = ctx.createLinearGradient(0, 0, 0, DEMO_H);
    bg.addColorStop(0, '#051a14');
    bg.addColorStop(1, '#040c0a');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, DEMO_W, DEMO_H);

    // Left: eBPF Kernel Syscall Stream
    roundRect(ctx, LOG_RECT.x, LOG_RECT.y, LOG_RECT.w, LOG_RECT.h, 9);
    ctx.fillStyle = 'rgba(7, 22, 18, 0.94)';
    ctx.fill();
    ctx.strokeStyle = activeBurst ? '#34d399' : 'rgba(52, 211, 153, 0.36)';
    ctx.lineWidth = activeBurst ? 1.7 : 1.1;
    ctx.stroke();

    ctx.fillStyle = '#6ee7b7';
    ctx.font = `700 10.5px ${MONO}`;
    ctx.textAlign = 'left';
    ctx.fillText('EBPF // SYSCALL TRACE', LOG_RECT.x + 12, LOG_RECT.y + 22);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#94a3b8';
    ctx.font = `600 9.5px ${MONO}`;
    ctx.fillText(`${totalEvents} EVTS`, LOG_RECT.x + LOG_RECT.w - 12, LOG_RECT.y + 22);

    ctx.strokeStyle = 'rgba(52, 211, 153, 0.16)';
    ctx.beginPath();
    ctx.moveTo(LOG_RECT.x + 10, LOG_RECT.y + 32);
    ctx.lineTo(LOG_RECT.x + LOG_RECT.w - 10, LOG_RECT.y + 32);
    ctx.stroke();

    logs.forEach((entry, idx) => {
      const y = LOG_RECT.y + 54 + idx * 28.5;
      const color = CALL_COLORS[entry.call];
      if (idx === 0) {
        roundRect(ctx, LOG_RECT.x + 8, y - 14, LOG_RECT.w - 16, 22, 4);
        ctx.fillStyle = 'rgba(52, 211, 153, 0.14)';
        ctx.fill();
      }
      ctx.fillStyle = color;
      ctx.font = `700 10.5px ${MONO}`;
      ctx.textAlign = 'left';
      ctx.fillText(entry.call.padEnd(6, ' '), LOG_RECT.x + 14, y);

      ctx.fillStyle = idx === 0 ? '#ffffff' : '#c7f9e5';
      ctx.font = `500 10px ${MONO}`;
      ctx.fillText(entry.detail, LOG_RECT.x + 74, y);

      ctx.fillStyle = '#94a3b8';
      ctx.textAlign = 'right';
      ctx.font = `500 9.5px ${MONO}`;
      ctx.fillText(`${entry.latencyUs}µs`, LOG_RECT.x + LOG_RECT.w - 14, y);
    });

    // Bottom kprobe status footer inside left panel
    ctx.strokeStyle = 'rgba(52, 211, 153, 0.14)';
    ctx.beginPath();
    ctx.moveTo(LOG_RECT.x + 10, LOG_RECT.y + LOG_RECT.h - 28);
    ctx.lineTo(LOG_RECT.x + LOG_RECT.w - 10, LOG_RECT.y + LOG_RECT.h - 28);
    ctx.stroke();
    ctx.fillStyle = '#34d399';
    ctx.beginPath();
    ctx.arc(LOG_RECT.x + 16, LOG_RECT.y + LOG_RECT.h - 14, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.textAlign = 'left';
    ctx.fillStyle = '#a7f3d0';
    ctx.font = `600 9px ${MONO}`;
    ctx.fillText(
      'kprobe/sys_mmap · sys_brk · BCC OK',
      LOG_RECT.x + 25,
      LOG_RECT.y + LOG_RECT.h - 11,
    );

    // Right: Linux Virtual Address Space Map
    roundRect(ctx, VMA_RECT.x, VMA_RECT.y, VMA_RECT.w, VMA_RECT.h, 9);
    ctx.fillStyle = 'rgba(7, 22, 18, 0.94)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(45, 212, 191, 0.36)';
    ctx.lineWidth = 1.1;
    ctx.stroke();

    ctx.fillStyle = '#5eead4';
    ctx.font = `700 10.5px ${MONO}`;
    ctx.textAlign = 'left';
    ctx.fillText('PROCESS VMA MAP (PID 4102)', VMA_RECT.x + 14, VMA_RECT.y + 22);

    // STACK band (high addr)
    roundRect(ctx, VMA_RECT.x + 14, VMA_RECT.y + 34, VMA_RECT.w - 28, 26, 5);
    ctx.fillStyle = 'rgba(148, 163, 184, 0.14)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.4)';
    ctx.stroke();
    ctx.fillStyle = '#e2e8f0';
    ctx.font = `600 10px ${MONO}`;
    ctx.fillText('0x7fff…  STACK', VMA_RECT.x + 22, VMA_RECT.y + 51);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#94a3b8';
    ctx.fillText('8 MB · rw-p', VMA_RECT.x + VMA_RECT.w - 22, VMA_RECT.y + 51);

    // Dynamic MMAP region blocks (5 crisp full rows)
    ctx.textAlign = 'left';
    ctx.fillStyle = '#6ee7b7';
    ctx.font = `600 9px ${MONO}`;
    ctx.fillText('MMAP / MREMAP SEGMENTS (CLICK TO PROBE)', VMA_RECT.x + 14, VMA_RECT.y + 74);

    vmas.forEach((v, idx) => {
      const r = vmaBlockRect(idx);
      const isHover = hoveredVma === idx;
      const frac = Math.min(1, v.sizeKb / 256);
      roundRect(ctx, r.x, r.y, r.w, r.h, 4);
      ctx.fillStyle = 'rgba(16, 185, 129, 0.08)';
      ctx.fill();
      roundRect(ctx, r.x, r.y, Math.max(52, r.w * frac), r.h, 4);
      ctx.fillStyle = `rgba(52, 211, 153, ${0.24 + v.highlight * 0.4 + (isHover ? 0.16 : 0)})`;
      ctx.fill();
      ctx.strokeStyle = isHover || v.highlight > 0.3 ? '#6ee7b7' : 'rgba(52, 211, 153, 0.36)';
      ctx.lineWidth = isHover ? 1.5 : 1;
      roundRect(ctx, r.x, r.y, r.w, r.h, 4);
      ctx.stroke();

      ctx.fillStyle = '#ecfdf5';
      ctx.font = `600 10px ${MONO}`;
      ctx.textAlign = 'left';
      ctx.fillText(`${v.addr}  ${v.perm}`, r.x + 8, r.y + 15);
      ctx.textAlign = 'right';
      ctx.fillStyle = '#a7f3d0';
      ctx.fillText(`${v.sizeKb} KB`, r.x + r.w - 8, r.y + 15);
    });

    // Dynamic HEAP (brk) band
    const heapY = VMA_RECT.y + 232;
    const heapFrac = Math.min(1, heapKb / 420);
    roundRect(ctx, VMA_RECT.x + 14, heapY, VMA_RECT.w - 28, 30, 5);
    ctx.fillStyle = 'rgba(45, 212, 191, 0.1)';
    ctx.fill();
    roundRect(ctx, VMA_RECT.x + 14, heapY, (VMA_RECT.w - 28) * heapFrac, 30, 5);
    ctx.fillStyle =
      activeBurst && burstMode === 'heap' ? 'rgba(45, 212, 191, 0.55)' : 'rgba(45, 212, 191, 0.3)';
    ctx.fill();
    ctx.strokeStyle = '#2dd4bf';
    roundRect(ctx, VMA_RECT.x + 14, heapY, VMA_RECT.w - 28, 30, 5);
    ctx.stroke();
    ctx.textAlign = 'left';
    ctx.fillStyle = '#f0fdfa';
    ctx.font = `700 10.5px ${MONO}`;
    ctx.fillText(`HEAP (brk) · ${heapKb} KB`, VMA_RECT.x + 22, heapY + 19);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#5eead4';
    ctx.font = `600 9.5px ${MONO}`;
    ctx.fillText(`${Math.round(heapKb / 4)} pages`, VMA_RECT.x + VMA_RECT.w - 22, heapY + 19);

    // .text / .rodata base band (neatly inset inside VMA_RECT!)
    roundRect(ctx, VMA_RECT.x + 14, VMA_RECT.y + 270, VMA_RECT.w - 28, 22, 4);
    ctx.fillStyle = 'rgba(148, 163, 184, 0.08)';
    ctx.fill();
    ctx.textAlign = 'left';
    ctx.fillStyle = '#94a3b8';
    ctx.font = `600 9.5px ${MONO}`;
    ctx.fillText('0x00400000  .text / .rodata', VMA_RECT.x + 22, VMA_RECT.y + 284);
    ctx.textAlign = 'right';
    ctx.fillText('r-xp', VMA_RECT.x + VMA_RECT.w - 22, VMA_RECT.y + 284);
  }

  function triggerMove(moveIndex: number): void {
    burstUntil = lastTimeMs / 1000 + 2.0;
    burstMode = moveIndex === 0 ? 'mmap' : 'heap';
    pushEvent(moveIndex === 0 ? 'mmap' : 'brk');
    draw(lastTimeMs);
  }

  draw(0);

  return {
    canvas,
    update: draw,
    triggerMove,
    pointer(x: number, y: number, kind: PointerKind): void {
      if (kind === 'leave') {
        hoveredVma = -1;
        return;
      }
      hoveredVma = -1;
      for (let i = 0; i < vmas.length; i += 1) {
        if (inRect(x, y, vmaBlockRect(i))) {
          hoveredVma = i;
          break;
        }
      }
      if (kind === 'click') {
        if (hoveredVma >= 0) {
          pushEvent('mremap');
        } else if (inRect(x, y, VMA_RECT)) {
          pushEvent('brk');
        } else if (inRect(x, y, LOG_RECT)) {
          pushEvent('mmap');
        }
      }
    },
    dispose(): void {
      /* nothing to release */
    },
  };
};
