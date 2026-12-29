/**
 * Une page restée ouverte depuis une ancienne version relirait un pays sans connaître ce que la nouvelle y a mis, et le retirerait. Chaque page note donc la version
 * la plus récente qui a joué dans ce navigateur ; celle qui en trouve une plus récente qu'elle propose de se recharger avant d'ouvrir un pays. Jamais plus
 * qu'une question : si recharger ne suffit pas, on joue quand même.
 */
const CLE = 'royaume-medieval-version';
const date = (version: string | null): number => { const t = Date.parse((version ?? '').split(' ')[0]!); return Number.isNaN(t) ? 0 : t; };

/** `version` : « 2026-12-23T16:10:00Z ab12cd3 », vide hors du site construit. Vrai si une version plus récente a déjà joué ici ; sinon, retient celle-ci. */
export function versionDepassee(version: string, local: Pick<Storage, 'getItem' | 'setItem'> | null): boolean {
  if (!date(version) || !local) return false;
  try {
    const vue = date(local.getItem(CLE));
    if (vue < date(version)) local.setItem(CLE, version);
    return vue > date(version);
  } catch {
    // Rangement refusé ou plein : on ne sait pas, on ne dérange personne.
    return false;
  }
}
/** La même chose pour cette page. */
export function pageDepassee(): boolean {
  try {
    return versionDepassee(document.querySelector<HTMLMetaElement>('meta[name="version-royaume"]')?.content ?? '', localStorage);
  } catch {
    return false;
  }
}
