import { describe, expect, it } from 'vitest';
import { ficheExterieur } from '../../src/donnees/exterieur';
import { MEUBLES } from '../../src/donnees/meubles';
import { RECETTES_EXTERIEUR } from '../../src/donnees/recettes';
import type { EtatJeu } from '../../src/jeu/contrat';
import { ficheDe } from '../../src/jeu/interface/fiches';
import { lireFile } from '../../src/jeu/interface/file';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import { ABRIS, RECETTES_OBJETS } from '../../src/simulation/donnees/chantiers';
import { nomEtape, phraseOuvrage } from '../../src/simulation/libelles';
import { avec, brancher, ok } from './joueur';

/** Signalé par le créateur : « Bâtir : bouleau », trois fois, et « Travaille à un ouvrage ». */
brancher();
S.lecturesSeveres(true);
const vide = M.etatInitial();
const dehors = (type: string) => ({ id: 'x', genre: 'exterieur' as const, type });

describe('le verbe suit la nature de l’ouvrage', () => {
  it('dans une liste, et dans une phrase', () => {
    const dit = (c: Parameters<typeof S.direOuvrage>[1]): [string, string] => [S.direOuvrage(vide, c), phraseOuvrage(vide, c, 'batir')];
    expect(dit(dehors('bouleau'))).toEqual(['Planter : bouleau', 'plante un bouleau']);
    expect(dit(dehors('roses'))).toEqual(['Planter : roses', 'plante des roses']);
    expect(dit(dehors('lavande'))).toEqual(['Planter : lavande', 'plante de la lavande']);
    expect(dit({ id: 'x', genre: 'trace', type: 'trace/haie' })).toEqual(['Planter : haie', 'plante une haie']);
    expect(dit({ id: 'x', genre: 'trace', type: 'haie' })).toEqual(['Planter : haie', 'plante une haie']);
    expect(dit(dehors('puits'))).toEqual(['Creuser : puits', 'creuse un puits']);
    expect(dit({ id: 'x', genre: 'roche', type: 'roche/galerie' })).toEqual(['Creuser : galerie de mine', 'creuse une galerie de mine']);
    expect(dit(dehors('epouvantail'))).toEqual(['Fabriquer : épouvantail', 'fabrique un épouvantail']);
    expect(dit({ id: 'x', genre: 'meuble', type: 'bougie' })).toEqual(['Fabriquer : bougie', 'fabrique une bougie']);
    expect(dit({ id: 'x', genre: 'meuble', type: 'souche' })).toEqual(['Tailler : souche', 'taille une souche']);
    expect(dit(dehors('hutte_branches'))).toEqual(['Bâtir : hutte de branches', 'bâtit une hutte de branches']);
    expect(dit({ id: 'x', genre: 'meuble', type: 'foyer' })).toEqual(['Bâtir : foyer', 'bâtit un foyer']);
    expect(dit({ id: 'x', genre: 'mur', type: 'mur/mur/bois' })[1]).toBe('bâtit un mur');
    expect(dit({ id: 'x', genre: 'maison' })).toEqual(['Bâtir : maison', 'bâtit une maison']);
    expect(phraseOuvrage(vide, dehors('bouleau'), 'apporter_materiaux')).toBe('porte de quoi planter un bouleau');
    expect(phraseOuvrage(vide, { id: 'x', genre: 'meuble', type: 'table_bois' }, 'poser')).toBe('met en place une table en bois');
    expect(nomEtape({ ...dehors('bouleau'), etape: 'ouvrage' })).toBe('Plantation');
    expect(nomEtape({ id: 'x', genre: 'maison', etape: 'murs' } as never)).not.toBe('Plantation');
  });
  it('tout arbre, haie ou fleur se plante, et aucun meuble', () => {
    for (const t of Object.keys(RECETTES_EXTERIEUR)) {
      const f = ficheExterieur(t)!;
      if ((f.categorie === 'arbre' || f.categorie === 'fleurs' || t === 'haie') && t !== 'rocher') expect([t, S.actionDe({ genre: f.mode === 'trace' ? 'trace' : 'exterieur', type: t })]).toEqual([t, 'planter']);
    }
    for (const t of Object.keys(MEUBLES)) expect(S.actionDe({ genre: 'meuble', type: t }), t).not.toBe('planter');
  });
  it('chaque ouvrage du jeu a son verbe, relu un par un', () => {
    const attendus: Record<string, string> = {
      Planter: 'chene arbre_bleu buisson massif_fleurs haie bouleau sapin hetre pin saule pommier cerisier olivier fougere herbes_hautes roseaux potager bac_fleurs roses lavande tulipes marguerites tournesols coquelicots bordure_fleurs rang_vigne',
      Creuser: 'puits puits_fortune',
      Accueillir: 'chat chien',
      Poser: 'tas_or plante_pot vase_fleurs rocher statue lampadaire',
      Tailler: 'souche buche billot buste pierre_gravee pierre_souvenir',
      Peindre: 'portrait',
      Monter: 'etal meule_foin meule_charbon meule_briques',
      Aménager: 'route_terre route_gravier route_pavee tas_pierres tas_sable parc_minerai aire_depot',
      Bâtir: 'poele poele_bon poele_beau poele_superbe foyer atre_pierre four_pain four_double fourneau_brique cuisiniere_pierre cheminee_tournebroche grande_cheminee cheminee_calcaire cuisine_marbre cave_voutee cloture_piquets muret_pierre palissade cloture_tressee grille_fer fontaine kiosque horloge_publique petite_serre grande_serre fumoir hutte_branches bucher aire_couverte depot_bois depot_pierre depot_marbre bas_fourneau four_fondeur appentis_charbon poulailler grenier_pilotis rucher_planches four_banal four_potier four_verrier moulin_eau moulin_vent pressoir',
      Fabriquer:
        'perche_peaux armoire_peaux armoire_apparat tapisserie banc_polisseur paillasse lit_bois coffre etagere table_bois chaise bougie lanterne tapis tapis_noue tapis_haute_laine tapis_apparat tonneau banc baquet lit_planches lit_sculpte panier armoire treteaux table_ciree tabouret banc_coussins tablette ecritoire bureau_simple comptoir seau bassine baignoire_bois torche chandelier ' +
        'lit_colonnes lit_rideaux lit_courtines baldaquin baldaquin_dore buffet commode cabinet_tiroirs armoire_marquetee armoire_joyaux table_ronde table_sculptee table_marquetee table_marbre table_banquet chaise_haut_dossier fauteuil canape fauteuil_brode trone bureau_casiers secretaire table_ecriture bureau_marbre cabinet_royal ' +
        'cuve_drap baignoire_cuivre baignoire_etain bain_pierre bassin_marbre lampe_huile candelabre torchere lustre lustre_diamants pot_cache bourse_cuir cassette coffre_serrure coffre_cloute coffre_fort coffre_fort_scelle armoire_forte tresor_royal casier_bois rangee_bois casier_pierre rangee_pierre casier_marbre rangee_marbre sacs_grain jarre caisse huche_pain saloir ratelier_outils garde_manger casier_vin coffre_grain cellier armoire_etoffes sechoir_herbes crochets_cheminee ' +
        'lits_superposes lits_superposes_bon lits_superposes_beau lits_superposes_superbe malle_basse malle_basse_bon malle_basse_beau malle_basse_superbe banc_coffre banc_coffre_bon banc_coffre_beau banc_coffre_superbe paravent paravent_bon paravent_beau paravent_superbe panier_chat panier_chat_bon panier_chat_beau panier_chat_superbe poulie poulie_bon poulie_beau poulie_superbe lanterne_bon lanterne_beau lanterne_superbe presentoir_outils presentoir_armurier presentoir_table presentoir_ratelier ' +
        'sac_pieces tonneau_gros tonneau_robinet barre_viande couronne_viande cordes_viande table_fromages ratelier_barres ratelier_foin rouet egouttoir moule_chandelles table_couture ecrin_gemmes table_cuisine etabli_cuisine comptoir_cuisine plan_carrele pierre_eau comptoir_patissier comptoir_marbre office_royal balai_seau cruche_bols peau_bete trophee_chasse bois_cerf hure_sanglier peau_loup peau_ours cage_oiseau instrument miroir metier_tapisserie horloge armure harpe garde_feu chaudron_cuivre mortier_bronze pichets_etain vaisselier_etain evier_gres coutellerie_acier miroir_argent gueridon_marbre aiguiere_argent nef_or enclume soufflet_forge ' +
        'banc_jardin abreuvoir tonneaux_caisses charrette panneau pancarte_piquet pancarte_poteaux ecriteau_suspendu ardoise_chevalet plaque_bronze banderole enseigne torche_jardin brasero lanterne_jardin lanterne_murale fanions guirlande_lanternes ruche_paille ruche_tronc epouvantail meule_affuter babillard mangeoire cuve_tanneur chevalet_sciage grande_paillasse berceau meule_bras cuve_biere metier_tisser pupitre_copiste bibliotheque etabli_orfevre coffret_etoiles arbre_oiseaux oeuf_nid couronne_fete',
    };
    const du = new Map(Object.entries(attendus).flatMap(([verbe, ids]) => ids.split(' ').map((id) => [id, verbe] as const)));
    const dehorsTous = [...new Set([...Object.keys(RECETTES_EXTERIEUR), ...Object.keys(ABRIS), ...Object.keys(RECETTES_OBJETS)])];
    const tous = [...Object.keys(MEUBLES).map((t) => ({ genre: 'meuble' as const, type: t })), ...dehorsTous.map((t) => ({ genre: ficheExterieur(t)?.mode === 'trace' ? ('trace' as const) : ('exterieur' as const), type: t }))];
    // Un nouvel ouvrage ? Donne-lui son verbe ici, et dans `libelles.ts` s'il ne suit pas la règle.
    expect(tous.map((c) => [c.type, S.verbeOuvrage(c)])).toEqual(tous.map((c) => [c.type, du.get(c.type)]));
    expect([...du.keys()].filter((id) => !tous.some((c) => c.type === id))).toEqual([]);
  });
  it('chaque chose du jeu a le bon article', () => {
    const masculins = new Set(('abreuvoir appentis arbre armurier âtre babillard bac bain balai baldaquin banc baquet beau bon bas bassin berceau billot bouleau brasero bûcher buffet buisson bureau buste cabinet canapé candélabre casier cerisier chandelier chat chaudron chevalet ' +
      'chêne chien coffre coffret comptoir dépôt écriteau écrin établi œuf égouttoir épouvantail étal évier fauteuil fourneau four foyer fumoir garde grenier gros guéridon hêtre instrument kiosque lampadaire lit lustre massif métier miroir mortier moule moulin muret office olivier ' +
      'panier panneau paravent parc pin plan poêle pommier portrait pot potager poulailler pressoir puits pupitre rang râtelier rayonnage rocher rouet rucher sac saloir sapin saule séchoir seau secrétaire soufflet tabouret tapis tas tonneau trésor trône trophée vaisselier vase').split(' '));
    const types = new Set([...Object.keys(RECETTES_EXTERIEUR), ...Object.keys(ABRIS), ...Object.keys(RECETTES_OBJETS)]);
    const noms = [...Object.values(MEUBLES).map((f) => f.nom), ...[...types].flatMap((t) => ficheExterieur(t)?.nom ?? [])];
    // Un nouveau nom ? Range son premier mot ici, ou parmi les féminins et les pluriels de `libelles.ts`.
    const inconnus = noms.filter((n) => S.avecUn(n).startsWith('un ') && !masculins.has(n.toLowerCase().split(/[ -]/)[0]!));
    expect(inconnus).toEqual([]);
    expect(noms.filter((n) => !S.avecUn(n).startsWith('un ') && masculins.has(n.toLowerCase().split(/[ -]/)[0]!))).toEqual([]);
  });
});

