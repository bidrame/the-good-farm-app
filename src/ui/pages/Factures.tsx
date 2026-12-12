import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react'
import { facturePdf, numeroWhatsApp } from '../../lib/pdfFacture'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useDonnees } from '../../data/useDonnees'
import {
  dejaRegle, enLettres, infosManquantes, ligneDepuisVente, totalFacture, totalLigne, ventesFacturables,
} from '../../lib/calculs/factures'
import { ajouterJours, aujourdhui, formatDate, formatFCFA, parseMontant } from '../../lib/format'
import type { Calibre, Facture, Facturation, LigneFacture, Transaction } from '../../lib/types'
import { CALIBRES, NOM_CALIBRE } from '../../lib/calculs/calibres'
import { OEUFS_PAR_PLATEAU, estProduitOeufs } from '../../lib/calculs/oeufs'
import { produitsFrequents } from '../composants/BoutonsProduits'
import { supabase } from '../../data/supabase'
import { Cachet, ENCRE_DEFAUT, Signature, TamponPaye } from '../composants/Cachet'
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

/** Compte connecté (pour savoir qui établit la facture) ; absent hors ligne ou en démonstration. */
function useCompteId(): string | null {
  const [id, setId] = useState<string | null>(null)
  useEffect(() => {
    let actif = true
    supabase.auth.getSession().then(({ data }) => { if (actif) setId(data.session?.user.id ?? null) }).catch(() => {})
    return () => { actif = false }
  }, [])
  return id
}

function debutDuMois(d: string) {
  return `${d.slice(0, 8)}01`
}

function moisPrecedent(d: string) {
  return ajouterJours(debutDuMois(d), -1)
}

