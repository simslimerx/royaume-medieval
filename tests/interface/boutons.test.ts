import { beforeAll, describe, expect, it, vi } from 'vitest';
import { climatPour, generateur } from '../../src/carte';
import type { EtatJeu } from '../../src/jeu/contrat';
import { contexte } from '../../src/jeu/interface/actions';
import { sansCaravane } from '../../src/jeu/interface/royaume/exemple';
import { brancherCarte, carteDe, nouvellePartieCarte, poserExterieur, poserMeuble, poserOuvertureAuPoint, solPeintEn } from '../../src/modele';
import { avancer, chantierDe, commencer, creerChamp } from '../../src/simulation';
import { batiTout } from '../../src/jeu/banc/ferme';
import { telephone } from './outils';

let base: EtatJeu;
let o: { x: number; y: number };
const faire = (r: { ok: boolean; etat?: EtatJeu; raison?: string }): EtatJeu => { if (!r.ok) throw new Error(r.raison); return r.etat!; };
beforeAll(() => {
  brancherCarte(generateur, climatPour);
  base = sansCaravane(faire(commencer(nouvellePartieCarte({ taille: 'petite', graine: 7 }))));
  o = { x: carteDe(base)!.depart.x + 24, y: carteDe(base)!.depart.y + 24 };
});
type Tel = ReturnType<typeof telephone>;
const pays = (e = base): Tel => {
  const t = telephone(e);
  Object.assign(t.s.camera.vue, { cx: o.x + 5, cy: o.y + 5, echelle: 24 });
  return t;
};
const boutons = (t: Tel): string[] => contexte(t.s).actions.map((a) => a.libelle);

describe('le petit menu de ce qui est bâti, et rien qui réponde toujours non', () => {
  it('maison, mur, porte, objet, clôture', () => {
    const t = pays();
    t.s.changerOutil('batir');
    t.piece(o.x, o.y, o.x + 6, o.y + 5);
    expect(contexte(t.s)).toMatchObject({ titre: 'Maison', sous: '30\u00a0m², une pièce' });
    // Simplement tracée, elle se déplace encore ; ce qui enlève est toujours le dernier.
    expect(boutons(t)).toEqual(['Murs', 'Sol', 'Toit', 'Volets', 'Agrandir', 'Déplacer', 'Copier', 'Plan', 'Démolir']);
    t.toucher(o.x + 3, o.y);
    expect(boutons(t)).toEqual(['Porte', 'Fenêtre', 'Passage', 'Plier', 'Matière', 'Démolir']);
    contexte(t.s).actions.find((a) => a.id === 'porte')!.faire();
    expect(t.s.construire.liste!.change).toMatchObject({ titre: 'Porte', mot: 'Poser' });
    t.choisir();
    // Barrer est un ordre : en Agir.
    expect(boutons(t)).toEqual(['Modèle', 'Sans porte', 'Enlever']);
    t.s.changerOnglet('jardin');
    t.s.prendre({ genre: 'exterieur', type: 'banc_pierre', modele: 0, fixe: true });
    t.toucher(o.x + 9, o.y + 2);
    if (t.s.partie.etat.exterieurs.length) {
      t.s.terminer();
      expect(boutons(t)).toEqual(['Déplacer', 'Modèle', 'Copier', 'Enlever']);
    }
  });
  it('ce que l’on tient : Retour à gauche, l’action à droite, cinq boutons au plus', () => {
    const t = pays();
    t.s.prendreMur();
    expect(boutons(t)).toEqual(['Retour', 'Bâtir']);
    t.s.prendreSol('gravier');
    expect(boutons(t)).toEqual(['Retour', expect.stringMatching(/m$/), 'Gomme', 'Remplir', 'Bâtir']);
  });
});

describe('démolir un mur entre deux pièces', () => {
  it('les réunit, garde la maison, et ne laisse pas « Démolir la maison » sous le doigt', () => {
    const t = pays();
    t.s.changerOutil('batir');
    t.piece(o.x, o.y, o.x + 7, o.y + 4);
    t.s.prendreMur();
    t.toucher(o.x + 3.5, o.y);
    t.toucher(o.x + 3.5, o.y + 4);
    t.s.terminer();
    const pieces = (): number[] => t.s.partie.etat.maisons.map((m) => m.pieces.length);
    expect(pieces()).toEqual([2]);
    t.s.selection.choisir(null);
    t.toucher(o.x + 3.5, o.y + 3);
    expect(contexte(t.s)).toMatchObject({ titre: 'Murs de bois', sous: '4 m' });
    contexte(t.s).actions.find((a) => a.libelle === 'Démolir')!.faire();
    expect(pieces()).toEqual([1]);
    expect(t.s.selection.cible).toBeNull();
    expect(boutons(t)).not.toContain('Démolir');
  });
});

