/**
 * Les soixante-dix-sept rôles du bourg : les soixante premiers, puis les seize métiers du chapitre 4 et le transporteur (`NOUVEAUX_ROLES`). Une fiche ne dit que ce qui rend le rôle reconnaissable du dessus : la coiffe,
 * la silhouette, ce qu'il porte. Peau, cheveux, carrure et nuances viennent de la graine (`apparence.ts`).
 */
export type Sexe = 'homme' | 'femme';
/** `nourrisson` : emmailloté, couché. `petit` : de trois à sept ans. `grisonnant` : la cinquantaine, des mèches grises. */
export type Age = 'nourrisson' | 'petit' | 'enfant' | 'adolescent' | 'adulte' | 'grisonnant' | 'vieillard';

export type Coiffe =
  | 'aucune' | 'bonnet' | 'capuchon' | 'paille' | 'coiffe' | 'fichu' | 'chaperon' | 'feutre' | 'casque' | 'heaume' | 'toque' | 'bandeau' | 'calotte'
  | 'beret' | 'voile' | 'touret' | 'couronne' | 'filet' | 'lampe' | 'cornette' | 'barrette' | 'fourree';

/** Outils à long manche ou de poing, puis charges et attributs. */
export type Objet =
  | 'hache' | 'pic' | 'beche' | 'faux' | 'fourche' | 'scie' | 'houlette' | 'lance' | 'canne' | 'bourdon' | 'gaffe' | 'canne_peche' | 'marteau' | 'maillet' | 'canne_verre'
  | 'sac' | 'fagot' | 'gerbe' | 'planche' | 'tonneau' | 'tuiles' | 'peau' | 'baluchon' | 'rouleaux'
  | 'seau' | 'panier' | 'semence' | 'poule' | 'enfumoir' | 'joug' | 'pierre' | 'auge' | 'brouette' | 'pince' | 'pot' | 'ciseaux' | 'coupe' | 'chandelles'
  | 'pains' | 'couperet' | 'chopes' | 'marmite' | 'poissons' | 'bourse' | 'lettre' | 'luth' | 'bol' | 'epee' | 'ecu' | 'parchemin' | 'livre' | 'plume' | 'fioles' | 'linge' | 'cerceau' | 'arc' | 'eventail' | 'chapelet'
  | 'hotte_raisin' | 'hotte_charbon' | 'hotte_minerai' | 'ballot' | 'colportage' | 'crochets' | 'carquois'
  | 'chevron' | 'plat' | 'pelle' | 'lapin' | 'bourriche' | 'seau_vide' | 'outre' | 'outre_vide' | 'oiseaux' | 'chevreuil'
  | 'poelon' | 'pelle_chaux' | 'corde_epaule' | 'fouet' | 'rateau_sel' | 'sac_sel' | 'echeveau' | 'quenouille' | 'fuseau' | 'herbes' | 'serpette' | 'registre' | 'cles'
  | 'moule_briques' | 'brouette_terre' | 'fer_cheval' | 'roue' | 'collier' | 'gantelet' | 'besace' | 'bandes'
  | 'lanterne' | 'torche';

export type Marque =
  | 'nu' | 'bretelles' | 'corde' | 'etole' | 'croix' | 'farine' | 'suie' | 'sang' | 'mailles' | 'plates' | 'livree' | 'rayures' | 'losanges' | 'sacoche' | 'metre' | 'chaine' | 'hermine' | 'plumet' | 'coquille' | 'guimpe' | 'haillons' | 'poussiere' | 'echarpe' | 'epaulieres'
  /** Tablier fendu au milieu, pour tenir un sabot entre les genoux. */
  | 'fendu';

export type Famille = 'La terre' | 'La forêt et la pierre' | 'Le bâtiment' | "L'atelier" | 'La bouche' | 'Le commerce et la route' | "L'ordre et le savoir" | 'La maison' | 'Les rangs';

/** Gestes de travail (voir `poses.ts`). */
export type Travail = 'bucheronner' | 'piocher' | 'becher' | 'faucher' | 'marteler' | 'semer' | 'cueillir' | 'cuisiner' | 'scier' | 'traire' | 'tisser' | 'jouer';

