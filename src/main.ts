import './styles/main.css';

export function mountApp(container: HTMLElement): void {
  container.innerHTML = `
    <main class="mx-auto max-w-4xl px-6 py-20">
      <p class="font-mono text-xs text-sky-300">k-node.ch</p>
      <h1 class="mt-2 text-4xl font-bold text-white">Khalil M'Hirsi</h1>
      <p class="mt-4 text-slate-300">Welcome to my corner of the internet.</p>
    </main>
  `;
}

const root = document.querySelector<HTMLElement>('#app');
if (root) {
  mountApp(root);
}
