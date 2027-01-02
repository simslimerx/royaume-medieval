import { type Temps, colorier, conseil, couleur, degres, mot } from './chaleur-dessin';
import { bouton, h } from './jeu/interface/dom';
import { icone } from './jeu/interface/icones';
import { creerStandard, tonDe } from './jeu/interface/royaume/standard';

/** MAQUETTE SEULEMENT. La fiche d'une maison, étage par étage, ouverte depuis Royaume, Domaine, Maisons. Les nombres sont des exemples. */
interface Image { c: HTMLCanvasElement; x: number; y: number }
export interface Maison { id: string; nom: string; x: number; y: number; /** Ses étages peints ; vide : une maison sans étage. */ vues: ReadonlyMap<number, Image>; grande: boolean }
interface Monde { temps: () => Temps; changer: (t: Partial<Temps>) => void; carte: (id: string) => void }
const ETAGES: readonly (readonly [number, string])[] = [[2, 'Grenier'], [1, 'Étage'], [0, 'Bas'], [-1, 'Sous-sol']];
interface Etat { etat: string; sous: string; part: number; presse?: boolean; dessin: 'dodo' | 'reserve'; gens: string; detail: string }
const PHRASES: Record<number, Etat> = {
  2: { etat: 'Toit qui vieillit', sous: 'Il prendra l’eau', part: 0.42, presse: true, dessin: 'reserve', gens: 'On y range', detail: '5 lots de sacs de grain, des herbes' },
  1: { etat: 'En bon état', sous: 'Rien à réparer', part: 0.86, dessin: 'dodo', gens: '3 lits', detail: '3 personnes y dorment' },
  0: { etat: 'En bon état', sous: 'Rien à réparer', part: 0.9, dessin: 'dodo', gens: '1 lit', detail: '1 personne y dort' },
  [-1]: { etat: 'En bon état', sous: 'Rien à réparer', part: 0.94, dessin: 'reserve', gens: 'On y range', detail: 'Du vin, des légumes, 5 tonneaux' },
};
const SIMPLE: Etat = { etat: 'En bon état', sous: 'Rien à réparer', part: 0.97, dessin: 'dodo', gens: '1 lit', detail: '1 personne y dort' };
const flamme = (d: number): HTMLElement => { const e = h('span', 'flamme-etage'); e.innerHTML = `<svg viewBox="0 0 16 20" aria-hidden="true"><path d="M8 1c1 3.400 5.600 5.400 5.600 10.600A5.600 5.600 0 0 1 8 18.600A5.600 5.600 0 0 1 2.400 11.600C2.400 9 4 8 4.600 6c1 .8 1.500 1.700 1.600 2.800C7.600 7 8.400 4 8 1z" fill="${couleur(d)}" stroke="#2a1a16" stroke-width="1.400"/></svg>`; return e; };
/** Le standard des pages de Royaume fait tout le reste ; ici, seulement ce qui n'existe pas encore : le plan et la petite flamme. */
const STYLE = `.fiche-maison{position:absolute;inset:56px 0 64px;z-index:6;background:var(--fond)}.fiche-maison[hidden]{display:none}.fiche-maison.royaume:not([hidden]){display:block}
.fiche-maison .contenu{position:absolute;inset:0;overflow-y:auto;scrollbar-width:none}.fiche-maison .contenu::-webkit-scrollbar{display:none}
.fiche-maison .flamme-etage{flex:none;display:grid;place-items:center;width:28px;height:28px}.fiche-maison .flamme-etage svg{width:20px;height:25px}.fiche-maison .etages-r{grid-template-columns:repeat(2,minmax(0,1fr))}.fiche-maison .etages-r b{font-size:14px}.fiche-maison .etages-r .case-std[aria-pressed=true]{border-color:#5f7f35;background:color-mix(in srgb,#6d8f3c 20%,var(--carte));box-shadow:inset 0 0 0 1px #5f7f35}
.fiche-maison .plan-r{display:block;width:100%;margin-top:7px;border:1px solid var(--trait);border-radius:12px}`;

