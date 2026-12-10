import type { OrgLogoId, ServiceIconId } from '../components/logos';

interface SiteLink {
  readonly label: string;
  readonly href: string;
  readonly external: boolean;
}

export interface SiteProfile {
  readonly name: string;
  readonly avatarUrl: string;
  readonly domain: string;
  readonly subtitle: string;
  readonly location: string;
  readonly bio: string;
  readonly email: string;
  readonly githubUrl: string;
  readonly linkedinUrl: string;
  readonly requestCvHref: string;
}

export interface TopologyNode {
  readonly id: string;
  readonly icon: ServiceIconId;
  readonly label: string;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly radius: number;
  readonly badge: string;
  readonly title: string;
  readonly description: string;
  readonly publicUrl?: string;
  readonly publicLabel?: string;
  readonly statusNote: string;
}

export type TopologyEdge = readonly [string, string];

export type CardTypeId = 'neural' | 'vision' | 'robotics' | 'systems';

export type CardRarity = 'common' | 'rare' | 'ultra-rare';

interface ProjectCardMove {
  readonly cost: number;
  readonly name: string;
  readonly damage: string;
  readonly description: string;
}

export interface ProjectCardData {
  readonly id: string;
  readonly number: string;
  readonly rarity: CardRarity;
  readonly cardType: CardTypeId;
  readonly stage: 'BASIC' | 'STAGE 1' | 'STAGE 2';
  readonly cardName: string;
  readonly hp: number;
  readonly category: string;
  readonly period: string;
  readonly badge: string;
  readonly title: string;
  readonly summary: string;
  readonly moves: readonly ProjectCardMove[];
  readonly demoId: string;
  readonly stack: readonly string[];
  readonly backHeading: string;
  readonly backDescription: string;
  readonly backBullets: readonly string[];
  readonly primaryLink?: SiteLink;
}

interface ExperienceItem {
  readonly role: string;
  readonly organization: string;
  readonly orgLogo: OrgLogoId;
  readonly location: string;
  readonly period: string;
  readonly highlight?: boolean;
  readonly summary?: string;
}

interface EducationItem {
  readonly degree: string;
  readonly institution: string;
  readonly orgLogo: OrgLogoId;
  readonly period: string;
  readonly gpa: string;
  readonly details?: string;
}

interface SkillGroup {
  readonly label: string;
  readonly items: readonly string[];
}

export interface CvData {
  readonly experience: readonly ExperienceItem[];
  readonly education: readonly EducationItem[];
  readonly skills: readonly SkillGroup[];
  readonly spokenLanguages: readonly string[];
}

export const SITE_PROFILE: SiteProfile = {
  name: "Khalil M'Hirsi",
  avatarUrl: '/avatar.png',
  domain: 'k-node.ch',
  subtitle: 'Software Engineer @ Logitech · MSc Computer Science @ EPFL · Lausanne',
  location: 'Lausanne, Switzerland',
  bio: 'Welcome to k-node.ch—my personal server and portfolio hub. Software Engineer at Logitech with an MSc in Computer Science from EPFL (Computer Engineering & Cybersecurity). I build low-latency systems, applied ML/CV, and self-host my own services right here.',
  email: 'khalil.mhirsi@hotmail.com',
  githubUrl: 'https://github.com/kmhirsi',
  linkedinUrl: "https://linkedin.com/in/m'hirsi-khalil",
  requestCvHref:
    'mailto:khalil.mhirsi@hotmail.com?subject=Full%20CV%20Request%20%E2%80%94%20k-node.ch',
};

