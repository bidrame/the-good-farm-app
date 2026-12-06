/** Date métier au format YYYY-MM-DD, jamais un objet Date (pas de décalage de fuseau). */
export type DateISO = string

export type TypeTx = 'vente' | 'depense'

export interface Audit {
  cree_le?: string
  cree_par?: string
  modifie_le?: string
  modifie_par?: string
  supprime_le?: string | null
}

export interface Client extends Audit {
  id: string
  nom: string
  telephone?: string | null
  notes?: string | null
  /** Nom complet à imprimer sur les factures (sinon le nom court). */
  nom_facture?: string | null
}

export type Unite = 'plaque' | 'unite' | 'kg' | 'forfait' | 'autre'

export interface Produit extends Audit {
  id: string
  nom: string
  type: TypeTx
  unite: Unite
  actif: boolean
}

export interface Transaction extends Audit {
  id: string
  date: DateISO
  type: TypeTx
  client_id: string | null
  produit_id: string
  prix_unitaire: number
  quantite: number
  montant: number
  montant_paye: number
  /** Ventes d'œufs : nombre d'œufs par unité vendue (30 = plateau). Absent = 30. */
  oeufs_par_unite?: number | null
  /** Ventes d'œufs : calibre vendu (absent = non précisé). */
  calibre?: Calibre | null
  observation?: string | null
}

export type ModePaiement = 'especes' | 'wave' | 'orange_money' | 'virement' | 'autre'

export interface Paiement extends Audit {
  id: string
  /** Client ou fournisseur (même table). */
  client_id: string
  /** Absent = paiement reçu d'un client. */
  sens?: 'client' | 'fournisseur'
  date: DateISO
  montant: number
  mode: ModePaiement
  observation?: string | null
}

export interface Ouvrier extends Audit {
  id: string
  nom: string
  actif: boolean
}

/** Numéro de box (1, 2, 3…) : la ferme peut en ajouter. */
export type Box = number

/** Un box de la ferme et l'ouvrier qui s'en occupe (il reste quand les bandes changent). */
export type Calibre = 'petit' | 'moyen' | 'gros'

export interface BoxFerme {
  numero: Box
  ouvrier_id: string | null
  /** Calibre des œufs du box, choisi à la main (toute la bande pond à peu près pareil). */
  calibre?: Calibre | null
}

export interface Bande extends Audit {
  id: string
  nom: string
  box: Box
  ouvrier_id: string | null
  date_naissance: DateISO
  effectif_initial: number
  date_reforme: DateISO | null
  observations?: string | null
  /** Effectif initial compté pour de bon (sinon il est estimé d'après la ponte). */
  effectif_verifie?: boolean
}

/** Recomptage des poules d'une bande : l'effectif repart de ce nombre le lendemain. */
export interface Recensement extends Audit {
  id: string
  bande_id: string
  date: DateISO
  effectif: number
  observation?: string | null
}

/** Morts constatées hors saisie de ponte. */
export interface Mortalite extends Audit {
  id: string
  bande_id: string
  date: DateISO
  nombre: number
  observation?: string | null
}

export interface LigneRamassage {
  /** 0 : chargement global au magasin (sinon numéro de box, anciens ramassages). */
  numero: Box
  /** Œufs attendus d'après la ponte saisie jusqu'à la veille. */
  theorique: number
  /** Œufs chargés en tout, y compris ceux ramassés le matin même. */
  charge: number
  /** Œufs de la collecte du matin du jour du passage : ils seront comptés le soir dans la ponte du jour. */
  matin?: number | null
  /** Calibre de ces œufs (une ligne par calibre) ; absent = non classé. */
  calibre?: Calibre | null
}

/** Plateaux du chargement vendus à un client ; la vente correspondante est `transaction_id`. */
export interface LigneRepartition {
  client_id: string
  calibre?: Calibre | null
  plateaux: number
  prix: number
  transaction_id: string
}

export interface Ramassage extends Audit {
  id: string
  /** Jour du passage de la voiture ; il emporte les œufs pondus de `du` à la veille de `date`. */
  date: DateISO
  du: DateISO
  lignes: LigneRamassage[]
  repartition?: LigneRepartition[] | null
  observation?: string | null
}

