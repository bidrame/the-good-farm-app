import type { Donnees } from '../data/useDonnees'
import type { NomTable } from '../data/fileAttente'
import { repartition, totalCharge } from '../lib/calculs/ramassage'
import { plateauxComplets } from '../lib/calculs/oeufs'
import { formatFCFA } from '../lib/format'
import { MODES } from './pages/ClientFiche'

/** Une saisie quelconque (vente, dépense, paiement, ponte, livraison du bus, recomptage d'une bande) mise à plat pour l'historique et la corbeille. */
export type LigneJournal = {
  table: NomTable
  id: string
  date: string
  genre: 'vente' | 'depense' | 'paiement' | 'ponte' | 'livraison' | 'recomptage'
  titre: string
  detail: string
  client_id: string | null
  produit_id: string | null
  auteur: string
  supprime_le?: string | null
  /** Pour les totaux de l'historique : francs (ventes, dépenses, paiements) ou œufs (ponte). */
  montant?: number
  oeufs?: number
  /** Plateaux chargés dans le bus (livraisons). */
  plateaux?: number
}

export function journal(d: Donnees): LigneJournal[] {
  const nom = <T extends { id: string; nom: string }>(liste: T[], id: string | null) => liste.find((x) => x.id === id)?.nom ?? ''
  const auteur = (uid?: string) => (uid ? d.profils.find((p) => p.id === uid)?.prenom ?? '?' : 'Import')
  return [
    ...d.transactions.map((t) => ({
      table: 'transactions' as const, id: t.id, date: t.date, genre: t.type, client_id: t.client_id, produit_id: t.produit_id,
      titre: `${nom(d.produits, t.produit_id)}${t.client_id ? ` · ${nom(d.clients, t.client_id)}` : ''}`,
      detail: `${t.quantite} × ${formatFCFA(t.prix_unitaire)} = ${formatFCFA(t.montant)}${t.type === 'vente' && t.montant_paye < t.montant ? ` (reste ${formatFCFA(t.montant - t.montant_paye)})` : ''}`,
      auteur: auteur(t.cree_par), supprime_le: t.supprime_le, montant: t.montant,
    })),
    ...d.paiements.map((p) => ({
      table: 'paiements' as const, id: p.id, date: p.date, genre: 'paiement' as const, client_id: p.client_id, produit_id: null,
      titre: `${p.sens === 'fournisseur' ? 'Paiement fournisseur' : 'Paiement'} · ${nom(d.clients, p.client_id)}`, detail: `${formatFCFA(p.montant)} (${MODES.find((m) => m[0] === p.mode)?.[1]})`,
      auteur: auteur(p.cree_par), supprime_le: p.supprime_le, montant: p.montant,
    })),
    ...d.ponte.map((p) => ({
      table: 'ponte' as const, id: p.id, date: p.date, genre: 'ponte' as const, client_id: null, produit_id: null,
      titre: `Ponte · ${nom(d.bandes, p.bande_id)}`, detail: [`${p.oeufs_collectes} œufs`, p.oeufs_perdus ? `${p.oeufs_perdus} cassé${p.oeufs_perdus > 1 ? 's' : ''}` : '', p.mortalite ? `${p.mortalite} poule${p.mortalite > 1 ? 's' : ''} morte${p.mortalite > 1 ? 's' : ''}` : '', p.aliment_kg != null ? `${p.aliment_kg} kg d’aliment` : ''].filter(Boolean).join(' · '),
      auteur: auteur(p.cree_par), supprime_le: p.supprime_le, oeufs: p.oeufs_collectes,
    })),
    ...d.ramassages.map((r) => {
      const charges = plateauxComplets(totalCharge(r))
      const { repartis, reste } = repartition(r)
      return {
        table: 'ramassages' as const, id: r.id, date: r.date, genre: 'livraison' as const, client_id: null, produit_id: null,
        titre: 'Livraison du bus',
        detail: `${charges} plateau${charges > 1 ? 'x' : ''} chargé${charges > 1 ? 's' : ''} · ${reste > 0 ? `${repartis} répartis, reste ${reste}` : 'tout réparti'}`,
        auteur: auteur(r.cree_par), supprime_le: r.supprime_le, plateaux: charges,
      }
    }),
    ...d.recensements.map((r) => ({
      table: 'recensements' as const, id: r.id, date: r.date, genre: 'recomptage' as const, client_id: null, produit_id: null,
      titre: `Recomptage · ${nom(d.bandes, r.bande_id)}`, detail: `${r.effectif.toLocaleString('fr-FR')} poules comptées`,
      auteur: auteur(r.cree_par), supprime_le: r.supprime_le,
    })),
  ].sort((a, b) => b.date.localeCompare(a.date))
}
