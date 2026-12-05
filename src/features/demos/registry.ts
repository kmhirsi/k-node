export type DemoMountFn = (container: HTMLElement) => (() => void) | void;

export interface DemoRegistry {
  readonly register: (demoId: string, mount: DemoMountFn) => void;
  readonly get: (demoId: string) => DemoMountFn | undefined;
  readonly has: (demoId: string) => boolean;
  readonly list: () => readonly string[];
}

export function createDemoRegistry(initial?: Readonly<Record<string, DemoMountFn>>): DemoRegistry {
  const entries = new Map<string, DemoMountFn>();

  if (initial) {
    for (const [demoId, mount] of Object.entries(initial)) {
      entries.set(demoId, mount);
    }
  }

  return {
    register(demoId: string, mount: DemoMountFn): void {
      entries.set(demoId, mount);
    },
    get(demoId: string): DemoMountFn | undefined {
      return entries.get(demoId);
    },
    has(demoId: string): boolean {
      return entries.has(demoId);
    },
    list(): readonly string[] {
      return Array.from(entries.keys());
    },
  };
}

export function registerDemo(
  registry: DemoRegistry,
  demoId: string,
  mount: DemoMountFn,
): DemoRegistry {
  registry.register(demoId, mount);
  return registry;
}