describe('à l’écran', { timeout: 60_000 }, () => {
  it('trois bouleaux à planter se plantent, et la ligne du moment nomme l’ouvrage', () => {
    const { e: depart, d } = avec();
    let e: EtatJeu = depart;
    const ids: string[] = [];
    for (const i of [0, 1, 2]) {
      e = ok(M.poserExterieur(e, { type: 'bouleau', point: { x: d.x + 14 + i * 5, y: d.y + 12 } })).etat;
      ids.push(e.exterieurs.at(-1)!.id);
    }
    const s = e.simulation!;
    e = { ...e, simulation: { ...s, stocks: s.stocks.map((x, i) => (i ? x : { ...x, contenu: { ...x.contenu, bois: 40, graines_plants: 40 } })) } };
    e = S.avancer(e, 0.02);
    // Le bouton de sa fiche, tant qu'on ne l'a pas demandé.
    expect(JSON.stringify(ficheDe(e, { exterieurId: ids[2]! }))).toContain('Planter');
    for (const id of ids) e = ok(S.ordonner(e, S.ID_JOUEUR, { genre: 'chantier', chantierId: id }, { file: true })).etat;
    const f = lireFile(e)!;
    expect([...(f.maintenant.suivi ? [f.maintenant.suivi] : []), ...f.ensuite].map((l) => l.nom)).toEqual(Array(3).fill('Planter : bouleau'));
    const vues = new Set<string>();
    for (let k = 0; k < 200 && !vues.has('Plante un bouleau'); k++) {
      e = S.avancer(e, 0.05);
      vues.add(S.gens(e).find((g) => g.id === S.ID_JOUEUR)!.phrase);
    }
    expect([...vues]).toContain('Porte de quoi planter un bouleau');
    expect([...vues]).toContain('Plante un bouleau');
    expect([...vues].some((p) => /ouvrage|chantier/.test(p))).toBe(false);
  });
});
