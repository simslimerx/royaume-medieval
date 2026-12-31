import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type { Peintre } from '../../src/catalogue/peintre';
import { climatPour, generateur } from '../../src/carte';
import { domaine, familles, jusqua, quandIlsAttendent } from '../../src/jeu/banc/domaine';
import { type Lieux, carre, lieux } from '../../src/jeu/banc/lieux';
import { batiTout } from '../../src/jeu/banc/ferme';
import type { EtatJeu } from '../../src/jeu/contrat';
import { creerCarteFamille } from '../../src/jeu/interface/carteFamille';
import { petitMenu } from '../../src/jeu/interface/actions';
import { tiroirAtelier } from '../../src/jeu/interface/tiroirs/atelier';
import { avisDuNom, avecLieu, texteDuChamp } from '../../src/jeu/interface/lieux';
import { TITRES } from '../../src/jeu/interface/atelier';
import { ficheExterieur } from '../../src/donnees/exterieur';
import { ficheMinerale } from '../../src/jeu/interface/fours';
import { ficheDe } from '../../src/jeu/interface/fiches';
import { brancherCarte, changerTexte, creerTraceObjet, deplacerExterieur, poserExterieur, poserPortail, supprimerExterieur, supprimerMaison, supprimerMur } from '../../src/modele';
import * as S from '../../src/simulation';
import { cleMaison } from '../../src/simulation';
import { type FauxElement, faussePage } from './faux-dom';
import { telephone } from './outils';

/** « Pas de pancarte, pas de nom », sur la carte : les petits menus, la pose, le champ, et ce que l'on demande (`nommer.ts`, `lieux.ts`). */
let L: Lieux;
beforeAll(() => { brancherCarte(generateur, climatPour); S.lecturesSeveres(true); L = lieux(); });
const p = (x: number, y: number) => ({ x: L.o.x + x, y: L.o.y + y });
const DEVANT: Record<string, [number, number]> = { halle1: [9, 11.3], halle2: [34, 10.3], maison1: [18, 19.3], four: [47.8, 7.6], enclos: [40, 30], champ: [8, 21], zone: [18, 26] };
type Cle = 'halle1' | 'halle2' | 'maison1' | 'four' | 'enclos' | 'champ' | 'zone';
function planter(e: EtatJeu, qui: Cle, nom?: string, texte?: string): { e: EtatJeu; id: string } {
  const [x, y] = DEVANT[qui]!;
  const r = poserExterieur(e, { type: 'pancarte_piquet', modele: 0, point: p(x, y), angle: 0 });
  if (!r.ok) throw new Error(r.raison);
  const { id } = r.etat.exterieurs.at(-1)!;
  let etat = batiTout(r.etat);
  if (texte) { const t = changerTexte(etat, { genre: 'exterieur', exterieurId: id }, texte); if (!t.ok) throw new Error(t.raison); etat = t.etat; }
  for (const f of [(a: EtatJeu) => S.rattacherPancarte(a, id, L[qui]), ...(nom ? [(a: EtatJeu) => S.nommerLieu(a, L[qui], nom)] : [])]) { const q = f(etat); if (!q.ok) throw new Error(q.raison); etat = q.etat; }
  return { e: etat, id };
}
function jeu(e: EtatJeu, x = 9, y = 8) {
  const t = telephone(e);
  t.s.changerOutil('agir');
  const autour = (a: number, b: number): void => t.s.camera.recadrer({ x0: L.o.x + a - 6, y0: L.o.y + b - 6, x1: L.o.x + a + 6, y1: L.o.y + b + 6 }, { anime: false });
  autour(x, y);
  return { ...t, r: t.s.roulette, autour, tenir: (a: number, b: number) => t.s.toucherLong(t.px(L.o.x + a, L.o.y + b)), doigt: (a: number, b: number) => t.toucher(L.o.x + a, L.o.y + b), etat: () => t.s.partie.etat, nom: (c: Cle) => S.nomDonne(t.s.partie.etat, L[c]) };
}
const ids = (r: ReturnType<typeof jeu>['r']): string[] => r.crans.map((c) => c.id);
afterEach(() => S.lecturesSeveres(true));