const pieces = (e: EtatJeu): number => e.maisons.at(-1)!.salles?.length ?? 0;
describe('démolir un mur bâti', () => {
  it('demande « Oui », puis dit le délai et ce qui revient ; un mur seulement tracé ne demande ni ne dit rien', () => {
    const t = pays();
    t.s.changerOutil('batir');
    t.piece(o.x, o.y, o.x + 7, o.y + 4);
    t.s.prendreMur();
    t.toucher(o.x + 3.5, o.y);
    t.toucher(o.x + 3.5, o.y + 4);
    t.s.terminer();
    const demolir = (e: EtatJeu, demande: boolean): string[] => {
      const u = pays(e);
      const dits: string[] = [];
      const avis = u.s.avis.bind(u.s);
      u.s.avis = (x: string, ...r: never[]) => { dits.push(x); return avis(x, ...r); };
      u.s.changerOutil('batir');
      u.toucher(o.x + 3.5, o.y + 3);
      expect(contexte(u.s)).toMatchObject({ titre: 'Murs de bois', sous: '4 m' });
      const demolirIci = (): void => { contexte(u.s).actions.find((x) => x.libelle === 'Démolir')!.faire(); };
      demolirIci();
      expect(!!u.s.construire.question).toBe(demande);
      if (!demande) return dits;
      // Tant qu'on n'a pas dit oui, rien n'a bougé ; retoucher « Démolir » y renonce.
      expect(u.s.construire.question).toMatchObject({ titre: 'Démolir ce mur ?', texte: expect.stringMatching(/six heures de jeu, la moitié de ses matériaux/) });
      expect([u.s.partie.etat, dits]).toEqual([e, []]);
      demolirIci();
      expect([u.s.construire.question, u.s.partie.etat === e]).toEqual([null, true]);
      demolirIci();
      u.s.construire.repondre();
      expect(pieces(u.s.partie.etat)).toBe(1);
      return dits;
    };
    const { etat } = t.s.partie;
    expect(pieces(etat)).toBe(2);
    expect(demolir(etat, false).join(' ')).not.toMatch(/six heures/);
    expect(demolir(batiTout(etat), true).join(' ')).toMatch(/Mur démoli dans six heures de jeu : d’ici là, Annuler ne coûte rien\. Ensuite, la moitié de ses matériaux te revient\./);
  });
  it('une maison bâtie demande « Oui » ; tracée, en chantier, un meuble ou une clôture : non', () => {
    const t = pays();
    t.s.changerOutil('batir');
    t.piece(o.x, o.y, o.x + 4, o.y + 4);
    t.s.terminer();
    const avec = faire(poserMeuble(t.s.partie.etat, { type: 'lit_bois', point: { x: o.x + 1.5, y: o.y + 2 }, angle: 0 }));
    const maison = avec.maisons.at(-1)!;
    const essai = (e: EtatJeu, cible: Parameters<Tel['s']['selection']['choisir']>[0]): [boolean, boolean, Tel] => {
      const u = pays(e);
      u.s.ouvrirConstruire('maison');
      u.s.selection.choisir(cible);
      contexte(u.s).actions.find((x) => x.id === 'supprimer')!.faire();
      return [!!u.s.construire.question, u.s.partie.etat === e, u];
    };
    const laMaison = { genre: 'maison', maisonId: maison.id } as const;
    const leLit = { genre: 'meuble', meubleId: avec.meubles.at(-1)!.id } as const;
    expect(essai(avec, laMaison).slice(0, 2)).toEqual([false, false]);
    expect(essai(avancer(avec, 0.1), laMaison).slice(0, 2)).toEqual([false, false]);
    const bati = batiTout(avec);
    expect(essai(bati, leLit).slice(0, 2)).toEqual([false, false]);
    const [demande, intact, u] = essai(bati, laMaison);
    expect([demande, intact]).toEqual([true, true]);
    u.s.construire.repondre();
    expect(u.s.partie.etat.maisons.some((x) => x.id === maison.id)).toBe(false);
    u.s.annuler();
    expect(u.s.partie.etat.maisons.some((x) => x.id === maison.id)).toBe(true);
  });
});