export const TOPOLOGY_NODES: readonly TopologyNode[] = [
  {
    id: 'core',
    icon: 'knode',
    label: 'k-node',
    x: 0,
    y: 0,
    z: 0,
    radius: 22,
    badge: 'K-NODE // HUB',
    title: 'k-node.ch — Personal Server Hub',
    description:
      'Entry point for my self-hosted infrastructure—automatic HTTPS edge routing across isolated containerized services and private encrypted tunnels.',
    publicUrl: 'https://dash.k-node.ch',
    publicLabel: 'dash.k-node.ch ↗',
    statusNote: 'Auto-TLS Edge Hub',
  },
  {
    id: 'ptcg',
    icon: 'ptcg',
    label: 'PTCG Sim',
    x: -150,
    y: -56,
    z: 75,
    radius: 18,
    badge: 'PUBLIC APP',
    title: 'ptcg.k-node.ch — Pokémon TCG Sim',
    description:
      'Playable containerized Pokémon TCG simulator served publicly from k-node with automatic HTTPS.',
    publicUrl: 'https://ptcg.k-node.ch',
    publicLabel: 'ptcg.k-node.ch ↗',
    statusNote: 'Public Web App',
  },
  {
    id: 'vault',
    icon: 'vaultwarden',
    label: 'Vaultwarden',
    x: 148,
    y: -66,
    z: 55,
    radius: 17,
    badge: 'PASSWORD VAULT',
    title: 'Vaultwarden — Self-Hosted Vault',
    description:
      'Bitwarden-compatible Rust password manager hosted privately on k-node behind end-to-end TLS.',
    publicUrl: 'https://vault.k-node.ch',
    publicLabel: 'vault.k-node.ch ↗',
    statusNote: 'Private · Auth Required',
  },
  {
    id: 'stats',
    icon: 'beszel',
    label: 'Beszel',
    x: 156,
    y: 62,
    z: -45,
    radius: 17,
    badge: 'TELEMETRY',
    title: 'Beszel — Live Server Telemetry',
    description:
      'Real-time and historical CPU, memory, disk, network, and per-container monitoring across the node.',
    publicUrl: 'https://stats.k-node.ch',
    publicLabel: 'stats.k-node.ch ↗',
    statusNote: 'Private · Telemetry',
  },
  {
    id: 'vpn',
    icon: 'wireguard',
    label: 'WireGuard',
    x: -124,
    y: 90,
    z: -80,
    radius: 17.5,
    badge: 'PRIVATE VPN',
    title: 'WireGuard — Dedicated VPN Tunnel',
    description:
      'Standalone WireGuard VPN kept cleanly separate from the Tailscale mesh for personal encrypted tunneling.',
    publicUrl: 'https://vpn.k-node.ch',
    publicLabel: 'vpn.k-node.ch ↗',
    statusNote: 'Encrypted VPN',
  },
  {
    id: 'rustdesk',
    icon: 'rustdesk',
    label: 'RustDesk',
    x: 32,
    y: 114,
    z: 84,
    radius: 17,
    badge: 'REMOTE DESKTOP',
    title: 'RustDesk — Self-Hosted Relay',
    description:
      'Self-hosted remote desktop rendezvous and relay server authenticated with an ed25519 keypair.',
    statusNote: 'Key-Protected Relay',
  },
  {
    id: 'mesh',
    icon: 'tailscale',
    label: 'Tailscale GPU',
    x: -14,
    y: -118,
    z: -84,
    radius: 18,
    badge: 'GPU MESH',
    title: 'Tailscale ↔ Home GPU Workstation',
    description:
      'Encrypted WireGuard mesh linking k-node privately to my personal GPU machine without exposing home router ports.',
    statusNote: 'Private Mesh',
  },
  {
    id: 'budget',
    icon: 'budget',
    label: 'Life Budget',
    x: -136,
    y: 48,
    z: 92,
    radius: 18,
    badge: 'PUBLIC APP',
    title: 'budget.k-node.ch — Life Budget',
    description:
      'Swiss 25/15/50/10 personal finance, Coast FI projection, and payday checklist PWA with optional Google Sheets sync.',
    publicUrl: 'https://budget.k-node.ch',
    publicLabel: 'budget.k-node.ch ↗',
    statusNote: 'Public PWA · Android APK',
  },
];

export const TOPOLOGY_EDGES: readonly TopologyEdge[] = [
  ['core', 'ptcg'],
  ['core', 'budget'],
  ['core', 'vault'],
  ['core', 'stats'],
  ['core', 'vpn'],
  ['core', 'rustdesk'],
  ['core', 'mesh'],
  ['stats', 'mesh'],
  ['vpn', 'mesh'],
];

