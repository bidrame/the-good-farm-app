import { useState } from 'react'
import { IconSearch, IconX } from '@tabler/icons-react'
import { Link } from 'react-router-dom'
import { useDonnees } from '../../data/useDonnees'
import { cleNom } from '../../lib/calculs/doublons'
import { soldesClients } from '../../lib/calculs/credits'
import { formatFCFA } from '../../lib/format'
import type { Genre } from '../icones'
import { Pastille } from './Pastille'

/** Pages de l'appli, avec les mots qu'on tape pour les trouver. */
const PAGES: { vers: string; titre: string; genre: Genre; mots: string }[] = [
  { vers: '/stock', titre: 'Stock d’œufs', genre: 'stock', mots: 'stock magasin plateaux calibre gros moyen petit oeufs' },
  { vers: '/livraison', titre: 'Livraison', genre: 'ramassage', mots: 'livraison bus camion charger repartir clients' },
  { vers: '/ponte', titre: 'Ponte du jour', genre: 'ponte', mots: 'ponte ramassage oeufs box saisir aliment morts' },
  { vers: '/saisir', titre: 'Saisir une vente', genre: 'vente', mots: 'vente vendre saisir' },
  { vers: '/saisir?type=depense', titre: 'Saisir une dépense', genre: 'depense', mots: 'depense achat payer saisir' },
  { vers: '/caisse', titre: 'Caisse du mois', genre: 'paiement', mots: 'caisse argent encaisse depense reste marge resultat mois' },
  { vers: '/clients', titre: 'Clients et crédits', genre: 'client', mots: 'clients credits doit dette paiement' },
  { vers: '/fournisseurs', titre: 'Fournisseurs et dettes', genre: 'fournisseur', mots: 'fournisseurs dettes payer' },
  { vers: '/bandes', titre: 'Bandes', genre: 'bande', mots: 'bandes poules box ouvriers calibre effectif reforme' },
  { vers: '/aliment', titre: 'Aliment', genre: 'aliment', mots: 'aliment sacs stock consommation commander' },
  { vers: '/couts', titre: 'Prix de revient', genre: 'couts', mots: 'prix revient cout plateau marge' },
  { vers: '/rapports', titre: 'Rapports', genre: 'rapports', mots: 'rapports bilan graphique' },
  { vers: '/historique', titre: 'Historique', genre: 'historique', mots: 'historique saisies modifier supprimer' },
  { vers: '/alertes', titre: 'Alertes', genre: 'alerte', mots: 'alertes notifications' },
  { vers: '/export', titre: 'Export Excel', genre: 'export', mots: 'export excel sauvegarde' },
  { vers: '/reglages', titre: 'Réglages', genre: 'reglages', mots: 'reglages produits ouvriers inventaire seuils' },
]
const MAX = 8

type Resultat = { cle: string; vers: string; titre: string; detail?: string; genre: Genre }

/** Une seule barre pour trouver un client, un fournisseur, une bande ou une page, sans connaître les menus. */
export function Recherche() {
  const { clients, transactions, paiements, bandes } = useDonnees()
  const [texte, setTexte] = useState('')
  const q = cleNom(texte)
  let resultats: Resultat[] = []
  if (q.length >= 2) {
    const soldes = new Map(soldesClients(clients, transactions, paiements).map((s) => [s.client.id, s.solde]))
    const personnes = clients.filter((c) => !c.supprime_le && cleNom(c.nom).includes(q)).flatMap((c): Resultat[] => {
      const achete = transactions.some((t) => !t.supprime_le && t.client_id === c.id && t.type === 'vente')
      const fournit = transactions.some((t) => !t.supprime_le && t.client_id === c.id && t.type === 'depense')
      const solde = soldes.get(c.id) ?? 0
      const r: Resultat[] = []
      if (achete || !fournit)
        r.push({ cle: `c-${c.id}`, vers: `/clients/${c.id}`, titre: c.nom, genre: 'client', detail: solde > 0 ? `client · doit ${formatFCFA(solde)}` : 'client' })
      if (fournit) r.push({ cle: `f-${c.id}`, vers: `/fournisseurs/${c.id}`, titre: c.nom, genre: 'fournisseur', detail: 'fournisseur' })
      return r
    })
    // Les bandes seulement quand on les cherche vraiment (« ban… », « box 2 », un numéro) : sinon « ba » les sortirait toutes avant Babacar.
    const chercheBande = /^(ban|box)|\d/.test(q)
    const lesBandes = bandes.filter((b) => chercheBande && !b.supprime_le && cleNom(`${b.nom} box ${b.box}`).includes(q))
      .map((b): Resultat => ({ cle: `b-${b.id}`, vers: `/bandes/${b.id}`, titre: b.nom, genre: 'bande', detail: `box ${b.box}${b.date_reforme ? ' · réformée' : ''}` }))
    const pages = PAGES.filter((p) => cleNom(`${p.titre} ${p.mots}`).split(' ').some((m) => m.startsWith(q)) || cleNom(p.titre).includes(q))
      .map((p): Resultat => ({ cle: p.vers, vers: p.vers, titre: p.titre, genre: p.genre }))
    resultats = [...personnes, ...pages, ...lesBandes].slice(0, MAX)
  }

  return (
    <div className="recherche" role="search">
      <label className="champ-recherche">
        <IconSearch size={20} aria-hidden="true" />
        <input type="search" value={texte} onChange={(e) => setTexte(e.target.value)} placeholder="Chercher un client, une page…" aria-label="Chercher" autoComplete="off" />
        {texte && <button type="button" className="effacer" onClick={() => setTexte('')} aria-label="Effacer la recherche"><IconX size={18} /></button>}
      </label>
      {q.length >= 2 && (
        <ul className="resultats" aria-label="Résultats">
          {resultats.length === 0 && <li className="discret aucun">Rien ne correspond à « {texte.trim()} ».</li>}
          {resultats.map((r) => (
            <li key={r.cle}>
              <Link to={r.vers}>
                <Pastille genre={r.genre} petite />
                <span><strong>{r.titre}</strong>{r.detail && <span className="discret"> · {r.detail}</span>}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