describe('la porte d’une maison pas encore bâtie', () => {
  it('ne s’ouvre ni ne se barre : le menu parle du chantier ; bâtie, elle répond', () => {
    const t = pays();
    t.s.changerOutil('batir');
    t.piece(o.x, o.y, o.x + 4, o.y + 4);
    const avec = faire(poserOuvertureAuPoint(t.s.partie.etat, 'porte', { x: o.x + 2, y: o.y + 4 }, 1));
    const menu = (e: EtatJeu): string => { const u = pays(e); u.s.camera.vue.echelle = 60; u.s.changerOutil('agir'); u.s.derouler(u.px(o.x + 2, o.y + 4)); return u.s.roulette.crans.map((c) => c.id).join(); };
    expect(menu(avancer(avec, 0.1))).toMatch(/^batir,/);
    expect(menu(batiTout(avec))).toMatch(/^battant,barrer/);
  });
});

describe('un sol peint se choisit', () => {
  it('touché en Bâtir, il dit son nom ; Enlever ôte toute la nappe, en un pas', () => {
    const t = pays();
    t.s.changerOutil('batir');
    t.s.prendreSol('gravier');
    t.s.ouvrir(null);
    t.toucher(o.x + 1, o.y + 1);
    t.toucher(o.x + 6, o.y + 1);
    t.s.terminer();
    t.s.terminer();
    expect(solPeintEn(t.s.partie.etat, { x: o.x + 3, y: o.y + 1 })).toBe('gravier');
    t.toucher(o.x + 3, o.y + 1);
    expect(contexte(t.s).titre).toBe('Gravier');
    const avant = t.pas();
    contexte(t.s).actions.find((a) => a.id === 'supprimer')!.faire();
    expect([1, 3, 5].map((x) => solPeintEn(t.s.partie.etat, { x: o.x + x, y: o.y + 1 }))).toEqual([null, null, null]);
    expect(t.pas()).toBe(avant + 1);
    t.s.annuler();
    expect(solPeintEn(t.s.partie.etat, { x: o.x + 3, y: o.y + 1 })).toBe('gravier');
  });
});

