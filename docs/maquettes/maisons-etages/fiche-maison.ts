import { type Temps, colorier, conseil, couleur, degres, mot } from './chaleur-dessin';

/** MAQUETTE SEULEMENT. La fiche d'une maison, étage par étage, ouverte depuis Royaume, Domaine, Maisons. Les nombres sont des exemples. */
interface Image { c: HTMLCanvasElement; x: number; y: number }
export interface Maison { id: string; nom: string; x: number; y: number; /** Ses étages peints ; vide : une maison sans étage. */ vues: ReadonlyMap<number, Image>; grande: boolean }
interface Monde { temps: () => Temps; changer: (t: Partial<Temps>) => void; carte: (id: string) => void }
const ETAGES: readonly (readonly [number, string])[] = [[2, 'Grenier'], [1, 'Étage'], [0, 'Bas'], [-1, 'Sous-sol']];
const PHRASES: Record<number, { etat: string; mal?: boolean; part: number; gens: string; detail: string }> = {
  2: { etat: 'Le toit est usé', mal: true, part: 0.42, gens: 'On y range', detail: '5 lots de sacs de grain, des herbes' },
  1: { etat: 'Bon état', part: 0.86, gens: 'Dorment ici', detail: '3 personnes, 3 lits' },
  0: { etat: 'Bon état', part: 0.9, gens: 'Dorment ici', detail: '1 personne, 1 lit' },
  [-1]: { etat: 'Bon état', part: 0.94, gens: 'On y range', detail: 'Du vin, des légumes, 5 tonneaux' },
};
const flamme = (d: number): string => `<svg viewBox="0 0 16 20" width="15" height="19" aria-hidden="true"><path d="M8 1c1 3.400 5.600 5.400 5.600 10.600A5.600 5.600 0 0 1 8 18.600A5.600 5.600 0 0 1 2.400 11.600C2.400 9 4 8 4.600 6c1 .8 1.500 1.700 1.600 2.800C7.600 7 8.400 4 8 1z" fill="${couleur(d)}" stroke="#2a1a16" stroke-width="1.400"/></svg>`;
const STYLE = `.fiche-maison{position:absolute;inset:56px 0 64px;z-index:6;overflow-y:auto;background:#eddcb4;color:#2a1a16;padding:10px 12px 18px;font:500 15px/1.25 system-ui,sans-serif;display:grid;gap:10px;align-content:start}.fiche-maison[hidden]{display:none}
.fiche-maison h2{margin:0;font:700 19px/1.2 "Palatino Linotype",Palatino,Georgia,"Noto Serif",serif}.fiche-maison h3{margin:4px 0 -4px;font:700 16px/1.2 "Palatino Linotype",Palatino,Georgia,"Noto Serif",serif}
.fiche-maison button{min-height:44px;min-width:0;border:1px solid #c9a873;border-radius:9px;background:#eddcb4;color:#2a1a16;font:600 14px/1.1 system-ui,sans-serif;padding:4px 10px}.fiche-maison button[aria-pressed=true]{background:#2a1a16;color:#f9efd6}.fiche-maison button.fort{background:#9c3726;color:#fff6e4;border-color:#9c3726}
.fiche-maison .tete{display:flex;align-items:center;gap:10px}.fiche-maison .tete h2{flex:1}.fiche-maison .par-etage{display:flex;gap:6px}.fiche-maison .par-etage button{flex:1 1 auto;display:flex;align-items:center;justify-content:center;gap:5px;padding:4px;background:#f9efd6}.fiche-maison .par-etage button[aria-pressed=true]{background:#2a1a16}
.fiche-maison canvas{display:block;width:100%;border-radius:10px;border:1px solid #c9a873}.fiche-maison .cadre{background:#f9efd6;border:1px solid #c9a873;border-radius:10px;padding:0 11px}.fiche-maison .rang{display:flex;align-items:center;gap:10px;padding:8px 0;min-height:42px}.fiche-maison .rang+.rang{border-top:1px solid #dcc08c}.fiche-maison .rang>div{flex:1;min-width:0}.fiche-maison b{display:block;font-weight:700}.fiche-maison .mal{color:#9c3726}.fiche-maison .jauge{display:block;height:7px;border-radius:4px;background:#dcc08c;overflow:hidden;margin-top:5px}.fiche-maison .jauge i{display:block;height:100%;background:#6d9a3c}.fiche-maison .mal+.jauge i,.fiche-maison .jauge.bas i{background:#c98a2e}.fiche-maison .deux{display:flex;gap:6px}.fiche-maison p{margin:0}`;