describe('le petit menu d’un lieu a trois états', () => {
  it('sans pancarte : aucun en-tête, « Poser une pancarte » en premier, ni « Détails » ni ce que donnera le champ, et la voix garde un nom', () => {
    const j = jeu(L.e, 8, 21);
    j.tenir(8, 21);
    expect([j.r.sansTete, j.r.place.tete, j.r.titre]).toEqual([true, 0, 'Champ de blé']);
    expect(j.r.crans[0]).toMatchObject({ id: 'pancarte', bref: 'Poser une pancarte', sous: 'Pour nommer ce champ', suite: true });
    expect(ids(j.r)).not.toContain('+details');
    expect(ids(j.r)).not.toContain('+annuler');
    // Avec sa pancarte, tout revient.
    const avec = jeu(planter(L.e, 'champ').e, 8, 21);
    avec.tenir(6, 20);
    expect(ids(avec.r)).toContain('+details');
    expect(avec.r.dits.length).toBeGreaterThan(0);
  });
  it('chaque sorte de lieu se dit : « cette halle », « cette maison », « ce four », « cet enclos », « ce champ », « cette zone »', () => {
    const pour = (c: Parameters<typeof ficheDe>[1]): string => avecLieu(L.e, c, 'exterieurId' in c ? ficheMinerale(L.e, c.exterieurId) : ficheDe(L.e, c, {}))!.lignes.find((l) => l.id === 'pancarte')!.sous!;
    const id = (c: Cle): string => L[c].slice(L[c].indexOf('/') + 1);
    expect([pour({ maisonId: id('halle1') }), pour({ maisonId: id('maison1') }), pour({ exterieurId: id('four') }), pour({ enclosId: id('enclos') }), pour({ parcelleId: id('champ') }), pour({ point: p(18, 26) })])
      .toEqual(['Pour nommer cette halle', 'Pour nommer cette maison', 'Pour nommer ce four', 'Pour nommer cet enclos', 'Pour nommer ce champ', 'Pour nommer cette zone']);
  });
  it('une pancarte sans nom : « Halle », sans numéro, et la plume ; nommée : le nom, et « Halle » dessous', () => {
    const nue = jeu(planter(L.e, 'halle1').e);
    nue.tenir(9, 5);
    expect([nue.r.sansTete, nue.r.titre, nue.r.dits, !!nue.r.lieu]).toEqual([false, 'Halle', [], true]);
    expect(ids(nue.r)).not.toContain('pancarte');
    expect(nue.r.place.tete).toBeGreaterThanOrEqual(44);
    const nommee = jeu(planter(L.e, 'halle1', 'La Grande Halle').e);
    nommee.tenir(9, 5);
    expect([nommee.r.titre, nommee.r.dits]).toEqual(['La Grande Halle', ['Halle']]);
  });
  it('l’herbe d’une zone commune répond en son nom ; dehors, c’est « Herbe »', () => {
    const j = jeu(planter(L.e, 'zone', 'La Place du Puits').e, 18, 26);
    j.tenir(18, 26.6);
    expect([j.r.titre, j.r.dits]).toEqual(['La Place du Puits', ['Zone commune']]);
    j.r.fermer();
    j.tenir(14, 27);
    expect([j.r.lieu, j.r.titre]).toEqual([null, 'Herbe']);
  });
});

describe('poser sa pancarte depuis le menu', () => {
  it('la consigne, le lieu entouré, trop loin refusé, puis le champ ouvert', () => {
    const j = jeu(L.e);
    j.tenir(9, 5);
    j.r.lancer('pancarte');
    expect([j.s.main, j.s.nommer.consigne()]).toEqual([expect.objectContaining({ type: 'pancarte_piquet' }), 'Pancarte en main : touche le sol près de la halle.']);
    expect(j.s.nommer.contours().length).toBeGreaterThan(0);
    const avant = j.etat().exterieurs.length;
    j.autour(9, 9);
    j.doigt(9, 14.4);
    expect(j.etat().exterieurs.length).toBe(avant);
    expect(j.s.message?.texte).toBe('Trop loin : touche le sol près de la halle.');
    j.doigt(9, 11.3);
    expect(j.etat().exterieurs.length).toBe(avant + 1);
    expect([j.s.outil, j.r.edition, j.r.titre, j.r.dits]).toEqual(['agir', { cle: L.halle1, depose: true }, 'Halle', ['Sa pancarte est posée : moins d’un jour']]);
    expect(j.s.nommer.garder(L.halle1, '  La   Grande Halle ')).toBe(true);
    expect(j.nom('halle1')).toBe('La Grande Halle');
  });
  it('« Terminer » et Retour : rien n’est posé, et l’on revient en Agir', () => {
    for (const quitter of ['terminer', 'revenir'] as const) {
      const j = jeu(L.e);
      j.tenir(9, 5);
      j.r.lancer('pancarte');
      j.s[quitter]();
      expect([j.s.main, j.s.outil, j.s.nommer.consigne(), j.etat().exterieurs.length]).toEqual([null, 'agir', null, L.e.exterieurs.length]);
    }
  });
  it('« Annuler » retire la pancarte et son nom d’un coup ; une neuve ne ramène pas l’ancien nom', () => {
    const j = jeu(planter(L.e, 'halle1', 'La Grande Halle').e);
    const id = S.pancarteDuLieu(j.etat(), L.halle1)!;
    j.s.appliquer(supprimerExterieur(j.etat(), id));
    j.s.nommer.repondre(0);
    expect(j.nom('halle1')).toBeUndefined();
    const { e } = planter(j.etat(), 'halle1');
    expect(texteDuChamp(e, L.halle1)).toBe('');
    j.s.annuler();
    expect(j.nom('halle1')).toBe('La Grande Halle');
  });
});

describe('le champ « Son nom »', () => {
  it('le même nom : le jeu dit lequel et ce que l’on lira ; vide : on lira de nouveau « Halle »', () => {
    let { e } = planter(L.e, 'halle1', 'La Grande Halle');
    ({ e } = planter(e, 'halle2'));
    expect(avisDuNom(e, L.halle2, 'la grande halle')).toMatch(/^Halle 1 s’appelle déjà ainsi\. Ici, on lira « .* 2 »\.$/);
    expect(avisDuNom(e, L.halle2, 'Le Vieux Bois')).toBe('');
    expect(avisDuNom(e, L.halle1, ' ')).toBe('Sans rien d’écrit, on lira de nouveau « Halle ».');
  });
  it('une pancarte d’avant garde son texte : prêt dans le champ, il n’est pas le nom', () => {
    const { e } = planter(L.e, 'maison1', undefined, 'Attention au chien');
    expect([S.nomDonne(e, L.maison1), texteDuChamp(e, L.maison1)]).toEqual([undefined, 'Attention au chien']);
  });
  it('toucher le titre ouvre le champ à la place des actions, et le referme ; la carte s’agrandit pour l’avis', () => {
    const j = jeu(planter(L.e, 'halle1').e);
    j.tenir(9, 5);
    j.r.nommer();
    expect([ids(j.r), j.r.place.champ > 44, j.r.place.gestes]).toEqual([[], true, 0]);
    const { h } = j.r.place;
    j.r.dire('Halle 2 s’appelle déjà ainsi. Ici, on lira « La Grande Halle 2 ».');
    expect(j.r.place.h).toBeGreaterThan(h);
    j.r.nommer();
    expect([j.r.edition, ids(j.r)[0]]).toEqual([null, 'quantites']);
  });
});

