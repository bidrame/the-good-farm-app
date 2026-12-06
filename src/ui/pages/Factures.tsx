import { useMemo, useState, type ChangeEvent } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useDonnees } from '../../data/useDonnees'
import {
  dejaRegle, enLettres, infosManquantes, ligneDepuisVente, totalFacture, totalLigne, ventesFacturables,
} from '../../lib/calculs/factures'
import { ajouterJours, aujourdhui, formatDate, formatFCFA, parseMontant } from '../../lib/format'
import type { Facture, Facturation, LigneFacture } from '../../lib/types'
import { Cachet, ENCRE_DEFAUT, Signature } from '../composants/Cachet'
import { ChampClient } from '../composants/ChampClient'
import { Confirmation } from '../composants/communs'
import { BoutonAjout, EtatVide, Titre } from '../composants/Pastille'

const nf = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 3 })
const montantLettres = (n: number) => `${enLettres(n)} (${formatFCFA(n).replace(/ F$/, '')}) francs CFA`

function pluriel(unite: string, n: number): string {
  if (n < 2 || /^(kg|forfait)$|[sx]$/.test(unite)) return unite
  return /eau$/.test(unite) ? `${unite}x` : `${unite}s`
}

function useFacturation(): Facturation {
  const { reglages } = useDonnees()
  return reglages[0]?.facturation ?? {}
}

function debutDuMois(d: string) {
  return `${d.slice(0, 8)}01`
}

/* ------------------------------------------------------------------ Liste */

export function Factures() {
  const { factures, clients } = useDonnees()
  const facturation = useFacturation()
  const manquantes = infosManquantes(facturation)
  const liste = factures.filter((f) => !f.supprime_le).sort((a, b) => b.date.localeCompare(a.date) || (b.numero ?? '~').localeCompare(a.numero ?? '~'))
  const nomClient = (id: string) => clients.find((c) => c.id === id)?.nom ?? '?'
  return (
    <main>
      <Titre genre="facture">Factures</Titre>
      {manquantes.length > 0 && (
        <div className="alerte attention" role="status">
          <span>Avant la première facture, complétez : {manquantes.join(', ')}. <Link to="/factures/reglages">Compléter</Link></span>
        </div>
      )}
      <Link to="/factures/nouvelle" className="bouton-lien principal">Nouvelle facture</Link>
      <Link to="/factures/reglages" className="carte lien-carte" style={{ marginTop: 10 }}>
        <span><strong>Mes informations de facturation</strong><span className="discret" style={{ display: 'block' }}>NINEA, RCCM, adresse, cachet, signature</span></span>
      </Link>
      {liste.length === 0 ? (
        <EtatVide genre="facture" message="Aucune facture pour l’instant." />
      ) : (
        <section aria-label="Liste des factures" className="carte">
          {liste.map((f) => (
            <Link key={f.id} to={`/factures/${f.id}`} className="ligne" style={{ color: 'inherit', textDecoration: 'none' }}>
              <span>
                <strong>{f.numero ?? 'En attente d’envoi'}</strong>
                <span className="discret" style={{ display: 'block' }}>{formatDate(f.date)} · {nomClient(f.client_id)}</span>
              </span>
              <span>{formatFCFA(f.montant)}</span>
            </Link>
          ))}
        </section>
      )}
    </main>
  )
}

/* ------------------------------------------------------------------ Création */

type LigneLibre = { designation: string; quantite: string; prix: string }

