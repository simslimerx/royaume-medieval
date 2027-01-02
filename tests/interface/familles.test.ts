import { beforeAll, describe, expect, it, vi } from 'vitest';
import { climatPour, generateur } from '../../src/carte';
import { domaine, familles, jusqua, quandIlsAttendent } from '../../src/jeu/banc/domaine';
import { sansZones } from '../../src/jeu/banc/commun';
import { unVillage } from '../../src/jeu/banc/village';
import type { EtatJeu } from '../../src/jeu/contrat';
import { allumer, peupler } from '../../src/jeu/interface/morceaux';
import { rubriquesRoyaume } from '../../src/jeu/interface/royaume/rubriques';
import { brancherCarte, nouvellePartieCarte, poserExterieur } from '../../src/modele';
import * as S from '../../src/simulation';
import { telephone } from './outils';

/** Les familles à l'écran, au doigt : la petite carte, le tracé, et le refus de bâtir chez elles. */
vi.setConfig({ testTimeout: 120_000 });
let attend: EtatJeu;
beforeAll(() => { brancherCarte(generateur, climatPour); S.lecturesSeveres(true); attend = quandIlsAttendent(domaine().e); });
const devant = (e: EtatJeu) => {
  const t = telephone(e);
  const { pre } = domaine();
  t.s.camera.recadrer({ x0: pre.x, y0: pre.y, x1: pre.x + 20, y1: pre.y + 20 }, { anime: false });
  return { t, s: t.s, pre };
};