describe('la pancarte elle-même', () => {
  it('« Pancarte », et dessous le lieu qu’elle nomme ; Écrire mène au champ du lieu', () => {
    const { e, id } = planter(L.e, 'halle1');
    const j = jeu(e);
    j.tenir(9, 11.3);
    expect([j.r.titre, j.r.dits]).toEqual(['Pancarte', ['Halle, rien d’écrit']]);
    j.s.ecrire({ genre: 'exterieur', exterieurId: id });
    expect([j.s.ecriture, j.r.edition?.cle]).toEqual([null, L.halle1]);
  });
  it('enlever une pancarte qui nomme : la question, une fois ; la redemander la retire ; « Oui » efface', () => {
    const { e, id } = planter(L.e, 'halle1', 'La Grande Halle');
    const j = jeu(e);
    const enlever = (): boolean => j.s.appliquer(supprimerExterieur(j.etat(), id));
    expect(enlever()).toBe(false);
    expect(j.s.nommer.question).toMatchObject({ titre: 'Enlever la pancarte ?', texte: 'Le nom « La Grande Halle » sera effacé' });
    expect(enlever()).toBe(false);
    expect([j.s.nommer.question, j.nom('halle1')]).toEqual([null, 'La Grande Halle']);
    enlever();
    j.doigt(20, 9);
    expect([j.s.nommer.question, j.nom('halle1')]).toEqual([null, 'La Grande Halle']);
    enlever();
    j.s.nommer.repondre(0);
    expect([j.nom('halle1'), j.etat().exterieurs.some((x) => x.id === id), j.s.message?.texte]).toEqual([undefined, false, 'Pancarte enlevée. On lit « Halle ».']);
  });
  it('démolir un lieu nommé : la question, à côté on y renonce, « Oui » le démolit ; un mur ôté ne demande rien', () => {
    const { e } = planter(L.e, 'halle1', 'La Grande Halle');
    const j = jeu(e);
    const h = j.etat().maisons.find((x) => cleMaison(x.id) === L.halle1)!;
    expect(j.s.appliquer(supprimerMaison(j.etat(), h.id))).toBe(false);
    expect(j.s.nommer.question).toMatchObject({ titre: 'Démolir ce lieu ?', texte: 'Le nom « La Grande Halle » sera effacé' });
    j.s.nommer.repondre(null);
    expect(j.nom('halle1')).toBe('La Grande Halle');
    expect(j.s.appliquer(supprimerMur(j.etat(), h.id, h.murs![0]!.id))).toBe(true);
    expect(j.s.nommer.question).toBeNull();
    j.s.annuler();
    j.s.appliquer(supprimerMaison(j.etat(), h.id));
    j.s.nommer.repondre(0);
    expect(j.etat().maisons.some((x) => x.id === h.id)).toBe(false);
  });
  const tracerHalle = (j: ReturnType<typeof jeu>): void => {
    j.s.camera.recadrer({ x0: L.o.x + 40, y0: L.o.y + 1, x1: L.o.x + 53, y1: L.o.y + 14 }, { anime: false });
    j.s.changerOnglet('batir');
    j.s.prendreMur();
    j.s.hauteur = 'poteaux';
    j.murs([[43, 4], [50, 4], [50, 11], [43, 11], [43, 4]].map(([x, y]) => [L.o.x + x!, L.o.y + y!] as [number, number]));
  };
  it('tracer une halle par-dessus un four nommé : rien pendant le tracé, la question à « Bâtir » ; retirer le tracé ne demande rien', () => {
    for (const fin of ['oui', 'non', 'retirer'] as const) {
      const j = jeu(planter(L.e, 'four', 'Le Four Banal').e);
      const n = j.etat().maisons.length;
      tracerHalle(j);
      expect([j.s.nommer.question, j.s.partie.enTrace, S.nomDonne(j.s.partie.monde, L.four)], 'un tracé ne demande rien').toEqual([null, true, 'Le Four Banal']);
      if (fin === 'retirer') {
        j.s.construire.renoncer();
        expect([j.s.nommer.question, j.etat().maisons.length, j.nom('four')]).toEqual([null, n, 'Le Four Banal']);
        continue;
      }
      j.s.construire.terminer();
      expect(j.s.nommer.question).toMatchObject({ titre: 'Effacer ce nom ?', texte: 'Le nom « Le Four Banal » sera effacé' });
      expect(j.s.partie.enTrace, 'le tracé attend').toBe(true);
      j.s.nommer.repondre(fin === 'oui' ? 0 : null);
      expect([j.s.partie.monde.maisons.length, S.nomDonne(j.s.partie.monde, L.four), j.s.partie.enTrace]).toEqual(fin === 'oui' ? [n + 1, undefined, false] : [n, 'Le Four Banal', true]);
      if (fin === 'non') continue;
      // Annuler rend la halle ouverte, et le nom avec.
      j.s.annuler();
      expect(j.nom('four')).toBe('Le Four Banal');
    }
  });
  it('démolir une maison nommée : une seule question, celle de Construire, qui dit aussi le nom perdu', () => {
    const j = jeu(planter(L.e, 'halle1', 'La Grande Halle').e);
    const h = j.etat().maisons.find((x) => cleMaison(x.id) === L.halle1)!;
    j.s.ouvrirConstruire('maison');
    j.s.tiroir = null;
    j.s.selection.choisir({ genre: 'maison', maisonId: h.id });
    const demolir = (): void => j.s.nommer.avec(() => petitMenu(j.s)!.actions.find((x) => x.id === 'supprimer')!.faire());
    demolir();
    expect(j.s.construire.question!.titre).toBe('Démolir cette maison ?');
    expect(j.s.construire.question!.texte).toMatch(/moitié de ses matériaux.* Son nom, « La Grande Halle », sera perdu\.$/);
    expect(j.s.nommer.question).toBeNull();
    j.s.construire.repondre();
    expect([j.s.construire.question, j.s.nommer.question, j.etat().maisons.some((x) => x.id === h.id)]).toEqual([null, null, false]);
  });
  it('enlever la pancarte depuis Construire : la question est dans le petit menu, et « Oui » y ramène au tiroir', () => {
    const { e, id } = planter(L.e, 'halle1', 'La Grande Halle');
    const j = jeu(e);
    j.s.ouvrirConstruire('village');
    j.s.tiroir = null;
    j.s.selection.choisir({ genre: 'exterieur', exterieurId: id });
    const enlever = (): void => j.s.nommer.avec(() => petitMenu(j.s)!.actions.find((x) => x.id === 'supprimer')!.faire());
    enlever();
    expect([j.s.construire.question?.titre, j.s.nommer.question]).toEqual(['Enlever la pancarte ?', null]);
    enlever();
    expect([j.s.construire.question, j.nom('halle1')], 'redemander y renonce').toEqual([null, 'La Grande Halle']);
    enlever();
    j.s.construire.repondre();
    expect([j.s.construire.question, j.nom('halle1'), j.s.tiroir, j.s.message?.texte]).toEqual([null, undefined, 'construire', 'Pancarte enlevée. On lit « Halle ».']);
  });
  describe('le temps relancé pendant que la question attend : rien n’est défait, rien n’est doublé', () => {
    type Jeu = ReturnType<typeof jeu>;
    /** Sans l'heure affichée ni le compteur d'identifiants. */
    const nu = ({ horloge: _h, compteur: _c, ...e }: EtatJeu) => e;
    const okEtat = (r: { ok: true; etat: EtatJeu } | { ok: false; raison: string }): EtatJeu => { if (!r.ok) throw new Error(r.raison); return r.etat; };
    const pancarte = (e: EtatJeu): string => S.pancarteDuLieu(e, L.halle1)!;
    const nommee = (): EtatJeu => planter(L.e, 'halle1', 'La Grande Halle').e;
    const halle = (e: EtatJeu): string => e.maisons.find((x) => cleMaison(x.id) === L.halle1)!.id;
    const clos = (): EtatJeu => {
      let e = okEtat(creerTraceObjet(planter(L.e, 'enclos', 'Le Grand Clos').e, { type: 'cloture_piquets', points: [p(46, 24), p(52, 24), p(52, 36), p(46, 36)] }));
      e = okEtat(S.creerEnclos(batiTout(okEtat(poserPortail(e, { traceId: e.traces.at(-1)!.id, ou: p(52, 30) }))), p(49, 30)));
      const cle = `enclos/${e.simulation!.elevage!.enclos.at(-1)!.id}`;
      e = batiTout(okEtat(poserExterieur(e, { type: 'pancarte_piquet', modele: 0, point: p(49, 32), angle: 0 })));
      return okEtat(S.nommerLieu(okEtat(S.rattacherPancarte(e, e.exterieurs.at(-1)!.id, cle)), cle, 'Le Petit Clos'));
    };
    const champs = (): EtatJeu => {
      const e = okEtat(S.creerChamp(planter(L.e, 'champ', 'Le Petit').e, carre(p(4, 26), 8, 9), 'ble'));
      const cle = `champ/${e.simulation!.parcelles.at(-1)!.id}`;
      const f = batiTout(okEtat(poserExterieur(e, { type: 'pancarte_piquet', modele: 0, point: p(8, 30), angle: 0 })));
      return okEtat(S.nommerLieu(okEtat(S.rattacherPancarte(f, f.exterieurs.at(-1)!.id, cle)), cle, 'Le Grand'));
    };
    const GESTES: [string, () => EtatJeu, (j: Jeu) => void][] = [
      ['enlever la pancarte', nommee, (j) => void j.s.appliquer(supprimerExterieur(j.etat(), pancarte(j.etat())))],
      ['l’éloigner', nommee, (j) => void j.s.appliquer(deplacerExterieur(j.etat(), pancarte(j.etat()), p(24, 9)))],
      ['démolir', nommee, (j) => void j.s.appliquer(supprimerMaison(j.etat(), halle(j.etat())))],
      ['couvrir un four d’une halle', () => planter(L.e, 'four', 'Le Four Banal').e, (j) => { if (!j.s.partie.enTrace) tracerHalle(j); j.s.construire.terminer(); }],
      ['réunir deux enclos', clos, (j) => {
        const e = j.etat();
        j.s.partie.valider({ ...e, traces: e.traces.map((t, i) => (i === e.traces.length - 1 ? t : { ...t, ferme: false, trace: [p(46, 24), p(34, 24), p(34, 36), p(46, 36)], portails: undefined })) } as unknown as EtatJeu);
      }],
      ['réunir deux champs', champs, (j) => {
        j.s.changerOnglet('terrain');
        j.s.pinceau.choisirTravail('champ');
        j.s.pinceau.choisirCulture('ble');
        j.s.pinceau.commencer();
        for (const y of [24.5, 25.5]) j.s.pinceau.passer(j.etat(), p(4.5, y), p(11.5, y));
        j.s.pinceau.finirTrait(true);
        j.s.validerPinceau();
      }],
    ];
    /** Un arbre que quelqu'un abat pendant ce temps. */
    const auTravail = (e: EtatJeu): EtatJeu => {
      const f = batiTout(okEtat(poserExterieur(e, { type: 'pommier', point: p(26, 9) })));
      return okEtat(S.designer(f, { genre: 'abattre', exterieurId: f.exterieurs.at(-1)!.id }, 1));
    };
    /** Le joueur relance le temps, et attend : combien d'heures ont passé. */
    const attendre = (j: Jeu, heures = 6): number => {
      const pas = (): number => j.s.partie.monde.simulation!.pas;
      const de = pas();
      j.s.partie.reglerVitesse(5);
      for (let i = 0; i < 4000 && pas() - de < heures * 60; i++) j.s.avancer(0.1);
      j.s.partie.reglerVitesse(0);
      return (pas() - de) / 60;
    };
    for (const [quoi, depart, geste] of GESTES) it(quoi, () => {
      // Le jeu mesure ce que lui coûte une minute : ici, rien, pour que deux parties vivent au même pas.
      const horloge = vi.spyOn(performance, 'now').mockReturnValue(0);
      const e = auTravail(depart());
      const [attend, apres, non, temoin] = [jeu(e), jeu(e), jeu(e), jeu(e)];
      for (const j of [attend, apres, non, temoin]) j.s.partie.reglerVitesse(0);
      for (const j of [attend, non]) { geste(j); expect(j.s.nommer.question?.efface, quoi).toBe(true); }
      const de = attend.s.partie.monde;
      // Jusqu'à ce que l'arbre soit débité ; les autres vivent autant.
      let heures = 6;
      for (attendre(temoin); heures < 240 && temoin.etat().exterieurs.some((q) => q.type === 'pommier'); heures += 6) attendre(temoin);
      for (const j of [attend, apres, non]) for (let h = 0; h < heures; h += 6) attendre(j);
      expect(attend.s.partie.monde.simulation!.pas).toBe(temoin.etat().simulation!.pas);
      expect(attend.s.partie.monde.simulation).toEqual(temoin.etat().simulation);
      // L'arbre est tombé pendant l'attente : il n'est plus là, et son bois y est.
      const [bois, arbres] = [(x: EtatJeu): number => x.simulation!.stocks.reduce((n, s) => n + (s.contenu.bois ?? 0), 0), (x: EtatJeu): number => x.exterieurs.filter((q) => q.type === 'pommier').length];
      expect([arbres(de), arbres(attend.etat()), bois(attend.etat()) > bois(de)]).toEqual([1, 0, true]);
      // « Oui » : comme si le geste s'était fait à cet instant, sur ce pays-là.
      geste(apres);
      for (const j of [attend, apres]) { j.s.nommer.repondre(0); expect(j.s.nommer.question, quoi).toBeNull(); }
      expect(nu(attend.etat())).toEqual(nu(apres.etat()));
      expect(attend.etat().simulation!.pas).toBe(temoin.etat().simulation!.pas);
      expect([arbres(attend.etat()), bois(attend.etat())]).toEqual([0, bois(temoin.etat())]);
      // « Non » : comme si l'on n'avait rien demandé.
      non.s.nommer.repondre(null);
      if (non.s.partie.enBrouillon) non.s.construire.renoncer();
      expect(nu(non.etat())).toEqual(nu(temoin.etat()));
      horloge.mockRestore();
    });
    const SORTIES: [string, (j: Jeu, geste: (j: Jeu) => void) => void][] = [
      ['« Oui »', (j) => j.s.nommer.repondre(0)],
      ['à côté', (j) => { j.autour(20, 9); j.doigt(20, 9); }],
      ['Échap, ou le retour du téléphone', (j) => void j.s.revenir()],
      ['le même geste, redemandé', (j, geste) => geste(j)],
      ['un autre outil', (j) => j.s.changerOutil('regarder')],
      ['Royaume', (j) => j.s.nommer.oublier()],
      ['un autre geste', (j) => void j.s.appliquer(poserExterieur(j.etat(), { type: 'pancarte_piquet', modele: 0, point: p(26, 12), angle: 0 }))],
    ];
    const TRACER: [string, (j: Jeu) => void, number][] = [
      ['un mur', (j) => j.s.prendreMur(), 3], ['une clôture', (j) => j.s.prendre({ genre: 'trace', type: 'cloture_piquets', modele: 0 }), 5], ['un sol', (j) => j.s.prendreSol('gravier'), 7],
    ];
    for (const [quoi, depart, geste] of GESTES) it(`${quoi} : quelle que soit la sortie, on trace ensuite un mur, une clôture, un sol`, () => {
      for (const [sortie, sortir] of SORTIES) {
        // Redemander : « Bâtir » encore, ou valider la même zone peinte.
        const encore = quoi.startsWith('couvrir') ? (x: Jeu) => x.s.construire.terminer() : quoi.endsWith('champs') ? (x: Jeu) => x.s.validerPinceau() : geste;
        const j = jeu(depart());
        j.s.partie.reglerVitesse(0);
        geste(j);
        expect(j.s.nommer.question?.efface, sortie).toBe(true);
        sortir(j, encore);
        expect(j.s.nommer.question, sortie).toBeNull();
        for (const [trait, prendre, y] of TRACER) {
          j.s.prendre(null);
          j.s.changerOnglet('batir');
          prendre(j);
          j.autour(21, 5);
          const la = j.etat();
          for (const [x, coins] of [[18, 1], [23, 2]] as const) { j.doigt(x, y); expect(j.s.trace.coins, `${sortie}, ${trait}, coin ${coins}`).toBe(coins); }
          expect(j.etat() !== la, `${sortie}, ${trait}`).toBe(true);
          expect(j.s.partie.peutAnnuler).toBe(true);
        }
      }
    });
  });
  it('sans nom, elle s’enlève tout de suite', () => {
    const { e, id } = planter(L.e, 'halle1');
    const j = jeu(e);
    expect(j.s.appliquer(supprimerExterieur(j.etat(), id))).toBe(true);
    expect(j.s.nommer.question).toBeNull();
  });
  it('à portée de deux lieux : « Cette pancarte est pour… », un bouton par lieu ; à côté, elle reste un texte libre', () => {
    const z = ((r) => { if (!r.ok) throw new Error(r.raison); return r.etat; })(S.creerZoneCommune(L.e, { ...p(29, 10), l: 10, h: 3 }));
    const essai = (faire: (j: ReturnType<typeof jeu>) => void) => {
      const r = poserExterieur(z, { type: 'pancarte_piquet', modele: 0, point: p(34, 10.35), angle: 0 });
      if (!r.ok) throw new Error(r.raison);
      const j = jeu(r.etat);
      const { id } = j.etat().exterieurs.at(-1)!;
      j.s.main = { genre: 'exterieur', type: 'pancarte_piquet', modele: 0 };
      j.s.ecrire({ genre: 'exterieur', exterieurId: id });
      expect(j.s.nommer.question!.choix.map((c) => c.mot)).toEqual(['La halle', 'La zone commune']);
      expect(j.s.nommer.contours()).toHaveLength(2);
      faire(j);
      j.s.apercuTexte('Au Bon Foin');
      j.s.finirEcriture(true);
      return j;
    };
    const oui = essai((j) => j.s.nommer.repondre(0));
    expect(oui.nom('halle2')).toBe('Au Bon Foin');
    const non = essai((j) => j.s.nommer.repondre(null));
    expect([non.nom('halle2'), non.etat().exterieurs.at(-1)!.texte]).toEqual([undefined, 'Au Bon Foin']);
  });
});