describe('le doigt tenu, en Agir', () => {
  it('sur un banc, on parle du banc, pas de l’herbe ; sur une porte, on la barre', () => {
    const r = poserExterieur(base, { type: 'banc_pierre', point: { x: o.x + 3, y: o.y + 3 } });
    const type = r.ok ? 'banc_pierre' : 'puits';
    const e = r.ok ? r.etat : faire(poserExterieur(base, { type, point: { x: o.x + 3, y: o.y + 3 } }));
    const t = pays({ ...e, simulation: { ...e.simulation!, faits: [...(e.simulation!.faits ?? []), { id: e.exterieurs.at(-1)!.id, genre: 'exterieur', type, x: o.x + 3, y: o.y + 3, qualite: 1 }] } } as EtatJeu);
    t.s.changerOutil('agir');
    t.s.toucherLong(t.px(o.x + 3, o.y + 3));
    expect(t.s.roulette.ouverte).toBe(true);
    expect(t.s.roulette.titre).not.toBe('Herbe');
    expect(t.s.roulette.crans.map((c) => c.id)).toContain('+modifier');
    t.s.roulette.fermer();
    const u = pays();
    u.s.changerOutil('batir');
    u.piece(o.x, o.y, o.x + 6, o.y + 5);
    u.toucher(o.x + 3, o.y);
    contexte(u.s).actions.find((a) => a.id === 'porte')!.faire();
    u.choisir();
    u.s.changerOutil('agir');
    const id = u.s.partie.etat.maisons[0]!.ouvertures[0]!.id;
    u.s.recolte.derouler({ battantId: id }, o, { x: 200, y: 400 }, true);
    expect(u.s.roulette.crans.map((c) => c.id)).toEqual(['battant', 'barrer', '+modifier']);
    const avant = u.s.roulette.crans[1]!.bref;
    u.s.roulette.lancer('barrer');
    expect(u.s.message?.texte).toMatch(/[Bb]arré/);
    u.s.recolte.derouler({ battantId: id }, o, { x: 200, y: 400 }, true);
    expect([avant, u.s.roulette.crans[1]!.bref].sort()).toEqual(['Barrer', 'Débarrer']);
  });
  it('un chantier s’abandonne, et Annuler le fait revenir ; un champ demande avant de s’enlever', () => {
    const t = pays();
    t.s.changerOnglet('jardin');
    t.s.prendre({ genre: 'exterieur', type: 'hutte_branches', modele: 0, fixe: true });
    t.toucher(o.x + 3, o.y + 3);
    t.s.terminer();
    t.s.changerOutil('agir');
    t.s.partie.vivre(avancer(t.s.partie.etat, 0.2));
    const { id } = t.s.partie.etat.exterieurs[0]!;
    expect(chantierDe(t.s.partie.etat, id)).toBeTruthy();
    t.s.recolte.derouler({ exterieurId: id }, o, { x: 200, y: 400 }, true);
    t.s.roulette.lancer('abandonner');
    expect(t.s.partie.etat.exterieurs).toHaveLength(0);
    t.s.annuler();
    expect(t.s.partie.etat.exterieurs).toHaveLength(1);
    const cases = Array.from({ length: 36 }, (_, i) => ({ x: Math.floor(o.x) + (i % 6), y: Math.floor(o.y) + Math.floor(i / 6) }));
    const u = pays(faire(creerChamp(base, cases, 'legumes')));
    u.s.changerOutil('agir');
    const parcelleId = u.s.partie.etat.simulation!.parcelles[0]!.id;
    const demander = vi.fn();
    u.s.confirmer = demander;
    u.s.recolte.derouler({ parcelleId }, o, { x: 200, y: 400 }, false);
    u.s.roulette.lancer('supprimer');
    // La question se pose sous l'action ; la toucher encore la retire.
    const ids = () => u.s.roulette.crans.map((c) => c.id);
    expect(demander).not.toHaveBeenCalled();
    expect(ids()[ids().indexOf('supprimer') + 1]).toBe('+oui');
    u.s.roulette.lancer('supprimer');
    expect(ids()).not.toContain('+oui');
    expect(u.s.roulette.ouverte).toBe(true);
    expect(u.s.partie.etat.simulation!.parcelles).toHaveLength(1);
    u.s.roulette.lancer('supprimer');
    u.s.roulette.lancer('+oui');
    expect(u.s.roulette.ouverte).toBe(false);
    expect(u.s.partie.etat.simulation!.parcelles).toHaveLength(0);
  });
  it('le menu est entier à l’écran ; il ne couvre le point touché que s’il n’y a la place ni à côté, ni au-dessus, ni au-dessous, et lever le doigt ne lance alors rien', () => {
    const t = pays();
    t.s.changerOutil('agir');
    for (const [l, h] of [[360, 640], [390, 844], [844, 390], [667, 375], [1366, 768]] as const) {
      Object.assign(t.s.camera, { largeur: l, hauteur: h, masque: { haut: 60, bas: h > l ? 70 : 0, gauche: 0, droite: h > l ? 0 : 74 } });
      const z = t.s.camera.zone;
      for (let i = 0; i <= 8; i++) for (let j = 0; j <= 8; j++) {
        const p = { x: z.x0 + 2 + ((z.x1 - z.x0 - 4) * i) / 8, y: z.y0 + 2 + ((z.y1 - z.y0 - 4) * j) / 8 };
        t.s.roulette.fermer();
        t.s.recolte.derouler({ personneId: 'personne-inconnue' }, o, p, false);
        t.s.recolte.derouler({ point: { x: o.x, y: o.y } }, o, p, false);
        if (!t.s.roulette.ouverte) continue;
        const { x, y, l: w, h: k } = t.s.roulette.place;
        const place = [p.x - z.x0, z.x1 - p.x].some((n) => n >= w + 16) || [p.y - z.y0, z.y1 - p.y].some((n) => n >= k + 40);
        const couvre = p.x > x && p.x < x + w && p.y > y && p.y < y + k;
        if (place) expect([l, h, i, j, couvre]).toEqual([l, h, i, j, false]);
        // Il ne recouvre aucune barre, sauf s'il ne resterait pas la place d'y voir deux actions. Debout et sur ordinateur, ce menu-là est entier ; couché, sa liste défile.
        const { tete, gestes, vue } = t.s.roulette.place;
        const sansPlace = tete + gestes + 88 + 14 > z.y1 - z.y0;
        expect(vue).toBeGreaterThanOrEqual(88);
        expect([l, h, i, j, x >= z.x0 && x + w <= z.x1 && y >= (sansPlace ? 0 : z.y0) && y + k <= z.y1 && (l > h && h < 500 || !t.s.roulette.suites.apres)]).toEqual([l, h, i, j, true]);
        if (!couvre) continue;
        const [avant, g] = [t.s.partie.etat, t.s.roulette.geste(p)];
        g.bouger!({ x: p.x + 4, y: p.y + 5 });
        g.finir!();
        expect([t.s.roulette.ouverte, t.s.partie.etat === avant]).toEqual([true, true]);
      }
    }
  });
});
