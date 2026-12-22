// A framed page may be refused storage of its own. The game then keeps its small habits for as long as the page is open.
try { localStorage.getItem('x'); sessionStorage.getItem('x'); } catch {
  const shelf = (): Storage => {
    const kept = new Map<string, string>();
    return new Proxy({} as Storage, {
      get: (_, k) => ({
        getItem: (n: string) => kept.get(n) ?? null, setItem: (n: string, v: string) => { kept.set(n, String(v)); }, removeItem: (n: string) => { kept.delete(n); },
        clear: () => kept.clear(), key: (i: number) => [...kept.keys()][i] ?? null, length: kept.size,
      } as Record<string | symbol, unknown>)[k],
      ownKeys: () => [...kept.keys()], getOwnPropertyDescriptor: (_, k) => (kept.has(String(k)) ? { value: kept.get(String(k)), enumerable: true, configurable: true } : undefined),
    });
  };
  Object.defineProperty(window, 'localStorage', { value: shelf(), configurable: true });
  Object.defineProperty(window, 'sessionStorage', { value: shelf(), configurable: true });
}
export {};