describe('la fenêtre d’un atelier dehors', () => {
  it('sans pancarte : une ligne pour en poser une ; avec : son titre se touche, et le champ prend la place du reste', () => {
    for (const [k, v] of Object.entries(faussePage())) vi.stubGlobal(k, v);
    const ouvrir = (e: EtatJeu) => {
      const j = jeu(e, 46, 7);
      const f = tiroirAtelier(j.s, { poser: () => {}, oublier: () => {} } as unknown as Peintre, { ranger: () => {}, babillard: () => {} });
      const tous = (): FauxElement[] => (f.corps as unknown as FauxElement).tous();
      const cle = (c: string) => tous().find((x) => x.dataset['cle'] === c);
      const toucher = (c: string): void => { cle(c)!.click(); f.rafraichir(); };
      j.s.recolte.derouler({ exterieurId: L.four.slice(6) }, p(46, 7), j.px(L.o.x + 46, L.o.y + 7), true);
      f.rafraichir();
      return { j, f, tous, cle, toucher, champ: () => tous().find((x) => x.className === 'champ-nom')!, corps: () => tous().find((x) => x.className === 'corps-atelier')!, lire: () => tous().find((x) => x.className === 'tete-atelier')!.textContent.replace(/\u00a0/g, ' ') };
    };
    const nu = ouvrir(L.e);
    expect([nu.cle('nom'), nu.cle('pancarte')!.textContent, nu.champ().hidden]).toEqual([undefined, 'Poser une pancartePour nommer cet atelier', true]);
    nu.toucher('pancarte');
    expect([nu.j.s.nommer.enCours, nu.j.s.recolte.atelier === null || nu.j.s.tiroir !== 'recolte']).toEqual([L.four, true]);

    const a = ouvrir(planter(L.e, 'four', 'Le Four Banal').e);
    expect(a.lire()).toMatch(/^Le Four Banal.*Four du village/);
    expect([a.cle('pancarte'), a.f.titre]).toEqual([undefined, 'Le Four Banal']);
    a.toucher('nom');
    expect([a.champ().hidden, a.corps().hidden, a.tous().find((x) => x.className === 'nom-lieu')!.value]).toEqual([false, true, 'Le Four Banal']);
    a.tous().find((x) => x.className === 'nom-lieu')!.value = 'Chez Margot';
    a.tous().find((x) => x.className.includes('garder-nom'))!.click();
    expect([a.j.nom('four'), a.champ().hidden, a.corps().hidden, a.lire().startsWith('Chez Margot')]).toEqual(['Chez Margot', true, false, true]);
    // On ferme pendant que l'on écrit : la fois d'après, la fenêtre est entière.
    a.toucher('nom');
    a.j.s.ouvrir(null);
    a.f.rafraichir();
    a.j.s.recolte.derouler({ exterieurId: L.four.slice(6) }, p(46, 7), a.j.px(L.o.x + 46, L.o.y + 7), true);
    a.f.rafraichir();
    expect([a.champ().hidden, a.corps().hidden]).toEqual([true, false]);
    // Sa pancarte vient d'être posée, ou la page Lieux y mène : le champ est ouvert.
    a.j.s.nommer.ouvrir(L.four, true);
    a.f.rafraichir();
    expect([a.champ().hidden, a.corps().hidden]).toEqual([false, true]);
    vi.unstubAllGlobals();
  });
});

