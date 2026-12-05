interface SiteSection {
  readonly id: 'corner' | 'projects' | 'cv';
  readonly index: '01' | '02' | '03';
  readonly label: string;
  readonly navLabel: string;
}

interface SiteProfile {
  readonly name: string;
  readonly domain: string;
  readonly role: string;
  readonly intro: string;
  readonly region: string;
  readonly links: {
    readonly github: string;
    readonly linkedin: string;
    readonly email: string;
    readonly requestCv: string;
  };
  readonly sections: readonly SiteSection[];
}

export interface TopologyNode {
  readonly id: string;
  readonly label: string;
  readonly role: string;
  readonly kind: 'edge' | 'service' | 'network' | 'compute';
  readonly status: 'online' | 'mesh';
  readonly position: readonly [number, number, number];
  readonly description: string;
  readonly exposure?: string;
  readonly publicUrl?: string;
}

export interface TopologyEdge {
  readonly id: string;
  readonly from: string;
  readonly to: string;
  readonly protocol: string;
}

export interface ProjectCardData {
  readonly id: string;
  readonly demoId: string;
  readonly title: string;
  readonly subtitle: string;
  readonly rarity: 'core' | 'rare' | 'mythic';
  readonly summary: string;
  readonly tags: readonly string[];
  readonly repoUrl?: string;
}

interface CvExperienceItem {
  readonly role: string;
  readonly organization: string;
  readonly period: string;
  readonly scope: string;
  readonly highlights: readonly string[];
}

interface CvEducationItem {
  readonly degree: string;
  readonly institution: string;
  readonly period: string;
  readonly focus: string;
}

interface CvSkillGroup {
  readonly category: string;
  readonly items: readonly string[];
}

interface CvLanguageItem {
  readonly name: string;
  readonly level: string;
}

export interface CvData {
  readonly summary: string;
  readonly notice: string;
  readonly requestCvHref: string;
  readonly requestCvLabel: string;
  readonly experience: readonly CvExperienceItem[];
  readonly education: readonly CvEducationItem[];
  readonly skills: readonly CvSkillGroup[];
  readonly languages: readonly CvLanguageItem[];
}

const REQUEST_CV_HREF =
  'mailto:khalil.mhirsi@hotmail.com?subject=Request%20CV%20%E2%80%94%20k-node.ch';

export const SITE_PROFILE: SiteProfile = {
  name: "Khalil M'Hirsi",
  domain: 'k-node.ch',
  role: 'Software, Systems & Applied AI Engineer',
  intro:
    'Welcome to my corner of the internet. I build reliable systems, interactive developer tools, applied ML prototypes, and self-hosted infrastructure running quietly behind k-node.ch.',
  region: 'Switzerland',
  links: {
    github: 'https://github.com/kmhirsi',
    linkedin: "https://linkedin.com/in/m'hirsi-khalil",
    email: 'mailto:khalil.mhirsi@hotmail.com',
    requestCv: REQUEST_CV_HREF,
  },
  sections: [
    { id: 'corner', index: '01', label: '01 My Corner', navLabel: 'My Corner' },
    { id: 'projects', index: '02', label: '02 Projects', navLabel: 'Projects' },
    { id: 'cv', index: '03', label: '03 CV', navLabel: 'CV' },
  ],
};

export const TOPOLOGY_NODES: readonly TopologyNode[] = [
  {
    id: 'caddy',
    label: 'Caddy :443',
    role: 'Reverse Proxy & Auto-TLS',
    kind: 'edge',
    status: 'online',
    position: [0, 0.9, 0],
    description: 'Terminates HTTPS for k-node.ch and routes traffic to isolated local containers.',
    exposure: 'Public Edge · :443',
  },
  {
    id: 'ptcg',
    label: 'ptcg.k-node.ch',
    role: 'Public Web Application',
    kind: 'service',
    status: 'online',
    position: [-1.6, 0.25, 0.85],
    description: 'Self-hosted card collection and deck utility served behind the edge proxy.',
    exposure: 'Public HTTPS',
    publicUrl: 'https://ptcg.k-node.ch',
  },
  {
    id: 'vaultwarden',
    label: 'Vaultwarden',
    role: 'Credential Vault',
    kind: 'service',
    status: 'online',
    position: [-1.35, -0.75, -0.9],
    description: 'Lightweight encrypted password vault running on the VPS.',
    exposure: 'Private · Auth-Gated',
  },
  {
    id: 'beszel',
    label: 'Beszel',
    role: 'Telemetry & Metrics',
    kind: 'service',
    status: 'online',
    position: [1.45, 0.3, 0.75],
    description: 'Low-overhead CPU, memory, and container health monitoring.',
    exposure: 'Private · Admin Only',
  },
  {
    id: 'wireguard',
    label: 'WireGuard',
    role: 'Encrypted VPN Tunnel',
    kind: 'network',
    status: 'online',
    position: [0.15, -0.95, 1.25],
    description: 'Kernel-level VPN gateway for private administration and home routing.',
    exposure: 'Private · UDP Tunnel',
  },
  {
    id: 'rustdesk',
    label: 'RustDesk',
    role: 'Remote Desktop Relay',
    kind: 'network',
    status: 'online',
    position: [1.4, -0.65, -0.85],
    description: 'Self-hosted rendezvous and relay server for low-latency remote sessions.',
    exposure: 'Private · Key-Restricted',
  },
  {
    id: 'tailscale-gpu',
    label: 'Tailscale GPU',
    role: 'Private Compute Peer',
    kind: 'compute',
    status: 'mesh',
    position: [0, 0.15, -1.65],
    description: 'Encrypted mesh peer linking the VPS to workstation GPU compute on demand.',
    exposure: 'Private · Tailscale Mesh',
  },
];