export function creerFiche(monde: Monde): { boite: HTMLElement; ouvrir: (m: Maison) => void; fermer: () => void } {
  const style = document.createElement('style'); style.textContent = STYLE; document.head.append(style);
  const boite = document.createElement('section'); boite.className = 'fiche-maison'; boite.hidden = true;
  let la: Maison | null = null; let n = 0; let couleurs = true; let repare = false; let gens = true;
  const el = (balise: string, classe = '', ...dedans: (Node | string)[]): HTMLElement => { const e = document.createElement(balise); e.className = classe; e.append(...dedans); return e; };
  const bouton = (texte: string, dit: string, faire: () => void, presse?: boolean, classe = ''): HTMLButtonElement => { const b = document.createElement('button'); b.type = 'button'; b.textContent = texte; b.className = classe; b.setAttribute('aria-label', dit); if (presse !== undefined) b.setAttribute('aria-pressed', String(presse)); b.onclick = () => { faire(); montrer(); }; return b; };
  const rang = (titre: string, texte: string, o: { mal?: boolean; part?: number; droite?: Node } = {}): HTMLElement => {
    const t = el('div', '', el('b', o.mal ? 'mal' : '', titre), texte); if (o.part !== undefined) { const j = el('span', `jauge${o.mal ? ' bas' : ''}`, el('i')); (j.firstChild as HTMLElement).style.width = `${o.part * 100}%`; t.append(j); } return el('div', 'rang', t, ...(o.droite ? [o.droite] : []));
  };
  function plan(m: Maison, t: Temps): HTMLCanvasElement | null {
    const i = m.vues.get(n); if (!i) return null;
    const [L, H] = m.grande ? [9, n < 0 ? 14 : n ? 4.5 : 8] : [i.c.width / 56, i.c.height / 56]; const [x0, y0] = m.grande ? [0, 0] : [i.x - m.x, i.y - m.y];
    const large = Math.max(300, (boite.clientWidth || 390) - 26); const k = Math.min(large / (L + 0.9), 250 / (H + 0.9)); const haut = (H + 0.9) * k; const r = 2;
    const v = document.createElement('canvas'); v.width = large * r; v.height = haut * r; const c = v.getContext('2d')!; c.fillStyle = n < 0 ? '#17110f' : '#6fa03c'; c.fillRect(0, 0, v.width, v.height);
    c.setTransform(r * k, 0, 0, r * k, r * (large / 2 - (x0 + L / 2) * k), r * (haut / 2 - (y0 + H / 2) * k)); c.drawImage(i.c, i.x - m.x, i.y - m.y, i.c.width / 56, i.c.height / 56);
    if (couleurs && m.grande) colorier(c, n, t, k, false);
    v.setAttribute('role', 'img'); v.setAttribute('aria-label', `Plan : ${ETAGES.find(([x]) => x === n)![1]}, ${mot(degres(n, t))}`); return v;
  }
  function montrer(): void {
    if (!la) return;
    const m = la; const t = monde.temps(); const d = degres(n, t); const p = m.grande ? PHRASES[n]! : { etat: 'Bon état', part: 0.97, gens: 'Dorment ici', detail: '1 personne, 1 lit' } as (typeof PHRASES)[number];
    const use = !!p.mal; const garde = boite.scrollTop;
    const image = plan(m, t);
    boite.replaceChildren(
      el('div', 'tete', bouton('‹ Maisons', 'Revenir aux maisons', fermer), el('h2', '', m.nom), bouton('Voir', `Voir sur la carte : ${m.nom}`, () => monde.carte(m.id))),
      ...(m.grande ? [el('div', 'par-etage', ...ETAGES.map(([x, nom]) => { const b = bouton('', `${nom}, ${mot(degres(x, t))}`, () => { n = x; }, x === n); b.innerHTML = `${flamme(degres(x, t))}<span>${nom}</span>`; return b; }))] : []),
      ...(image ? [image] : []),
      el('div', 'cadre',
        rang(`Chaleur : ${mot(d).toLowerCase()}`, conseil(t, n), { mal: d < 9 || d >= 26, ...(m.grande && { droite: bouton(couleurs ? 'Cacher' : 'Montrer', 'Les couleurs de la chaleur sur le plan', () => { couleurs = !couleurs; }) }) }),
        rang(use && repare ? 'Réparation demandée' : p.etat, use && repare ? 'Tes gens y vont : 2 jours.' : use ? 'Il prendra l’eau s’il n’est pas réparé.' : 'Rien à réparer.', { mal: use && !repare, part: p.part, ...(use && !repare && { droite: bouton('Réparer', 'Réparer le toit', () => { repare = true; }, undefined, 'fort') }) }),
        rang(p.gens, p.detail)),
      el('h3', '', 'Toute la maison'),
      el('div', 'cadre', rang(m.grande ? '4 personnes, 4 lits' : '1 personne, 1 lit', m.grande ? 'Elle vaut 2 140 pièces.' : 'Une maison sans étage. Elle vaut 310 pièces.'),
        rang('Entretien', gens ? 'Tes gens y passent chaque année.' : 'C’est à toi d’y passer chaque année.', { droite: el('div', 'deux', bouton('Mes gens', 'Entretien : mes gens', () => { gens = true; }, gens), bouton('Moi', 'Entretien : moi', () => { gens = false; }, !gens)) })),
      el('h3', '', 'Pour essayer, dans la maquette'),
      el('div', 'cadre', rang('La saison', '', { droite: el('div', 'deux', bouton('Hiver', 'Essayer l’hiver', () => monde.changer({ hiver: true }), t.hiver), bouton('Été', 'Essayer l’été', () => monde.changer({ hiver: false }), !t.hiver)) }),
        rang('L’âtre du bas', '', { droite: el('div', 'deux', bouton('Allumé', 'L’âtre allumé', () => monde.changer({ feu: true }), t.feu), bouton('Éteint', 'L’âtre éteint', () => monde.changer({ feu: false }), !t.feu)) })),
    );
    boite.scrollTop = garde;
  }
  function fermer(): void { la = null; boite.hidden = true; }
  return { boite, fermer, ouvrir: (m) => { la = m; n = 0; repare = false; couleurs = true; boite.hidden = false; montrer(); boite.scrollTop = 0; } };
}