describe('la carte d’une famille', () => {
  it('logée sans pancarte : pas de Nommer, « Poser une pancarte » mène à leur maison ; avec : les deux noms', () => {
    const d = domaine();
    const attend = quandIlsAttendent(d.e);
    const { id } = familles(attend).find((f) => f.etape === 'attend')!;
    const r = S.logerFamille(attend, id, d.vide);
    if (!r.ok) throw new Error(r.raison);
    const t = telephone(jusqua(r.etat, (e) => familles(e).some((f) => f.id === id && f.etape === 'installee')));
    const { s } = t;
    s.changerOutil('agir');
    const cle = S.cleMaison(d.vide);
    s.familles.nommer(id);
    expect([s.familles.carte?.id, s.familles.nommable(id), s.familles.noms, s.familles.cleMaison(id)]).toEqual([id, false, false, cle]);
    s.familles.poserPancarte(id);
    expect([s.familles.carte, s.nommer.enCours, s.nommer.consigne()]).toEqual([null, cle, 'Pancarte en main : touche le sol près de la maison.']);
    const bords = s.nommer.contours()[0]!;
    const [x0, x1, y1] = [Math.min(...bords.map((q) => q.x)), Math.max(...bords.map((q) => q.x)), Math.max(...bords.map((q) => q.y))];
    s.camera.recadrer({ x0: x0 - 2, y0: y1 - 6, x1: x1 + 2, y1: y1 + 4 }, { anime: false });
    t.toucher((x0 + x1) / 2 + 1.3, y1 + 0.35);
    expect(s.roulette.edition).toEqual({ cle, depose: true });
    expect(s.nommer.garder(cle, 'La Boulange')).toBe(true);
    expect(s.roulette.lieu?.cle).toBe(cle);
    s.familles.nommer(id);
    expect([s.familles.nommable(id), s.familles.noms]).toEqual([true, true]);
    // Leur carte : le nom ouvre les deux champs et les referme ; le portrait, lui, ferme la carte.
    s.familles.basculerNoms();
    for (const [k, v] of Object.entries(faussePage())) vi.stubGlobal(k, v);
    const carte = creerCarteFamille(s, { poser: () => {}, oublier: () => {} } as unknown as Peintre);
    const tous = (): FauxElement[] => (carte.element as unknown as FauxElement).tous();
    const champs = (): boolean => !tous().find((x) => x.className.includes('noms-famille'))!.hidden;
    let heure = 0;
    const toucher = (x: FauxElement): void => { x.click(); carte.suivre((heure += 1000)); };
    carte.suivre((heure += 1000));
    const nom = tous().find((x) => x.dataset['cle'] === 'nom')!;
    expect([nom.hidden, champs(), nom.getAttribute('aria-expanded')]).toEqual([false, false, 'false']);
    toucher(nom);
    expect([s.familles.noms, champs(), nom.getAttribute('aria-expanded'), s.familles.carte?.id]).toEqual([true, true, 'true', id]);
    toucher(nom);
    expect([champs(), s.familles.carte?.id]).toEqual([false, id]);
    toucher(tous().find((x) => x.dataset['cle'] === 'nommer')!);
    expect(champs()).toBe(true);
    toucher(tous().find((x) => x.className === 'portrait-tete')!);
    expect(s.familles.carte).toBe(null);
    vi.unstubAllGlobals();
    // Changer leur nom ne touche pas à celui de leur maison.
    expect(s.recolte.appliquer(S.nommerFamille(s.partie.etat, id, 'Durand'))).toBe(true);
    expect(S.nomDonne(s.partie.etat, cle)).toBe('La Boulange');
  }, 60000);
});

