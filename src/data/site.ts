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

interface ProjectCardMove {
  readonly cost: number;
  readonly name: string;
  readonly damage: string;
  readonly description: string;
}

export interface ProjectCardData {
  readonly id: string;
  readonly number: string;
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
  {
    id: 'gpt-scratch',
    number: '#01',
    cardType: 'neural',
    stage: 'STAGE 2',
    cardName: 'GPT-200M',
    hp: 200,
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
        damage: '140',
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
      'Custom batching, CUDA training loop & checkpoint pipeline',
      'Top-k / temperature autoregressive decoding internals',
    ],
    primaryLink: {
      label: 'GitHub ↗',
      href: 'https://github.com/kmhirsi',
      external: true,
    },
  },
  {
    id: 'ptcg-cv',
    number: '#02',
    cardType: 'vision',
    stage: 'STAGE 1',
    cardName: 'PTCG Vision',
    hp: 180,
    category: 'COMPUTER VISION',
    period: '2023–2024',
    badge: 'PUBLIC REPO',
    title: 'Pokémon Card Detector & Collection DB',
    summary:
      'Classical + deep CV card recognition to scan and index physical cards into your collection.',
    moves: [
      {
        cost: 1,
        name: 'Perspective Lock',
        damage: '50',
        description: 'Warp any tilted card straight into frame.',
      },
      {
        cost: 2,
        name: 'Add to Collection',
        damage: '120',
        description: 'Match the card and log it into your collection DB.',
      },
    ],
    demoId: 'ptcg-cv',
    stack: ['Python', 'OpenCV', 'Computer Vision'],
    backHeading: 'ARCHITECTURE // CARD DETECTOR',
    backDescription:
      'Hybrid computer vision pipeline combining contour and homography extraction with feature matching to identify physical trading cards across lighting and angles and index them into a collection database.',
    backBullets: [
      'Perspective warp & keypoint alignment across camera angles',
      'Classical + deep feature matching against card catalog',
      'Automated collection database logging & binder indexing',
    ],
    primaryLink: {
      label: 'pokemon_card_detection ↗',
      href: 'https://github.com/kmhirsi/pokemon_card_detection',
      external: true,
    },
  },
  {
    id: 'make-robot',
    number: '#03',
    cardType: 'robotics',
    stage: 'STAGE 1',
    cardName: 'Lego Collector',
    hp: 190,
    category: 'ROBOTICS',
    period: 'EPFL MAKE 2025',
    badge: '★ INNOVATION PRIZE',
    title: 'Autonomous Lego Collection Robot',
    summary: '93% Lego CV accuracy, autonomous mapping, navigation & collection.',
    moves: [
      {
        cost: 1,
        name: 'Brick Scan',
        damage: '90',
        description: 'Spot scattered bricks with 93% accuracy.',
      },
      {
        cost: 2,
        name: 'Arena Sweep',
        damage: '130',
        description: 'Map obstacles, route, and scoop the brick.',
      },
    ],
    demoId: 'make-robot',
    stack: ['YOLO', 'Computer Vision', 'Navigation'],
    backHeading: 'AWARD // EPFL MAKE INNOVATION PRIZE',
    backDescription:
      'Designed and built a fully autonomous robot under the EPFL MAKE program, achieving 93% real-time Lego recognition accuracy alongside autonomous arena mapping, path planning, and mechanical collection.',
    backBullets: [
      '93% Lego recognition accuracy via custom CV pipeline',
      'Autonomous mapping, obstacle-aware navigation & pickup',
      'Awarded the EPFL MAKE Innovation Prize (2025)',
    ],
  },
  {
    id: 'delamain',
    number: '#04',
    cardType: 'systems',
    stage: 'BASIC',
    cardName: 'Delamain',
    hp: 160,
    category: 'DEVTOOLS / OSS',
    period: '2026',
    badge: 'PUBLIC REPO',
    title: 'Delamain — AI Feature Planner & Team',
    summary:
      'Turns a rough idea into a clear plan, then coordinates AI agents to build and ship it.',
    moves: [
      {
        cost: 1,
        name: 'Plan Feature',
        damage: '60',
        description: 'Turn an idea into a clear plan and task list.',
      },
      {
        cost: 2,
        name: 'Swarm Build',
        damage: '140',
        description: 'Send a team of AI agents to build and ship it.',
      },
    ],
    demoId: 'delamain-pipeline',
    stack: ['Node.js', 'TypeScript', 'GitHub API', 'CLI'],
    backHeading: 'TOOLING // DELAMAIN WORKFLOW',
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