export const TOPOLOGY_EDGES: readonly TopologyEdge[] = [
  { id: 'caddy-ptcg', from: 'caddy', to: 'ptcg', protocol: 'HTTP/2' },
  { id: 'caddy-vaultwarden', from: 'caddy', to: 'vaultwarden', protocol: 'HTTPS' },
  { id: 'caddy-beszel', from: 'caddy', to: 'beszel', protocol: 'HTTPS' },
  { id: 'wireguard-caddy', from: 'wireguard', to: 'caddy', protocol: 'UDP' },
  { id: 'wireguard-rustdesk', from: 'wireguard', to: 'rustdesk', protocol: 'Relay' },
  { id: 'beszel-tailscale', from: 'beszel', to: 'tailscale-gpu', protocol: 'Mesh' },
  { id: 'caddy-tailscale', from: 'caddy', to: 'tailscale-gpu', protocol: 'Tailscale' },
];

export const PROJECT_CARDS: readonly ProjectCardData[] = [
  {
    id: 'causal-self-attention',
    demoId: 'causal-attention',
    title: 'Causal Self-Attention',
    subtitle: 'Interactive Token Masking Lab',
    rarity: 'mythic',
    summary:
      'Visualizes autoregressive attention weights, causal masking, and token-to-token context flow directly in the browser.',
    tags: ['TypeScript', 'Transformers', 'Canvas'],
    repoUrl: 'https://github.com/kmhirsi',
  },
  {
    id: 'cv-reticle',
    demoId: 'cv-reticle',
    title: 'CV Reticle',
    subtitle: 'Real-Time Vision Tracking Demo',
    rarity: 'rare',
    summary:
      'Interactive target-lock and confidence-smoothing reticle demonstrating deterministic state filtering.',
    tags: ['Computer Vision', 'Signal Filtering', 'Web'],
    repoUrl: 'https://github.com/kmhirsi',
  },
  {
    id: 'autonomous-pathfinder',
    demoId: 'autonomous-pathfinder',
    title: 'Autonomous Pathfinder',
    subtitle: 'Grid Search & Obstacle Avoidance',
    rarity: 'core',
    summary:
      'Step-by-step A* pathfinding playground with editable obstacles and live heuristic exploration.',
    tags: ['Algorithms', 'Pathfinding', 'Simulation'],
    repoUrl: 'https://github.com/kmhirsi',
  },
];

export const CV_DATA: CvData = {
  summary:
    'Software and applied AI engineer focused on reliable TypeScript & Python systems, real-time interactive interfaces, computer vision tooling, and pragmatic self-hosted infrastructure.',
  notice:
    'This public summary omits personal contact details and confidential employer specifics. Use Request CV for the full document.',
  requestCvHref: REQUEST_CV_HREF,
  requestCvLabel: 'Request CV',
  experience: [
    {
      role: 'Software & Applied AI Engineer',
      organization: 'Consumer Hardware & Software R&D (NDA-Safe Summary)',
      period: 'Recent',
      scope: 'Production engineering, prototyping, and developer tooling',
      highlights: [
        'Designed and shipped full-stack engineering tools and evaluation workflows in TypeScript and Python.',
        'Built computer vision and ML prototyping pipelines with reproducible benchmarking and automated quality gates.',
        'Collaborated across firmware, cloud, and product teams to turn research prototypes into maintainable software.',
      ],
    },
    {
      role: 'Independent Systems & Infrastructure Builder',
      organization: 'k-node.ch Self-Hosted Lab',
      period: 'Ongoing',
      scope: 'Linux VPS operations, networking, and static web architecture',
      highlights: [
        'Operate a low-footprint containerized Ubuntu VPS behind Caddy auto-TLS, WireGuard, and Tailscale mesh networking.',
        'Build zero-bloat web applications with strict TypeScript, automated testing, and reproducible container deployments.',
      ],
    },
  ],
  education: [
    {
      degree: 'Engineering & Computer Science Studies',
      institution: 'Swiss Higher Technical Education',
      period: 'Completed',
      focus: 'Software Engineering, Algorithms, Machine Learning & Distributed Systems',
    },
  ],
  skills: [
    {
      category: 'Languages',
      items: ['TypeScript', 'Python', 'C++', 'SQL', 'Bash'],
    },
    {
      category: 'Web & Interactive',
      items: ['Vite', 'Tailwind CSS', 'HTML5 Canvas', 'Web APIs', 'Vitest'],
    },
    {
      category: 'Applied AI & Vision',
      items: ['PyTorch', 'Computer Vision', 'LLM Tooling', 'Evaluation Harnesses'],
    },
    {
      category: 'Infrastructure',
      items: ['Docker', 'Caddy', 'Linux', 'WireGuard', 'Tailscale', 'GitHub Actions'],
    },
  ],
  languages: [
    { name: 'English', level: 'Professional working proficiency' },
    { name: 'French', level: 'Fluent' },
  ],
};
