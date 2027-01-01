import type { SorteZone } from '../../../simulation/zones';

/** La petite bulle « i » de chaque sorte de zone : qu'est-ce que c'est, pourquoi, comment. Dans le tiroir et en touchant la zone sur la carte. */
export const TEXTES_ZONES: Readonly<Record<SorteZone, { nom: string; lignes: readonly (readonly [string, string])[] }>> = {
  commune: { nom: 'Commune', lignes: [
    ['C’est quoi', 'Ce qui est ici se partage avec tes employés.'],
    ['Pourquoi', 'Ailleurs, ils n’ont accès ni à la nourriture, ni aux ateliers, ni aux outils. Une famille qui n’a plus rien peut aussi s’y servir.'],
    ['Comment', 'Peins tes dépôts et tes ateliers.'],
  ] },
  personnelle: { nom: 'Personnelle', lignes: [
    ['C’est quoi', 'Ce qui est ici est à une seule personne, sans loyer.'],
    ['Pourquoi', 'Les autres n’y touchent pas. Toi, tu peux tout y faire.'],
    ['Comment', 'Peins sa maison, puis choisis à qui elle est.'],
  ] },
  louer: { nom: 'Zone à louer', lignes: [
    ['C’est quoi', 'Une famille s’y installe et te paie un loyer.'],
    ['Pourquoi', 'La terre reste à toi. Ses affaires et ses meubles sont à elle.'],
    ['Comment', 'Peins, puis fixe le loyer. Une famille se présente : tu lui proposes la zone et le loyer, ou tu refuses.'],
  ] },
  vendre: { nom: 'Zone à vendre', lignes: [
    ['C’est quoi', 'Une famille l’achète, et ce n’est plus à toi.'],
    ['Pourquoi', 'Tu reçois des pièces, mais tu n’y bâtis plus et tu n’y prends plus rien. Tu peux proposer de la racheter : la famille reste, et te la loue.'],
    ['Comment', 'Peins, puis fixe le prix. Une famille se présente : tu lui proposes la zone et le prix, ou tu refuses.'],
  ] },
};