function finDuMois(d: string) {
  const [a, m] = d.split('-').map(Number)
  return ajouterJours(`${m === 12 ? a + 1 : a}-${String(m === 12 ? 1 : m + 1).padStart(2, '0')}-01`, -1)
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
      <Link to="/ventes" className="bouton-lien secondaire" style={{ marginTop: 8 }}>Facturer depuis la liste des ventes</Link>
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

/** Produit ajouté à la main : choisi dans la liste des produits (ou « Autre », en texte libre). */
type LigneLibre = { cle: string; produit_id: string | null; calibre: Calibre | null; designation: string; quantite: string; prix: string }
const nouvelleLigne = (): LigneLibre => ({ cle: crypto.randomUUID(), produit_id: null, calibre: null, designation: '', quantite: '1', prix: '' })

export function NouvelleFacture() {
  const { clients, transactions, produits, factures, enregistrer } = useDonnees()
  const facturation = useFacturation()
  const naviguer = useNavigate()
  const [params] = useSearchParams()
  const jour = aujourdhui()
  const [clientId, setClientId] = useState<string | null>(params.get('client'))
  // Depuis la liste des ventes : ?ventes=id1,id2 → seules ces ventes sont cochées, la période les couvre.
  const [preselection] = useState(() => {
    const ids = params.get('ventes')?.split(',').filter(Boolean) ?? []
    return ids.length ? new Set(ids) : null
  })
  const [du, setDu] = useState(() => {
    const dates = transactions.filter((t) => preselection?.has(t.id)).map((t) => t.date).sort()
    return dates[0] ?? debutDuMois(jour)
  })
  const [au, setAu] = useState(jour)
  const [date, setDate] = useState(jour)
  const compteId = useCompteId()
  // Numéro proposé : celui de la dernière facture faite depuis ce compte (sinon la dernière tout court).
  const derniere = [...factures].filter((x) => !x.supprime_le && x.emetteur?.telephone)
    .sort((x, y) => (y.cree_le ?? y.date).localeCompare(x.cree_le ?? x.date))
  const proposition = (derniere.find((x) => compteId && x.cree_par === compteId) ?? derniere[0])?.emetteur?.telephone ?? ''
  const [telephone, setTelephone] = useState<string | null>(null)
  const tel = telephone ?? proposition
  const [exclues, setExclues] = useState<Set<string>>(() =>
    preselection && clientId ? new Set(ventesFacturables(clientId, '0000-01-01', jour, transactions, factures).filter((t) => !preselection.has(t.id)).map((t) => t.id)) : new Set())
  const [libres, setLibres] = useState<LigneLibre[]>([])
  const [observation, setObservation] = useState('')
  const [tamponPaye, setTamponPaye] = useState<boolean | null>(null)
  const [nomFacture, setNomFacture] = useState<string | null>(null)
  const client = clients.find((c) => c.id === clientId)
  const nomPropose = client ? client.nom_facture || client.nom : ''
  const nomImprime = (nomFacture ?? nomPropose).trim()
  const [erreur, setErreur] = useState<string | null>(null)
  const [enCours, setEnCours] = useState(false)
  const [id] = useState(() => crypto.randomUUID())

  const ventes = useMemo(() => (clientId ? ventesFacturables(clientId, du, au, transactions, factures) : []), [clientId, du, au, transactions, factures])
  const aVendre = produitsFrequents(produits, transactions, 'vente')
  // Prix proposé : dernier prix de ce client pour ce produit (et ce calibre), sinon dernier prix pratiqué.
  const prixPropose = (pid: string, calibre: Calibre | null): string => {
    const memes = transactions.filter((t) => t.type === 'vente' && !t.supprime_le && t.produit_id === pid && (calibre == null || t.calibre === calibre))
    const recent = (liste: Transaction[]) => liste.reduce<Transaction | null>((m, t) => (!m || t.date >= m.date ? t : m), null)
    const t = recent(memes.filter((x) => x.client_id === clientId)) ?? recent(memes)
    return t ? String(t.prix_unitaire) : ''
  }
  const majLigne = (cle: string, change: Partial<LigneLibre>) => setLibres((ls) => ls.map((x) => (x.cle === cle ? { ...x, ...change } : x)))
  // Les produits choisis dans la liste deviennent aussi des ventes (comptabilité, crédits clients).
  const nouvellesVentes: Transaction[] = libres.flatMap((l) => {
    const q = Number(l.quantite.replace(',', '.')), p = parseMontant(l.prix)
    if (!l.produit_id || !(q > 0) || p == null || !clientId) return []
    const oeufs = estProduitOeufs(produits.find((x) => x.id === l.produit_id))
    const montant = Math.round(q * p)
    return [{ id: l.cle, date, type: 'vente', client_id: clientId, produit_id: l.produit_id, prix_unitaire: p, quantite: q, montant,
      montant_paye: tamponPaye ? montant : 0, oeufs_par_unite: oeufs ? OEUFS_PAR_PLATEAU : null, calibre: oeufs ? l.calibre : null, observation: 'Saisie depuis une facture' }]
  })
  const lignes: LigneFacture[] = [
    ...ventes.filter((t) => !exclues.has(t.id)).map((t) => ligneDepuisVente(t, produits)),
    ...nouvellesVentes.map((t) => ligneDepuisVente(t, produits)),
    ...libres.flatMap((l) => {
      const q = Number(l.quantite.replace(',', '.')), p = parseMontant(l.prix)
      return l.produit_id === '' && l.designation.trim() && q > 0 && p != null ? [{ designation: l.designation.trim(), quantite: q, prix_unitaire: p, unite: '' }] : []
    }),
  ]
  const total = totalFacture(lignes)
  const manquantes = infosManquantes(facturation)

  async function creer() {
    if (enCours) return
    if (!clientId) return setErreur('Choisissez le client')
    if (lignes.length === 0) return setErreur('Ajoutez au moins un produit')
    const incomplete = libres.find((l) => l.produit_id === null || (estProduitOeufs(produits.find((x) => x.id === l.produit_id)) && !l.calibre)
      || parseMontant(l.prix) == null || !(Number(l.quantite.replace(',', '.')) > 0) || (l.produit_id === '' && !l.designation.trim()))
    if (incomplete) return setErreur('Complétez chaque produit vendu (produit, calibre, quantité, prix) ou retirez-le')
    if (tel.replace(/\D/g, '').length < 9) return setErreur('Indiquez le numéro de téléphone à mettre sur la facture')
    if (tamponPaye === null) return setErreur('Dites s’il faut mettre le tampon PAYÉ')
    if (!nomImprime) return setErreur('Indiquez le nom du client à mettre sur la facture')
    setEnCours(true)
    try {
      // Nom corrigé : gardé sur la fiche du client pour les prochaines factures.
      if (client && nomImprime !== (client.nom_facture || client.nom))
        await enregistrer('clients', { ...client, nom_facture: nomImprime === client.nom ? null : nomImprime } as unknown as Record<string, unknown>)
      for (const t of nouvellesVentes) await enregistrer('transactions', t as unknown as Record<string, unknown>)
      await enregistrer('factures', { id, date, client_id: clientId, lignes, montant: total, observation: observation.trim() || null, emetteur: { telephone: tel.trim() }, tampon_paye: tamponPaye === true, client_nom: nomImprime })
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
        <ChampClient libelle="Client" clients={clients} valeur={clientId} onChange={(v) => { setClientId(v); setExclues(new Set()); setNomFacture(null); setErreur(null) }}
          onAjouter={async (nom) => setClientId(String(await enregistrer('clients', { nom })))} />
        {client && (
          <label>Nom sur la facture (à compléter si besoin)
            <input value={nomFacture ?? nomPropose} placeholder="Nom complet, entreprise…" onChange={(e) => { setNomFacture(e.target.value); setErreur(null) }} />
          </label>
        )}
        <div className="puces" role="group" aria-label="Période" style={{ marginBottom: 8 }}>
          {([['Ce mois', debutDuMois(jour), jour], ['Mois dernier', debutDuMois(moisPrecedent(jour)), finDuMois(moisPrecedent(jour))], ['Toutes les ventes', '2023-01-01', jour]] as const).map(([l, d, a]) => (
            <button key={l} type="button" className={du === d && au === a ? 'choisi' : ''} onClick={() => { setDu(d); setAu(a) }}>{l}</button>
          ))}
        </div>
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

      <section aria-label="Produit vendu" className="carte">
        <h2 style={{ marginTop: 0 }}>Produit vendu</h2>
        {libres.length === 0 && <p className="discret" style={{ marginTop: 0 }}>Ajoutez ce que le client achète : œufs, poulets, fumier…</p>}
        {libres.map((l, i) => {
          const produit = produits.find((x) => x.id === l.produit_id)
          const oeufs = estProduitOeufs(produit)
          const q = Number(l.quantite.replace(',', '.')), p = parseMontant(l.prix)
          const unite = produit ? ({ plaque: 'plateaux', unite: 'unités', kg: 'kg', forfait: 'forfait', autre: '' } as const)[produit.unite] : ''
          return (
            <div key={l.cle} className="ligne-produit" aria-label={`Produit ${i + 1}`} role="group" style={{ borderTop: i ? '1px solid var(--bord)' : undefined, paddingTop: i ? 10 : 0, marginBottom: 10 }}>
              <div className="puces" role="group" aria-label="Produit" style={{ marginBottom: 8 }}>
                {aVendre.map((x) => (
                  <button key={x.id} type="button" className={l.produit_id === x.id ? 'choisi' : ''} aria-pressed={l.produit_id === x.id}
                    onClick={() => majLigne(l.cle, { produit_id: x.id, calibre: null, prix: prixPropose(x.id, null) })}>{x.nom}</button>
                ))}
                <button type="button" className={l.produit_id === '' ? 'choisi' : ''} aria-pressed={l.produit_id === ''} onClick={() => majLigne(l.cle, { produit_id: '', calibre: null, prix: '' })}>Autre…</button>
              </div>
              {oeufs && (
                <div className={`choix-calibre${l.calibre ? '' : ' a-choisir'}`} role="group" aria-label="Calibre">
                  {CALIBRES.map((c) => (
                    <button type="button" key={c} className={`calibre-${c}${l.calibre === c ? ' choisi' : ''}`} aria-pressed={l.calibre === c}
                      onClick={() => majLigne(l.cle, { calibre: c, prix: prixPropose(l.produit_id!, c) || l.prix })}>{NOM_CALIBRE[c]}</button>
                  ))}
                </div>
              )}
              {l.produit_id === '' && <label>Désignation<input value={l.designation} placeholder="Ex. : sacs de fumier" onChange={(e) => majLigne(l.cle, { designation: e.target.value })} /></label>}
              {l.produit_id !== null && (
                <>
                  <div className="grille2">
                    <label>{`Quantité${unite ? ` (${unite})` : ''}`}<input inputMode="decimal" value={l.quantite} onChange={(e) => majLigne(l.cle, { quantite: e.target.value })} /></label>
                    <label>Prix unitaire<input inputMode="numeric" value={l.prix} onChange={(e) => majLigne(l.cle, { prix: e.target.value })} /></label>
                  </div>
                  <div className="ligne" style={{ paddingTop: 0 }}>
                    <button type="button" onClick={() => setLibres((ls) => ls.filter((x) => x.cle !== l.cle))}>Retirer</button>
                    <strong>{q > 0 && p != null ? formatFCFA(Math.round(q * p)) : '—'}</strong>
                  </div>
                </>
              )}
            </div>
          )
        })}
        {libres.some((l) => l.produit_id) && <p className="discret">Ces produits seront aussi enregistrés comme ventes du client (payées si vous mettez le tampon PAYÉ).</p>}
        <BoutonAjout onClick={() => setLibres((ls) => [...ls, nouvelleLigne()])} style={{ marginTop: 4 }}>Ajouter un produit</BoutonAjout>
      </section>

      <div className="carte">
        <label>Date de facture<input type="date" value={date} max={jour} onChange={(e) => setDate(e.target.value)} /></label>
        <label>Votre numéro de téléphone (imprimé sur la facture)
          <input type="tel" inputMode="tel" placeholder="77 000 00 00" value={tel} onChange={(e) => { setTelephone(e.target.value); setErreur(null) }} />
        </label>
        <span className="discret" id="tampon-paye">Mettre le tampon « PAYÉ » sur la facture ?</span>
        <div className="puces" role="group" aria-labelledby="tampon-paye" style={{ margin: '4px 0 12px' }}>
          {([[true, 'Oui, payée'], [false, 'Non']] as const).map(([v, l]) => (
            <button key={l} type="button" className={tamponPaye === v ? 'choisi' : ''} aria-pressed={tamponPaye === v} onClick={() => { setTamponPaye(v); setErreur(null) }}>{l}</button>
          ))}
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
  facture: Facture; facturation: Facturation; client: { nom: string; nom_facture?: string | null; telephone?: string | null } | undefined; regle: number
}) {
  const f = facturation
  const e = facture.emetteur
  const numero = facture.numero ?? 'N° attribué à l’envoi'
  const reste = Math.max(0, facture.montant - regle)
  const telephone = e?.telephone || f.telephone
  const logo = f.logo !== false
  return (
    <article className="facture-doc" aria-label="Facture">
      <header className="fd-entete">
        <div className="fd-marque">
          {logo && <img className="fd-logo" src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" />}
          <div>
            <div className="fd-nom">{f.nom_commercial || 'Nom commercial à compléter'}</div>
            {f.activites && <div className="fd-activites">{f.activites}</div>}
          </div>
        </div>
        <div className="fd-coord">
          {(f.adresse || f.ville) && <div>{[f.adresse, f.ville].filter(Boolean).join(', ')}</div>}
          {telephone && <div>Tél. {telephone}</div>}
          {f.email && <div>{f.email}</div>}
        </div>
      </header>

      <section className="fd-bandeau">
        <div>
          <div className="fd-mot">Facture</div>
          <div className="fd-numero">{numero}</div>
        </div>
        <div className="fd-dates">
          <div><span>Date</span><strong>{formatDate(facture.date)}</strong></div>
        </div>
      </section>

      <section className="fd-client">
        <div className="fd-etiquette">Facturé à</div>
        <div className="fd-client-nom">{facture.client_nom || client?.nom_facture || client?.nom || '?'}</div>
        {client?.telephone && <div className="fd-petit">Tél. {client.telephone}</div>}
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
      </table>

      <div className="fd-bas">
        <div className="fd-lettres">
          <div className="fd-etiquette">Arrêtée la présente facture à la somme de</div>
          <div>{montantLettres(facture.montant)}</div>
          {f.conditions && <div className="fd-petit" style={{ marginTop: 6 }}>{f.conditions}</div>}
          {f.mention_tva && <div className="fd-petit">{f.mention_tva}</div>}
          {facture.observation && <div className="fd-petit">Observation : {facture.observation}</div>}
        </div>
        <div className="fd-totaux">
          <div className="fd-total"><span>Total</span><strong>{formatFCFA(facture.montant)}</strong></div>
          {regle > 0 && <div><span>Déjà réglé</span><span>{formatFCFA(regle)}</span></div>}
          {regle > 0 && <div className="fd-reste"><span>{reste === 0 ? 'Facture réglée' : 'Reste à payer'}</span><strong>{reste === 0 ? '✓' : formatFCFA(reste)}</strong></div>}
        </div>
      </div>

      <footer className="fd-signature">
        {facture.tampon_paye && <div className="fd-paye"><TamponPaye date={formatDate(facture.date)} variation={facture.numero ?? facture.id} couleur={f.couleur_cachet || ENCRE_DEFAUT} /></div>}
        <div className="fd-petit">Fait à {f.ville || '…'}, le {formatDate(facture.date)}</div>
        <div className="fd-etiquette">Le Gérant</div>
        <div className="fd-tampon">
          <Cachet facturation={f} variation={facture.numero ?? facture.id} />
          <div className="fd-sig"><Signature image={f.signature} hauteur={84} /></div>
        </div>
      </footer>

      <p className="fd-merci">Merci pour votre confiance.</p>
      <div className="fd-legal">
        {[f.nom_commercial, f.forme_juridique, f.ninea && `NINEA ${f.ninea}`, f.rccm && `RCCM ${f.rccm}`].filter(Boolean).join(' · ')}
      </div>
    </article>
  )
}

/** Lance la fabrication du PDF ; `pret` passe à vrai quand il est fini. */
function preparerPdf(doc: HTMLDivElement, cle: string, nom: string) {
  const suivi = { cle, fichier: facturePdf(doc.firstElementChild as HTMLElement, nom), pret: false }
  suivi.fichier.then(() => { suivi.pret = true }, () => {})
  return suivi
}

export function FactureFiche() {
  const { id } = useParams()
  const { factures, clients, transactions, supprimer, enregistrer } = useDonnees()
  const facturation = useFacturation()
  const naviguer = useNavigate()
  const [aSupprimer, setASupprimer] = useState(false)
  const [nomCorrige, setNomCorrige] = useState<string | null>(null)
  const facture = factures.find((f) => f.id === id && !f.supprime_le)
  const doc = useRef<HTMLDivElement>(null)
  const pdf = useRef<{ cle: string; fichier: Promise<File>; pret: boolean } | null>(null)
  const [envoi, setEnvoi] = useState<'pret' | 'prepare' | 'erreur' | 'relancer' | 'manuel'>('pret')
  // Téléphones sans partage de fichiers : le PDF à enregistrer, puis WhatsApp à ouvrir, chacun par un vrai toucher.
  const [pdfManuel, setPdfManuel] = useState<{ url: string; nom: string } | null>(null)
  // Le PDF est préparé à l'avance : le partage doit partir dans la foulée du toucher, sinon le téléphone le refuse.
  const cle = facture ? JSON.stringify([facture.numero, facture.client_nom, facture.tampon_paye, facture.montant, facture.lignes.length, facturation.signature?.length]) : ''
  useEffect(() => {
    if (!facture?.numero || !doc.current) return
    const minuteur = window.setTimeout(() => {
      if (doc.current) pdf.current = preparerPdf(doc.current, cle, `Facture ${facture.numero}.pdf`)
      pdf.current?.fichier.catch(() => { pdf.current = null })
    }, 700)
    return () => window.clearTimeout(minuteur)
  }, [cle, facture?.numero])
  if (!facture) return <main><p>Facture introuvable.</p><Link to="/factures">Retour aux factures</Link></main>
  const client = clients.find((c) => c.id === facture.client_id)
  const regle = dejaRegle(facture, transactions)
  const texte = encodeURIComponent(
    `Bonjour ${facture.client_nom || client?.nom || ''}, voici votre facture ${facture.numero ?? ''} du ${formatDate(facture.date)} de ${formatFCFA(facture.montant).replace(/ F$/, ' FCFA')}` +
    `. ${facturation.nom_commercial ?? ''}`,
  )
  const tel = numeroWhatsApp(client?.telephone)
  const message = decodeURIComponent(texte)

  /** Plan B, deux vrais touchers : enregistrer le PDF, puis ouvrir WhatsApp. */
  function deuxTouchers(fichier: File) {
    if (pdfManuel) URL.revokeObjectURL(pdfManuel.url)
    setPdfManuel({ url: URL.createObjectURL(fichier), nom: fichier.name })
    setEnvoi('manuel')
  }

  async function envoyerWhatsApp() {
    if (!facture?.numero || !doc.current) return
    const secondEssai = envoi === 'relancer'
    setEnvoi('prepare')
    let fichier: File
    let dejaPret = false
    try {
      if (!pdf.current || pdf.current.cle !== cle) pdf.current = preparerPdf(doc.current, cle, `Facture ${facture.numero}.pdf`)
      // Prêt avant le toucher ? Alors un refus du téléphone ne vient pas d'une attente trop longue.
      dejaPret = pdf.current.pret
      fichier = await pdf.current.fichier
    } catch {
      return setEnvoi('erreur')
    }
    // Sans partage de fichiers (certains navigateurs Android, ordinateur) : ouvrir WhatsApp après la préparation
    // serait bloqué par le téléphone. On passe directement aux deux touchers.
    if (!navigator.canShare?.({ files: [fichier] })) return deuxTouchers(fichier)
    try {
      await navigator.share({ files: [fichier], text: message, title: `Facture ${facture.numero}` })
      setEnvoi('pret')
    } catch (e) {
      const nom = (e as Error).name
      if (nom === 'AbortError') return setEnvoi('pret') // la personne a fermé le partage
      // PDF trop long à préparer : le toucher a « expiré », un second toucher suffit.
      if (nom === 'NotAllowedError' && !dejaPret && !secondEssai) return setEnvoi('relancer')
      // Le téléphone refuse encore (Samsung Internet refuse parfois les PDF) : on ne tourne pas en rond.
      deuxTouchers(fichier)
    }
  }


  return (
    <main className="page-facture">
      <div className="sans-impression">
        <Titre genre="facture">{facture.numero ?? 'Facture en attente d’envoi'}</Titre>
        {!facture.numero && <p className="discret">Le numéro est donné par le serveur dès l’envoi. Imprimez la facture une fois le numéro affiché.</p>}
        <div className="grille2" style={{ marginBottom: 10 }}>
          <button className="principal" onClick={() => window.print()} disabled={!facture.numero}>Imprimer / PDF</button>
          <button className="bouton-whatsapp" onClick={envoyerWhatsApp} disabled={!facture.numero || envoi === 'prepare'}>
            {envoi === 'prepare' ? 'Préparation…' : envoi === 'relancer' ? 'Toucher pour envoyer' : 'Envoyer par WhatsApp'}
          </button>
        </div>
        {envoi === 'relancer' && <p className="discret" role="status">Le PDF est prêt : touchez encore « Toucher pour envoyer », puis choisissez WhatsApp.</p>}
        {envoi === 'manuel' && pdfManuel && (
          <div className="carte" role="status" aria-label="Envoi en deux étapes">
            <p style={{ marginTop: 0 }}>Ce téléphone ne peut pas joindre le PDF tout seul. Faites-le en deux touchers :</p>
            <a className="bouton-lien secondaire" href={pdfManuel.url} download={pdfManuel.nom}>1. Enregistrer le PDF</a>
            <a className="bouton-lien principal" style={{ marginTop: 8 }} href={`https://wa.me/${tel}?text=${texte}`} target="_blank" rel="noreferrer">2. Ouvrir WhatsApp</a>
            <p className="discret" style={{ marginBottom: 0 }}>Dans WhatsApp, touchez le trombone 📎, puis « Document », et choisissez « {pdfManuel.nom} ».</p>
          </div>
        )}
        {envoi === 'erreur' && (
          <p className="erreur" role="alert">
            Le PDF n’a pas pu être préparé. <a href={`https://wa.me/${tel}?text=${texte}`} target="_blank" rel="noreferrer">Envoyer seulement le message</a>, ou utilisez « Imprimer / PDF ».
          </p>
        )}
        <p className="discret">« Envoyer par WhatsApp » joint la facture en PDF : choisissez WhatsApp puis le contact.</p>
      </div>

      <div ref={doc}><DocumentFacture facture={facture} facturation={facturation} client={client} regle={regle} /></div>

      <div className="sans-impression" style={{ marginTop: 16 }}>
        {nomCorrige === null ? (
          <button onClick={() => setNomCorrige(facture.client_nom || client?.nom_facture || client?.nom || '')} style={{ width: '100%', marginBottom: 8 }}>Corriger le nom du client</button>
        ) : (
          <div className="carte">
            <label>Nom sur la facture<input value={nomCorrige} onChange={(e) => setNomCorrige(e.target.value)} /></label>
            <div className="grille2">
              <button onClick={() => setNomCorrige(null)}>Annuler</button>
              <button className="principal" style={{ minHeight: 48 }} disabled={!nomCorrige.trim()} onClick={async () => {
                const nom = nomCorrige.trim()
                await enregistrer('factures', { ...facture, client_nom: nom })
                if (client && nom !== (client.nom_facture || client.nom)) await enregistrer('clients', { ...client, nom_facture: nom === client.nom ? null : nom } as unknown as Record<string, unknown>)
                setNomCorrige(null)
              }}>Enregistrer</button>
            </div>
          </div>
        )}
        <button onClick={() => enregistrer('factures', { ...facture, tampon_paye: !facture.tampon_paye })} style={{ width: '100%', marginBottom: 8 }}>
          {facture.tampon_paye ? 'Retirer le tampon PAYÉ' : 'Mettre le tampon PAYÉ'}
        </button>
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
  ['forme_juridique', 'Forme juridique'],
  ['adresse', 'Adresse'],
  ['ville', 'Ville'],
  ['adresse_cachet', 'Adresse courte sur le cachet'],
  ['telephone', 'Téléphone par défaut', 'tel'],
  ['email', 'E-mail', 'email'],
  ['ninea', 'NINEA'],
  ['rccm', 'RCCM'],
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
  const maj = (k: keyof Facturation, v: string | number | boolean | null) => { setF((x) => ({ ...x, [k]: v })); setFait(false) }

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
          <label>Logo en tête<select value={f.logo === false ? 'non' : 'oui'} onChange={(e) => maj('logo', e.target.value === 'oui' ? null : false)}><option value="oui">Oui</option><option value="non">Non</option></select></label>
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

