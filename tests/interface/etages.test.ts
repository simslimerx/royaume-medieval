import { beforeAll, describe, expect, it } from 'vitest';
import { climatPour, generateur } from '../../src/carte';
import type { EtatJeu } from '../../src/jeu/contrat';
import { consignePinceau, contexte } from '../../src/jeu/interface/actions';
import { questionEffondrement } from '../../src/jeu/interface/mine';
import { brancherCarte } from '../../src/modele';
import * as S from '../../src/simulation';
import { type AuPied, auPied, galerie, joueur, metier, mine, miner, profonde, retouche } from '../simulation/mine-outils';
import { telephone } from './outils';

let l: AuPied;
beforeAll(() => {
  brancherCarte(generateur, climatPour);
  l = profonde(-3);
  l = { ...l, e: metier(l.e, { mineur: 1 }) };
});
const milieu = (p: { x: number; y: number }) => ({ x: p.x + 0.5, y: p.y + 0.5 });
/** La mine au milieu de l'écran, assez près. */
function devant(e: EtatJeu, outil: 'agir' | 'regarder' = 'agir') {
  const t = telephone(e);
  t.s.changerOutil(outil);
  const c = milieu(l.case_(5));
  const centrer = (): void => { t.s.camera.recadrer({ x0: c.x - 7, y0: c.y - 7, x1: c.x + 7, y1: c.y + 7 }, { anime: false }); };
  centrer();
  const vivre = (n = 1): void => { for (let i = 0; i < n * 5; i++) t.s.etages.avancer(0.2); };
  vivre();
  return { ...t, vivre, centrer, r: t.s.etages, toucher: (p: { x: number; y: number }) => { t.toucher(p.x, p.y); vivre(); }, tenir: (p: { x: number; y: number }) => t.s.derouler(t.px(p.x, p.y)) };
}
const place = (e: EtatJeu, p: { x: number; y: number }, etage?: number): EtatJeu => retouche(e, { personnes: e.simulation!.personnes.map((q) => { const { etage: _e, ...r } = q; return { ...r, ...p, chemin: [], ...(etage && { etage }) }; }) });
const bouche = (): { x: number; y: number } => S.roche(l.e)!.bouches[0]!;
const lignes = (t: ReturnType<typeof devant>): string[] => t.s.roulette.crans.map((c) => c.id);

describe('éteint', () => {
  it('sans le réglage, rien de neuf : ni étage pour le moteur, ni colonne, et la mine garde son petit menu', () => {
    const e0 = auPied().e;
    const e = miner(e0, { creusees: galerie(l, 1, 6) });
    const t = devant(e);
    expect(t.s.affichage()).not.toHaveProperty('etage');
    t.toucher(milieu(l.case_(1)));
    expect([t.r.n, t.r.visible]).toEqual([0, false]);
    expect(t.tenir(milieu(l.case_(3)))).toBe(true);
    expect(t.s.roulette.titre).toBe('Mine');
    expect(lignes(t).slice(0, 2)).toEqual(['roche-galerie', 'ici']);
  });
  it('allumé, sans mine : pas de colonne non plus', () => {
    const t = devant(miner(l.e, { creusees: [], puits: [] }));
    expect(t.s.affichage()).not.toHaveProperty('etage');
    expect(t.r.visible).toBe(false);
  });
});

describe('le sélecteur', () => {
  it('dehors, il ne se montre pas ; toucher l’entrée le fait paraître, au premier étage', () => {
    for (const outil of ['regarder', 'agir'] as const) {
      const t = devant(place(l.e, milieu(l.case_(-1, 3))), outil);
      expect([t.r.n, t.r.visible]).toEqual([0, false]);
      expect(t.s.affichage().etage).toEqual({ lieu: 'montagne', n: 0 });
      t.toucher(bouche());
      expect([t.r.n, t.r.visible]).toEqual([-1, true]);
      expect(t.r.lieu!.selecteur.niveaux.map((x) => x.n)).toEqual([0, -1, -2, -3]);
      t.vivre(3);
      expect(t.r.n).toBe(-1);
      t.r.choisir(0);
      t.vivre();
      expect([t.r.n, t.r.visible]).toEqual([0, false]);
    }
  });
  it('une échelle change d’étage, dans les deux sens, même en Regarder', () => {
    const t = devant(l.e, 'regarder');
    t.r.choisir(-1);
    t.toucher(milieu(l.case_(6)));
    expect(t.r.n).toBe(-2);
    t.toucher(milieu(l.case_(9)));
    expect(t.r.n).toBe(-3);
    t.toucher(milieu(l.case_(9)));
    expect(t.r.n).toBe(-2);
  });
  it('l’écran suit le personnage d’un étage à l’autre ; un choix du joueur le retient ailleurs, « Moi » y ramène', () => {
    const t = devant(place(l.e, milieu(l.case_(3))));
    expect([t.r.n, t.r.visible]).toEqual([-1, true]);
    t.s.partie.vivre(place(l.e, milieu(l.case_(7)), -2));
    t.vivre();
    expect(t.r.n).toBe(-2);
    t.r.choisir(-3);
    t.vivre(2);
    expect([t.r.n, t.r.luiAilleurs]).toEqual([-3, true]);
    t.r.suivre();
    expect([t.r.n, t.r.luiAilleurs]).toEqual([-2, false]);
    // Dehors d'un toucher, alors qu'il est au fond : la colonne reste, pour y revenir.
    t.r.choisir(0);
    t.vivre(2);
    expect([t.r.n, t.r.visible]).toEqual([0, true]);
  });
  it('la mine sortie de l’écran, ou Construire : on est dehors', () => {
    const t = devant(place(l.e, milieu(l.case_(7)), -2));
    expect(t.r.n).toBe(-2);
    const p = l.case_(-60);
    t.s.camera.recadrer({ x0: p.x - 6, y0: p.y - 6, x1: p.x + 6, y1: p.y + 6 }, { anime: false });
    t.vivre(3);
    expect([t.r.n, t.r.visible]).toEqual([0, false]);
    t.centrer();
    t.vivre();
    expect(t.r.n).toBe(-2);
    t.s.changerOnglet('batir');
    expect(t.s.affichage().etage!.n).toBe(0);
  });
  it('quelqu’un que l’on va voir se montre à son étage', () => {
    const t = devant(place(l.e, milieu(l.case_(7)), -2));
    t.r.choisir(0);
    t.s.recolte.montrerEtage(milieu(l.case_(7)));
    expect(t.r.n).toBe(-2);
  });
});

