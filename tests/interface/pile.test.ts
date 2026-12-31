import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { climatPour, generateur } from '../../src/carte';
import { batiTout } from '../../src/jeu/banc/ferme';
import type { EtatJeu } from '../../src/jeu/contrat';
import { allumer } from '../../src/jeu/interface/morceaux';
import { sansCaravane } from '../../src/jeu/interface/royaume/exemple';
import { brancherCarte, carteDe, nouvellePartieCarte, supprimerExterieur, supprimerMaison, supprimerMeuble, supprimerMur, supprimerTrace } from '../../src/modele';
import { avancer, chantiers, commencer, devisChantier } from '../../src/simulation';
import { telephone } from './outils';

/**
 * L'historique est une pile : aucun geste n'en fait disparaître une étape que l'on ne puisse rejouer. Au hasard, on bâtit, on enlève, on attend, on
 * annule, on refait, on efface, on quitte et l'on commande ; après chaque geste : rien n'est commandé sans « Bâtir », tout plan que l'on pouvait revoir
 * se revoit, et les phrases disent vrai.
 */
type Tel = ReturnType<typeof telephone>;
let base: EtatJeu;
let o = { x: 0, y: 0 };
beforeAll(() => {
  vi.spyOn(performance, 'now').mockReturnValue(0);
  brancherCarte(generateur, climatPour);
  const r = commencer(nouvellePartieCarte({ taille: 'petite', graine: 7 }));
  if (!r.ok) throw new Error(r.raison);
  const e = allumer(sansCaravane(r.etat), true);
  o = { x: Math.floor(carteDe(e)!.depart.x) + 24, y: Math.floor(carteDe(e)!.depart.y) + 24 };
  const s = e.simulation!;
  const t = telephone({ ...e, simulation: { ...s, stocks: s.stocks.map((x, i) => (i ? x : { ...x, contenu: { ...x.contenu, bois: 900, pierre: 900, paille: 900, clous: 500, planches: 500 } })) } } as EtatJeu);
  voir(t);
  t.murs([[o.x, o.y], [o.x + 5, o.y], [o.x + 5, o.y + 4], [o.x, o.y + 4], [o.x, o.y]]);
  t.s.trace.repondre(true);
  t.bati();
  const f = avancer(batiTout(t.s.partie.etat), 0.1);
  base = { ...f, horloge: { ...f.horloge, vitesse: 1 } };
}, 120000);
afterAll(() => void vi.restoreAllMocks());

const voir = (t: Tel): void => void Object.assign(t.s.camera.vue, { cx: o.x + 3, cy: o.y + 3, echelle: 24 });
const heure = (e: EtatJeu): number => (e.horloge.jour ?? 0) * 24 + e.horloge.heure;
const passer = (t: Tel, h: number): void => { t.s.partie.reglerVitesse(10); for (const d = heure(t.s.partie.etat); heure(t.s.partie.etat) - d < h;) t.s.partie.avancer(0.5); };
/** Ce que l'on voit du plan, sans ce que la vie y change. */
const plan = (e: EtatJeu): string => JSON.stringify([e.maisons.map((m) => [m.id, m.toit, m.murs]), (e.enceintes ?? []).map((m) => [m.id, m.murs]), e.meubles.map((m) => m.id), e.exterieurs.map((x) => x.id), e.traces.map((x) => x.id)]);
/** Tous les plans de la pile, comme on les verrait en glissant d'un bout à l'autre : on glisse sur une copie, puis on revient d'où l'on vient. */
const pile = (t: Tel, sens_: readonly ('annuler' | 'refaire')[] = ['annuler', 'refaire']): Set<string> => {
  const p = t.s.partie as unknown as Record<string, unknown>;
  const garde = { histoire: p['histoire'], brouillon: p['brouillon'] && { ...(p['brouillon'] as object) }, aRefaire: p['aRefaire'], pas: p['pas'] };
  const { partie } = t.s;
  const vus = new Set([plan(partie.etat)]);
  for (const sens of sens_) for (let k = 0; k < 60 && (sens === 'annuler' ? partie.peutAnnuler : partie.peutRefaire); k++) { partie[sens](); vus.add(plan(partie.etat)); }
  Object.assign(p, garde);
  return vus;
};
const hasard = (graine: number): (() => number) => { let a = graine * 7919 + 1; return () => { a = (a * 48271) % 2147483647; return a / 2147483647; }; };
type Geste = 'batir' | 'enlever' | 'attendre' | 'long' | 'annuler' | 'refaire' | 'effacer' | 'echap' | 'commander';
const AILLEURS: readonly Geste[] = ['batir', 'batir', 'enlever', 'enlever', 'attendre', 'annuler', 'annuler', 'refaire'];
const DANS_LE_TRACE: readonly Geste[] = ['attendre', 'annuler', 'refaire', 'effacer', 'echap', 'commander'];
const tirer = <T>(de: () => number, l: readonly T[]): T => l[Math.floor(de() * l.length)]!;
/** Un prix tel qu'il se lit. */
const enClair = (q: Readonly<Record<string, number>>): Record<string, number> => Object.fromEntries(Object.entries(q).map(([k, n]) => [k, Math.ceil(n - 0.05)] as const).filter(([, n]) => n > 0).sort());
/** Ce que réservent les chantiers, une fois que la simulation a pris le plan en compte. */
const matieres = (e: EtatJeu): Record<string, number> => {
  const x = telephone(e);
  x.s.partie.reglerVitesse(1);
  x.s.partie.avancer(0.4);
  const tout: Record<string, number> = {};
  for (const c of chantiers(x.s.partie.etat)) for (const l of devisChantier(x.s.partie.etat, c.id)?.materiaux ?? []) tout[l.ressource] = (tout[l.ressource] ?? 0) + l.reste;
  return tout;
};
const travaux = (t: Tel): string => chantiers(t.s.partie.monde).map((c) => c.id).sort().join();

