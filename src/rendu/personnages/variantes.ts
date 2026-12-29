import type { FicheRole, Role } from './roles';

/**
 * Deux autres tenues par rôle, en plus de celle de `ROLES` : une autre coiffe, une autre coupe, un autre accessoire,
 * et une version femme ou homme là où elle va de soi. L'outil, ou la couleur qui dit le métier, ne change jamais.
 * `''` retire une pièce de la tenue de base.
 */
export type Variante = Partial<Omit<FicheRole, 'nom' | 'famille'>>;

const LIN = '#ede2c8';

export const VARIANTES: Readonly<Record<Role, readonly [Variante, Variante]>> = {
  paysan: [
    { coiffe: 'capuchon', coiffeC: '#7b6a58', capuche: '#7b6a58', haut: '#a58c69' },
    { coiffe: 'aucune', gilet: '#5f6d7d', haut: '#d2c19a', marques: ['bretelles', 'nu'] },
  ],
  paysanne: [
    { coiffe: 'coiffe', coiffeC: LIN, haut: '#6f8295', tablier: '#b98f5a' },
    { coiffe: 'aucune', haut: '#a5674a', tablier: '#e6d9b8', gilet: '#6b4a3a', marques: ['nu'] },
  ],
  laboureur: [
    { coiffe: 'bonnet', coiffeC: '#5f7f9c', haut: '#a58c69', gilet: '#6d5138' },
    { sexe: 'femme', coiffe: 'fichu', coiffeC: '#5f7f9c', haut: '#7c6a86', tablier: '#cdb98e' },
  ],
  faucheur: [
    { coiffe: 'bandeau', coiffeC: '#b5703a', haut: '#e2d3ad', gilet: '#7d6b4c', marques: ['nu'] },
    { sexe: 'femme', coiffe: 'paille', ruban: '#d9c48a', haut: '#efe5cc', tablier: '#8d6f56', marques: ['nu'] },
  ],
  semeur: [
    { coiffe: 'paille', ruban: '#6b5138', haut: '#8f7a9a' },
    { sexe: 'femme', coiffe: 'fichu', coiffeC: '#d9b25a', haut: '#7f8f6a' },
  ],
  vigneron: [
    { coiffe: 'bonnet', coiffeC: '#7d3f66', haut: '#8a6d9a', tablier: '', gilet: '#5b3a4c', marques: ['nu'] },
    { sexe: 'femme', coiffe: 'fichu', coiffeC: '#a04f86', haut: '#d3bd94', tablier: '#7d4a70' },
  ],
  apiculteur: [
    { haut: '#d9c48a', tablier: '#b5823f', bas: '#7d6b4c' },
    { sexe: 'femme', haut: '#e9dcc0', tablier: '#d9a640' },
  ],
  berger: [
    { coiffe: 'feutre', coiffeC: '#6f5a44', capuche: '', cape: '#cdbb95' },
    { sexe: 'femme', coiffe: 'fichu', coiffeC: '#a5674a', capuche: '', haut: '#7d8794', cape: '#e6dac0' },
  ],
  vachere: [
    { coiffe: 'fichu', coiffeC: '#c0563f', haut: '#4f7391', tablier: LIN, marques: ['nu'] },
    { sexe: 'homme', coiffe: 'bonnet', coiffeC: '#c0563f', haut: '#d8c8a2', tablier: '', gilet: '#6d5138' },
  ],
  fermiere: [
    { coiffe: 'coiffe', coiffeC: LIN, haut: '#9a5a4a', tablier: '#e2c98c', marques: ['nu'] },
    { coiffe: 'fichu', coiffeC: '#d9a640', haut: '#6f5f8a', tablier: '#d9cba6', capuche: '#8a6a50' },
  ],

  bucheron: [
    { coiffe: 'capuchon', coiffeC: '#35665c', capuche: '#35665c', haut: '#8a5038', gilet: '' },
    { coiffe: 'aucune', haut: '#b9623f', gilet: '', tablier: '#6b4a30', marques: ['nu'] },
  ],
  scieur: [
    { coiffe: 'paille', ruban: '#4d7391', haut: '#c9a96f', gilet: '', marques: ['nu', 'bretelles'] },
    { coiffe: 'bonnet', coiffeC: '#4d7391', haut: '#b98f56', gilet: '', tablier: '#dcc795' },
  ],
  charbonnier: [
    { coiffe: 'bonnet', coiffeC: '#7a3b34', capuche: '', haut: '#5a5055', marques: ['suie', 'nu'] },
    { sexe: 'femme', coiffe: 'fichu', coiffeC: '#6b5f66', capuche: '', haut: '#4f474f', tablier: '#6d6265' },
  ],
  chasseur: [
    { coiffe: 'capuchon', coiffeC: '#4a5a3a', capuche: '#4a5a3a', haut: '#7a5a38', cape: '', gilet: '#6b4a30', marques: [] },
    { sexe: 'femme', coiffe: 'aucune', haut: '#2f5a46', cape: '#7a5538', robe: false, marques: ['epaulieres'] },
  ],
  carrier: [
    { coiffe: 'capuchon', coiffeC: '#8b8a8c', capuche: '#8b8a8c', haut: '#a59a86', marques: ['poussiere'] },
    { coiffe: 'aucune', haut: '#c9bda4', gilet: '#6d5a48', marques: ['nu', 'poussiere'] },
  ],
  mineur: [
    { haut: '#8a6a4c', gilet: '#4b4648', marques: ['nu'] },
    { capuche: '#4f5662', haut: '#4f5662', marques: ['suie'] },
  ],
  tailleur_pierre: [
    { coiffe: 'bandeau', coiffeC: '#d8cdb6', haut: '#a87a5a', tablier: '#cbbd9f', marques: ['nu', 'poussiere'] },
    { coiffe: 'chaperon', coiffeC: '#7f93a8', haut: '#cfc4aa', tablier: '#7a5a40' },
  ],

  charpentier: [
    { coiffe: 'bonnet', coiffeC: '#4f6a8c', haut: '#b98f56', tablier: '', gilet: '#6b4a30' },
    { coiffe: 'aucune', haut: '#e2cf9f', marques: ['nu', 'bretelles'] },
  ],
  macon: [
    { coiffe: 'calotte', coiffeC: '#efe6d3', haut: '#cfc3a8', tablier: '#a05c46', marques: ['nu', 'poussiere'] },
    { coiffe: 'capuchon', coiffeC: '#a8654c', capuche: '#a8654c', haut: '#b9ab90', tablier: '#d8cdb6' },
  ],
  couvreur: [
    { coiffe: 'bonnet', coiffeC: '#b5573a', haut: '#7f8792', gilet: '#5b4a3c' },
    { coiffe: 'feutre', coiffeC: '#5b6a78', haut: '#c4ad7c', marques: ['nu', 'bretelles'] },
  ],
  chaumier: [
    { coiffe: 'paille', ruban: '#7a4a34', capuche: '', haut: '#c0a878', marques: ['nu'] },
    { coiffe: 'bonnet', coiffeC: '#7a4a34', capuche: '', haut: '#93805f', gilet: '#5f4a38' },
  ],
  manoeuvre: [
    { coiffe: 'bonnet', coiffeC: '#8b6a4c', haut: '#8c97a0', gilet: '', marques: ['nu'] },
    { coiffe: 'capuchon', coiffeC: '#6d6258', capuche: '#6d6258', haut: '#ad9c82', gilet: '' },
  ],

  forgeron: [
    { coiffe: 'aucune', haut: '#a59a8b', marques: ['nu', 'bretelles', 'suie'] },
    { coiffe: 'calotte', coiffeC: '#4a3226', haut: '#7a3f34', tablier: '#4a3226', marques: ['nu', 'epaulieres'] },
  ],
  potier: [
    { sexe: 'femme', coiffe: 'coiffe', coiffeC: LIN, haut: '#4f7f8a', tablier: '#c57a50', marques: ['nu'] },
    { coiffe: 'bonnet', coiffeC: '#4f7f8a', haut: '#d6c49a', tablier: '#a85f3e', marques: ['nu'] },
  ],
  tisserande: [
    { coiffe: 'coiffe', coiffeC: LIN, haut: '#4a6fa0', tablier: '#d9b25a' },
    { sexe: 'homme', coiffe: 'chaperon', coiffeC: '#b0593f', haut: '#55708f', gilet: '#c9a24a', tablier: '' },
  ],
  tailleur: [
    { coiffe: 'beret', coiffeC: '#4c6f9e', haut: '#7a3558', gilet: '#e0cfa2' },
    { sexe: 'femme', coiffe: 'voile', coiffeC: LIN, haut: '#7a3558', gilet: '#4c6f9e' },
  ],
  tanneur: [
    { coiffe: 'bandeau', coiffeC: '#c98a3a', haut: '#b59468', tablier: '#5a3524', marques: ['nu', 'bretelles'] },
    { coiffe: 'bonnet', coiffeC: '#6b3f28', haut: '#7f7f68', tablier: '#8a5530', marques: [] },
  ],
  tonnelier: [
    { coiffe: 'aucune', haut: '#b5502f', tablier: '#8a5a33', marques: ['nu'] },
    { coiffe: 'feutre', coiffeC: '#7a4a2c', haut: '#cdb68a', tablier: '', gilet: '#8f3f28' },
  ],
  verrier: [
    { coiffe: 'bandeau', coiffeC: '#3f8a92', haut: '#d9cba6', tablier: '#5a3a28' },
    { coiffe: 'capuchon', coiffeC: '#3f8a92', capuche: '#3f8a92', haut: '#b9a27a', tablier: '#4f3a30' },
  ],
  orfevre: [
    { coiffe: 'chaperon', coiffeC: '#5a3a78', haut: '#2f2a48', cape: '', tablier: '#6b4a30' },
    { sexe: 'femme', coiffe: 'voile', coiffeC: '#e9dcf0', haut: '#5a3a78', cape: '' },
  ],
  cirier: [
    { coiffe: 'calotte', coiffeC: '#d9b45a', capuche: '', haut: '#b98a4a', tablier: '#efe2b8', marques: ['nu'] },
    { sexe: 'femme', coiffe: 'coiffe', coiffeC: LIN, capuche: '', haut: '#c9a04a', tablier: '#efe2b8' },
  ],

  meunier: [
    { coiffe: 'bonnet', coiffeC: '#efe6d3', haut: '#e6dfcf', tablier: '', gilet: '#8a98a5' },
    { coiffe: 'capuchon', coiffeC: '#e9dfca', capuche: '#e9dfca', haut: '#cfc4ae', tablier: '' },
  ],
  boulanger: [
    { coiffe: 'calotte', coiffeC: '#f3ecdc', haut: '#efe4cc', tablier: '#d9a870', marques: ['nu', 'farine'] },
    { sexe: 'femme', coiffe: 'coiffe', coiffeC: '#f7f1e3', haut: '#c98f6a', tablier: '#f3ecdc', marques: ['nu', 'farine'] },
  ],
  boucher: [
    { coiffe: 'calotte', coiffeC: '#8c3b34', haut: '#d9cbb0', tablier: '#efe4d2', marques: ['nu', 'sang', 'bretelles'] },
    { coiffe: 'bonnet', coiffeC: '#e6dac0', haut: '#a04a3c', gilet: '#5a3428', marques: ['sang'] },
  ],
  tavernier: [
    { coiffe: 'calotte', coiffeC: '#7a3b2c', haut: '#c9a24a', gilet: '', marques: ['nu'] },
    { sexe: 'femme', coiffe: 'coiffe', coiffeC: LIN, haut: '#2f6a62', gilet: '#7a3b2c', marques: ['nu'] },
  ],
  cuisiniere: [
    { coiffe: 'coiffe', coiffeC: LIN, haut: '#b0704a', tablier: '#f1e8d2', marques: ['nu'] },
    { sexe: 'homme', coiffe: 'toque', coiffeC: '#f3ecdc', haut: '#a9b4b8', tablier: '#f1e8d2', marques: ['echarpe'], ruban: '#6f8fae' },
  ],
  pecheur: [
    { coiffe: 'bonnet', coiffeC: '#c0563f', haut: '#36617d', gilet: '#c9b483' },
    { coiffe: 'capuchon', coiffeC: '#3f6f7d', capuche: '#3f6f7d', haut: '#8f9c94' },
  ],

  marchand: [
    { coiffe: 'feutre', coiffeC: '#7a3f2c', ruban: '#e2b03c', haut: '#8e3f35', cape: '', marques: ['sacoche'] },
    { sexe: 'femme', coiffe: 'voile', coiffeC: '#f0dfae', haut: '#c98f2c', cape: '#2f5f8c' },
  ],
  colporteur: [
    { coiffe: 'capuchon', coiffeC: '#5f7078', capuche: '#5f7078', haut: '#a58c69' },
    { coiffe: 'bonnet', coiffeC: '#c98a3a', haut: '#6f7f6a', marques: ['echarpe'], ruban: '#c9a24a' },
  ],
  batelier: [
    { coiffe: 'bandeau', coiffeC: '#2c4f7c', marques: ['rayures', 'nu'] },
    { coiffe: 'paille', ruban: '#2c4f7c', haut: '#2c4f7c', marques: ['echarpe', 'nu'] },
  ],
  messager: [
    { coiffe: 'capuchon', coiffeC: '#f0bb35', capuche: '#f0bb35', marques: ['livree', 'sacoche'] },
    { coiffe: 'feutre', coiffeC: '#2857b4', cape: '', capuche: '#f0bb35', marques: ['livree', 'sacoche', 'plumet'] },
  ],
  pelerin: [
    { coiffe: 'capuchon', coiffeC: '#8a7a66', capuche: '#8a7a66', cape: '', marques: ['coquille', 'corde'] },
    { sexe: 'femme', coiffe: 'voile', coiffeC: '#e2d6bb', haut: '#7d6f7a', cape: '#8b6a48' },
  ],
  menestrel: [
    { coiffe: 'capuchon', coiffeC: '#efc44a', capuche: '#efc44a', haut: '#2f8a86', second: '#d9553a', marques: ['livree'] },
    { sexe: 'femme', coiffe: 'aucune', haut: '#c23f5a', second: '#efc44a', robe: true, marques: ['losanges', 'echarpe'], ruban: '#2f8a86' },
  ],
  mendiant: [
    { age: 'adulte', coiffe: 'capuchon', coiffeC: '#6d6355', capuche: '#6d6355', cape: '' },
    { sexe: 'femme', coiffe: 'fichu', coiffeC: '#8f7f77', cape: '#6b5f58' },
  ],

  garde: [
    { coiffe: 'capuchon', coiffeC: '#8b909a', capuche: '#8b909a', marques: ['mailles', 'livree'] },
    { cape: '#2857b4', marques: ['mailles', 'epaulieres', 'livree'] },
  ],
  chevalier: [
    { coiffe: 'aucune', capuche: '#959aa5', cape: '#24497a', marques: ['plates'] },
    { ruban: '#f0bb35', cape: '', haut: '#8f1f2e', second: '#e8d9b0', marques: ['plates', 'plumet', 'livree'] },
  ],
  bourgmestre: [
    { coiffe: 'barrette', coiffeC: '#2f2a3a', haut: '#8c2433', cape: '#3a2f45' },
    { sexe: 'femme', coiffe: 'voile', coiffeC: LIN },
  ],
  scribe: [
    { coiffe: 'calotte', coiffeC: '#5b4a44', haut: '#6d5a78' },
    { sexe: 'femme', coiffe: 'coiffe', coiffeC: LIN, haut: '#5f6f5c', marques: ['echarpe'], ruban: '#b98a3a' },
  ],
  medecin: [
    { coiffe: 'capuchon', coiffeC: '#8f2f34', capuche: '#8f2f34', cape: '', marques: ['sacoche', 'chaine'] },
    { sexe: 'femme', coiffe: 'voile', coiffeC: LIN, cape: '#8f2f34', fourrure: undefined },
  ],
  moine: [
    { coiffe: 'capuchon', coiffeC: '#7f593b' },
    { haut: '#e6dcc4', tablier: '#5a4536', capuche: '#5a4536' },
  ],
  pretre: [
    { coiffe: 'barrette', coiffeC: '#3b333f', haut: '#4a4150', second: '#e6b43c', marques: ['etole'] },
    { cape: '#8a2f7a', haut: '#f0e8d6', second: '#e6b43c', marques: ['croix'] },
  ],
  nonne: [
    { coiffeC: '#f0e8d6', haut: '#8b8794' },
    { coiffeC: '#6b4a38', haut: '#7a5a48', marques: ['guimpe', 'corde'] },
  ],

  enfant: [
    { coiffe: 'bonnet', objets: ['canne_peche'] },
    { coiffe: 'paille', ruban: '#5f7f9c', marques: ['bretelles'], objets: ['panier'] },
  ],
  vieillard: [
    { sexe: 'femme', coiffe: 'fichu', coiffeC: '#a59aa8', haut: '#6f6478', cape: '#8d7f94' },
    { coiffe: 'capuchon', coiffeC: '#7d7360', capuche: '#7d7360', haut: '#94876f' },
  ],
  servante: [
    { coiffe: 'fichu', coiffeC: '#51688a', haut: '#a3795a', tablier: '#f1e8d2', marques: ['nu'] },
    { sexe: 'homme', coiffe: 'aucune', haut: '#51688a', gilet: '#3b4658', tablier: '#f1e8d2' },
  ],

  bourgeois: [
    { coiffe: 'beret', coiffeC: '#7a2338', haut: '#7a2338', cape: '', marques: ['chaine'] },
    { coiffe: 'feutre', coiffeC: '#3a3342', haut: '#8a5a30', cape: '#3f3a55', marques: ['sacoche'] },
  ],
  bourgeoise: [
    { coiffe: 'touret', coiffeC: '#255a55', haut: '#255a55', cape: '' },
    { coiffe: 'coiffe', coiffeC: LIN, haut: '#7a4a86', cape: '#4a3560' },
  ],
  dame: [
    { coiffe: 'voile', coiffeC: '#f0d6e2', haut: '#a83a72', cape: '' },
    { coiffe: 'aucune', haut: '#2f6f8a', cape: '#a83a72', marques: ['chaine', 'hermine'] },
  ],
  noble: [
    { coiffe: 'chaperon', coiffeC: '#5a2468', haut: '#5a2468', cape: '#3a5fa8', marques: ['chaine'] },
    { coiffe: 'aucune', haut: '#1f3f86', cape: '#b8862f', marques: ['chaine', 'epaulieres'] },
  ],
  seigneur: [
    { haut: '#3a2a68', cape: '#3a2a68', coiffeC: '#3a2a68', marques: ['chaine', 'hermine', 'epaulieres'] },
    { sexe: 'femme' },
  ],

  // Le tablier du métier ne change guère de l'une à l'autre : c'est à lui, et à l'outil, qu'on le reconnaît.
  cuisinier: [
    { coiffe: 'calotte', haut: '#c4744f' },
    { haut: '#e6dcc8', marques: ['bretelles', 'nu'] },
  ],
  chaufournier: [
    { coiffe: 'capuchon', coiffeC: '#d9d4c8', haut: '#8f8578' },
    { coiffe: 'calotte', coiffeC: '#f1ede2', haut: '#a5674a', marques: ['farine', 'nu'] },
  ],
  puisatier: [
    { coiffe: 'capuchon', coiffeC: '#3f5c6e', haut: '#6d8a94' },
    { coiffe: 'aucune', haut: '#4a7f94', marques: ['nu'] },
  ],
  charretier: [
    { coiffe: 'capuchon', coiffeC: '#6d5138', haut: '#4f6f9c' },
    { coiffe: 'paille', ruban: '#3f63a0', haut: '#33528a', marques: ['nu'] },
  ],
  saunier: [
    { coiffe: 'bandeau', coiffeC: '#f3ecdc', haut: '#c3d9de' },
    { sexe: 'femme', coiffe: 'coiffe', coiffeC: LIN, haut: '#8fb3c4' },
  ],
  cordier: [
    { coiffe: 'bonnet', coiffeC: '#76506f', haut: '#a08a9a' },
    { coiffe: 'aucune', haut: '#8a5a70', marques: ['nu'] },
  ],
  fileuse: [
    { coiffe: 'fichu', coiffeC: '#8a5f9a', haut: '#a5748a' },
    { coiffe: 'aucune', haut: '#6f6aa5', marques: ['nu'] },
  ],
  herboriste: [
    { sexe: 'femme', coiffe: 'fichu', coiffeC: '#3f5a48', haut: '#7d6496' },
    { coiffe: 'paille', ruban: '#6f5a86', haut: '#5f5480', marques: ['nu'] },
  ],
  intendant: [
    { coiffe: 'barrette', coiffeC: '#2f3f63', haut: '#4a3f5c' },
    { sexe: 'femme', coiffe: 'voile', coiffeC: '#f0dfae', haut: '#2f3f63' },
  ],
  tuilier: [
    { coiffe: 'bandeau', coiffeC: '#e0d2ae', haut: '#c9a58a' },
    { sexe: 'femme', coiffe: 'fichu', coiffeC: '#c9603c', haut: '#e2d6b4' },
  ],
  terrassier: [
    { coiffe: 'paille', ruban: '#c98a3a', haut: '#b9a27a' },
    { coiffe: 'aucune', haut: '#d6c49a', marques: ['nu'] },
  ],
  marechal_ferrant: [
    { coiffe: 'bandeau', coiffeC: '#8f3f2c', haut: '#b9a88a' },
    { coiffe: 'aucune', haut: '#e2d3ad', marques: ['nu', 'fendu', 'bretelles'] },
  ],
  charron: [
    { coiffe: 'calotte', coiffeC: '#c98a3a', haut: '#5f8a86' },
    { coiffe: 'feutre', coiffeC: '#4a3a30', haut: '#3f6a6d', marques: ['nu'] },
  ],
  bourrelier: [
    { coiffe: 'bonnet', coiffeC: '#50688f', haut: '#6f82a0' },
    { coiffe: 'aucune', haut: '#475d85', marques: ['nu'] },
  ],
  transporteur: [
    { coiffe: 'bonnet', coiffeC: '#8a8a4a', haut: '#8f6a50' },
    { coiffe: 'aucune', haut: '#5f7480', marques: ['nu', 'bretelles'] },
  ],
  armurier: [
    { coiffe: 'calotte', coiffeC: '#4a4650', haut: '#a0a4ac' },
    { coiffe: 'aucune', haut: '#7f848f', marques: ['nu', 'bretelles'] },
  ],
  soigneur: [
    { sexe: 'femme', coiffe: 'coiffe', coiffeC: LIN, haut: '#5fa096' },
    { coiffe: 'capuchon', coiffeC: '#3f746e', haut: '#6fa59a' },
  ],
  barbier: [
    { sexe: 'femme', coiffe: 'coiffe', coiffeC: LIN, haut: '#6f93ab' },
    { coiffe: 'bandeau', coiffeC: '#a8443c', haut: '#7a8f6a' },
  ],
  boutiquier: [
    { sexe: 'femme', coiffe: 'fichu', coiffeC: '#4a7a4a', haut: '#b58a45' },
    { coiffe: 'bonnet', coiffeC: '#7a4a34', haut: '#8f6a9a' },
  ],
  banquier: [
    { sexe: 'femme', coiffe: 'voile', coiffeC: '#e6dcc4', haut: '#4a3a52' },
    { coiffe: 'barrette', coiffeC: '#3a2f58', haut: '#5a3a34' },
  ],
};
