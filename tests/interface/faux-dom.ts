/** Juste assez de page pour construire un écran sans navigateur, le lire et toucher ses boutons. Ni mise en page, ni styles. */
type Enfant = FauxElement | string;
export class FauxElement {
  className = '';
  hidden = false;
  disabled = false;
  open = false;
  value = '';
  scrollTop = 0;
  scrollLeft = 0;
  offsetLeft = 0;
  offsetWidth = 0;
  clientWidth = 0;
  offsetHeight = 0;
  enfants: Enfant[] = [];
  readonly dataset: Record<string, string> = {};
  readonly style: Record<string, string> = {};
  readonly attributs = new Map<string, string>();
  private readonly ecoutes = new Map<string, ((e: unknown) => void)[]>();
  constructor(readonly balise: string) {}
  readonly classList = {
    toggle: (c: string, la?: boolean): void => { const s = new Set(this.className.split(' ').filter(Boolean)); (la ?? !s.has(c)) ? s.add(c) : s.delete(c); this.className = [...s].join(' '); },
    add: (c: string): void => this.classList.toggle(c, true),
    contains: (c: string): boolean => this.className.split(' ').includes(c),
  };
  append(...e: Enfant[]): void { this.enfants.push(...e); }
  prepend(...e: Enfant[]): void { this.enfants.unshift(...e); }
  replaceChildren(...e: Enfant[]): void { this.enfants = e; }
  setAttribute(n: string, v: string): void { this.attributs.set(n, v); }
  removeAttribute(n: string): void { this.attributs.delete(n); }
  getAttribute(n: string): string | null { return this.attributs.get(n) ?? null; }
  addEventListener(n: string, f: (e: unknown) => void): void { this.ecoutes.set(n, [...(this.ecoutes.get(n) ?? []), f]); }
  /** Un évènement qui n'est pas un toucher : un curseur que l'on glisse (« input »). */
  lancer(n: string): void { for (const f of this.ecoutes.get(n) ?? []) f({ target: this }); }
  /** Comme un doigt : un bouton inactif ne répond pas. */
  click(): void { if (!this.disabled) for (const f of this.ecoutes.get('click') ?? []) f({ target: this }); }
  focus(): void {}
  getBoundingClientRect(): Record<'left' | 'top' | 'width' | 'height', number> { return { left: 0, top: 0, width: 0, height: 0 }; }
  get textContent(): string { return this.enfants.map((e) => (typeof e === 'string' ? e : e.textContent)).join(''); }
  set textContent(t: string) { this.enfants = [t]; }
  /** Par une seule classe : « .combien ». */
  querySelector(q: string): FauxElement | null { return this.tous().slice(1).find((e) => e.className.split(' ').includes(q.slice(1))) ?? null; }
  remove(): void { this.hidden = true; }
  /** Lui et tout ce qu'il contient. */
  tous(): FauxElement[] { return [this, ...this.enfants.flatMap((e) => (typeof e === 'string' ? [] : e.tous()))]; }
  contains(e: unknown): boolean { return this.tous().includes(e as FauxElement); }
  querySelectorAll(): FauxElement[] { return this.tous().filter((e) => e.dataset['cle'] !== undefined); }
}
class Observateur { observe(): void {} disconnect(): void {} }
/** À poser avec `vi.stubGlobal`. */
export const faussePage = (): Record<string, unknown> => ({
  document: { createElement: (b: string) => new FauxElement(b), createElementNS: (_: string, b: string) => new FauxElement(b), activeElement: null },
  window: { setTimeout: () => 0 }, addEventListener: () => {}, requestAnimationFrame: () => 0, ResizeObserver: Observateur, MutationObserver: Observateur,
});