describe('agir sous terre', () => {
  it('toucher le sol y envoie le personnage, à cet étage ; la roche noire, non', () => {
    const t = devant(place(l.e, milieu(l.case_(3))));
    t.r.choisir(-2);
    t.toucher(milieu(l.case_(8)));
    expect(joueur(t.s.partie.etat).activite).toMatchObject({ genre: 'se_deplacer', vers: 'etage/-2' });
    let e = t.s.partie.etat;
    for (let h = 0; h < 4; h++) e = S.avancer(e, 1);
    expect(S.lireEtages(e)!.ou[S.ID_JOUEUR]).toBe(-2);
  });
  it('occupé, un simple toucher ne l’envoie pas ; sur la roche noire, on ne conseille pas un doigt tenu qui n’y ferait rien', () => {
    const occupe = retouche(place(l.e, milieu(l.case_(2)), -1), { personnes: place(l.e, milieu(l.case_(2)), -1).simulation!.personnes.map((q) => (q.id === S.ID_JOUEUR ? { ...q, ordres: [{ id: 'ordre-1', donnePar: S.ID_JOUEUR, transmis: true, genre: 'manger' as const }] } : q)) });
    const t = devant(occupe);
    t.r.choisir(-2);
    t.vivre();
    expect(t.s.promeneur.occupe).toBe(true);
    const vus = new Set<string>();
    for (let i = -4; i < 14; i++) for (let k = -4; k <= 4; k++) {
      const p = milieu(l.case_(i, k));
      if (!t.r.sous(p) || t.r.passage(p) !== null) continue;
      t.s.nouvelleAction();
      t.toucher(p);
      const dit = t.s.message?.texte ?? '';
      const ouvre = t.tenir(p);
      t.s.ouvrir(null);
      t.s.roulette.fermer();
      vus.add(dit);
      // Le conseil et le geste disent la même chose.
      expect(/tiens le doigt sur le sol/.test(dit), `${i},${k} : ${dit}`).toBe(ouvre);
    }
    expect([...vus].sort()).toEqual(['Il fait ce que tu lui as demandé. Pour l’envoyer ici, tiens le doigt sur le sol.', 'Rien que de la roche ici.']);
  });
  it('doigt tenu sur une galerie : creuser vers le bas, prolonger ; le puits devient un chantier', () => {
    const t = devant(place(l.e, milieu(l.case_(3))));
    expect(t.tenir(milieu(l.case_(4)))).toBe(true);
    expect(lignes(t)).toEqual(expect.arrayContaining(['creuser', 'roche-suite', 'effondrer', 'ici']));
    const c = t.s.roulette.crans.find((x) => x.id === 'creuser')!;
    expect(c.bref.replace(/\u00a0/g, ' ')).toBe('Creuser vers le bas');
    expect(c.detail).toMatch(/étage −2 : .*bûches.*h de travail/);
    t.s.roulette.lancer('creuser');
    expect(mine(t.s.partie.etat).projets).toHaveLength(1);
    expect(t.tenir(milieu(l.case_(4)))).toBe(true);
    expect(t.s.roulette.titre).toBe('Puits');
    expect(lignes(t)).toEqual(expect.arrayContaining(['batir', 'priorite', 'effacer']));
  });
  it('tracer une galerie se fait à l’étage regardé', () => {
    const t = devant(place(l.e, milieu(l.case_(3))));
    t.r.choisir(-2);
    t.tenir(milieu(l.case_(7)));
    t.s.roulette.lancer('roche-suite');
    expect([t.s.outil, t.r.n, t.s.pinceau.etage]).toEqual(['terrain', -2, -2]);
    expect(consignePinceau(t.s)).toMatch(/étage −2/);
    expect(contexte(t.s).actions.map((a) => a.libelle)).toEqual(['Retour', 'Gomme', 'Creuser']);
    const [a, b] = [milieu(l.case_(7, 1)), milieu(l.case_(7, 3))];
    t.glisser([[a.x, a.y], [b.x, b.y]]);
    t.s.pinceau.suivre(t.s.partie.etat);
    expect(t.s.pinceau.apercu.resume).toMatch(/^Galerie, étage −2 : 3/);
    t.s.validerPinceau();
    expect(mine(t.s.partie.etat).projets.at(-1)).toMatchObject({ forme: 'galerie', etage: -2 });
    // On reste à cet étage, prêt à y envoyer quelqu'un.
    expect([t.s.outil, t.r.n]).toEqual(['agir', -2]);
  });
  it('un filon : Exploiter, avec ce qu’il reste ; l’ordre est donné', () => {
    const v = l.case_(8);
    const avecFilon = miner(place(l.e, milieu(l.case_(7)), -2), { filons: [{ bloc: `${Math.floor(v.x / 3)},${Math.floor(v.y / 3)}`, etage: -2, ressource: 'minerai_cuivre', reste: 45 }] });
    const f = S.lireEtages(avecFilon)!.etages.find((e) => e.n === -2)!.filons[0]!;
    const t = devant(place(avecFilon, milieu(l.case_(3)), undefined));
    t.r.choisir(-2);
    expect(t.tenir(f.mur ?? f)).toBe(true);
    const c = t.s.roulette.crans.find((x) => x.id === 'exploiter')!;
    expect(c).toMatchObject({ sous: expect.stringMatching(/^Il en reste 45 sur/), donne: 'minerai_cuivre', sorte: 'proposee' });
    t.s.roulette.lancer('exploiter');
    expect(joueur(t.s.partie.etat).ordres.at(-1)).toMatchObject({ genre: 'travailler', cle: `d:etage/${f.id}` });
    t.tenir(f.mur ?? f);
    expect(t.s.roulette.crans.find((x) => x.id === 'exploiter')!.sorte).toBe('demandee');
    // Les filons connus se lisent aussi du premier étage.
    expect(JSON.stringify(t.s.recolte.lire()!.infos)).toContain('Étage −2 : cuivre');
  });
  it('quelqu’un d’un autre étage ne répond pas au doigt ; son personnage ne cache pas le sol où il se tient', () => {
    const e = place(l.e, milieu(l.case_(7)), -2);
    const autre = { ...joueur(e), id: 'anne', nom: 'Anne', statut: 'solde' as const, ...milieu(l.case_(8)) };
    const t = devant(retouche(e, { personnes: [...e.simulation!.personnes, autre] }));
    t.r.choisir(-3);
    expect(t.s.recolte.sous(milieu(l.case_(8)), 6)).not.toHaveProperty('personneId');
    t.r.choisir(-2);
    expect(t.s.recolte.sous(milieu(l.case_(8)), 6)).toEqual({ personneId: 'anne' });
    expect(t.s.recolte.sous(milieu(l.case_(7)), 6)).toHaveProperty('roche');
  });
});

