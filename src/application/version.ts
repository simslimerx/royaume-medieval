/** Version de la page ouverte, posée par `scripts/application.ts` : « 2026-12-23T16:10:00Z ab12cd3 ». Vide hors du site construit. */
export const VERSION = document.querySelector<HTMLMetaElement>('meta[name="version-royaume"]')?.content ?? '';

/** « 23 décembre 2026 à 11 h 10 · ab12cd3 », à l'heure du téléphone. */
export function direVersion(version: string): string {
  const [date = '', commit = ''] = version.split(' ');
  const d = new Date(date);
  if (Number.isNaN(d.getTime())) return 'version de travail';
  const jour = d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
  return `${jour} à ${d.getHours()} h ${String(d.getMinutes()).padStart(2, '0')} · ${commit}`;
}