it('un pays neuf ou ancien les reçoit, sans personne ; la rubrique s’allume', () => {
  const e = peupler(nouvellePartieCarte({ taille: 'petite', graine: 3 }));
  expect(e.simulation!.familles).toEqual({ familles: [], venues: 0 });
  expect(allumer(e)).toBe(e);
  const gens = rubriquesRoyaume(true, true, true).find((r) => r.nom === 'Gens')!;
  expect(gens.ecrans.map((x) => [x.nom, !!x.ecran])).toEqual([['Mes gens', true], ['Métiers', true], ['Voisins', true], ['Ma famille', false]]);
});
describe('au doigt', () => {
  it('toucher l’homme ouvre leur carte, à côté la referme ; sans zones peintes, « Choisir où » arrête le temps', () => {
    const { t, s } = devant(sansZones(attend));
    const { ou } = S.lireFamilles(attend)!.demande!;
    s.camera.recadrer({ x0: ou.x - 8, y0: ou.y - 8, x1: ou.x + 8, y1: ou.y + 8 }, { anime: false });
    t.toucher(ou.x, ou.y);
    expect(s.familles.carte?.id).toBe('famille-1');
    t.toucher(ou.x + 5, ou.y + 5);
    expect(s.familles.carte).toBeNull();
    // Sur eux aussi : une carte ouverte se ferme, où que l'on touche.
    t.toucher(ou.x, ou.y);
    t.toucher(ou.x, ou.y);
    expect(s.familles.carte).toBeNull();
    t.toucher(ou.x, ou.y);
    s.familles.choisirOu();
    expect(s.familles.trace).toMatchObject({ facon: 'loue', tri: null });
    expect(s.partie.etat.horloge.vitesse).toBe(0);
    expect(s.familles.actions().map((a) => a.libelle)).toEqual(['Louer', 'Vendre', 'Maison vide', 'Donner']);
    expect(s.revenir()).toBe(true);
    expect(s.familles.trace).toBeNull();
    expect(s.partie.etat.horloge.vitesse).toBe(1);
  });
  it('d’une famille à l’autre, un seul toucher ; sur la terre de la même famille, la carte se ferme', () => {
    const e = unVillage(2);
    const { s, toucher } = telephone(e);
    const [a, b] = familles(e).map((f) => ({ id: f.id, ...f.terre!.parcelle! }));
    // Dans un coin de leur terre, loin de tout passant.
    const chez = (f: NonNullable<typeof a>) => {
      s.camera.recadrer({ x0: f.x - 2, y0: f.y - 2, x1: f.x + f.l + 2, y1: f.y + f.h + 2 }, { anime: false });
      const [x, y] = [f.x + 0.4, f.y + f.h - 0.4];
      expect(s.familles.sous({ x, y })).toBe(f.id);
      toucher(x, y);
    };
    chez(a!);
    expect(s.familles.carte?.id).toBe(a!.id);
    chez(b!);
    expect(s.familles.carte?.id).toBe(b!.id);
    chez(b!);
    expect(s.familles.carte).toBeNull();
  });
  it('un toucher pose une parcelle de la bonne taille ; « Donner » les y envoie, et le temps repart', () => {
    const { t, s, pre } = devant(sansZones(attend));
    s.familles.ouvrir('famille-1');
    s.familles.choisirOu();
    s.camera.recadrer({ x0: pre.x, y0: pre.y, x1: pre.x + 20, y1: pre.y + 20 }, { anime: false });
    s.familles.donner();
    expect(s.message?.texte).toMatch(/Trace d’abord/);
    t.toucher(pre.x + 10, pre.y + 10);
    expect(s.familles.trace!.tri).toMatchObject({ valide: true });
    expect(s.familles.trace!.tri!.surface).toBeGreaterThanOrEqual(familles(attend)[0]!.surface);
    expect(s.familles.consigne()).toMatchObject({ refus: false, texte: expect.stringMatching(/pièces par an/) });
    expect(s.familles.marques().some((m) => m.style === 'selection')).toBe(true);
    s.familles.donner();
    expect(familles(s.partie.etat)[0]!.etape).toBe('emmenage');
    expect(s.familles.trace).toBeNull();
    expect(s.partie.etat.horloge.vitesse).toBe(1);
    // Donner une terre n'est pas bâtir : « Annuler » ne la reprend pas.
    expect(s.peutAnnuler).toBe(false);
  });
  it('à ×5, le temps repasse à ×1 quand ils arrivent, une seule fois', () => {
    const { s } = devant(jusqua(domaine().e, (x) => familles(x).some((f) => f.etape === 'arrive' && f.trajet!.fin - x.simulation!.pas < 60)));
    s.partie.reglerVitesse(5);
    for (let k = 0; k < 400 && s.partie.etat.horloge.vitesse === 5; k++) s.avancer(0.1);
    expect(s.partie.etat.horloge.vitesse).toBe(1);
    s.partie.reglerVitesse(5);
    for (let k = 0; k < 40; k++) s.avancer(0.1);
    expect(s.partie.etat.horloge.vitesse).toBe(5);
  });
  it('chez eux, rien ne se pose, et « Annuler » n’y ramène rien ; leur toit s’ouvre comme un autre', () => {
    const { pre } = domaine();
    const p = { x: pre.x + 4, y: pre.y + 4, l: 12, h: 13 };
    // Un banc posé là, puis enlevé ; la terre donnée ensuite.
    const { t, s } = devant(attend);
    const pose = (e: EtatJeu, x: number, y: number) => poserExterieur(e, { type: 'banc_jardin', point: { x, y } });
    expect(s.appliquer(pose(s.partie.etat, p.x + 6, p.y + 6))).toBe(true);
    s.partie.annuler();
    const r = S.installerFamille(s.partie.etat, 'famille-1', 'loue', p);
    if (!r.ok) throw new Error(r.raison);
    s.partie.vivre(r.etat);
    const avant = s.partie.etat.exterieurs;
    s.refaire();
    expect(s.partie.etat.exterieurs.length).toBe(avant.length);
    expect(s.appliquer(pose(s.partie.etat, p.x + 6, p.y + 6))).toBe(false);
    expect(s.message?.texte).toMatch(/terre des/);
    s.partie.vivre(jusqua(s.partie.etat, (x) => familles(x)[0]!.etape === 'installee'));
    const h = S.maisonsDesFamilles(s.partie.etat)[0]!;
    const dans = h.pieces[0]!.contour.reduce((q, c) => ({ x: q.x + c.x / h.pieces[0]!.contour.length, y: q.y + c.y / h.pieces[0]!.contour.length }), { x: 0, y: 0 });
    const [c, si] = [Math.cos(h.angle), Math.sin(h.angle)];
    t.toucher(h.x + dans.x * c - dans.y * si, h.y + dans.x * si + dans.y * c);
    expect(s.toitsOuverts()).toContain(h.id);
  });
});