describe('les noms sur la carte', () => {
  it('en Regarder seulement, et jamais la bulle d’une pancarte qui nomme ; un texte libre garde la sienne', () => {
    const { e, id } = planter(L.e, 'halle1', 'La Grande Halle');
    const libre = planter(e, 'maison1', undefined, 'Attention au chien');
    const j = jeu(libre.e);
    expect([j.s.affichage().noms, [...j.s.affichage().pancartesDeLieu!]]).toEqual([undefined, [id]]);
    j.s.changerOutil('batir');
    expect(j.s.affichage().noms).toBeUndefined();
    j.s.changerOutil('regarder');
    expect(j.s.affichage().noms!.map((n) => [n.id, n.texte])).toEqual([[id, 'La Grande Halle']]);
    // Le même objet d'une image à l'autre : rien ne se refait.
    const { noms } = j.s.affichage();
    j.s.partie.vivre(S.avancer(j.etat(), 1 / 30));
    expect(j.s.affichage().noms).toBe(noms);
  });
  it('sans aucun nom, rien n’est donné au moteur', () => {
    const j = jeu(planter(L.e, 'halle1').e);
    j.s.changerOutil('regarder');
    expect([j.s.affichage().noms, j.s.affichage().pancartesDeLieu]).toEqual([undefined, undefined]);
  });
});

