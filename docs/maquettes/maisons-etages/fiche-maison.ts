import { type Temps, colorier, colorierPieces, couleur, degres, mot } from './chaleur-dessin';
import { bouton, h } from './jeu/interface/dom';
import type { IdRessource } from './donnees/ressources';
import { icone } from './jeu/interface/icones';
import { creerStandard } from './jeu/interface/royaume/standard';
import { type Personne, dessinerPersonne } from './rendu/personnages';
import { dessinerRessource } from './rendu/ressources';

/** MAQUETTE SEULEMENT. La fiche d'une maison, étage par étage, ouverte depuis Royaume, Domaine, Maisons. Les nombres sont des exemples. */
interface Image { c: HTMLCanvasElement; x: number; y: number }
export interface Maison { id: string; nom: string; x: number; y: number; /** Ses étages peints ; vide : une maison sans étage. */ vues: ReadonlyMap<number, Image>; grande: boolean; /** On peut y dormir. */ lit: boolean; /** Ses pièces, dans le repère de la maison. */ pieces: readonly (readonly { x: number; y: number }[])[] }
interface Monde { temps: () => Temps; changer: (t: Partial<Temps>) => void; carte: (id: string) => void }
const ETAGES: readonly (readonly [number, string])[] = [[2, 'Grenier'], [1, 'Étage'], [0, 'Bas'], [-1, 'Sous-sol']];
/** Ce que l'on dit d'un étage : une ligne, pas plus. */
const DEDANS: Record<number, string> = { 2: 'Du grain et des herbes', 1: '3 lits, 3 personnes', 0: '1 lit, 1 personne', [-1]: 'Du vin, des légumes, 5 tonneaux' };
/** Des gens et des réserves d'exemple. */
const GENS: readonly { nom: string; detail: string; etage: string; p: Personne }[] = [
  { nom: 'Alix', detail: '31 ans, fermière', etage: 'Étage', p: { graine: 4, role: 'paysan', sexe: 'femme' } }, { nom: 'Colin', detail: '34 ans, fondeur', etage: 'Étage', p: { graine: 23, role: 'paysan', sexe: 'homme' } },
  { nom: 'Odette', detail: '9 ans', etage: 'Étage', p: { graine: 8, role: 'paysan', sexe: 'femme', age: 'enfant' } }, { nom: 'Thomas', detail: '52 ans, bûcheron', etage: 'Bas', p: { graine: 31, role: 'bucheron', sexe: 'homme' } },
];
const SEUL: typeof GENS = [{ nom: 'Basile', detail: '27 ans, berger', etage: 'Bas', p: { graine: 12, role: 'paysan', sexe: 'homme' } }];
const RANGE: readonly { id: IdRessource; nom: string; n: number; ou: string }[] = [
  { id: 'ble', nom: 'Blé', n: 24, ou: 'Au grenier, dans des sacs' }, { id: 'vin', nom: 'Vin', n: 17, ou: 'Au sous-sol, dans le casier à vin' }, { id: 'legumes', nom: 'Légumes', n: 32, ou: 'Au sous-sol, dans deux tonneaux' },
  { id: 'fromage', nom: 'Fromage', n: 6, ou: 'Au sous-sol, sur la table à claies' }, { id: 'pain', nom: 'Pain', n: 4, ou: 'En bas, dans la huche' }, { id: 'or', nom: 'Or', n: 3, ou: 'À l’étage, dans un coffre' },
];
const image = (classe: string, dessiner: (c: CanvasRenderingContext2D, t: number) => void): HTMLCanvasElement => { const v = h('canvas', classe); v.width = v.height = 84; v.setAttribute('aria-hidden', 'true'); dessiner(v.getContext('2d')!, 84); return v; };
const portrait = (p: Personne): HTMLCanvasElement => image('portrait', (c, t) => { const e = t / 1.15; c.setTransform(e, 0, 0, e, t / 2, t / 2); dessinerPersonne(c, p, { angle: Math.PI / 2, pose: 'attendre', phase: 0.3, objetPorte: null }); });
const flamme = (d: number): HTMLElement => { const e = h('span', 'flamme-etage'); e.innerHTML = `<svg viewBox="0 0 16 20" aria-hidden="true"><path d="M8 1c1 3.400 5.600 5.400 5.600 10.600A5.600 5.600 0 0 1 8 18.600A5.600 5.600 0 0 1 2.400 11.600C2.400 9 4 8 4.600 6c1 .8 1.500 1.700 1.600 2.800C7.600 7 8.400 4 8 1z" fill="${couleur(d)}" stroke="#2a1a16" stroke-width="1.400"/></svg>`; return e; };
/** Le standard des pages de Royaume fait tout le reste ; ici, seulement ce qui n'existe pas encore : le plan et la petite flamme. */
const STYLE = `.fiche-maison{position:absolute;inset:56px 0 64px;z-index:6;background:var(--fond)}.fiche-maison[hidden]{display:none}.fiche-maison.royaume:not([hidden]){display:block}
.fiche-maison .contenu{position:absolute;inset:0;overflow-y:auto;scrollbar-width:none}.fiche-maison .contenu::-webkit-scrollbar{display:none}
.fiche-maison .flamme-etage{flex:none;display:grid;place-items:center;width:28px;height:28px}.fiche-maison .flamme-etage svg{width:20px;height:25px}.fiche-maison .etages-r{grid-template-columns:repeat(4,minmax(0,1fr))}.fiche-maison .etages-r .case-std{flex-direction:column;gap:0;padding:3px 2px 6px;text-align:center}.fiche-maison .etages-r .case-std>span{flex:none}.fiche-maison .etages-r b{font-size:14px}.fiche-maison .etages-r .case-std[aria-pressed=true]{border-color:#5f7f35;background:color-mix(in srgb,#6d8f3c 20%,var(--carte));box-shadow:inset 0 0 0 1px #5f7f35}
.fiche-maison .tete-r{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:-4px}.fiche-maison .tete-r .retour-r{min-width:0}.fiche-maison .tete-r .retour-r>.icone{width:18px;height:18px}.fiche-maison .tete-r .retour-r>span{font:700 17px var(--serif);color:var(--titre);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.fiche-maison .dedans-std .cases-std{padding:2px 0 4px}.fiche-maison .case-std>.portrait{border-radius:7px}.fiche-maison .dedans-std .cases-std b{font-size:14px}.fiche-maison .cadre-plan{position:relative;margin-top:7px}.fiche-maison .zoom-r{position:relative;z-index:0;display:grid;place-items:center;width:34px;height:44px;color:var(--encre);font-size:15px;font-weight:700;line-height:1}.fiche-maison .zoom-r::before{content:'';position:absolute;z-index:-1;inset:10px 5px;border:1px solid var(--trait);border-radius:7px;background:var(--carte)}.fiche-maison .zoom-r .icone{width:15px;height:15px}.fiche-maison .zoom-r:disabled{opacity:.55}.fiche-maison .zoom-r[aria-pressed=true]{color:var(--actif-texte);background:none}.fiche-maison .zoom-r[aria-pressed=true]::before{background:var(--actif);border-color:var(--actif-bord)}.fiche-maison .chaleur-r{position:absolute;left:0;bottom:-5px}.fiche-maison .zooms-r{position:absolute;right:0;bottom:-5px;display:flex}.fiche-maison .zooms-r>.zoom-r+.zoom-r{margin-left:-5px}.fiche-maison .plan-r{display:block;width:100%;border:1px solid var(--trait);border-radius:12px}`;