export interface FicheRole {
  nom: string;
  famille: Famille;
  /** Richesse habituelle, 1 à 9 (`donnees/niveaux.ts`). */
  niveau: number;
  sexe?: Sexe;
  age?: Age;
  coiffe?: Coiffe;
  coiffeC?: string;
  ruban?: string;
  haut?: string;
  second?: string;
  bas?: string;
  tablier?: string;
  gilet?: string;
  cape?: string;
  /** Capuche rabattue dans le dos ou capuchon à collerette. */
  capuche?: string;
  fourrure?: 'brune' | 'claire';
  robe?: boolean;
  marques?: readonly Marque[];
  /** Ce que le rôle a sur lui, debout ou en marche. */
  objets?: readonly Objet[];
  travail?: Travail;
}

const LIN = '#ede2c8';
const NOIR = '#3b333f';
const CUIR = '#8a5a33';

export const ROLES = {
  paysan: { nom: 'Paysan', famille: 'La terre', niveau: 1, sexe: 'homme', coiffe: 'bonnet', coiffeC: '#8a5a3c', objets: ['fourche'], travail: 'cueillir' },
  paysanne: { nom: 'Paysanne', famille: 'La terre', niveau: 1, sexe: 'femme', coiffe: 'fichu', coiffeC: '#c98a3a', haut: '#8d6f86', tablier: '#d9cba6', objets: ['panier'], travail: 'cueillir' },
  laboureur: { nom: 'Laboureur', famille: 'La terre', niveau: 2, sexe: 'homme', coiffe: 'paille', ruban: '#4d6f91', haut: '#5f7f9c', bas: '#6d5138', objets: ['pelle'], travail: 'becher' },
  faucheur: { nom: 'Faucheur', famille: 'La terre', niveau: 2, sexe: 'homme', coiffe: 'paille', ruban: '#5b4030', haut: '#efe5cc', bas: '#7a5a3a', marques: ['bretelles'], objets: ['faux'], travail: 'faucher' },
  semeur: { nom: 'Semeur', famille: 'La terre', niveau: 2, sexe: 'homme', coiffe: 'calotte', coiffeC: '#b5703a', haut: '#a98a5e', objets: ['semence'], travail: 'semer' },
  vigneron: { nom: 'Vigneron', famille: 'La terre', niveau: 3, sexe: 'homme', coiffe: 'feutre', coiffeC: '#6b3a5c', haut: '#c7a878', tablier: '#8a5a78', objets: ['hotte_raisin'], travail: 'cueillir' },
  apiculteur: { nom: 'Apiculteur', famille: 'La terre', niveau: 3, sexe: 'homme', coiffe: 'filet', haut: LIN, bas: '#cdbf9c', objets: ['enfumoir'] },
  berger: { nom: 'Berger', famille: 'La terre', niveau: 1, sexe: 'homme', coiffe: 'capuchon', coiffeC: '#86694c', capuche: '#86694c', cape: '#ddd0b2', fourrure: 'claire', objets: ['houlette'] },
  vachere: { nom: 'Vachère', famille: 'La terre', niveau: 2, sexe: 'femme', coiffe: 'coiffe', coiffeC: LIN, haut: '#a85a48', tablier: LIN, objets: ['joug'], travail: 'traire' },
  fermiere: { nom: 'Fermière aux volailles', famille: 'La terre', niveau: 2, sexe: 'femme', coiffe: 'paille', ruban: '#7a5a8a', haut: '#5a7fa0', tablier: '#e2c98c', objets: ['poule'] },

  bucheron: { nom: 'Bûcheron', famille: 'La forêt et la pierre', niveau: 2, sexe: 'homme', coiffe: 'bonnet', coiffeC: '#35665c', haut: '#a8573a', gilet: '#6b4a30', objets: ['hache'], travail: 'bucheronner' },
  scieur: { nom: 'Scieur de long', famille: 'La forêt et la pierre', niveau: 2, sexe: 'homme', coiffe: 'bandeau', coiffeC: '#4d7391', haut: '#d6bf90', bas: '#5b4a3c', gilet: '#b07a42', objets: ['scie'], travail: 'scier' },
  charbonnier: { nom: 'Charbonnier', famille: 'La forêt et la pierre', niveau: 1, sexe: 'homme', coiffe: 'capuchon', coiffeC: '#4b444c', capuche: '#4b444c', haut: '#5a5055', bas: '#453b3d', marques: ['suie'], objets: ['hotte_charbon'] },
  chasseur: { nom: 'Chasseur', famille: 'La forêt et la pierre', niveau: 3, sexe: 'homme', coiffe: 'beret', coiffeC: '#2f5a46', ruban: '#d9853a', haut: '#8a6a40', cape: '#2f5a46', marques: ['plumet'], objets: ['arc', 'carquois'] },
  carrier: { nom: 'Carrier', famille: 'La forêt et la pierre', niveau: 2, sexe: 'homme', coiffe: 'bandeau', coiffeC: '#b0503a', haut: '#b3a58d', bas: '#7d7264', marques: ['nu', 'poussiere'], objets: ['pic'], travail: 'piocher' },
  mineur: { nom: 'Mineur', famille: 'La forêt et la pierre', niveau: 2, sexe: 'homme', coiffe: 'lampe', coiffeC: '#5f4130', haut: '#6f7480', bas: '#4b4648', objets: ['pic', 'hotte_minerai'], travail: 'piocher' },
  tailleur_pierre: { nom: 'Tailleur de pierre', famille: 'La forêt et la pierre', niveau: 3, sexe: 'homme', coiffe: 'calotte', coiffeC: '#e4dac2', haut: '#7f93a8', tablier: '#9b7350', marques: ['poussiere'], objets: ['pierre'], travail: 'marteler' },

  charpentier: { nom: 'Charpentier', famille: 'Le bâtiment', niveau: 3, sexe: 'homme', coiffe: 'feutre', coiffeC: '#4f6a8c', haut: '#d2b782', tablier: CUIR, objets: ['planche', 'marteau'], travail: 'marteler' },
  macon: { nom: 'Maçon', famille: 'Le bâtiment', niveau: 3, sexe: 'homme', coiffe: 'bonnet', coiffeC: '#d8cbb0', haut: '#9c5b48', tablier: '#d8cdb6', marques: ['poussiere'], objets: ['auge'], travail: 'marteler' },
  couvreur: { nom: 'Couvreur', famille: 'Le bâtiment', niveau: 3, sexe: 'homme', coiffe: 'bandeau', coiffeC: '#2f5f8f', haut: '#8f8a5c', bas: '#5b4a3c', marques: ['corde'], objets: ['tuiles'], travail: 'marteler' },
  chaumier: { nom: 'Chaumier', famille: 'Le bâtiment', niveau: 2, sexe: 'homme', coiffe: 'capuchon', coiffeC: '#7a4a34', capuche: '#7a4a34', haut: '#a88a62', objets: ['gerbe'] },
  manoeuvre: { nom: 'Manœuvre', famille: 'Le bâtiment', niveau: 1, sexe: 'homme', coiffe: 'aucune', haut: '#b39c78', gilet: '#5f6d7d', objets: ['brouette'] },

  forgeron: { nom: 'Forgeron', famille: "L'atelier", niveau: 3, sexe: 'homme', coiffe: 'bandeau', coiffeC: '#3d2f33', haut: '#6f6468', tablier: '#5a3a28', marques: ['nu', 'bretelles'], objets: ['marteau', 'pince'], travail: 'marteler' },
  potier: { nom: 'Potier', famille: "L'atelier", niveau: 3, sexe: 'homme', coiffe: 'fichu', coiffeC: '#e0d2ae', haut: '#4f7f8a', tablier: '#b9704a', objets: ['pot'] },
  tisserande: { nom: 'Tisserande', famille: "L'atelier", niveau: 3, sexe: 'femme', coiffe: 'fichu', coiffeC: '#4a6fa0', haut: '#b0593f', tablier: LIN, objets: ['rouleaux'], travail: 'tisser' },
  tailleur: { nom: 'Tailleur', famille: "L'atelier", niveau: 4, sexe: 'homme', coiffe: 'calotte', coiffeC: '#7a3558', haut: '#4c6f9e', gilet: '#c9a24a', marques: ['metre'], objets: ['ciseaux'] },
  tanneur: { nom: 'Tanneur', famille: "L'atelier", niveau: 3, sexe: 'homme', coiffe: 'aucune', haut: '#8b6a4c', tablier: '#6b3f28', marques: ['nu'], objets: ['peau'] },
  tonnelier: { nom: 'Tonnelier', famille: "L'atelier", niveau: 3, sexe: 'homme', coiffe: 'bonnet', coiffeC: '#b5502f', haut: '#cdb68a', tablier: '#6d4a30', objets: ['tonneau'], travail: 'marteler' },
  verrier: { nom: 'Verrier', famille: "L'atelier", niveau: 4, sexe: 'homme', coiffe: 'feutre', coiffeC: '#c9a868', haut: '#e6dcc4', tablier: '#4f3a30', marques: ['nu'], objets: ['canne_verre'] },
  orfevre: { nom: 'Orfèvre', famille: "L'atelier", niveau: 5, sexe: 'homme', coiffe: 'calotte', coiffeC: '#3a2f58', haut: '#5a3a78', cape: '#42305e', fourrure: 'brune', objets: ['coupe'] },
  cirier: { nom: 'Cirier', famille: "L'atelier", niveau: 3, sexe: 'homme', coiffe: 'capuchon', coiffeC: '#c9a04a', capuche: '#c9a04a', haut: '#7b6a8a', tablier: '#e8d9a8', objets: ['chandelles'] },

  meunier: { nom: 'Meunier', famille: 'La bouche', niveau: 3, sexe: 'homme', coiffe: 'calotte', coiffeC: '#f3ecdb', haut: '#b7c2c8', tablier: '#f1e9d6', marques: ['farine'], objets: ['sac'] },
  boulanger: { nom: 'Boulanger', famille: 'La bouche', niveau: 3, sexe: 'homme', coiffe: 'toque', coiffeC: '#f7f1e3', haut: '#c98f6a', tablier: '#f3ecdc', marques: ['farine'], objets: ['pains'] },
  boucher: { nom: 'Boucher', famille: 'La bouche', niveau: 3, sexe: 'homme', coiffe: 'aucune', haut: '#8c3b34', tablier: '#efe4d2', marques: ['nu', 'sang'], objets: ['couperet'] },
  tavernier: { nom: 'Tavernier', famille: 'La bouche', niveau: 4, sexe: 'homme', coiffe: 'aucune', haut: '#2f6a62', gilet: '#7a3b2c', tablier: '#e9dfc6', objets: ['chopes'] },
  cuisiniere: { nom: 'Cuisinière', famille: 'La bouche', niveau: 3, sexe: 'femme', coiffe: 'toque', coiffeC: '#e9d9ae', haut: '#6f8fae', tablier: '#f1e8d2', objets: ['marmite'], travail: 'cuisiner' },
  pecheur: { nom: 'Pêcheur', famille: 'La bouche', niveau: 2, sexe: 'homme', coiffe: 'paille', ruban: '#2d5f7d', haut: '#36617d', bas: '#7b6a50', objets: ['canne_peche', 'bourriche'] },

  marchand: { nom: 'Marchand', famille: 'Le commerce et la route', niveau: 4, sexe: 'homme', coiffe: 'chaperon', coiffeC: '#c98f2c', haut: '#2f5f8c', cape: '#7a4a2c', objets: ['ballot', 'bourse'] },
  colporteur: { nom: 'Colporteur', famille: 'Le commerce et la route', niveau: 2, sexe: 'homme', coiffe: 'feutre', coiffeC: '#6d5138', haut: '#8f6a50', objets: ['colportage', 'canne'] },
  batelier: { nom: 'Batelier', famille: 'Le commerce et la route', niveau: 2, sexe: 'homme', coiffe: 'bonnet', coiffeC: '#2c4f7c', haut: '#efe6d0', second: '#3f6a9a', bas: '#4b5668', marques: ['rayures'], objets: ['gaffe'] },
  messager: { nom: 'Messager du seigneur', famille: 'Le commerce et la route', niveau: 5, sexe: 'homme', coiffe: 'beret', coiffeC: '#2857b4', haut: '#2857b4', second: '#f0bb35', cape: '#2857b4', ruban: '#f7e9c0', marques: ['livree', 'sacoche', 'plumet'], objets: ['lettre'] },
  pelerin: { nom: 'Pèlerin', famille: 'Le commerce et la route', niveau: 2, sexe: 'homme', coiffe: 'feutre', coiffeC: '#8b6a48', haut: '#8a7a66', cape: '#6f5238', robe: true, marques: ['coquille'], objets: ['bourdon'] },
  menestrel: { nom: 'Ménestrel', famille: 'Le commerce et la route', niveau: 4, sexe: 'homme', coiffe: 'beret', coiffeC: '#7a2f6a', ruban: '#f2d060', haut: '#c23f5a', second: '#efc44a', bas: '#5a3a78', marques: ['losanges', 'plumet'], objets: ['luth'], travail: 'jouer' },
  mendiant: { nom: 'Mendiant', famille: 'Le commerce et la route', niveau: 1, sexe: 'homme', age: 'vieillard', coiffe: 'aucune', haut: '#8c7f6a', cape: '#77694f', robe: true, marques: ['haillons'], objets: ['bol', 'canne'] },

  garde: { nom: 'Garde', famille: "L'ordre et le savoir", niveau: 4, sexe: 'homme', age: 'adulte', coiffe: 'casque', coiffeC: '#959aa5', haut: '#2857b4', second: '#f0bb35', marques: ['mailles', 'livree'], objets: ['lance'] },
  chevalier: { nom: 'Chevalier', famille: "L'ordre et le savoir", niveau: 7, sexe: 'homme', age: 'adulte', coiffe: 'heaume', coiffeC: '#aab0bc', ruban: '#c8352c', haut: '#959aa5', cape: '#8f1f2e', marques: ['plates', 'plumet'], objets: ['epee', 'ecu'] },
  bourgmestre: { nom: 'Bourgmestre', famille: "L'ordre et le savoir", niveau: 7, sexe: 'homme', coiffe: 'chaperon', coiffeC: '#7a1f2c', haut: '#8c2433', cape: '#8c2433', fourrure: 'brune', robe: true, marques: ['chaine'], objets: ['parchemin'] },
  scribe: { nom: 'Scribe', famille: "L'ordre et le savoir", niveau: 4, sexe: 'homme', coiffe: 'barrette', coiffeC: '#4a5a4c', haut: '#5f6f5c', robe: true, objets: ['livre', 'plume'] },
  medecin: { nom: 'Médecin apothicaire', famille: "L'ordre et le savoir", niveau: 6, sexe: 'homme', coiffe: 'barrette', coiffeC: '#8f2f34', haut: NOIR, cape: '#4a3f52', robe: true, marques: ['sacoche'], objets: ['fioles'] },
  moine: { nom: 'Moine', famille: "L'ordre et le savoir", niveau: 2, sexe: 'homme', coiffe: 'aucune', haut: '#7f593b', capuche: '#7f593b', robe: true, marques: ['corde'], objets: ['chapelet'] },
  pretre: { nom: 'Prêtre', famille: "L'ordre et le savoir", niveau: 5, sexe: 'homme', coiffe: 'aucune', haut: '#f0e8d6', second: '#8a2f7a', robe: true, marques: ['etole', 'croix'], objets: ['livre'] },
  nonne: { nom: 'Nonne', famille: "L'ordre et le savoir", niveau: 3, sexe: 'femme', coiffe: 'cornette', coiffeC: NOIR, haut: '#463d4b', robe: true, marques: ['guimpe'], objets: ['chapelet'] },

  enfant: { nom: 'Enfant', famille: 'La maison', niveau: 2, age: 'enfant', coiffe: 'aucune', objets: ['cerceau'] },
  vieillard: { nom: 'Vieillard', famille: 'La maison', niveau: 2, sexe: 'homme', age: 'vieillard', coiffe: 'aucune', haut: '#7d7f92', objets: ['canne'] },
  servante: { nom: 'Servante', famille: 'La maison', niveau: 3, sexe: 'femme', coiffe: 'coiffe', coiffeC: LIN, haut: '#51688a', tablier: '#f1e8d2', objets: ['linge'] },

  bourgeois: { nom: 'Bourgeois', famille: 'Les rangs', niveau: 6, sexe: 'homme', coiffe: 'chaperon', coiffeC: '#24497a', haut: '#255a55', cape: '#24497a', fourrure: 'brune', objets: ['bourse'] },
  bourgeoise: { nom: 'Bourgeoise', famille: 'Les rangs', niveau: 6, sexe: 'femme', coiffe: 'voile', coiffeC: '#f0e6d0', haut: '#a8503a', cape: '#c08a3a', fourrure: 'brune', objets: ['bourse'] },
  dame: { nom: 'Dame', famille: 'Les rangs', niveau: 8, sexe: 'femme', coiffe: 'touret', coiffeC: '#a83a72', haut: '#a83a72', cape: '#6b2a66', fourrure: 'claire', marques: ['chaine'], objets: ['eventail'] },
  noble: { nom: 'Noble', famille: 'Les rangs', niveau: 8, sexe: 'homme', coiffe: 'beret', coiffeC: '#1f3f86', ruban: '#f7f0df', haut: '#3a5fa8', cape: '#1f3f86', fourrure: 'claire', marques: ['chaine', 'plumet'], objets: ['epee'] },
  seigneur: { nom: 'Seigneur', famille: 'Les rangs', niveau: 9, sexe: 'homme', coiffe: 'couronne', coiffeC: '#a01c2c', haut: '#a01c2c', cape: '#a01c2c', fourrure: 'claire', robe: true, marques: ['chaine', 'hermine'], objets: ['epee'] },

  // Chapitre 4. Même nom que le métier. Tous ont un tablier : c'est lui que porte le joueur, sans l'accessoire.
  cuisinier: { nom: 'Cuisinier', famille: 'La bouche', niveau: 3, sexe: 'homme', coiffe: 'toque', coiffeC: '#f7f1e3', haut: '#8a3f58', tablier: '#f3ecdc', marques: ['nu'], objets: ['poelon'], travail: 'cuisiner' },
  chaufournier: { nom: 'Chaufournier', famille: 'La forêt et la pierre', niveau: 2, sexe: 'homme', coiffe: 'bandeau', coiffeC: '#f1ede2', haut: '#7d8794', bas: '#cfc9bd', tablier: '#f6f3ea', marques: ['farine'], objets: ['pelle_chaux'], travail: 'becher' },
  puisatier: { nom: 'Puisatier', famille: 'Le bâtiment', niveau: 2, sexe: 'homme', coiffe: 'bonnet', coiffeC: '#2f5f7d', haut: '#4a7f94', bas: '#5b5148', tablier: '#6d5a48', objets: ['corde_epaule', 'seau'], travail: 'becher' },
  charretier: { nom: 'Charretier', famille: 'Le commerce et la route', niveau: 2, sexe: 'homme', coiffe: 'feutre', coiffeC: '#5b4030', ruban: '#d9a640', haut: '#3f63a0', robe: true, tablier: '#c9b48a', objets: ['fouet'] },
  saunier: { nom: 'Saunier', famille: 'La bouche', niveau: 2, sexe: 'homme', coiffe: 'paille', ruban: '#f3ecdc', haut: '#a9cbd6', bas: '#e6dcc4', tablier: '#5f93a8', marques: ['nu'], objets: ['rateau_sel', 'sac_sel'], travail: 'becher' },
  cordier: { nom: 'Cordier', famille: "L'atelier", niveau: 2, sexe: 'homme', coiffe: 'bandeau', coiffeC: '#d9b25a', haut: '#76506f', tablier: '#c9ab76', objets: ['echeveau'], travail: 'tisser' },
  fileuse: { nom: 'Fileuse', famille: "L'atelier", niveau: 2, sexe: 'femme', coiffe: 'coiffe', coiffeC: LIN, haut: '#8a5f9a', tablier: '#d3dfe6', objets: ['quenouille', 'fuseau'], travail: 'tisser' },
  herboriste: { nom: 'Herboriste', famille: "L'ordre et le savoir", niveau: 3, sexe: 'homme', coiffe: 'capuchon', coiffeC: '#3f5a48', haut: '#6f5a86', tablier: '#a9b58a', objets: ['herbes', 'serpette'], travail: 'cueillir' },
  intendant: { nom: 'Intendant', famille: "L'ordre et le savoir", niveau: 5, sexe: 'homme', coiffe: 'chaperon', coiffeC: '#a5772f', haut: '#2f3f63', robe: true, tablier: '#5a4a3c', objets: ['registre', 'cles'] },

  tuilier: { nom: 'Tuilier briquetier', famille: "L'atelier", niveau: 2, sexe: 'homme', coiffe: 'calotte', coiffeC: '#b5452c', haut: '#dccba2', tablier: '#b5452c', marques: ['nu'], objets: ['moule_briques'] },
  terrassier: { nom: 'Terrassier', famille: 'Le bâtiment', niveau: 1, sexe: 'homme', coiffe: 'bonnet', coiffeC: '#c98a3a', haut: '#c7b48c', bas: '#6d5138', tablier: '#6d5138', marques: ['nu', 'bretelles'], objets: ['brouette_terre'], travail: 'becher' },
  marechal_ferrant: { nom: 'Maréchal-ferrant', famille: "L'atelier", niveau: 3, sexe: 'homme', coiffe: 'calotte', coiffeC: '#8f3f2c', haut: '#d8c8a2', tablier: '#9b6236', marques: ['nu', 'fendu'], objets: ['marteau', 'fer_cheval'], travail: 'marteler' },
  charron: { nom: 'Charron', famille: "L'atelier", niveau: 3, sexe: 'homme', coiffe: 'bonnet', coiffeC: '#a8432f', haut: '#4f7a78', tablier: '#c08a4a', objets: ['roue'], travail: 'marteler' },
  bourrelier: { nom: 'Bourrelier sellier', famille: "L'atelier", niveau: 3, sexe: 'homme', coiffe: 'beret', coiffeC: '#3f5480', haut: '#50688f', tablier: '#a5652f', objets: ['collier'] },
  armurier: { nom: 'Armurier', famille: "L'atelier", niveau: 5, sexe: 'homme', coiffe: 'bandeau', coiffeC: '#c23f35', haut: '#8b909a', tablier: '#322c33', marques: ['nu'], objets: ['marteau', 'gantelet'], travail: 'marteler' },
  soigneur: { nom: 'Soigneur', famille: "L'ordre et le savoir", niveau: 3, sexe: 'homme', coiffe: 'calotte', coiffeC: LIN, haut: '#4f9088', tablier: LIN, objets: ['besace', 'bandes'] },
  transporteur: { nom: 'Transporteur', famille: 'Le commerce et la route', niveau: 1, sexe: 'homme', coiffe: 'bandeau', coiffeC: '#b4532e', haut: '#6f7f8a', bas: '#5b4a3a', tablier: '#8a8a4a', marques: ['bretelles'], objets: ['crochets'] },
  // Chapitre 5 : ceux que le village fait vivre.
  barbier: { nom: 'Barbier', famille: "L'ordre et le savoir", niveau: 3, sexe: 'homme', coiffe: 'calotte', coiffeC: '#a8443c', haut: '#5b7f9a', tablier: '#dfe8ea', objets: ['bandes'] },
  boutiquier: { nom: 'Boutiquier', famille: 'Le commerce et la route', niveau: 4, sexe: 'homme', coiffe: 'chaperon', coiffeC: '#4a7a4a', haut: '#a5772f', tablier: '#7fa07a', objets: ['bourse', 'cles'] },
  banquier: { nom: 'Banquier', famille: 'Le commerce et la route', niveau: 6, sexe: 'homme', coiffe: 'chaperon', coiffeC: '#5a2f45', haut: '#33424f', robe: true, tablier: '#8a5a33', objets: ['bourse', 'registre'] },
} as const satisfies Record<string, FicheRole>;

export type Role = keyof typeof ROLES;
export const IDS_ROLES = Object.keys(ROLES) as Role[];
/** Les métiers venus au chapitre 4 et après. À part : le hasard des habitants (`habitant`) ne tire que parmi les soixante premiers, pour ne changer personne. */
export const NOUVEAUX_ROLES: ReadonlySet<Role> = new Set<Role>(['cuisinier', 'chaufournier', 'puisatier', 'charretier', 'saunier', 'cordier', 'fileuse', 'herboriste', 'intendant', 'tuilier', 'terrassier', 'marechal_ferrant', 'charron', 'bourrelier', 'armurier', 'soigneur', 'transporteur', 'barbier', 'boutiquier', 'banquier']);
export const fiche = (role: Role): FicheRole => ROLES[role];
