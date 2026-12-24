import type { Support } from '../../modele';
import type { Mains } from './mains';

/**
 * Le stockage vu par une page qui n'est peut-être pas seule. Une partie ne s'écrit que si la page l'a en main ; la liste
 * des pays, commune à toutes les fenêtres, se complète au lieu de se remplacer.
 */

const LISTE = 'liste-pays';
const PAYS = 'pays-';
const estPartie = (cle: string): boolean => cle === 'partie' || cle.startsWith(PAYS);

interface Fiches {
  pays: { id: string }[];
  dernier: string | null;
  suite: number;
}
const ouvrir = (texte: string | null): { date: number; liste: Fiches } | null => {
  try {
    const { date, contenu } = JSON.parse(texte ?? '') as { date: number; contenu: string };
    const liste = JSON.parse(contenu) as Fiches;
    return typeof date === 'number' && Array.isArray(liste.pays) ? { date, liste } : null;
  } catch {
    return null;
  }
};

/** La liste gardée, où seule la fiche du pays `id` vient de `mienne` : le reste a pu changer dans une autre fenêtre. */
export function fusionnerListe(gardee: string | null, mienne: string, id: string): string {
  const [a, b] = [ouvrir(gardee), ouvrir(mienne)];
  const fiche = b?.liste.pays.find((f) => f.id === id);
  if (!a || !b || !fiche) return mienne;
  const liste: Fiches = { pays: [fiche, ...a.liste.pays.filter((f) => f.id !== id)], dernier: b.liste.dernier, suite: Math.max(a.liste.suite, b.liste.suite) };
  return JSON.stringify({ date: Math.max(b.date, a.date + 1), contenu: JSON.stringify(liste) });
}

/** `ouvert` : le pays où l'on joue ; null à l'écran de départ, où la liste vient d'être relue et s'écrit en entier. */
export function partager(supports: readonly Support[], mains: Pick<Mains, 'peutEcrire'>, ouvert: () => string | null, lireAussitot = lireLocal): Support[] {
  const local = supports.find((s) => s.ecrireAussitot);
  /** Une écriture refusée se tait : sinon le magasin croirait le stockage en panne et essaierait le suivant. */
  const permis = (cle: string): boolean => !estPartie(cle) || mains.peutEcrire(cle);
  const aJour = async (cle: string, texte: string): Promise<string> => {
    if (cle !== LISTE || !local) return texte;
    // La copie locale s'écrit sur-le-champ, et complétée : si elle est au moins aussi récente, c'est la bonne.
    const la = await local.lire(cle);
    return (ouvrir(la)?.date ?? -1) >= (ouvrir(texte)?.date ?? 0) ? la! : texte;
  };
  return supports.map((s): Support => s.nom === 'memoire' ? s : {
    ...s,
    ecrire: async (cle, texte) => {
      if (!permis(cle)) return;
      const bon = await aJour(cle, texte);
      if (permis(cle)) await s.ecrire(cle, bon);
    },
    supprimer: async (cle) => { if (permis(cle)) await s.supprimer(cle); },
    ...(s.ecrireAussitot && {
      ecrireAussitot(cle: string, texte: string): void {
        if (!permis(cle)) return;
        const id = cle === LISTE ? ouvert() : null;
        s.ecrireAussitot!(cle, id ? fusionnerListe(lireAussitot(cle), texte, id) : texte);
      },
    }),
  });
}

function lireLocal(cle: string): string | null {
  try {
    return localStorage.getItem(`royaume-medieval/${cle}`);
  } catch {
    return null;
  }
}

/** Les pays de la liste dont plus rien n'est gardé : supprimés dans une autre fenêtre. Aucun si un stockage ne répond pas. */
export async function disparus(supports: readonly Support[], ids: readonly string[]): Promise<string[]> {
  const restes = new Set<string>();
  try {
    const lire = Promise.all(supports.map((s) => s.cles?.(PAYS) ?? []));
    const muet = new Promise<never>((_, non) => setTimeout(() => non(new Error('Le stockage ne répond pas')), 4000));
    for (const cle of (await Promise.race([lire, muet])).flat()) restes.add(cle);
  } catch {
    return [];
  }
  return ids.filter((id) => !restes.has(id));
}

/** Une page à la fois pour ce qui touche à la liste ; sans verrou possible, on passe quand même. */
export async function chacunSonTour<T>(faire: () => Promise<T>): Promise<T> {
  let commence = false;
  const f = (): Promise<T> => {
    commence = true;
    return faire();
  };
  try {
    // Une page figée en plein travail ne doit pas bloquer les autres pour toujours.
    return await navigator.locks.request('royaume-medieval-liste', { signal: AbortSignal.timeout(3000) }, f);
  } catch (e) {
    if (commence) throw e;
    return f();
  }
}