export function creerFiche(monde: Monde): { boite: HTMLElement; ouvrir: (m: Maison) => void; fermer: () => void } {
  const style = document.createElement('style'); style.textContent = STYLE; document.head.append(style);
  const contenu = h('div', 'contenu'); const boite = h('section', 'fiche-maison royaume', contenu); boite.hidden = true;
  let la: Maison | null = null; let n = 0; let repare = false; let gens = true; let couleurs = true;
  /** Le plan : combien de fois grossi, et de combien de mètres on l'a glissé. */
  let zoom = 1; let glisse = { x: 0, y: 0 };
  const recadrer = (): void => { zoom = 1; glisse = { x: 0, y: 0 }; }; const noms = new Map<string, string>(); const plantees = new Set<string>();
  const std = creerStandard({ peindre: () => montrer(), voir: () => () => { if (la) monde.carte(la.id); } });
  const puce = (texte: string, dit: string, prise: boolean, faire: () => void): HTMLButtonElement => { const b = bouton('puce-r', () => { faire(); montrer(); }, texte); b.setAttribute('aria-label', dit); b.setAttribute('aria-pressed', String(prise)); return b; };
  const demandes = new Set<string>();
  function nommer(m: Maison): HTMLElement {
    const champ = h('input', 'nom-r'); Object.assign(champ, { type: 'text', value: noms.get(m.id) ?? '', maxLength: 24, autocomplete: 'off', placeholder: 'Son nom' }); champ.setAttribute('aria-label', `Le nom de ce lieu : ${m.nom}`);
    const garder = (): void => { const v = champ.value.trim(); if (v) noms.set(m.id, v); else noms.delete(m.id); montrer(); };
    champ.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') garder(); });
    return h('div', 'nommer-std', h('span', 'saisie-std', champ), std.bouton({ texte: 'Garder', cle: 'garder', dit: 'Garder ce nom', faire: garder }));
  }
  function plan(m: Maison, t: Temps): HTMLElement | null {
    const i = m.vues.get(n); if (!i) return null;
    // Une petite maison se cadre sur ses murs ; la grande garde la même échelle d'un étage à l'autre.
    const xs = m.pieces.flat().map((q) => q.x); const ys = m.pieces.flat().map((q) => q.y); const [px0, py0] = [Math.min(...xs), Math.min(...ys)];
    const [L, H] = m.grande ? [9, n < 0 ? 14 : n ? 4.5 : 8] : [Math.max(...xs) - px0, Math.max(...ys) - py0]; const [x0, y0] = m.grande ? [0, 0] : [px0, py0];
    const large = Math.max(296, (boite.clientWidth || 390) - 26); const k = Math.min(large / (L + 0.9), (m.grande ? 235 : 210) / (H + 0.9)); const haut = (H + 0.9) * k; const r = 2;
    const v = document.createElement('canvas'); v.className = 'plan-r'; v.width = large * r; v.height = haut * r; const c = v.getContext('2d')!;
    const moins = bouton('zoom-r', () => grossir(zoom / 1.6), '−'); moins.setAttribute('aria-label', 'Plan : voir de plus loin'); const plus = bouton('zoom-r', () => grossir(zoom * 1.6), '+'); plus.setAttribute('aria-label', 'Plan : voir de plus près');
    const peindre = (): void => {
      const e = k * zoom; const [mx, my] = [Math.max(0, (L + 0.9) / 2 - large / 2 / e), Math.max(0, (H + 0.9) / 2 - haut / 2 / e)];
      glisse = { x: Math.max(-mx, Math.min(mx, glisse.x)), y: Math.max(-my, Math.min(my, glisse.y)) };
      c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = n < 0 ? '#17110f' : '#6fa03c'; c.fillRect(0, 0, v.width, v.height);
      c.setTransform(r * e, 0, 0, r * e, r * (large / 2 - (x0 + L / 2 + glisse.x) * e), r * (haut / 2 - (y0 + H / 2 + glisse.y) * e)); c.drawImage(i.c, i.x - m.x, i.y - m.y, i.c.width / 56, i.c.height / 56);
      if (couleurs) { if (m.grande) colorier(c, n, t, e, false); else colorierPieces(c, m.pieces, t, e); }
      v.style.touchAction = zoom > 1 ? 'none' : 'pan-y'; moins.disabled = zoom <= 1; plus.disabled = zoom >= 5;
    };
    const grossir = (z: number): void => { zoom = Math.max(1, Math.min(5, z)); if (zoom < 1.02) zoom = 1; peindre(); };
    // Un doigt glisse le plan grossi ; deux doigts le grossissent.
    const doigts = new Map<number, { x: number; y: number }>();
    const ecart = (): number => { const [p, q] = [...doigts.values()]; return Math.hypot(p!.x - q!.x, p!.y - q!.y); };
    v.addEventListener('pointerdown', (d) => { doigts.set(d.pointerId, { x: d.clientX, y: d.clientY }); v.setPointerCapture(d.pointerId); });
    v.addEventListener('pointermove', (d) => {
      const avant = doigts.get(d.pointerId); if (!avant) return;
      const la2 = doigts.size === 2 ? ecart() : 0; doigts.set(d.pointerId, { x: d.clientX, y: d.clientY });
      const part = 1 / doigts.size; glisse = { x: glisse.x - ((d.clientX - avant.x) * part) / (k * zoom), y: glisse.y - ((d.clientY - avant.y) * part) / (k * zoom) };
      if (la2 > 0) grossir((zoom * ecart()) / la2); else if (zoom > 1) peindre();
    });
    for (const fin of ['pointerup', 'pointercancel'] as const) v.addEventListener(fin, (d) => doigts.delete(d.pointerId));
    v.addEventListener('wheel', (d) => { d.preventDefault(); grossir(zoom * (d.deltaY < 0 ? 1.15 : 1 / 1.15)); }, { passive: false });
    peindre();
    v.setAttribute('role', 'img'); v.setAttribute('aria-label', `Plan : ${ETAGES.find(([x]) => x === n)![1]}, ${mot(degres(n, t))}`);
    const chaleur = bouton('zoom-r chaleur-r', () => { couleurs = !couleurs; montrer(); }, icone('chaleur')); chaleur.setAttribute('aria-label', 'Montrer la chaleur'); chaleur.setAttribute('aria-pressed', String(couleurs));
    return h('div', 'cadre-plan', v, chaleur, h('div', 'zooms-r', moins, plus));
  }
  function montrer(): void {
    if (!la) return;
    const m = la; const t = monde.temps(); const d = degres(n, t); const nom = ETAGES.find(([x]) => x === n)![1];
    const garde = contenu.scrollTop;
    const haut = bouton('retour-r', fermer, icone('retour'), h('span', '', noms.get(m.id) ?? m.nom)); haut.setAttribute('aria-label', `${m.nom}. Revenir à Maisons`);
    const voir = std.voir('fiche/voir', m.nom, { x: m.x, y: m.y }); voir.textContent = 'Voir sur la carte'; voir.classList.add('large');
    const habitants = m.grande ? GENS : m.lit ? SEUL : []; const range = m.grande ? RANGE : m.lit ? RANGE.slice(4, 5) : [];
    const toit = !m.grande ? null : h('div', `cadre-r${repare ? '' : ' a-faire-r'}`, std.ligne(repare ? { dessin: icone('maison'), titre: 'Réparation demandée', sous: 'Tes gens y vont : 2 jours' } : { dessin: icone('maison'), titre: 'Toit qui vieillit', sous: '5 bottes de paille, 2 jours', mal: true, boutons: [std.bouton({ texte: 'Réparer', cle: 'toit', dit: `Réparer le toit : ${m.nom}. 5 bottes de paille, 2 jours`, faire() { repare = true; montrer(); } })] }));
    contenu.replaceChildren(std.page('ecran-r gens-r', h('div', 'tete-r', haut, voir), toit,
      m.grande ? h('div', 'suite-r', std.cases('etages', ETAGES.map(([x, e]) => ({ cle: `etage/${x}`, dit: `${e}, ${mot(degres(x, t))}`, dessin: flamme(degres(x, t)), gros: e, prise: x === n, faire() { n = x; recadrer(); montrer(); } })), 'etages-r')) : null,
      plan(m, t),
      h('div', 'suite-r', std.rangees([
        { cle: 'habitants', titre: 'Qui habite ici', droite: habitants.length > 1 ? `${habitants.length} personnes` : habitants[0]?.nom ?? 'Personne', dedans: () => !habitants.length ? [std.ligne({ titre: 'Aucun lit', sous: 'Pose un lit, et quelqu’un pourra y dormir' })] : [std.cases('habitants', habitants.map((g) => ({ cle: `habitant/${g.nom}`, dit: `${g.nom}, ${g.detail}`, dessin: portrait(g.p), gros: g.nom, petit: m.grande ? g.etage : 'Bas', detail: () => [std.ligne({ titre: g.nom, sous: `${g.detail}, dort ${m.grande && g.etage === 'Étage' ? 'à l’étage' : 'en bas'}` })] })))] },
        { cle: 'range', titre: 'Rangé ici', droite: range.length > 1 ? `${range.length} sortes` : range[0]?.nom ?? 'Rien', dedans: () => !range.length ? [std.ligne({ titre: 'Rien encore', sous: 'Pose un coffre ou une caisse' })] : [std.cases('range', range.map((x) => ({ cle: `range/${x.id}`, dit: `${x.nom} : ${x.n}`, dessin: image('image-res', (c, t2) => dessinerRessource(c, x.id, t2, { nuit: false })), gros: String(x.n), petit: x.nom, detail: () => [std.ligne({ titre: x.nom, sous: x.ou })] })))] },
        { cle: 'agrandir', titre: 'Agrandir', droite: 'Étage, sous-sol', dedans: () => (m.grande ? [['Deuxième étage', 'Il coûte 20 % de plus que le bas'], ['Deuxième sous-sol', 'Tout noir, deux fois plus long à creuser']] : [['Étage', 'Il coûte 10 % de plus que le bas'], ['Grenier', 'Sous le toit, pour le grain'], ['Sous-sol', 'Frais toute l’année']]).map(([titre, sous]) => std.ligne({ titre: titre!, sous: demandes.has(`${m.id}/${titre}`) ? 'Construire s’ouvre au bon endroit' : sous!, boutons: [std.bouton({ texte: 'Bâtir', cle: `batir/${titre}`, dit: `Bâtir : ${titre}`, clair: true, faire() { demandes.add(`${m.id}/${titre}`); montrer(); } })] })) },
        { cle: 'nom', titre: 'Son nom', droite: noms.get(m.id) ?? (plantees.has(m.id) ? 'Pancarte sans nom' : 'Sans pancarte'), dedans: () => [plantees.has(m.id) ? nommer(m) : std.ligne({ titre: 'Pas de pancarte', sous: 'Il en faut une pour la nommer, 3 bûches', boutons: [std.bouton({ texte: 'Poser', cle: 'planter', dit: `Poser une pancarte pour nommer : ${m.nom}. 3 bûches`, faire() { plantees.add(m.id); montrer(); } })] })] },
        { cle: 'entretien', titre: 'Entretien', droite: gens ? 'Mes gens' : 'Moi', dedans: () => [h('div', 'puces-r', puce('Mes gens', 'Entretien : mes gens', gens, () => { gens = true; }), puce('Moi', 'Entretien : moi', !gens, () => { gens = false; }))] },
      ], '', [std.ligne({ dessin: flamme(d), titre: `${m.grande ? nom : 'La maison'} : ${mot(d).toLowerCase()}`, sous: m.grande ? DEDANS[n]! : m.lit ? '1 lit, 1 personne' : 'Aucun lit' })])),
      std.section('Pour essayer, dans la maquette', [h('div', 'puces-r', puce('Hiver', 'Essayer l’hiver', t.hiver, () => monde.changer({ hiver: true })), puce('Été', 'Essayer l’été', !t.hiver, () => monde.changer({ hiver: false })), puce('Âtre allumé', 'L’âtre allumé', t.feu, () => monde.changer({ feu: true })), puce('Éteint', 'L’âtre éteint', !t.feu, () => monde.changer({ feu: false })))]),
    ));
    contenu.scrollTop = garde;
  }
  function fermer(): void { la = null; boite.hidden = true; }
  return { boite, fermer, ouvrir: (m) => { la = m; n = 0; recadrer(); repare = false; std.plis.refermer(); boite.hidden = false; montrer(); contenu.scrollTop = 0; } };
}
