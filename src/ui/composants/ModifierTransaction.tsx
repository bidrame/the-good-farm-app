import { useState } from 'react'
import { useDonnees } from '../../data/useDonnees'
import { CALIBRES, NOM_CALIBRE } from '../../lib/calculs/calibres'
import { validerTransaction } from '../../lib/calculs/credits'
import { estProduitOeufs } from '../../lib/calculs/oeufs'
import { aujourdhui } from '../../lib/format'
import type { Calibre, Transaction } from '../../lib/types'
import { ChampMontant } from './communs'

/** Corrige une vente ou une dépense en entier : date, client ou fournisseur, produit, calibre, quantité, prix, payé, observation. */
export function ModifierTransaction({ t, onFini }: { t: Transaction; onFini: () => void }) {
  const { enregistrer, clients, produits } = useDonnees()
  const [date, setDate] = useState(t.date)
  const [clientId, setClientId] = useState(t.client_id ?? '')
  const [produitId, setProduitId] = useState(t.produit_id)
  const [calibre, setCalibre] = useState<Calibre | ''>(t.calibre ?? '')
  const [quantite, setQuantite] = useState<number | null>(t.quantite)
  const [prix, setPrix] = useState<number | null>(t.prix_unitaire)
  // Une saisie payée en entier le reste quand on corrige la quantité ou le prix, sauf si on change soi-même le montant payé.
  const [payeSaisi, setPaye] = useState<number | null>(null)
  const [observation, setObservation] = useState(t.observation ?? '')
  const [erreurs, setErreurs] = useState<Record<string, string>>({})
  const montant = (quantite ?? 0) * (prix ?? 0)
  const paye = payeSaisi ?? (t.montant_paye >= t.montant ? montant : t.montant_paye)
  const oeufs = t.type === 'vente' && estProduitOeufs(produits.find((p) => p.id === produitId))
  // Celui déjà choisi reste proposé, même supprimé depuis.
  const personnes = clients.filter((c) => !c.supprime_le || c.id === t.client_id).sort((a, b) => a.nom.localeCompare(b.nom))
  const choixProduits = produits.filter((p) => p.type === t.type && (!p.supprime_le || p.id === t.produit_id))

  async function valider() {
    const nouvelle: Transaction = {
      ...t, date, client_id: clientId || null, produit_id: produitId, quantite: quantite ?? 0, prix_unitaire: prix ?? 0, montant,
      montant_paye: paye ?? 0, observation: observation.trim() || null,
      calibre: oeufs ? calibre || null : null, oeufs_par_unite: oeufs ? t.oeufs_par_unite ?? null : null,
    }
    const e = validerTransaction(nouvelle, aujourdhui())
    setErreurs(e)
    if (Object.keys(e).length > 0) return
    await enregistrer('transactions', { ...nouvelle })
    onFini()
  }

  return (
    <form aria-label="Modifier la saisie" className="carte" onSubmit={(e) => { e.preventDefault(); void valider() }}>
      <label>Date<input type="date" value={date} max={aujourdhui()} onChange={(e) => setDate(e.target.value)} /></label>
      {erreurs.date && <div className="erreur">{erreurs.date}</div>}
      <label>
        {t.type === 'vente' ? 'Client' : 'Fournisseur'}
        <select value={clientId} onChange={(e) => setClientId(e.target.value)} aria-invalid={!!erreurs.client_id}>
          <option value="">{t.type === 'vente' ? 'Choisir…' : 'Aucun'}</option>
          {personnes.map((c) => <option key={c.id} value={c.id}>{c.nom}</option>)}
        </select>
      </label>
      {erreurs.client_id && <div className="erreur">{erreurs.client_id}</div>}
      <label>
        Produit
        <select value={produitId} onChange={(e) => setProduitId(e.target.value)}>
          {choixProduits.map((p) => <option key={p.id} value={p.id}>{p.nom}</option>)}
        </select>
      </label>
      {oeufs && (
        <label>
          Calibre
          <select value={calibre} onChange={(e) => setCalibre(e.target.value as Calibre | '')}>
            <option value="">Non classé</option>
            {CALIBRES.map((c) => <option key={c} value={c}>{NOM_CALIBRE[c]}</option>)}
          </select>
        </label>
      )}
      <div className="grille2">
        <ChampMontant libelle="Quantité" valeur={quantite} onChange={setQuantite} erreur={erreurs.quantite} />
        <ChampMontant libelle="Prix unitaire" valeur={prix} onChange={setPrix} erreur={erreurs.prix_unitaire} />
      </div>
      <ChampMontant libelle="Montant payé" valeur={paye} onChange={setPaye} erreur={erreurs.montant_paye} />
      <label>Observation<textarea rows={2} value={observation} onChange={(e) => setObservation(e.target.value)} /></label>
      <div className="grille2">
        <button type="button" onClick={onFini}>Annuler</button>
        <button className="principal">Enregistrer</button>
      </div>
    </form>
  )
}
