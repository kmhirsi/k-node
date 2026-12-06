export type ServiceIconId =
  'knode' | 'ptcg' | 'vaultwarden' | 'beszel' | 'wireguard' | 'rustdesk' | 'tailscale' | 'budget';

export type OrgLogoId = 'epfl' | 'logitech' | 'polyjapan';

export const SERVICE_LOGO_PATHS: Record<ServiceIconId, string> = {
  knode: '/logos/k-node.svg',
  ptcg: '/logos/pokeball.svg',
  vaultwarden: '/logos/vaultwarden-light.svg',
  beszel: '/logos/beszel.svg',
  wireguard: '/logos/wireguard.svg',
  rustdesk: '/logos/rustdesk.svg',
  tailscale: '/logos/tailscale.svg',
  budget: '/logos/life-budget.svg',
};

const SKILL_LOGO_PATHS: Record<string, string> = {
  PyTorch: '/logos/pytorch.svg',
  CUDA: '/logos/cuda.svg',
  Python: '/logos/python.svg',
  'C++': '/logos/cplusplus.svg',
  Rust: '/logos/rust.svg',
  Go: '/logos/go.svg',
  Docker: '/logos/docker.svg',
  Git: '/logos/git.svg',
  Linux: '/logos/linux.svg',
  TypeScript: '/logos/typescript.svg',
};

export function renderEpflLogo(className = 'h-4 w-auto'): string {
  return `<img src="/logos/epfl.svg" alt="EPFL" class="${className} object-contain select-none" loading="lazy" />`;
}

export function renderLogitechLogo(className = 'h-4 w-auto'): string {
  return `<img src="/logos/logitechg.svg" alt="Logitech G" class="${className} object-contain select-none" loading="lazy" />`;
}

export function renderOrgLogo(id: OrgLogoId): string {
  switch (id) {
    case 'epfl':
      return `<span class="inline-flex items-center shrink-0">${renderEpflLogo('h-4 sm:h-5 w-auto')}</span>`;
    case 'logitech':
      return `<span class="inline-flex items-center shrink-0">${renderLogitechLogo('h-4 sm:h-5 w-auto')}</span>`;
    case 'polyjapan':
      return `<span class="inline-flex items-center gap-2 shrink-0 font-mono text-xs text-[#c5cfd4]"><img src="/logos/polyjapan.png" alt="PolyJapan" class="h-5 w-5 rounded-sm object-contain select-none" loading="lazy" /><span>PolyJapan</span></span>`;
  }
}

export function renderGithubIcon(className = 'w-4 h-4'): string {
  return `<img src="/logos/github.svg" alt="GitHub" class="${className} object-contain select-none" loading="lazy" />`;
}

export function renderLinkedinIcon(className = 'w-4 h-4'): string {
  return `<img src="/logos/linkedin.svg" alt="LinkedIn" class="${className} rounded-[3px] object-contain select-none" loading="lazy" />`;
}

export function renderMailIcon(className = 'w-4 h-4'): string {
  return `
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" class="${className}" aria-hidden="true">
      <rect x="3" y="5" width="18" height="14" rx="2.5"/>
      <path d="m3.5 7 8.5 6 8.5-6"/>
    </svg>
  `;
}

export function renderServiceLogo(id: ServiceIconId, className = 'w-4 h-4'): string {
  return `<img src="${SERVICE_LOGO_PATHS[id]}" alt="${id}" class="${className} object-contain select-none" loading="lazy" />`;
}

export function renderSkillIcon(skillName: string): string {
  const src = SKILL_LOGO_PATHS[skillName];
  if (!src) {
    return '';
  }
  return `<img src="${src}" alt="" aria-hidden="true" class="w-3.5 h-3.5 object-contain select-none shrink-0" loading="lazy" />`;
}