export function NouvelleFacture() {
  const { clients, transactions, produits, factures, enregistrer } = useDonnees()
  const facturation = useFacturation()
  const naviguer = useNavigate()
  const [params] = useSearchParams()
  const jour = aujourdhui()
  const [clientId, setClientId] = useState<string | null>(params.get('client'))
  const [du, setDu] = useState(debutDuMois(jour))
  const [au, setAu] = useState(jour)
  const [date, setDate] = useState(jour)
  const [echeance, setEcheance] = useState(ajouterJours(jour, facturation.delai_jours ?? 30))
  const [exclues, setExclues] = useState<Set<string>>(new Set())
  const [libres, setLibres] = useState<LigneLibre[]>([])
  const [observation, setObservation] = useState('')
  const [erreur, setErreur] = useState<string | null>(null)
  const [enCours, setEnCours] = useState(false)
  const [id] = useState(() => crypto.randomUUID())

  const ventes = useMemo(() => (clientId ? ventesFacturables(clientId, du, au, transactions, factures) : []), [clientId, du, au, transactions, factures])
  const lignes: LigneFacture[] = [
    ...ventes.filter((t) => !exclues.has(t.id)).map((t) => ligneDepuisVente(t, produits)),
    ...libres.flatMap((l) => {
      const q = Number(l.quantite.replace(',', '.')), p = parseMontant(l.prix)
      return l.designation.trim() && q > 0 && p != null ? [{ designation: l.designation.trim(), quantite: q, prix_unitaire: p, unite: '' }] : []
    }),
  ]
  const total = totalFacture(lignes)
  const manquantes = infosManquantes(facturation)

  async function creer() {
    if (enCours) return
    if (!clientId) return setErreur('Choisissez le client')
    if (lignes.length === 0) return setErreur('Ajoutez au moins une ligne')
    if (echeance && echeance < date) return setErreur('L’échéance est avant la date de facture')
    setEnCours(true)
    try {
      await enregistrer('factures', { id, date, echeance: echeance || null, client_id: clientId, lignes, montant: total, observation: observation.trim() || null })
      naviguer(`/factures/${id}`, { replace: true })
    } finally {
      setEnCours(false)
    }
  }

  return (
    <main>
      <Titre genre="facture">Nouvelle facture</Titre>
      {manquantes.length > 0 && (
        <div className="alerte attention" role="status">
          <span>Il manque {manquantes.join(', ')} sur l’en-tête. <Link to="/factures/reglages">Compléter</Link></span>
        </div>
      )}
      <div className="carte">
        <ChampClient libelle="Client" clients={clients} valeur={clientId} onChange={(v) => { setClientId(v); setExclues(new Set()); setErreur(null) }}
          onAjouter={async (nom) => setClientId(String(await enregistrer('clients', { nom })))} />
        <div className="grille2">
          <label>Ventes du<input type="date" value={du} max={au} onChange={(e) => setDu(e.target.value)} /></label>
          <label>au<input type="date" value={au} min={du} onChange={(e) => setAu(e.target.value)} /></label>
        </div>
      </div>

      {clientId && (
        <section aria-label="Ventes à facturer" className="carte">
          <h2 style={{ marginTop: 0 }}>Ventes à facturer</h2>
          {ventes.length === 0 && <p className="discret">Aucune vente non facturée sur cette période.</p>}
          {ventes.map((t) => {
            const l = ligneDepuisVente(t, produits)
            return (
              <label key={t.id} className="ligne" style={{ fontWeight: 400 }}>
                <span style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                  <input type="checkbox" style={{ width: 22, height: 22 }} checked={!exclues.has(t.id)}
                    onChange={(e) => setExclues((s) => { const n = new Set(s); if (e.target.checked) n.delete(t.id); else n.add(t.id); return n })} />
                  <span>{l.designation}<span className="discret" style={{ display: 'block' }}>{nf.format(l.quantite)} × {formatFCFA(l.prix_unitaire)}</span></span>
                </span>
                <span>{formatFCFA(totalLigne(l))}</span>
              </label>
            )
          })}
        </section>
      )}

      <section aria-label="Autres lignes" className="carte">
        <h2 style={{ marginTop: 0 }}>Autres lignes</h2>
        {libres.map((l, i) => {
          const maj = (champ: keyof LigneLibre) => (e: ChangeEvent<HTMLInputElement>) => setLibres((ls) => ls.map((x, j) => (j === i ? { ...x, [champ]: e.target.value } : x)))
          return (
            <div key={i} style={{ borderTop: i ? '1px solid var(--bord)' : undefined, paddingTop: i ? 8 : 0 }}>
              <label>Désignation<input value={l.designation} onChange={maj('designation')} /></label>
              <div className="grille2">
                <label>Quantité<input inputMode="decimal" value={l.quantite} onChange={maj('quantite')} /></label>
                <label>Prix unitaire<input inputMode="numeric" value={l.prix} onChange={maj('prix')} /></label>
              </div>
              <button type="button" onClick={() => setLibres((ls) => ls.filter((_x, j) => j !== i))}>Retirer cette ligne</button>
            </div>
          )
        })}
        <BoutonAjout onClick={() => setLibres((ls) => [...ls, { designation: '', quantite: '1', prix: '' }])} style={{ marginTop: 8 }}>Ajouter une ligne</BoutonAjout>
      </section>

      <div className="carte">
        <div className="grille2">
          <label>Date de facture<input type="date" value={date} max={jour} onChange={(e) => setDate(e.target.value)} /></label>
          <label>Échéance<input type="date" value={echeance} min={date} onChange={(e) => setEcheance(e.target.value)} /></label>
        </div>
        <label>Observation (facultatif)<input value={observation} onChange={(e) => setObservation(e.target.value)} /></label>
        <div className="ligne"><strong>Total</strong><strong data-testid="total-facture">{formatFCFA(total)}</strong></div>
        {erreur && <p className="erreur" role="alert">{erreur}</p>}
        <button className="principal" onClick={creer} disabled={enCours}>Créer la facture</button>
      </div>
    </main>
  )
}