export function creerFiche(monde: Monde): { boite: HTMLElement; ouvrir: (m: Maison) => void; fermer: () => void } {
  const style = document.createElement('style'); style.textContent = STYLE; document.head.append(style);
  const contenu = h('div', 'contenu'); const boite = h('section', 'fiche-maison royaume', contenu); boite.hidden = true;
  let la: Maison | null = null; let n = 0; let couleurs = true; let repare = false; let gens = true;
  const std = creerStandard({ peindre: () => montrer(), voir: () => () => { if (la) monde.carte(la.id); } });
  const puce = (texte: string, dit: string, prise: boolean, faire: () => void): HTMLButtonElement => { const b = bouton('puce-r', () => { faire(); montrer(); }, texte); b.setAttribute('aria-label', dit); b.setAttribute('aria-pressed', String(prise)); return b; };
  function plan(m: Maison, t: Temps): HTMLCanvasElement | null {
    const i = m.vues.get(n); if (!i) return null;
    const [L, H] = m.grande ? [9, n < 0 ? 14 : n ? 4.5 : 8] : [i.c.width / 56, i.c.height / 56]; const [x0, y0] = m.grande ? [0, 0] : [i.x - m.x, i.y - m.y];
    const large = Math.max(296, (boite.clientWidth || 390) - 26); const k = Math.min(large / (L + 0.9), 250 / (H + 0.9)); const haut = (H + 0.9) * k; const r = 2;
    const v = document.createElement('canvas'); v.className = 'plan-r'; v.width = large * r; v.height = haut * r; const c = v.getContext('2d')!; c.fillStyle = n < 0 ? '#17110f' : '#6fa03c'; c.fillRect(0, 0, v.width, v.height);
    c.setTransform(r * k, 0, 0, r * k, r * (large / 2 - (x0 + L / 2) * k), r * (haut / 2 - (y0 + H / 2) * k)); c.drawImage(i.c, i.x - m.x, i.y - m.y, i.c.width / 56, i.c.height / 56);
    if (couleurs && m.grande) colorier(c, n, t, k, false);
    v.setAttribute('role', 'img'); v.setAttribute('aria-label', `Plan : ${ETAGES.find(([x]) => x === n)![1]}, ${mot(degres(n, t))}`); return v;
  }
  function montrer(): void {
    if (!la) return;
    const m = la; const t = monde.temps(); const d = degres(n, t); const p = m.grande ? PHRASES[n]! : SIMPLE; const nom = ETAGES.find(([x]) => x === n)![1];
    const garde = contenu.scrollTop;
    const reparer = (ou: string): HTMLElement => std.bouton({ texte: 'Réparer', cle: `${ou}/toit`, dit: `Réparer le toit : ${m.nom}. 5 bottes de paille, 2 jours`, faire() { repare = true; montrer(); } });
    const haut = bouton('retour-r', fermer, icone('retour'), h('span', '', m.nom)); haut.setAttribute('aria-label', `${m.nom}. Revenir à Maisons`);
    const demande = !!p.presse && repare;
    contenu.replaceChildren(std.page('ecran-r gens-r', haut,
      std.aFaire(m.grande && !repare ? [std.ligne({ dessin: icone('maison'), titre: 'Toit qui vieillit', sous: '5 bottes de paille, 2 jours', mal: true, boutons: [reparer('a-faire')] })] : []),
      m.grande ? h('div', 'suite-r', std.cases('etages', ETAGES.map(([x, e]) => ({ cle: `etage/${x}`, dit: `${e}, ${mot(degres(x, t))}`, dessin: flamme(degres(x, t)), gros: e, petit: mot(degres(x, t)), prise: x === n, faire() { n = x; montrer(); } })), 'etages-r')) : null,
      plan(m, t),
      std.section(m.grande ? nom : 'La maison', [
        std.ligne({ dessin: flamme(d), titre: mot(d), sous: conseil(t, n), ...(m.grande && { boutons: [std.bouton({ texte: couleurs ? 'Cacher' : 'Montrer', cle: 'couleurs', dit: 'Les couleurs de la chaleur sur le plan', clair: true, faire() { couleurs = !couleurs; montrer(); } })] }) }),
        std.ligne({ dessin: icone('maison'), titre: demande ? 'Réparation demandée' : p.etat, sous: demande ? 'Tes gens y vont : 2 jours' : p.sous, mal: !!p.presse && !repare, jauge: [p.part, demande ? 'fait' : tonDe(p.part)], ...(p.presse && !repare && { boutons: [reparer('etage')] }) }),
        std.ligne({ dessin: icone(p.dessin), titre: p.gens, sous: p.detail }),
      ]),
      h('section', '', h('h2', '', 'Toute la maison'), std.rangees([{ cle: 'entretien', titre: 'Entretien', droite: gens ? 'Mes gens' : 'Moi', dedans: () => [h('div', 'puces-r', puce('Mes gens', 'Entretien : mes gens', gens, () => { gens = true; }), puce('Moi', 'Entretien : moi', !gens, () => { gens = false; })), h('p', 'doux', gens ? 'Tes gens y passent chaque année.' : 'À toi d’y passer chaque année.')] }], '', [
        std.ligne({ dessin: icone('maison'), titre: m.grande ? '4 lits, 4 personnes' : '1 lit, 1 personne', sous: m.grande ? 'Vaut 2 140 pièces' : 'Sans étage, vaut 310 pièces', boutons: [std.voir('fiche/voir', m.nom, { x: m.x, y: m.y })] }),
      ])),
      std.section('Pour essayer, dans la maquette', [h('div', 'puces-r', puce('Hiver', 'Essayer l’hiver', t.hiver, () => monde.changer({ hiver: true })), puce('Été', 'Essayer l’été', !t.hiver, () => monde.changer({ hiver: false })), puce('Âtre allumé', 'L’âtre allumé', t.feu, () => monde.changer({ feu: true })), puce('Éteint', 'L’âtre éteint', !t.feu, () => monde.changer({ feu: false })))]),
    ));
    contenu.scrollTop = garde;
  }
  function fermer(): void { la = null; boite.hidden = true; }
  return { boite, fermer, ouvrir: (m) => { la = m; n = 0; repare = false; couleurs = true; std.plis.refermer(); boite.hidden = false; montrer(); contenu.scrollTop = 0; } };
}
