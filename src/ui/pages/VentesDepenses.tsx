import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useDonnees } from '../../data/useDonnees'
import { nomCalibre } from '../../lib/calculs/calibres'
import { ajouterJours, aujourdhui, formatDate, formatFCFA } from '../../lib/format'
import type { TypeTx } from '../../lib/types'
import { EtatVide, Titre } from '../composants/Pastille'

const nf = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 3 })
const MAX_LIGNES = 200

const debutDuMois = (d: string) => `${d.slice(0, 8)}01`

/** Liste des ventes ou des dépenses, avec totaux ; on coche des ventes d'un même client pour en faire une facture. */
export function VentesDepenses() {
  const { transactions, clients, produits, factures } = useDonnees()
  const naviguer = useNavigate()
  const jour = aujourdhui()
  const [type, setType] = useState<TypeTx>('vente')
  const [du, setDu] = useState(debutDuMois(jour))
  const [au, setAu] = useState(jour)
  const [tiers, setTiers] = useState('')
  const [nonFacturees, setNonFacturees] = useState(false)
  const [choix, setChoix] = useState<Set<string>>(new Set())
  const [message, setMessage] = useState<string | null>(null)

  const factureDe = useMemo(() => {
    const m = new Map<string, { id: string; numero: string }>()
    for (const f of factures) {
      if (f.supprime_le) continue
      for (const l of f.lignes ?? []) if (l.transaction_id) m.set(l.transaction_id, { id: f.id, numero: f.numero ?? 'en attente' })
    }
    return m
  }, [factures])

  const nomClient = (id: string | null) => (id ? clients.find((c) => c.id === id)?.nom ?? '?' : '—')
  const nomProduit = (id: string) => produits.find((p) => p.id === id)?.nom ?? '?'

  const lignes = transactions
    .filter((t) => !t.supprime_le && t.type === type && t.date >= du && t.date <= au)
    .filter((t) => !tiers || t.client_id === tiers)
    .filter((t) => !(type === 'vente' && nonFacturees && factureDe.has(t.id)))
    .sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id))
  const total = lignes.reduce((s, t) => s + t.montant, 0)
  const reste = lignes.reduce((s, t) => s + t.montant - t.montant_paye, 0)
  const tiersPossibles = [...new Set(transactions.filter((t) => t.type === type && t.client_id).map((t) => t.client_id!))]
    .map((id) => ({ id, nom: nomClient(id) })).sort((a, b) => a.nom.localeCompare(b.nom))

  const choisies = transactions.filter((t) => choix.has(t.id))
  const clientChoisi = choisies[0]?.client_id ?? null

  function cocher(id: string, client: string | null) {
    setMessage(null)
    setChoix((s) => {
      const n = new Set(s)
      if (n.has(id)) { n.delete(id); return n }
      if (clientChoisi && client !== clientChoisi) {
        setMessage('Une facture regroupe les ventes d’un seul client : la sélection précédente a été remplacée.')
        return new Set([id])
      }
      n.add(id)
      return n
    })
  }

  const periodes: [string, string, string][] = [
    ['Ce mois', debutDuMois(jour), jour],
    ['Mois dernier', debutDuMois(ajouterJours(debutDuMois(jour), -1)), ajouterJours(debutDuMois(jour), -1)],
    ['Cette année', `${jour.slice(0, 4)}-01-01`, jour],
    ['Tout', '2023-01-01', jour],
  ]

  return (
    <main style={{ paddingBottom: choix.size ? 170 : undefined }}>
      <Titre genre={type === 'vente' ? 'vente' : 'depense'}>Ventes et dépenses</Titre>
      <div className="puces" role="group" aria-label="Type" style={{ marginBottom: 8 }}>
        {(['vente', 'depense'] as const).map((t) => (
          <button key={t} type="button" className={type === t ? 'choisi' : ''} aria-pressed={type === t}
            onClick={() => { setType(t); setTiers(''); setChoix(new Set()); setMessage(null) }}>{t === 'vente' ? 'Ventes' : 'Dépenses'}</button>
        ))}
      </div>
      <div className="puces" role="group" aria-label="Période" style={{ marginBottom: 8 }}>
        {periodes.map(([l, d, a]) => (
          <button key={l} type="button" className={du === d && au === a ? 'choisi' : ''} onClick={() => { setDu(d); setAu(a) }}>{l}</button>
        ))}
      </div>
      <div className="grille2">
        <label>Du<input type="date" value={du} max={au} onChange={(e) => setDu(e.target.value)} /></label>
        <label>Au<input type="date" value={au} min={du} onChange={(e) => setAu(e.target.value)} /></label>
      </div>
      <label>{type === 'vente' ? 'Client' : 'Fournisseur'}
        <select value={tiers} onChange={(e) => setTiers(e.target.value)}>
          <option value="">Tous</option>
          {tiersPossibles.map((c) => <option key={c.id} value={c.id}>{c.nom}</option>)}
        </select>
      </label>
      {type === 'vente' && (
        <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontWeight: 400 }}>
          <input type="checkbox" style={{ width: 22, height: 22 }} checked={nonFacturees} onChange={(e) => setNonFacturees(e.target.checked)} />
          Seulement les ventes pas encore facturées
        </label>
      )}

      <div className="grille2" style={{ margin: '10px 0' }}>
        <div className="metrique"><div className="discret">{lignes.length} {type === 'vente' ? 'vente(s)' : 'dépense(s)'}</div><div className="valeur" data-testid="total-liste">{formatFCFA(total)}</div></div>
        <div className="metrique"><div className="discret">{type === 'vente' ? 'Reste à encaisser' : 'Reste à payer'}</div><div className={`valeur ${reste > 0 ? 'mauvais' : 'ok'}`}>{formatFCFA(reste)}</div></div>
      </div>
      {type === 'vente' && lignes.length > 0 && <p className="discret">Cochez des ventes d’un même client pour en faire une facture.</p>}

      {lignes.length === 0 && <EtatVide genre={type === 'vente' ? 'vente' : 'depense'} message="Rien sur cette période." />}
      <section aria-label={type === 'vente' ? 'Liste des ventes' : 'Liste des dépenses'}>
        {lignes.slice(0, MAX_LIGNES).map((t) => {
          const f = factureDe.get(t.id)
          const resteDu = t.montant - t.montant_paye
          const coche = choix.has(t.id)
          const contenu = (
            <>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, marginTop: 2 }}>
                <strong>{nomClient(t.client_id)}</strong>
                <strong>{formatFCFA(t.montant)}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, marginTop: 2 }}>
                <span className="discret">
                  {formatDate(t.date)} · {nomProduit(t.produit_id)}{t.calibre ? ` (${nomCalibre(t.calibre).toLowerCase()})` : ''} · {nf.format(t.quantite)} × {formatFCFA(t.prix_unitaire)}
                </span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, marginTop: 2 }}>
                {resteDu > 0 ? <span className="mauvais">Reste {formatFCFA(resteDu)}</span> : <span className="ok">Payé</span>}
                {type === 'vente' && (f ? <Link to={`/factures/${f.id}`} onClick={(e) => e.stopPropagation()}>Facture {f.numero}</Link> : <span className="discret">Non facturée</span>)}
              </div>
            </>
          )
          if (type === 'vente' && !f && t.client_id)
            return (
              <label key={t.id} className={`carte ligne-cochable${coche ? ' cochee' : ''}`} style={{ display: 'flex', gap: 10, fontWeight: 400 }}>
                <input type="checkbox" aria-label={`Choisir la vente du ${formatDate(t.date)} à ${nomClient(t.client_id)}`} style={{ width: 22, height: 22, flex: 'none', marginTop: 2 }}
                  checked={coche} onChange={() => cocher(t.id, t.client_id)} />
                <div style={{ flex: 1 }}>{contenu}</div>
              </label>
            )
          return <article key={t.id} className="carte">{contenu}</article>
        })}
      </section>
      {lignes.length > MAX_LIGNES && <p className="discret">{MAX_LIGNES} premières affichées : réduisez la période.</p>}

      {choix.size > 0 && (
        <div className="barre-facture" role="region" aria-label="Facturer la sélection">
          {message && <div className="discret" role="status">{message}</div>}
          <div className="ligne" style={{ padding: '0 0 6px' }}>
            <span>{choix.size} vente(s) · {nomClient(clientChoisi)}</span>
            <strong>{formatFCFA(choisies.reduce((s, t) => s + t.montant, 0))}</strong>
          </div>
          <div className="grille2">
            <button type="button" onClick={() => { setChoix(new Set()); setMessage(null) }}>Annuler</button>
            <button type="button" className="principal" style={{ minHeight: 48 }}
              onClick={() => naviguer(`/factures/nouvelle?client=${clientChoisi}&ventes=${[...choix].join(',')}`)}>Faire la facture</button>
          </div>
        </div>
      )}
    </main>
  )
}
