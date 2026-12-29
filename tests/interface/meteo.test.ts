import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { climatPour, generateur } from '../../src/carte';
import type { EtatJeu } from '../../src/jeu/contrat';
import { METEO_BRANCHEE } from '../../src/jeu/interface/ajouts';
import { iconeDuMoment, lignesDuCiel, lignesGelee, offresCiel } from '../../src/jeu/interface/ciel';
import { peupler } from '../../src/jeu/interface/morceaux';
import { sousLeCiel } from '../../src/jeu/banc/ciel';
import { brancherCarte, deserialiser, serialiser } from '../../src/modele';
import * as S from '../../src/simulation';

vi.setConfig({ testTimeout: 240_000, hookTimeout: 240_000 });
beforeAll(() => brancherCarte(generateur, climatPour));
const lire = (t: string): EtatJeu => { const r = deserialiser(t); if (!r.ok) throw new Error(r.raison); return r.etat; };

it('la météo est allumée', () => expect(METEO_BRANCHEE).toBe(true));

describe.each(['v3-038', 'v3-042', 'v4-043', 'v4-049'])('les parties de la %s', (version) => {
  const { parties } = JSON.parse(readFileSync(new URL(`./parties-${version}.json`, import.meta.url), 'utf8')) as { parties: Record<string, string> };
  it.each(Object.keys(parties))('%s : s’ouvre, vit trois jours tranquilles exactement comme sans météo, et se relit', (nom) => {
    const p = peupler(lire(parties[nom]!));
    const m = p.simulation!.meteo;
    if (!m) return expect(p.simulation!.seulement).toBeDefined();
    expect(m).toEqual({ depuis: p.simulation!.pas });
    const { meteo: _meteo, ...s } = p.simulation!;
    const [avec, sans] = [S.avancer(p, 72), S.avancer({ ...p, simulation: s }, 72)];
    const { meteo: garde, ...reste } = avec.simulation!;
    expect(garde).toEqual(m);
    expect(serialiser({ ...avec, simulation: reste })).toBe(serialiser(sans));
    expect(lire(serialiser(avec)).simulation!.meteo).toEqual(m);
    expect((JSON.parse(serialiser(avec)) as { version: number }).version).toBe(6);
  });
});

describe('ce que l’écran propose', () => {
  it('l’icône, la fiche, et les deux boutons : rentrer le foin, couvrir le champ', () => {
    const { etats, champ } = sousLeCiel();
    const icone = (nom: string): string => iconeDuMoment(etats[nom]!, S.lireMeteo(etats[nom]!)!);
    expect([icone('beau'), icone('pluie'), icone('orage'), icone('neige'), icone('brume'), icone('vent')]).toEqual(['soleil', 'nuage', 'ciel_orage', 'ciel_neige', 'ciel_brume', 'ciel_vent']);
    const { veille, gelee } = etats as Record<string, EtatJeu>;
    const foin = offresCiel(veille!, S.alertes(veille!));
    expect(foin.map((o) => o.bouton)).toEqual(['Rentrer le foin']);
    const r = foin[0]!.ordre!(veille!);
    expect(r.ok && r.etat.simulation!.personnes[0]!.ordres[0]!.cle).toMatch(/^d:elevage\/pre\//);
    if (r.ok) expect(offresCiel(r.etat, S.alertes(r.etat))).toEqual([]);
    const gel = offresCiel(gelee!, S.alertes(gelee!));
    expect(gel.map((o) => o.bouton)).toEqual(['Couvrir']);
    expect(lignesDuCiel(gelee!, S.lireMeteo(gelee!)!).some((l) => /geler après-demain matin/.test(l.texte))).toBe(true);
    expect(lignesGelee(gelee!, champ)[0]).toMatchObject({ nom: 'Couvrir de paille', sorte: 'proposee' });
    const q = gel[0]!.ordre!(gelee!);
    if (!q.ok) throw new Error(q.raison);
    expect(q.etat.simulation!.personnes[0]!.ordres[0]!.cle).toBe(`d:meteo/paille/${champ}`);
    expect(lignesGelee(q.etat, champ)[0]!.sorte).toBe('demandee');
    expect(offresCiel(q.etat, S.alertes(q.etat))).toEqual([]);
    expect(lignesGelee(S.avancer(q.etat, 8), champ)[0]).toMatchObject({ sorte: 'etat', court: 'Couvert' });
  });
});
