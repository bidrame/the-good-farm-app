import { IconChevronRight } from '@tabler/icons-react'
import { Link } from 'react-router-dom'
import { useDonnees } from '../../data/useDonnees'
import { tresorerieMois } from '../../lib/calculs/bilans'
import { moyenneCouts, prixDeRevient, produitsExclus } from '../../lib/calculs/couts'
import { soldesClients } from '../../lib/calculs/credits'
import { aujourdhui, formatFCFA } from '../../lib/format'
import { Pastille } from '../composants/Pastille'
import type { Genre } from '../icones'
import { totalAPayer } from './Caisse'

type Lien = [string, Genre, string, string]

/** Trois rubriques plutôt qu'une longue liste : on retrouve une page par ce qu'elle concerne. L'argent d'abord. */
export const RUBRIQUES: [string, Lien[]][] = [
  ['L’argent', [
    ['/caisse', 'paiement', 'Caisse du mois', 'Encaissé, dépensé, marge'],
    ['/ventes', 'vente', 'Ventes et dépenses', 'La liste, les totaux, facturer des ventes'],
    ['/clients', 'client', 'Clients et crédits', 'Qui doit combien, paiements, rappels'],
    ['/fournisseurs', 'fournisseur', 'Fournisseurs et dettes', 'Ce qu’il reste à payer, depuis quand'],
    ['/factures', 'facture', 'Factures', 'Factures avec NINEA, cachet et signature'],
    ['/couts', 'couts', 'Prix de revient', 'Ce que coûte un plateau, sur 3 mois'],
    ['/rapports', 'rapports', 'Rapports', 'Bilans, produits, clients, dépenses'],
  ]],
  ['La ferme', [
    ['/bandes', 'bande', 'Bandes', 'Effectifs, âge, réforme'],
    ['/stock', 'stock', 'Stock d’œufs', 'Le magasin jour par jour, par box et calibre'],
    ['/aliment', 'aliment', 'Aliment', 'Stock de sacs, consommation, alerte avant rupture'],
  ]],
  ['Outils', [
    ['/historique', 'historique', 'Historique', 'Toutes les saisies, pour corriger ou supprimer'],
    ['/corbeille', 'corbeille', 'Corbeille', 'Restaurer une saisie supprimée'],
    ['/export', 'export', 'Export Excel', 'Sauvegarde et partage'],
    ['/reglages', 'reglages', 'Réglages', 'Boxes, produits, ouvriers, courbe de ponte'],
  ]],
]

/** Le chiffre clé de chaque page d'argent, lisible sans l'ouvrir. */
function useChiffresArgent(): Record<string, { valeur: string; classe?: string }> {
  const { transactions, paiements, clients, produits, ponte, reglages } = useDonnees()
  const ref = aujourdhui()
  const caisse = tresorerieMois(transactions, paiements, ref.slice(0, 7))
  const reste = caisse.entre - caisse.sorti
  const onVousDoit = soldesClients(clients, transactions, paiements).filter((s) => s.solde > 0).reduce((t, s) => t + s.solde, 0)
  const vousDevez = totalAPayer({ clients, transactions, paiements }, ref)
  const couts = moyenneCouts(prixDeRevient({ transactions, pontes: ponte, produits, exclus: produitsExclus(produits, reglages[0]?.couts_exclus) }, ref, 3))
  return {
    '/caisse': { valeur: formatFCFA(reste), classe: reste < 0 ? 'sortie' : 'entree' },
    '/clients': { valeur: formatFCFA(onVousDoit), classe: onVousDoit > 0 ? 'du' : undefined },
    '/fournisseurs': { valeur: formatFCFA(vousDevez), classe: vousDevez > 0 ? 'du' : undefined },
    ...(couts ? { '/couts': { valeur: `${formatFCFA(couts.coutPlateau)} / plateau` } } : {}),
  }
}

export function Plus() {
  const chiffres = useChiffresArgent()
  return (
    <main>
      <h1>Plus</h1>
      {RUBRIQUES.map(([rubrique, liens]) => (
        <section key={rubrique} aria-label={rubrique} className={rubrique === 'L’argent' ? 'rubrique-argent' : undefined}>
          <h2>{rubrique}</h2>
          {liens.map(([vers, genre, titre, detail]) => (
            <Link key={vers} to={vers} className="carte lien-carte">
              <Pastille genre={genre} />
              <span className="lien-texte">
                <strong>{titre}</strong>
                <span className="discret" style={{ display: 'block' }}>{detail}</span>
              </span>
              {chiffres[vers] && <strong className={`chiffre-lien ${chiffres[vers].classe ?? ''}`} data-testid={`chiffre-${vers.slice(1)}`}>{chiffres[vers].valeur}</strong>}
              <IconChevronRight className="chevron" size={20} aria-hidden="true" />
            </Link>
          ))}
        </section>
      ))}
    </main>
  )
}