it.each(Array.from({ length: 20 }, (_, i) => i))('au hasard, lot %i : 25 suites de gestes', (lot) => {
  for (let n = 0; n < 25; n++) {
    const de = hasard(lot * 25 + n + 1);
    const t = telephone(base);
    voir(t);
    const { s } = t;
    const faits: string[] = [];
    let place = 0;
    const commandes = new Map<string, number>();
    let suite: Geste[] = [];
    for (let k = 0; k < 14; k++) {
      // Un tracé rendu est rare, et c'est là que tout se joue : une fois sur deux, ce que l'on enlève est oublié huit heures, puis annulé, avec parfois un
      // autre ouvrage entre les deux. Dans le tracé, tous les gestes à parts égales.
      const pris = suite.shift();
      const quoi: Geste = pris && !(s.partie.enTrace && (pris === 'batir' || pris === 'enlever')) ? pris : tirer(de, s.partie.enTrace ? DANS_LE_TRACE : AILLEURS);
      if (quoi === 'enlever' && !pris && de() < 0.6) suite = ['long', ...(de() < 0.5 ? (['batir', 'annuler'] as const) : []), 'annuler'];
      const avant = { pile: pile(t), derriere: pile(t, ['annuler']), travaux: travaux(t), trace: s.partie.enTrace, vu: plan(s.partie.etat), monde: plan(s.partie.monde) };
      const ou = (q: string): string => `lot ${lot}, suite ${n} : ${[...faits, q].join(', ')}`;
      let geste: string;
      /** Un geste neuf : ce que Refaire rendait n'est plus dû, comme partout. */
      let neuf = false;
      if (quoi === 'batir') {
        geste = 'bâtir';
        const [genre, type] = de() < 0.4 ? ['trace', 'haie'] as const : ['exterieur', de() < 0.5 ? 'hutte_branches' : 'chene'] as const;
        place++;
        if (genre === 'trace') {
          s.placer({ genre, type, modele: 0 });
          t.toucher(o.x - 8, o.y - 6 + place * 1.5);
          t.toucher(o.x - 3, o.y - 6 + place * 1.5);
          s.trace.terminer();
          s.construire.terminer();
        } else { s.placer({ genre, type, modele: 0 }); t.batir(o.x - 8 + (place % 4) * 5, o.y + 8 + Math.floor(place / 4) * 4); }
        if (s.main) s.prendre(null);
        neuf = plan(s.partie.etat) !== avant.monde;
      } else if (quoi === 'enlever') {
        geste = 'enlever';
        const e = s.partie.etat;
        const choix = [...e.maisons.flatMap((m) => [() => supprimerMaison(e, m.id), () => supprimerMur(e, m.id, m.murs![0]!.id)]), ...e.exterieurs.map((x) => () => supprimerExterieur(e, x.id)), ...e.traces.map((x) => () => supprimerTrace(e, x.id)), ...e.meubles.map((x) => () => supprimerMeuble(e, x.id))];
        if (!choix.length) continue;
        const r = choix[Math.floor(de() * choix.length)]!();
        if (!r.ok) continue;
        neuf = s.appliquer(r as never);
      } else if (quoi === 'attendre' || quoi === 'long') { const h = quoi === 'long' ? 8 : tirer(de, [0, 2, 8]); geste = `attendre ${h} h`; if (h) passer(t, h); }
      else if (quoi === 'annuler') { geste = 'Annuler'; if (!s.peutAnnuler) continue; s.annuler(); }
      else if (quoi === 'refaire') { geste = 'Refaire'; if (!s.peutRefaire) continue; s.refaire(); }
      else if (quoi === 'effacer') { geste = 'Effacer le tracé'; s.construire.renoncer(); }
      else if (quoi === 'echap') {
        geste = 'Échap, Oui';
        s.revenir();
        if (s.lireAchat()) s.repondreAchat(true);
        if (s.partie.enTrace) throw new Error(ou(`${geste} : le tracé est toujours là`));
        // (c) « Refaire, en haut, le rend » : c'est vrai.
        if (/Refaire/.test(s.message?.texte ?? '')) { const p = pile(t); expect([...avant.pile].every((x) => p.has(x)), ou(geste)).toBe(true); expect(s.peutRefaire, ou(geste)).toBe(true); const y = pile(t, ['refaire']); expect(y.has(avant.vu), ou(`${geste} : Refaire le rend`)).toBe(true); }
      } else {
        geste = 'Bâtir';
        // (d) On ne prend que le prix montré : s'il s'est périmé, « Bâtir » le remontre et attend.
        const montre = enClair(s.construire.aRebatir);
        const la = matieres(s.partie.monde);
        s.construire.terminer();
        if (s.partie.enTrace) {
          geste = 'Bâtir, prix changé';
          expect(s.message?.texte, ou(geste)).toMatch(/prix a changé/);
          expect(enClair(s.construire.aRebatir), ou(geste)).not.toEqual(montre);
        } else {
          const pris = matieres(s.partie.monde);
          expect(enClair(Object.fromEntries(Object.entries(pris).map(([k, q]) => [k, q - (la[k] ?? 0)]))), ou('Bâtir : le prix')).toEqual(montre);
        }
      }
      faits.push(geste);
      compte.set(geste, (compte.get(geste) ?? 0) + 1);
      // (a) Rien ne se commande sans « Bâtir ».
      if (geste !== 'Bâtir' && geste !== 'bâtir') {
        const la = new Set(avant.travaux.split(','));
        const libre = telephone(s.partie.monde);
        libre.s.partie.reglerVitesse(1);
        libre.s.partie.avancer(0.5);
        const neufs = travaux(libre).split(',').filter((x) => x && !la.has(x));
        // Un chantier déjà commandé reprend, tant que la simulation ne l'a pas abandonné : six heures, comptées à l'heure juste. Plus tard, il serait repayé.
        const maintenant = heure(s.partie.monde);
        for (const id of neufs) expect(maintenant - (commandes.get(id) ?? -Infinity), ou(`${geste} ouvre ${id}`)).toBeLessThan(7.1);
      }
      // Jusqu'à quand chaque ouvrage est-il resté commandé ?
      const x = telephone(s.partie.monde);
      x.s.partie.reglerVitesse(1);
      x.s.partie.avancer(0.5);
      for (const id of travaux(x).split(',')) commandes.set(id, heure(s.partie.monde));
      // (b) Tout plan que l'on pouvait revoir se revoit ; après un geste neuf, tout ce que rendait Annuler.
      const apres = pile(t);
      if (!neuf) for (const x of avant.pile) expect(apres.has(x), ou(`${geste} : une étape a disparu`)).toBe(true);
      else for (const x of [avant.monde, ...avant.derriere]) expect(apres.has(x), ou(`${geste} : une étape d’avant a disparu`)).toBe(true);
      // (d) Le prix que montrent Annuler et Refaire est juste tout de suite.
      if ((geste === 'Annuler' || geste === 'Refaire') && s.partie.enTrace) expect(enClair(s.construire.aRebatir), ou(`${geste} : le prix`)).toEqual(enClair(s.partie.prixDuRendu(true)!));
      // (c) Chaque phrase est vraie, et celle qu'il faut est là.
      const dit = s.message?.texte ?? '';
      if (geste === 'Annuler' || geste === 'Refaire') expect(/touche Bâtir pour le remettre/.test(dit), ou(`${geste} : « ${dit} »`)).toBe(s.partie.enTrace);
      else if (/touche Bâtir pour le remettre/.test(dit)) expect(s.partie.enTrace, ou(geste)).toBe(true);
      if (/prix a changé/.test(dit)) expect(geste, ou(dit)).toBe('Bâtir, prix changé');
      if (geste === 'enlever' && neuf && /d’ici là, Annuler ne coûte rien/.test(dit)) {
        promesses++;
        const y = telephone(s.partie.monde);
        const p = y.s.partie as unknown as Record<string, unknown>;
        const q = s.partie as unknown as Record<string, unknown>;
        Object.assign(p, { histoire: q['histoire'], aRefaire: q['aRefaire'], pas: q['pas'] });
        passer(y, 4);
        y.s.annuler();
        expect([y.s.partie.enTrace, plan(y.s.partie.etat)], ou(`${geste}, puis Annuler quatre heures après`)).toEqual([false, avant.vu]);
      }
      expect(s.construire.retouche === 'rebatir', ou(`${geste} : la barre`)).toBe(s.partie.enTrace);
    }
  }
}, 120000);
const compte = new Map<string, number>();
let promesses = 0;
it('ces suites passent assez souvent par un tracé rendu', () => {
  for (const g of ['Bâtir', 'Effacer le tracé', 'Échap, Oui']) expect(compte.get(g) ?? 0, g).toBeGreaterThan(40);
  expect(promesses, 'Annuler ne coûte rien').toBeGreaterThan(40);
});