describe('un lieu nommé, démoli depuis longtemps, puis « Annuler »', () => {
  const HUIT_HEURES = 8;
  const demolir = (): ReturnType<typeof jeu> => {
    const j = jeu(planter(L.e, 'halle1', 'La Grande Halle').e);
    j.s.appliquer(supprimerMaison(j.etat(), L.halle1.split('/')[1]!));
    j.s.nommer.repondre(0);
    j.s.partie.reglerVitesse(5);
    const h = (): number => (j.etat().horloge.jour ?? 0) * 24 + j.etat().horloge.heure;
    for (const d = h(); h() - d < HUIT_HEURES;) j.s.partie.avancer(0.2);
    j.s.annuler();
    expect([j.s.partie.enTrace, j.nom('halle1')]).toEqual([true, undefined]);
    return j;
  };
  it('deux heures après seulement : Annuler, Refaire, Annuler ; le nom revient, part, revient', () => {
    const j = jeu(planter(L.e, 'halle1', 'La Grande Halle').e);
    j.s.appliquer(supprimerMaison(j.etat(), L.halle1.split('/')[1]!));
    j.s.nommer.repondre(0);
    j.s.partie.reglerVitesse(5);
    const h = (): number => (j.etat().horloge.jour ?? 0) * 24 + j.etat().horloge.heure;
    for (const d = h(); h() - d < 2;) j.s.partie.avancer(0.2);
    for (const [geste, nom] of [['annuler', 'La Grande Halle'], ['refaire', undefined], ['annuler', 'La Grande Halle']] as const) {
      j.s[geste]();
      expect([j.s.partie.enTrace, j.nom('halle1')], geste).toEqual([false, nom]);
    }
  });
  it('le nom attend « Bâtir » avec le tracé, et revient avec lui', () => {
    const j = demolir();
    j.s.construire.terminer();
    if (j.s.partie.enTrace) j.s.construire.terminer();
    expect([j.s.partie.enTrace, S.nomDonne(j.s.partie.monde, L.halle1)]).toEqual([false, 'La Grande Halle']);
  });
  it('« Effacer le tracé » : ni lieu, ni nom ; Refaire rend le tracé', () => {
    const j = demolir();
    j.s.construire.renoncer();
    expect([j.s.partie.enTrace, S.nomDonne(j.s.partie.monde, L.halle1)]).toEqual([false, undefined]);
    j.s.refaire();
    expect([j.s.partie.enTrace, S.nomDonne(j.s.partie.monde, L.halle1)]).toEqual([true, undefined]);
  });
});