export const INITIAL_PROJECT_DECK: readonly ProjectCardData[] = [
  // --- COMMONS (#01–#09) ---
  {
    id: 'gpt-scratch',
    number: '#01',
    rarity: 'common',
    cardType: 'neural',
    stage: 'STAGE 1',
    cardName: 'GPT-200M',
    hp: 150,
    category: 'ML / LLM',
    period: '2024–2025',
    badge: '200M PARAMS',
    title: 'GPT-style Transformer from Scratch',
    summary: 'Pure PyTorch decoder transformer covering attention, training & inference internals.',
    moves: [
      {
        cost: 1,
        name: 'Self-Attention',
        damage: '60',
        description: 'Attend across every prior token in parallel.',
      },
      {
        cost: 2,
        name: 'Next Token',
        damage: '120',
        description: 'Sample logits with temperature and top-k.',
      },
    ],
    demoId: 'gpt-attention',
    stack: ['PyTorch', 'CUDA', 'Python'],
    backHeading: 'ARCHITECTURE // GPT-200M',
    backDescription:
      'Implemented a 200M-parameter GPT architecture strictly in raw PyTorch without high-level wrapper libraries to master attention mechanics, training stability, and autoregressive inference.',
    backBullets: [
      'Multi-head causal self-attention & residual LayerNorm blocks',
      'Custom Alpaca-GPT4 streaming trainer & checkpoint pipeline',
      'Top-k / temperature autoregressive decoding internals',
    ],
    primaryLink: {
      label: 'DNN/llm ↗',
      href: 'https://github.com/kmhirsi/DNN/tree/main/llm',
      external: true,
    },
  },
  {
    id: 'sprite-gen',
    number: '#02',
    rarity: 'common',
    cardType: 'neural',
    stage: 'BASIC',
    cardName: 'SpriteGen',
    hp: 110,
    category: 'IMAGE-TO-IMAGE',
    period: '2025',
    badge: 'PYTORCH · GEN 5',
    title: 'Pokémon Artwork → Gen 5 Sprite Translator',
    summary:
      'Deep image-to-image network translating modern Pokémon artwork into Black/White pixel sprites.',
    moves: [
      {
        cost: 1,
        name: 'Pixel Translate',
        damage: '50',
        description: 'Encode artwork into a 16-bit pixel sprite grid.',
      },
      {
        cost: 2,
        name: 'Palette Quantize',
        damage: '90',
        description: 'Snap colors into a crisp retro Gen 5 palette.',
      },
    ],
    demoId: 'sprite-gen',
    stack: ['PyTorch', 'Python', 'WandB'],
    backHeading: 'EXPERIMENT // SPRITE TRANSLATION',
    backDescription:
      'End-to-end PyTorch image-to-image translation pipeline inside the DNN research repo exploring pose-invariant artwork-to-sprite synthesis with automated dataset prep and WandB tracking.',
    backBullets: [
      'Automated paired artwork & Gen 5 sprite dataset builder',
      'Lightweight baseline, sprite-optimized & augmented runs',
      'Honest failure-mode analysis on pose mismatch & blur',
    ],
    primaryLink: {
      label: 'DNN/pokemon_sprites ↗',
      href: 'https://github.com/kmhirsi/DNN/tree/main/pokemon_sprites',
      external: true,
    },
  },
  {
    id: 'unet-seg',
    number: '#03',
    rarity: 'common',
    cardType: 'vision',
    stage: 'STAGE 1',
    cardName: 'U-Net Seg',
    hp: 130,
    category: 'SEGMENTATION',
    period: '2025',
    badge: 'PASCAL VOC 21',
    title: 'Semantic Segmentation with U-Net',
    summary: '21-class pixel-level PASCAL VOC segmentation with ResNet50 & EfficientNet backbones.',
    moves: [
      {
        cost: 1,
        name: 'Skip Connect',
        damage: '50',
        description: 'Fuse high-res encoder features into the decoder.',
      },
      {
        cost: 2,
        name: 'Mask Sweep',
        damage: '110',
        description: 'Classify every pixel across 21 VOC categories.',
      },
    ],
    demoId: 'unet-seg',
    stack: ['PyTorch', 'U-Net', 'WandB'],
    backHeading: 'VISION // U-NET SEGMENTATION',
    backDescription:
      'Modular PyTorch semantic segmentation pipeline trained on PASCAL VOC 2012 with swappable ResNet50 and EfficientNet-B4 backbones, mIoU evaluation, and WandB logging.',
    backBullets: [
      'Multi-config training presets (test, ResNet50, EfficientNet-B4)',
      '21-class pixel accuracy and per-class mIoU evaluation',
      'Checkpoint resume & evaluation-only inference CLI',
    ],
    primaryLink: {
      label: 'DNN/segmentation ↗',
      href: 'https://github.com/kmhirsi/DNN/tree/main/segmentation',
      external: true,
    },
  },
  {
    id: 'lstm-forecast',
    number: '#04',
    rarity: 'common',
    cardType: 'neural',
    stage: 'BASIC',
    cardName: 'LSTM Forecast',
    hp: 110,
    category: 'TIME SERIES',
    period: '2025',
    badge: 'SEQUENCE ML',
    title: 'LSTM Stock Price Forecasting Pipeline',
    summary: 'Multi-symbol market data ingestion, feature engineering & LSTM horizon forecasting.',
    moves: [
      {
        cost: 1,
        name: 'Gate Memory',
        damage: '40',
        description: 'Update forget, input, and output cell states.',
      },
      {
        cost: 2,
        name: '30d Horizon',
        damage: '90',
        description: 'Project the next 30-day trend & confidence band.',
      },
    ],
    demoId: 'lstm-forecast',
    stack: ['PyTorch', 'LSTM', 'Python'],
    backHeading: 'ML // SEQUENCE FORECASTING',
    backDescription:
      'Configurable LSTM time-series pipeline covering historical ticker ingestion (AAPL, GOOGL, META, TSLA), rolling technical feature engineering, model training, and interactive CLI forecasting.',
    backBullets: [
      'Automated multi-ticker data collection & window scaling',
      'Small-to-large LSTM model configs with WandB telemetry',
      'Interactive 30-day rollout prediction & plotting CLI',
    ],
    primaryLink: {
      label: 'DNN/time_series ↗',
      href: 'https://github.com/kmhirsi/DNN/tree/main/time_series',
      external: true,
    },
  },
  {
    id: 'rust-cpu-sim',
    number: '#05',
    rarity: 'common',
    cardType: 'robotics',
    stage: 'BASIC',
    cardName: 'Rust CPU Sim',
    hp: 140,
    category: 'COMPUTER ARCH',
    period: '2024',
    badge: 'EPFL CS-470 · ★1',
    title: 'Cycle-Accurate Processor Simulator in Rust',
    summary: 'Out-of-order superscalar CPU simulator with propagate/latch cycle trace logging.',
    moves: [
      {
        cost: 1,
        name: 'Propagate',
        damage: '60',
        description: 'Resolve hazards and compute next-cycle state.',
      },
      {
        cost: 2,
        name: 'Latch Cycle',
        damage: '110',
        description: 'Commit pipeline stages and dump JSON schedule.',
      },
    ],
    demoId: 'rust-cpu-sim',
    stack: ['Rust', 'Serde', 'Docker'],
    backHeading: 'ARCH // RUST PROCESSOR SIM',
    backDescription:
      'Built for EPFL CS-470 Advanced Computer Architecture: models cycle-exact instruction propagation, latching, and full JSON state logging paired with a schedule visualizer.',
    backBullets: [
      'Deterministic propagate → latch two-phase cycle engine',
      'Validated against all 9 CS-470 reference test suites',
      'Exports cycle-by-cycle JSON traces for visual inspection',
    ],
    primaryLink: {
      label: 'Processor-Sim-in-Rust ↗',
      href: 'https://github.com/kmhirsi/Processor-Sim-in-Rust',
      external: true,
    },
  },
  {
    id: 'micro-bench',
    number: '#06',
    rarity: 'common',
    cardType: 'systems',
    stage: 'BASIC',
    cardName: 'MicroBench',
    hp: 120,
    category: 'PERF / SYSTEMS',
    period: '2023',
    badge: 'LINUX PERF',
    title: 'DeathStarBench Microservices Profiler',
    summary:
      'Top-Down microarchitectural CPU benchmarking across Social Network & Media microservices.',
    moves: [
      {
        cost: 1,
        name: 'Perf Sample',
        damage: '50',
        description: 'Read IPC, i-cache MPKI & Top-Down counters.',
      },
      {
        cost: 2,
        name: 'Switch Load',
        damage: '100',
        description: 'Compare Social Network vs Media Service stalls.',
      },
    ],
    demoId: 'micro-bench',
    stack: ['Python', 'Linux perf', 'Shell'],
    backHeading: 'SYSTEMS // MICROARCH PROFILING',
    backDescription:
      'Automated Linux perf benchmarking harness for DeathStarBench microservices measuring per-PID instructions, cycles, i-cache misses (MPKI), Top-Down bottlenecks, and user/kernel splits.',
    backBullets: [
      'Automated per-container perf stat & Top-Down collection',
      'Aggregates IPC, MPKI & user/kernel time into baton plots',
      'Pinpoints frontend i-cache pressure in microservice stacks',
    ],
    primaryLink: {
      label: 'MicroservicesBench ↗',
      href: 'https://github.com/kmhirsi/MicroservicesBench',
      external: true,
    },
  },
  {
    id: 'xdp-filter',
    number: '#07',
    rarity: 'common',
    cardType: 'systems',
    stage: 'BASIC',
    cardName: 'XDP Filter',
    hp: 130,
    category: 'KERNEL / EBPF',
    period: '2024',
    badge: 'XDP · C',
    title: 'Kernel eBPF / XDP Packet Processor',
    summary: 'Driver-level C packet parsing, header rewriting & wire-speed XDP redirection.',
    moves: [
      {
        cost: 1,
        name: 'Parse Header',
        damage: '50',
        description: 'Bounds-check Ethernet, IPv6 & ICMP headers in XDP.',
      },
      {
        cost: 2,
        name: 'XDP Redirect',
        damage: '110',
        description: 'Rewrite and bounce packets before sk_buff alloc.',
      },
    ],
    demoId: 'xdp-filter',
    stack: ['C', 'eBPF', 'XDP', 'libbpf'],
    backHeading: 'KERNEL // XDP DATA PLANE',
    backDescription:
      'Low-level Linux kernel networking implementation using eBPF/XDP and libbpf to parse L2–L4 headers, pin per-CPU stats maps, rewrite packets, and redirect traffic directly at the NIC driver.',
    backBullets: [
      'Verifier-safe L2/L3/L4 packet parsing & VLAN popping',
      'Per-CPU BPF map counters with bpffs map pinning',
      'Zero-copy XDP_TX & XDP_REDIRECT packet forwarding',
    ],
    primaryLink: {
      label: 'OS-Lab0 ↗',
      href: 'https://github.com/kmhirsi/OS-Lab0',
      external: true,
    },
  },
  {
    id: 'ptcg-lab',
    number: '#08',
    rarity: 'common',
    cardType: 'systems',
    stage: 'BASIC',
    cardName: 'PTCG Lab',
    hp: 110,
    category: 'TCG TOOLING',
    period: '2023–2025',
    badge: 'STREAMLIT · SCALA',
    title: 'Pokémon TCG Lab & Deck Odds Engine',
    summary:
      'Self-hosted card binder manager (Streamlit) & opening-hand probability simulator (ScalaFX).',
    moves: [
      {
        cost: 1,
        name: 'Draw 7',
        damage: '40',
        description: 'Shuffle the 60-card deck and deal an opening hand.',
      },
      {
        cost: 2,
        name: 'Monte Carlo',
        damage: '90',
        description: 'Simulate 1,000 openings to compute mulligan odds.',
      },
    ],
    demoId: 'ptcg-lab',
    stack: ['Python', 'Streamlit', 'Scala'],
    backHeading: 'TOOLING // POKÉMON TCG SUITE',
    backDescription:
      'Evolution of personal Pokémon TCG utilities: a self-hosted Python/Streamlit collection & deck manager paired with an earlier ScalaFX deck builder featuring opening-hand draw statistics.',
    backBullets: [
      'Self-hosted Card Shop, Deck Manager & Owned Cards views',
      'Local API caching & indexed search across official sets',
      'Opening-hand draw & mulligan probability simulation',
    ],
    primaryLink: {
      label: 'PokemonTCGLab ↗',
      href: 'https://github.com/kmhirsi/PokemonTCGLab',
      external: true,
    },
  },
  {
    id: 'ogj-tako',
    number: '#09',
    rarity: 'common',
    cardType: 'vision',
    stage: 'BASIC',
    cardName: 'Shingeki no Tako',
    hp: 120,
    category: 'GAME JAM',
    period: '2022',
    badge: 'UNITY · HLSL',
    title: 'Shingeki no Tako — Orbital Game Jam 4',
    summary:
      'Team-built Unity boss-fight action game with custom HLSL shaders, playable on itch.io.',
    moves: [
      {
        cost: 1,
        name: 'Laser Sweep',
        damage: '60',
        description: 'Dodge the titan sweep and track safe lanes.',
      },
      {
        cost: 2,
        name: 'Counter Volley',
        damage: '100',
        description: 'Return fire directly into the boss core.',
      },
    ],
    demoId: 'ogj-tako',
    stack: ['C#', 'Unity', 'HLSL'],
    backHeading: 'GAME DEV // ORBITAL GAME JAM 4',
    backDescription:
      'Co-programmed gameplay mechanics, boss encounters, and Unity C# systems for our 6-person Orbital Game Jam 4 entry, shipped as a playable release on itch.io.',
    backBullets: [
      'Real-time boss fight choreography & attack telegraphs',
      'Custom ShaderLab / HLSL visual trail & glow effects',
      'Shipped playable build for Orbital Game Jam 4',
    ],
    primaryLink: {
      label: 'OGJ2022 ↗',
      href: 'https://github.com/kmhirsi/OGJ2022',
      external: true,
    },
  },

  // --- RARES (#10–#13) ---
  {
    id: 'knode-hub',
    number: '#10',
    rarity: 'rare',
    cardType: 'systems',
    stage: 'STAGE 1',
    cardName: 'k-node Hub',
    hp: 180,
    category: 'INFRA / WEBGL',
    period: '2026',
    badge: 'LIVE ON K-NODE.CH',
    title: 'k-node.ch — Self-Hosted Hub & 3D Portfolio',
    summary: 'Containerized Caddy Auto-TLS edge, WireGuard/Tailscale GPU mesh & this WebGL site.',
    moves: [
      {
        cost: 1,
        name: 'Auto-TLS Route',
        damage: '70',
        description: 'Terminate HTTPS and route to isolated containers.',
      },
      {
        cost: 2,
        name: 'GPU Mesh Sync',
        damage: '140',
        description: 'Bridge traffic privately to the home GPU node.',
      },
    ],
    demoId: 'knode-hub',
    stack: ['TypeScript', 'Three.js', 'Caddy', 'Docker'],
    backHeading: 'INFRA // K-NODE.CH',
    backDescription:
      'Self-hosted personal infrastructure and zero-dependency Three.js WebGL portfolio hub running containerized Caddy reverse proxy routes, Beszel telemetry, Vaultwarden, and a Tailscale GPU mesh.',
    backBullets: [
      'Procedural Three.js booster pack, cards & 3D topology',
      'Zero external asset CDN — bundled fonts & local SVGs',
      'Multi-stage Docker → Caddy static serving behind Auto-TLS',
    ],
    primaryLink: {
      label: 'kmhirsi/k-node ↗',
      href: 'https://github.com/kmhirsi/k-node',
      external: true,
    },
  },
  {
    id: 'minicpu',
    number: '#11',
    rarity: 'rare',
    cardType: 'robotics',
    stage: 'BASIC',
    cardName: 'MiniCPU',
    hp: 190,
    category: '3D CPU SIM',
    period: '2025',
    badge: '★3 · LIVE DEMO',
    title: 'MiniCPU — Interactive 3D WebGL CPU',
    summary:
      'Visual SISD processor simulator showing instructions, registers & memory moving live in 3D.',
    moves: [
      {
        cost: 1,
        name: 'Step Clock',
        damage: '70',
        description: 'Fetch an opcode and pulse data across the ALU.',
      },
      {
        cost: 2,
        name: 'Turbo Execute',
        damage: '150',
        description: 'Burst clock cycles across registers & RAM banks.',
      },
    ],
    demoId: 'minicpu',
    stack: ['TypeScript', 'Three.js', 'Web Workers'],
    backHeading: 'SIMULATION // MINICPU (PREQUEL)',
    backDescription:
      'Interactive Three.js educational simulator demystifying how CPUs execute code—modeling InstructionMemory, SISDProcessor, WorkingMemory, and live buses. Direct precursor to Pipeline City.',
    backBullets: [
      'Actor-based InstructionMemory, SISDProcessor & RAM model',
      'Real-time WebGL chip visualization with interactive HUD',
      'Direct architectural inspiration for Pipeline City',
    ],
    primaryLink: {
      label: 'kmhirsi/minicpu ↗',
      href: 'https://github.com/kmhirsi/minicpu',
      external: true,
    },
  },
  {
    id: 'memviz-ebpf',
    number: '#12',
    rarity: 'rare',
    cardType: 'systems',
    stage: 'STAGE 1',
    cardName: 'MemViz eBPF',
    hp: 200,
    category: 'EBPF / SECURITY',
    period: '2024',
    badge: 'KERNEL TRACER',
    title: 'SystemMemoryVisualizer — Live eBPF Tracer',
    summary:
      'Hooks Linux mmap, brk, mremap & munmap via eBPF/BCC to visualize live virtual memory.',
    moves: [
      {
        cost: 1,
        name: 'Trace mmap',
        damage: '80',
        description: 'Intercept kernel page mappings in real time.',
      },
      {
        cost: 2,
        name: 'Heap Surge',
        damage: '150',
        description: 'Track brk expansion and live address fragmentation.',
      },
    ],
    demoId: 'memviz-ebpf',
    stack: ['eBPF / BCC', 'C', 'Python', 'TypeScript'],
    backHeading: 'KERNEL // MEMORY VISUALIZER',
    backDescription:
      'Kernel-to-browser memory observability tool combining C eBPF probes and Python BCC tracers with a TypeScript web frontend to watch process address spaces evolve live across syscalls.',
    backBullets: [
      'Dedicated eBPF tracers for brk, mmap, mremap & munmap',
      'Low-overhead event caching & per-PID kernel filtering',
      'Interactive TypeScript frontend visualizing live VMA maps',
    ],
    primaryLink: {
      label: 'SystemMemoryVisualizer ↗',
      href: 'https://github.com/kmhirsi/SystemMemoryVisualizer',
      external: true,
    },
  },
  {
    id: 'ptcg-cv',
    number: '#13',
    rarity: 'rare',
    cardType: 'vision',
    stage: 'STAGE 1',
    cardName: 'PTCG Vision',
    hp: 200,
    category: 'COMPUTER VISION',
    period: '2025',
    badge: 'YOLO + OPENCV',
    title: 'Pokémon Card Detector & Collection DB',
    summary:
      'Classical + deep CV card recognition to scan and index physical cards into your collection.',
    moves: [
      {
        cost: 1,
        name: 'Perspective Lock',
        damage: '70',
        description: 'Warp any tilted card straight into frame.',
      },
      {
        cost: 2,
        name: 'Add to Collection',
        damage: '150',
        description: 'Match the card and log it into your collection DB.',
      },
    ],
    demoId: 'ptcg-cv',
    stack: ['Python', 'YOLO', 'OpenCV', 'Node.js'],
    backHeading: 'ARCHITECTURE // CARD DETECTOR',
    backDescription:
      'Two-tier real-time card scanner pairing a webcam web frontend with a GPU-accelerated Python/YOLO & OpenCV homography backend integrated with the Pokémon TCG catalog.',
    backBullets: [
      'Perspective warp & keypoint alignment across camera angles',
      'GPU-accelerated YOLO detection + feature catalog matching',
      'Automated collection database logging & local caching',
    ],
    primaryLink: {
      label: 'pokemon_card_detection ↗',
      href: 'https://github.com/kmhirsi/pokemon_card_detection',
      external: true,
    },
  },

  // --- ULTRA RARES (#14–#16) ---
  {
    id: 'delamain',
    number: '#14',
    rarity: 'ultra-rare',
    cardType: 'systems',
    stage: 'STAGE 2',
    cardName: 'Delamain',
    hp: 260,
    category: 'AGENT SWARM OSS',
    period: '2026',
    badge: '★ ULTRA · 471 COMMITS',
    title: 'Delamain — Autonomous AI Agent Swarm HUD',
    summary:
      'Turns a rough idea into a spec & ticket DAG, then orchestrates AI agents to build and ship.',
    moves: [
      {
        cost: 1,
        name: 'Plan Feature',
        damage: '90',
        description: 'Grill decisions into a spec and dependency DAG.',
      },
      {
        cost: 2,
        name: 'Swarm Build',
        damage: '210',
        description: 'Dispatch parallel coding, test & review agents.',
      },
    ],
    demoId: 'delamain-pipeline',
    stack: ['Node.js', 'GitHub API', 'Swarm HUD', 'CLI'],
    backHeading: 'ULTRA RARE // DELAMAIN WORKFLOW',
    backDescription:
      'Open-source toolkit powering this very repository: grills feature decisions into specs and dependency-linked tickets, then orchestrates parallel coding, testing, and review agents to ship PRs.',
    backBullets: [
      'Plan flow: interactive grill Q&A → decision tree → spec & tickets',
      'Swarm Web UI: live ticket DAG, agent dock, inbox & repo health',
      'Automated quality gates & GitHub Projects blocked-by sync',
    ],
    primaryLink: {
      label: 'kmhirsi/delamain ↗',
      href: 'https://github.com/kmhirsi/delamain',
      external: true,
    },
  },
  {
    id: 'pipeline-city',
    number: '#15',
    rarity: 'ultra-rare',
    cardType: 'robotics',
    stage: 'STAGE 2',
    cardName: 'Pipeline City',
    hp: 280,
    category: 'HARDWARE SIM GAME',
    period: '2026',
    badge: '★ ULTRA · 1,916 COMMITS',
    title: 'Pipeline City — Hardware-Building Sim',
    summary:
      'Cycle-accurate CPU/GPU/RAM/OS simulation in a Web Worker rendered on a Three.js 3D board.',
    moves: [
      {
        cost: 1,
        name: 'Overclock Bus',
        damage: '110',
        description: 'Push clock speed across CPU, GPU & RAM lanes.',
      },
      {
        cost: 2,
        name: 'Deploy Job Key',
        damage: '230',
        description: 'Run high-value client workloads for massive payout.',
      },
    ],
    demoId: 'pipeline-city',
    stack: ['TypeScript', 'Three.js', 'PixiJS', 'Web Worker'],
    backHeading: 'ULTRA RARE // PIPELINE CITY',
    backDescription:
      'Flagship incremental hardware-engineering game: a pure-TypeScript cycle-accurate simulation (CPU, GPU warps, NPU, TPM, RAM, storage, OS, economy) running in a Web Worker driving a Three.js + PixiJS 3D machine.',
    backBullets: [
      'Cycle-accurate worker simulation decoupled via typed snapshots',
      'Three.js 3D hardware board with Pixi-baked art & Preact HUD',
      'Build-my-PC Studio, thermal/power modeling & 1,900+ commits',
    ],
    primaryLink: {
      label: 'kmhirsi/pipeline-city ↗',
      href: 'https://github.com/kmhirsi/pipeline-city',
      external: true,
    },
  },
  {
    id: 'make-robot',
    number: '#16',
    rarity: 'ultra-rare',
    cardType: 'robotics',
    stage: 'STAGE 2',
    cardName: 'EVA-01',
    hp: 300,
    category: 'AUTONOMOUS ROBOT',
    period: 'EPFL MAKE 2025',
    badge: '★ INNOVATION PRIZE',
    title: 'EVA-01 — Autonomous Lego Collection Robot',
    summary:
      '93% YOLO Lego accuracy, ROS 2 LiDAR SLAM mapping, Jetson stereo vision & robotic pickup.',
    moves: [
      {
        cost: 1,
        name: 'Brick Scan',
        damage: '120',
        description: 'Spot scattered bricks with 93% YOLO accuracy.',
      },
      {
        cost: 2,
        name: 'Arena Sweep',
        damage: '250',
        description: 'SLAM-map rooms, navigate & scoop every brick.',
      },
    ],
    demoId: 'make-robot',
    stack: ['ROS 2', 'Jetson Nano', 'YOLO', 'C++'],
    backHeading: 'ULTRA RARE // EPFL MAKE PRIZE',
    backDescription:
      'Team EVA-01 competition robot built under the EPFL MAKE program—uniting ROS 2 SLAM navigation, Jetson Nano stereo depth & 93%-accuracy YOLO vision, Arduino actuation, and a Next.js control UI.',
    backBullets: [
      '93% Lego recognition accuracy via custom Jetson YOLO pipeline',
      'Autonomous ROS 2 LiDAR SLAM mapping, path planning & claw pickup',
      'Awarded the EPFL MAKE Innovation Prize (2025)',
    ],
    primaryLink: {
      label: 'kmhirsi/EVA-01 ↗',
      href: 'https://github.com/kmhirsi/EVA-01',
      external: true,
    },
  },
];