/* ------------------------------------------------------------------ Document */

export function DocumentFacture({ facture, facturation, client, regle }: {
  facture: Facture; facturation: Facturation; client: { nom: string; telephone?: string | null } | undefined; regle: number
}) {
  const f = facturation
  const numero = facture.numero ?? 'N° attribué à l’envoi'
  const reste = facture.montant - regle
  return (
    <article className="facture-doc" aria-label="Facture">
      <header className="fd-entete">
        <div>
          <div className="fd-nom">{f.nom_commercial || 'Nom commercial à compléter'}</div>
          {f.activites && <div className="fd-petit">{f.activites}</div>}
          {f.exploitant && <div className="fd-petit">{f.exploitant}{f.forme_juridique ? ` — ${f.forme_juridique}` : ''}</div>}
          {(f.adresse || f.ville) && <div className="fd-petit">{[f.adresse, f.ville].filter(Boolean).join(', ')}</div>}
          {(f.telephone || f.email) && <div className="fd-petit">{[f.telephone && `Tél : ${f.telephone}`, f.email].filter(Boolean).join(' · ')}</div>}
        </div>
        <div className="fd-titre">
          <div className="fd-mot">FACTURE</div>
          <div><strong>{numero}</strong></div>
          <div className="fd-petit">Date : {formatDate(facture.date)}</div>
          {facture.echeance && <div className="fd-petit">Échéance : {formatDate(facture.echeance)}</div>}
        </div>
      </header>

      <div className="fd-ids">
        {f.ninea && <span>NINEA : <strong>{f.ninea}</strong></span>}
        {f.rccm && <span>RCCM : <strong>{f.rccm}</strong></span>}
      </div>

      <section className="fd-client">
        <div className="fd-petit">Facturé à</div>
        <div className="fd-client-nom">{client?.nom ?? '?'}</div>
        {client?.telephone && <div className="fd-petit">Tél : {client.telephone}</div>}
      </section>

      <table className="fd-table">
        <thead>
          <tr><th>Désignation</th><th>Qté</th><th>Prix unitaire</th><th>Montant</th></tr>
        </thead>
        <tbody>
          {facture.lignes.map((l, i) => (
            <tr key={i}>
              <td>{l.designation}</td>
              <td className="nb">{nf.format(l.quantite)}{l.unite ? ` ${pluriel(l.unite, l.quantite)}` : ''}</td>
              <td className="nb">{formatFCFA(l.prix_unitaire)}</td>
              <td className="nb">{formatFCFA(totalLigne(l))}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className="fd-total"><td colSpan={3}>Total à payer</td><td className="nb">{formatFCFA(facture.montant)}</td></tr>
          {regle > 0 && <tr><td colSpan={3}>Déjà réglé</td><td className="nb">{formatFCFA(regle)}</td></tr>}
          {regle > 0 && <tr className="fd-total"><td colSpan={3}>Reste à payer</td><td className="nb">{formatFCFA(Math.max(0, reste))}</td></tr>}
        </tfoot>
      </table>

      <p className="fd-lettres">Arrêtée la présente facture à la somme de <strong>{montantLettres(facture.montant)}</strong>.</p>
      {f.mention_tva && <p className="fd-petit">{f.mention_tva}</p>}
      {facture.observation && <p className="fd-petit">Observation : {facture.observation}</p>}
      {f.conditions && <p className="fd-petit">{f.conditions}</p>}

      <footer className="fd-signature">
        <div className="fd-petit">Fait à {f.ville || '…'}, le {formatDate(facture.date)}</div>
        <div className="fd-petit"><strong>{f.signataire || ''}</strong>{f.qualite_signataire ? `, ${f.qualite_signataire}` : ''}</div>
        <div className="fd-tampon">
          <Cachet facturation={f} variation={facture.numero ?? facture.id} />
          <div className="fd-sig"><Signature image={f.signature} hauteur={78} /></div>
        </div>
      </footer>
    </article>
  )
}

export function FactureFiche() {
  const { id } = useParams()
  const { factures, clients, transactions, supprimer } = useDonnees()
  const facturation = useFacturation()
  const naviguer = useNavigate()
  const [aSupprimer, setASupprimer] = useState(false)
  const facture = factures.find((f) => f.id === id && !f.supprime_le)
  if (!facture) return <main><p>Facture introuvable.</p><Link to="/factures">Retour aux factures</Link></main>
  const client = clients.find((c) => c.id === facture.client_id)
  const regle = dejaRegle(facture, transactions)
  const texte = encodeURIComponent(
    `Bonjour ${client?.nom ?? ''}, voici votre facture ${facture.numero ?? ''} du ${formatDate(facture.date)} de ${formatFCFA(facture.montant).replace(/ F$/, ' FCFA')}` +
    `${facture.echeance ? `, à régler avant le ${formatDate(facture.echeance)}` : ''}. ${facturation.nom_commercial ?? ''}`,
  )
  let tel = (client?.telephone ?? '').replace(/\D/g, '')
  if (tel && !tel.startsWith('221')) tel = `221${tel}`

  return (
    <main className="page-facture">
      <div className="sans-impression">
        <Titre genre="facture">{facture.numero ?? 'Facture en attente d’envoi'}</Titre>
        {!facture.numero && <p className="discret">Le numéro est donné par le serveur dès l’envoi. Imprimez la facture une fois le numéro affiché.</p>}
        <div className="grille2" style={{ marginBottom: 10 }}>
          <button className="principal" onClick={() => window.print()} disabled={!facture.numero}>Imprimer / PDF</button>
          <a className="bouton-lien" href={`https://wa.me/${tel}?text=${texte}`} target="_blank" rel="noreferrer">Message WhatsApp</a>
        </div>
        <p className="discret">Pour envoyer le PDF : « Imprimer / PDF », choisir « Enregistrer au format PDF », puis le partager dans WhatsApp.</p>
      </div>

      <DocumentFacture facture={facture} facturation={facturation} client={client} regle={regle} />

      <div className="sans-impression" style={{ marginTop: 16 }}>
        <button onClick={() => setASupprimer(true)} style={{ width: '100%' }}>Annuler cette facture</button>
      </div>
      {aSupprimer && (
        <Confirmation
          message="Annuler cette facture ? Ses ventes pourront être facturées à nouveau. Son numéro ne sera pas réutilisé."
          oui="Oui, annuler" non="Garder"
          onOui={async () => { await supprimer('factures', facture.id); naviguer('/factures', { replace: true }) }}
          onNon={() => setASupprimer(false)}
        />
      )}
    </main>
  )
}

/* ------------------------------------------------------------------ Réglages */

const CHAMPS: [keyof Facturation, string, string?][] = [
  ['nom_commercial', 'Nom commercial'],
  ['sigle', 'Sigle'],
  ['activites', 'Activités (sur le cachet)'],
  ['exploitant', 'Exploitant ou raison sociale'],
  ['forme_juridique', 'Forme juridique'],
  ['adresse', 'Adresse'],
  ['ville', 'Ville'],
  ['adresse_cachet', 'Adresse courte sur le cachet'],
  ['telephone', 'Téléphone', 'tel'],
  ['email', 'E-mail', 'email'],
  ['ninea', 'NINEA'],
  ['rccm', 'RCCM'],
  ['signataire', 'Signataire'],
  ['qualite_signataire', 'Qualité du signataire'],
  ['mention_tva', 'Mention TVA'],
  ['conditions', 'Conditions de paiement'],
]

/** Photo d'une signature sur papier blanc : le blanc devient transparent, l'encre est gardée. */
async function signatureDepuisPhoto(fichier: File): Promise<string> {
  const url = URL.createObjectURL(fichier)
  try {
    const img = await new Promise<HTMLImageElement>((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = ko; i.src = url })
    const echelle = Math.min(1, 700 / img.width)
    const c = document.createElement('canvas')
    c.width = Math.round(img.width * echelle); c.height = Math.round(img.height * echelle)
    const ctx = c.getContext('2d')
    if (!ctx) return ''
    ctx.drawImage(img, 0, 0, c.width, c.height)
    const px = ctx.getImageData(0, 0, c.width, c.height)
    for (let i = 0; i < px.data.length; i += 4) {
      const lum = 0.3 * px.data[i] + 0.59 * px.data[i + 1] + 0.11 * px.data[i + 2]
      px.data[i + 3] = Math.max(0, Math.min(255, (205 - lum) * 3))
    }
    ctx.putImageData(px, 0, 0)
    return c.toDataURL('image/png')
  } finally {
    URL.revokeObjectURL(url)
  }
}

export function FacturationReglages() {
  const { enregistrer } = useDonnees()
  const actuel = useFacturation()
  const [f, setF] = useState<Facturation>(actuel)
  const [fait, setFait] = useState(false)
  const maj = (k: keyof Facturation, v: string | number | null) => { setF((x) => ({ ...x, [k]: v })); setFait(false) }

  async function choisirSignature(e: ChangeEvent<HTMLInputElement>) {
    const fichier = e.target.files?.[0]
    if (!fichier) return
    maj('signature', fichier.type === 'image/svg+xml' ? await fichier.text() : await signatureDepuisPhoto(fichier))
  }

  return (
    <main>
      <Titre genre="facture">Informations de facturation</Titre>
      <p className="discret">Elles figurent sur chaque facture. Elles restent dans votre base, visibles seulement par vos comptes.</p>
      <div className="carte">
        {CHAMPS.map(([k, libelle, type]) => (
          <label key={k}>{libelle}<input type={type ?? 'text'} value={(f[k] as string | null) ?? ''} onChange={(e) => maj(k, e.target.value || null)} /></label>
        ))}
        <div className="grille2">
          <label>Échéance par défaut (jours)<input inputMode="numeric" value={f.delai_jours ?? ''} onChange={(e) => maj('delai_jours', e.target.value ? Number(e.target.value.replace(/\D/g, '')) : null)} /></label>
          <label>Encre du cachet<input type="color" value={f.couleur_cachet || ENCRE_DEFAUT} onChange={(e) => maj('couleur_cachet', e.target.value)} /></label>
        </div>
      </div>

      <section aria-label="Cachet et signature" className="carte">
        <h2 style={{ marginTop: 0 }}>Cachet et signature</h2>
        <div className="fd-tampon" style={{ background: '#fff', borderRadius: 8, padding: 8 }}>
          <Cachet facturation={f} variation="apercu" />
          <div className="fd-sig"><Signature image={f.signature} hauteur={78} /></div>
        </div>
        <label>Remplacer la signature (photo sur papier blanc, ou fichier SVG)
          <input type="file" accept="image/*" onChange={choisirSignature} />
        </label>
        {f.signature && <button type="button" onClick={() => maj('signature', null)}>Retirer la signature</button>}
      </section>

      <button className="principal" onClick={async () => { await enregistrer('reglages', { id: 1, facturation: f }); setFait(true) }}>Enregistrer</button>
      {fait && <p className="ok" role="status">Enregistré.</p>}
    </main>
  )
}