describe('tout atelier posé dehors se nomme', () => {
  /** Ceux qui ont une fenêtre, sont dehors, et ne se nomment pas : à écrire ici, avec la raison. */
  const EXCLUS: readonly string[] = [];
  const DEHORS = Object.keys(TITRES).filter((type) => ficheExterieur(type) && !EXCLUS.includes(type));
  it('il y en a, et aucun n’est oublié', () => {
    expect(DEHORS).toEqual(expect.arrayContaining(['four_banal', 'four_verrier', 'pressoir', 'petite_serre', 'grande_serre']));
    expect(DEHORS.filter((type) => !Object.hasOwn(S.ATELIERS_DEHORS, type))).toEqual([]);
  });
  const avec = (type: string): { e: EtatJeu; cle: string } => {
    const { e } = L;
    const id = `essai-${type}`;
    return { e: { ...e, exterieurs: [...e.exterieurs, { ...e.exterieurs[0]!, id, type, modele: 0, ...p(4, 34) }] }, cle: `objet/${id}` };
  };
  it.each(DEHORS)('%s : « la » ou « le » comme le mot qui le montre', (type) => {
    const { e, cle } = avec(type);
    expect(S.leLieu(e, cle)).toMatch(/^cette /.test(S.ATELIERS_DEHORS[type]!) ? /^la / : /^(le |l’)/);
  });
  it('une ancienne partie n’en reçoit aucune pancarte : on n’en offre qu’aux familles logées et aux enclos nommés', () => {
    const { simulation: s, ...reste } = L.e;
    const { lieux: _lieux, ...sim } = s!;
    const vierge = { ...reste, simulation: { ...sim, elevage: { ...sim.elevage!, enclos: sim.elevage!.enclos.map(({ nom: _nom, ...x }) => x) }, familles: undefined } } as unknown as EtatJeu;
    const modele = vierge.exterieurs[0]!;
    const e: EtatJeu = { ...vierge, exterieurs: [...vierge.exterieurs, ...['four_verrier', 'pressoir', 'petite_serre', 'grande_serre'].map((type, i) => ({ ...modele, id: `neuf-${type}`, type, modele: 0, ...p(4 + i * 5, 34) }))] };
    const r = S.offrirPancartes(e);
    expect(r.ok && r.etat).toBe(e);
  });
});