export const CV_DATA: CvData = {
  experience: [
    {
      role: 'Software Engineer',
      organization: 'Logitech',
      orgLogo: 'logitech',
      location: 'Lausanne',
      period: 'Nov 2026 – Present',
      highlight: true,
      summary: 'Full-time Software Design and Engineering in Lausanne, Switzerland.',
    },
    {
      role: 'Engineering Intern, Gaming Innovation',
      organization: 'Logitech',
      orgLogo: 'logitech',
      location: 'Lausanne',
      period: 'Aug 2025 – Aug 2026',
      summary:
        'Cross-platform software development, human-computer interaction, and applied computer vision prototyping. Specific project details available in interview.',
    },
    {
      role: 'ServiceNow Developer & IT Specialist',
      organization: 'EPFL',
      orgLogo: 'epfl',
      location: 'Lausanne',
      period: 'Jul 2022 – Aug 2025',
      summary:
        "ServiceNow Developer (Sep 2024 – Aug 2025) & IT Specialist (Jul 2022 – Aug 2025). Automated 20+ IT request workflows and integrated CI/CD tooling on EPFL's live ServiceNow instance; handled 1,000+ support tickets/month as a senior agent.",
    },
    {
      role: 'Teaching Assistant — CS-200 Computer Architecture',
      organization: 'EPFL',
      orgLogo: 'epfl',
      location: 'Lausanne',
      period: 'Jul 2024 – Feb 2025',
      summary:
        'Led weekly exercise sessions and office hours for ~300 students; graded assignments.',
    },
    {
      role: 'Committee Member, IT',
      organization: 'PolyJapan',
      orgLogo: 'polyjapan',
      location: 'Lausanne',
      period: 'Jul 2021 – Jul 2025',
      summary:
        'Maintained association IT infrastructure and staff application website; managed event ticketing for ~12,000 visitors/year.',
    },
  ],
  education: [
    {
      degree: "Master's degree, Computer Science",
      institution: 'EPFL, Lausanne',
      orgLogo: 'epfl',
      period: 'Sep 2023 – Sep 2026',
      gpa: 'Grade 5.19/6',
      details:
        'Specialization in Computer Engineering and Cybersecurity · ML & Reverse Engineering',
    },
    {
      degree: "Bachelor's degree, Computer Science",
      institution: 'EPFL, Lausanne',
      orgLogo: 'epfl',
      period: '2019 – 2023',
      gpa: 'Grade 4.59/6',
      details: 'Activities: PolyJapan (Catering & IT), Blockchain Student Association, CLIC',
    },
  ],
  skills: [
    { label: 'ML / CV', items: ['PyTorch', 'CUDA', 'sklearn', 'YOLO', 'Transformers'] },
    { label: 'Languages', items: ['Python', 'C', 'C++', 'Go', 'Rust', 'Java', 'JavaScript'] },
    { label: 'Systems', items: ['eBPF', 'x86/ARM assembly', 'Git', 'Docker', 'bash', 'Linux'] },
  ],
  spokenLanguages: ['English (C1–C2)', 'French (C2)', 'Arabic (Native)'],
};
