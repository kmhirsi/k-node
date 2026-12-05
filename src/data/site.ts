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

interface CvConnectLink {
  readonly label: string;
  readonly href: string;
  readonly external?: boolean;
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
  readonly connect: readonly CvConnectLink[];
}

const GITHUB_URL = 'https://github.com/kmhirsi';
const LINKEDIN_URL = "https://linkedin.com/in/m'hirsi-khalil";
const EMAIL_HREF = 'mailto:khalil.mhirsi@hotmail.com';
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
    github: GITHUB_URL,
    linkedin: LINKEDIN_URL,
    email: EMAIL_HREF,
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
    'EPFL Computer Science graduate engineer focused on software systems, applied AI/ML, computer vision tooling, and reliable self-hosted infrastructure.',
  notice:
    'Public-safe overview omitting personal phone, street address, and confidential employer details. Use Request Full CV for the complete document.',
  requestCvHref: REQUEST_CV_HREF,
  requestCvLabel: 'Request Full CV',
  experience: [
    {
      role: 'Software & Applied AI Intern',
      organization: 'Logitech',
      period: 'Internship',
      scope: 'Public-safe engineering & prototyping summary',
      highlights: [
        'Built full-stack developer tooling and reproducible evaluation workflows in TypeScript and Python.',
        'Contributed to computer vision and applied ML prototyping pipelines with automated quality checks.',
        'Collaborated across engineering teams to deliver maintainable prototype software.',
      ],
    },
    {
      role: 'ServiceNow Developer & IT Support',
      organization: 'EPFL',
      period: 'Campus Staff',
      scope: 'Workflow automation & technical support',
      highlights: [
        'Developed and maintained ServiceNow catalog workflows, forms, and scripted automation for campus IT operations.',
        'Provided hands-on hardware, OS, and network troubleshooting across Linux, macOS, and Windows systems.',
      ],
    },
    {
      role: 'CS-200 Teaching Assistant',
      organization: 'EPFL',
      period: 'Teaching',
      scope: 'Undergraduate computer science coursework',
      highlights: [
        'Mentored undergraduate students during weekly CS-200 lab sessions on software design and debugging.',
        'Reviewed code submissions and gave structured feedback on correctness, modularity, and testing.',
      ],
    },
    {
      role: 'IT Support & Infrastructure Member',
      organization: 'PolyJapan',
      period: 'Student Association',
      scope: 'Event IT, networking & web services',
      highlights: [
        'Supported web services, local networking, and on-site technical operations for large campus events.',
        'Kept association tooling reliable under live event schedules.',
      ],
    },
  ],
  education: [
    {
      degree: 'MSc in Computer Science',
      institution: 'EPFL',
      period: 'Master',
      focus: 'Machine Learning, Computer Vision, Distributed Systems & Software Engineering',
    },
    {
      degree: 'BSc in Computer Science',
      institution: 'EPFL',
      period: 'Bachelor',
      focus: 'Algorithms, Systems Programming, Databases, Networking & Theoretical CS',
    },
  ],
  skills: [
    {
      category: 'Languages',
      items: ['TypeScript', 'Python', 'Java', 'Scala', 'C / C++', 'SQL', 'Bash'],
    },
    {
      category: 'Web & Platform',
      items: ['Vite', 'Tailwind CSS', 'ServiceNow', 'HTML5 Canvas', 'REST APIs', 'Vitest'],
    },
    {
      category: 'Applied AI & Vision',
      items: ['PyTorch', 'Computer Vision', 'LLM Tooling', 'Evaluation Harnesses'],
    },
    {
      category: 'Systems & Infrastructure',
      items: ['Linux', 'Docker', 'Caddy', 'WireGuard', 'Tailscale', 'GitHub Actions'],
    },
  ],
  languages: [
    { name: 'French', level: 'Fluent' },
    { name: 'English', level: 'Professional working proficiency' },
  ],
  connect: [
    { label: 'GitHub', href: GITHUB_URL, external: true },
    { label: 'LinkedIn', href: LINKEDIN_URL, external: true },
    { label: 'Email', href: EMAIL_HREF },
  ],
};
