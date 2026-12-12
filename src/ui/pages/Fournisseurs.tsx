import { useState } from 'react'
import { NouvelleFiche } from '../composants/NouvelleFiche'
import { Link } from 'react-router-dom'
import { useDonnees } from '../../data/useDonnees'
import { cleNom } from '../../lib/calculs/doublons'
import { depensesSansFournisseur, dettesFournisseurs } from '../../lib/calculs/dettes'
import { aujourdhui, formatDate, formatFCFA } from '../../lib/format'
import type { Client, Transaction } from '../../lib/types'
import { EtatVide, Titre } from '../composants/Pastille'

export const depuisJours = (jours: number | null) => (jours == null ? '' : jours === 0 ? 'depuis aujourd’hui' : `depuis ${jours} jour${jours > 1 ? 's' : ''}`)

export function Fournisseurs() {
  const { clients, transactions, paiements, produits } = useDonnees()
  const [recherche, setRecherche] = useState('')
  const { lignes, total: totalFournisseurs } = dettesFournisseurs(clients, transactions, paiements, aujourdhui())
  const sansFournisseur = depensesSansFournisseur(transactions)
  // Même total que l'accueil : les dettes sans fournisseur comptent aussi.
  const total = totalFournisseurs + sansFournisseur.reduce((s, t) => s + t.montant - t.montant_paye, 0)
  // Ceux qui nous ont déjà fourni, ou les fiches neuves ; pas les clients qui ne font qu'acheter.
  const aDes = (c: Client, type: Transaction['type']) => transactions.some((t) => !t.supprime_le && t.type === type && t.client_id === c.id)
  const fournisseurs = clients.filter((c) => !c.supprime_le && (aDes(c, 'depense') || !aDes(c, 'vente')))
    .sort((a, b) => a.nom.localeCompare(b.nom))
  const cle = cleNom(recherche)
  const trouves = cle.length >= 2 ? clients.filter((c) => !c.supprime_le && cleNom(c.nom).includes(cle)).slice(0, 20) : []

  return (
    <main>
      <Titre genre="fournisseur">Fournisseurs et dettes</Titre>
      <NouvelleFiche genre="fournisseur" />
      <div className="metrique" style={{ marginBottom: 12 }}>
        <div className="discret">Vous devez</div>
        <div className="valeur" data-testid="total-a-payer">{formatFCFA(total)}</div>
      </div>

      <section aria-label="Dettes" className="carte">
        {lignes.length === 0 && sansFournisseur.length === 0 && <EtatVide genre="aPayer" message="Aucune dette fournisseur. Bravo !" />}
        {lignes.map(({ fournisseur, du, jours }) => (
          <Link key={fournisseur.id} to={`/fournisseurs/${fournisseur.id}`} className="ligne" style={{ color: 'inherit', textDecoration: 'none' }}>
            <span>{fournisseur.nom}<span className="discret" style={{ display: 'block' }}>{depuisJours(jours)}</span></span>
            <strong className="du">{formatFCFA(du)}</strong>
          </Link>
        ))}
      </section>

      {sansFournisseur.length > 0 && (
        <section aria-label="Sans fournisseur" className="carte">
          <h2 style={{ marginTop: 0 }}>Sans fournisseur</h2>
          <p className="discret">Ces dépenses ne sont pas payées en entier. Choisissez à qui vous les devez.</p>
          {sansFournisseur.map((t) => (
            <SansFournisseur key={t.id} t={t} produit={produits.find((p) => p.id === t.produit_id)?.nom ?? 'Dépense'} fournisseurs={fournisseurs} />
          ))}
        </section>
      )}

      <h2>Tous les fournisseurs</h2>
      <label>
        Rechercher
        <input value={recherche} onChange={(e) => setRecherche(e.target.value)} placeholder="2 lettres minimum" />
      </label>
      {trouves.length > 0 && (
        <div className="carte">
          {trouves.map((c) => <Link key={c.id} to={`/fournisseurs/${c.id}`} className="ligne" style={{ color: 'inherit' }}>{c.nom}</Link>)}
        </div>
      )}
    </main>
  )
}

function SansFournisseur({ t, produit, fournisseurs }: { t: Transaction; produit: string; fournisseurs: Client[] }) {
  const { enregistrer } = useDonnees()
  const [choix, setChoix] = useState('')
  return (
    <div className="ligne-sans-fournisseur">
      <div className="ligne">
        <span>{produit}<span className="discret" style={{ display: 'block' }}>{formatDate(t.date)}</span></span>
        <strong className="du">{formatFCFA(t.montant - t.montant_paye)}</strong>
      </div>
      <div className="grille2">
        <select value={choix} onChange={(e) => setChoix(e.target.value)} aria-label={`Fournisseur pour ${produit} du ${formatDate(t.date)}`}>
          <option value="">Choisir le fournisseur</option>
          {fournisseurs.map((f) => <option key={f.id} value={f.id}>{f.nom}</option>)}
        </select>
        <button className="principal" disabled={!choix} onClick={() => void enregistrer('transactions', { ...t, client_id: choix })}>Rattacher</button>
      </div>
    </div>
  )
}