describe('faire effondrer', () => {
  it('la question dit ce que l’on récupère et ce que l’on perd ; puis on peut y renoncer', () => {
    const v = l.case_(8);
    const e = miner(place(l.e, milieu(l.case_(-1))), { filons: [{ bloc: `${Math.floor(v.x / 3)},${Math.floor(v.y / 3)}`, etage: -2, ressource: 'minerai_or', reste: 12 }] });
    const t = devant(e);
    expect(questionEffondrement(e, bouche())).toMatch(/^Il reste 12 morceaux de minerai d’or dans cette mine : ils seront perdus\. Tu récupères .*bûches/);
    t.tenir(bouche());
    t.s.roulette.lancer('effondrer');
    expect(t.s.roulette.crans.find((c) => c.question)!.sous).toMatch(/seront perdus/);
    expect(mine(t.s.partie.etat).effondrement).toBeUndefined();
    t.tenir(bouche());
    t.s.roulette.lancer('effondrer');
    t.s.roulette.lancer('+oui');
    expect(mine(t.s.partie.etat).effondrement).toBeDefined();
    t.tenir(bouche());
    expect(lignes(t)).toContain('renoncer');
    t.s.roulette.fermer();
    t.r.choisir(-1);
    t.tenir(milieu(l.case_(4)));
    expect(lignes(t)).not.toContain('creuser');
    t.s.roulette.lancer('renoncer');
    expect(mine(t.s.partie.etat).effondrement).toBeUndefined();
  });
  it('un chantier dedans : refusé, avec sa raison', () => {
    const e0 = place(l.e, milieu(l.case_(-1)));
    const r = S.creuserPuits(e0, milieu(l.case_(4)));
    if (!r.ok) throw new Error(r.raison);
    const t = devant(r.etat);
    t.tenir(bouche());
    expect(t.s.roulette.crans.find((c) => c.id === 'effondrer')).toMatchObject({ sorte: 'refusee', detail: expect.stringMatching(/arrête d’abord ce chantier/) });
  });
});