export interface Ponte extends Audit {
  id: string
  date: DateISO
  bande_id: string
  oeufs_collectes: number
  oeufs_perdus: number
  mortalite: number
  aliment_kg: number | null
  observation?: string | null
}

export interface Seuils {
  /** Baisse des œufs d'une bande (en %) par rapport à sa moyenne des 7 jours précédents. */
  baisse_pct: number
  /** Alerte de mortalité facultative : le suivi se fait d'abord sur les œufs du jour. */
  alerte_mortalite: boolean
  mortalite_pour_mille: number
  jours_sauvegarde: number
  jours_dette: number
}

export interface Conditionnement {
  nom: string
  oeufs: number
}

/** Inventaire de départ du stock d'œufs : compté le jour `date` (ponte et ventes de ce jour incluses). */
export interface StockDepart {
  date: DateISO
  oeufs: number
  /** Œufs comptés par calibre ; le reste de `oeufs` est « non classé ». */
  par_calibre?: Partial<Record<Calibre, number>> | null
}

/** Suivi du stock d'aliment des pondeuses. */
export interface ReglagesAliment {
  produit_ids?: string[] | null
  kg_par_sac?: number | null
  /** Sacs comptés au magasin le jour `date`. */
  stock?: { date: DateISO; sacs: number } | null
  jours_alerte?: number | null
}

export interface Reglages {
  courbe_attendue?: [number, number][] | null
  derniere_sauvegarde?: DateISO | null
  seuils?: Partial<Seuils> | null
  conditionnements?: Conditionnement[] | null
  stock_depart?: StockDepart | null
  boxes?: BoxFerme[] | null
  aliment?: ReglagesAliment | null
  /** Produits de dépense exclus du prix de revient des œufs. */
  couts_exclus?: string[] | null
  /** Produits de dépense comptés comme coûts directs dans la marge brute. */
  couts_directs?: string[] | null
  /** Identité imprimée sur les factures (NINEA, RCCM…) et signature du gérant. */
  facturation?: Facturation | null
}

/** Ce qui figure en tête et en pied des factures. Gardé dans la base, jamais dans le code. */
export interface Facturation {
  nom_commercial?: string | null
  sigle?: string | null
  /** Exploitant (entreprise individuelle) ou raison sociale. */
  exploitant?: string | null
  forme_juridique?: string | null
  activites?: string | null
  adresse?: string | null
  ville?: string | null
  /** Adresse courte gravée sur le cachet (sinon adresse – ville). */
  adresse_cachet?: string | null
  telephone?: string | null
  email?: string | null
  ninea?: string | null
  rccm?: string | null
  /** Nom et qualité de celui qui signe. */
  signataire?: string | null
  qualite_signataire?: string | null
  /** Image de la signature : SVG (texte) ou image en data URL. */
  signature?: string | null
  /** Encre du cachet (code couleur). */
  couleur_cachet?: string | null
  mention_tva?: string | null
  conditions?: string | null
  /** Échéance par défaut, en jours après la date de facture. */
  delai_jours?: number | null
  /** Afficher le logo de l'appli en tête de facture. */
  logo?: boolean | null
  /** Personnes qui établissent les factures, une par compte de l'appli (id du profil). */
  emetteurs?: Emetteur[] | null
}

export interface Emetteur {
  compte_id?: string | null
  nom?: string | null
  telephone?: string | null
}

export interface LigneFacture {
  designation: string
  quantite: number
  unite?: string | null
  prix_unitaire: number
  /** Vente d'origine, pour ne pas la facturer deux fois et suivre son paiement. */
  transaction_id?: string | null
}

export interface Facture extends Audit {
  id: string
  /** Donné par la base à l'enregistrement : absent tant que la facture attend l'envoi. */
  numero?: string | null
  date: DateISO
  echeance?: DateISO | null
  client_id: string
  lignes: LigneFacture[]
  montant: number
  observation?: string | null
  /** Nom et téléphone de celui qui a établi la facture, figés à la création. */
  emetteur?: Emetteur | null
  /** Nom du client imprimé sur la facture (figé à la création, corrigeable). */
  client_nom?: string | null
  /** Tampon « PAYÉ » apposé sur la facture. */
  tampon_paye?: boolean | null
}
