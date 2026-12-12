import { useState } from 'react'
import { useDonnees } from '../../data/useDonnees'
import { nomCalibre } from '../../lib/calculs/calibres'
import { decomposer, OEUFS_PAR_PLATEAU, plateauxComplets } from '../../lib/calculs/oeufs'
import { repartition } from '../../lib/calculs/ramassage'
import { aujourdhui } from '../../lib/format'
import type { ModePaiement, Paiement, Ponte, Ramassage, Recensement } from '../../lib/types'
import { MODES } from '../pages/ClientFiche'
import { ChampMontant } from './communs'

const erreurDate = (date: string) => (!date ? 'Date obligatoire' : date > aujourdhui() ? 'Date dans le futur' : '')

function Boutons({ onFini }: { onFini: () => void }) {
  return (
    <div className="grille2">
      <button type="button" onClick={onFini}>Annuler</button>
      <button className="principal">Enregistrer</button>
    </div>
  )
}

/** Corrige un paiement reçu d'un client ou fait à un fournisseur : qui, date, montant, moyen de paiement. */
export function ModifierPaiement({ p, onFini }: { p: Paiement; onFini: () => void }) {
  const { enregistrer, clients } = useDonnees()
  const [date, setDate] = useState(p.date)
  const [clientId, setClientId] = useState(p.client_id)
  const [montant, setMontant] = useState<number | null>(p.montant)
  const [mode, setMode] = useState<ModePaiement>(p.mode)
  const [observation, setObservation] = useState(p.observation ?? '')
  const [erreurs, setErreurs] = useState<Record<string, string>>({})
  const personnes = clients.filter((c) => !c.supprime_le || c.id === p.client_id).sort((a, b) => a.nom.localeCompare(b.nom))

  async function valider() {
    const e: Record<string, string> = {}
    if (erreurDate(date)) e.date = erreurDate(date)
    if (!montant || montant <= 0) e.montant = 'Montant obligatoire'
    setErreurs(e)
    if (Object.keys(e).length > 0) return
    await enregistrer('paiements', { ...p, date, client_id: clientId, montant: montant!, mode, observation: observation.trim() || null })
    onFini()
  }

  return (
    <form aria-label="Modifier la saisie" className="carte" onSubmit={(e) => { e.preventDefault(); void valider() }}>
      <label>Date<input type="date" value={date} max={aujourdhui()} onChange={(e) => setDate(e.target.value)} /></label>
      {erreurs.date && <div className="erreur">{erreurs.date}</div>}
      <label>
        {p.sens === 'fournisseur' ? 'Fournisseur' : 'Client'}
        <select value={clientId} onChange={(e) => setClientId(e.target.value)}>
          {personnes.map((c) => <option key={c.id} value={c.id}>{c.nom}</option>)}
        </select>
      </label>
      <ChampMontant libelle="Montant" valeur={montant} onChange={setMontant} erreur={erreurs.montant} />
      <label>
        Moyen de paiement
        <select value={mode} onChange={(e) => setMode(e.target.value as ModePaiement)}>
          {MODES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
      </label>
      <label>Observation<textarea rows={2} value={observation} onChange={(e) => setObservation(e.target.value)} /></label>
      <Boutons onFini={onFini} />
    </form>
  )
}

/** Corrige la ponte d'une bande pour un jour : œufs ramassés, œufs cassés, poules mortes, aliment. */
export function ModifierPonte({ p, onFini }: { p: Ponte; onFini: () => void }) {
  const { enregistrer, ponte } = useDonnees()
  const depart = decomposer(p.oeufs_collectes, OEUFS_PAR_PLATEAU)
  const [date, setDate] = useState(p.date)
  const [plateaux, setPlateaux] = useState<number | null>(depart.lots)
  const [enPlus, setEnPlus] = useState<number | null>(depart.restants || null)
  const [casses, setCasses] = useState<number | null>(p.oeufs_perdus || null)
  const [mortes, setMortes] = useState<number | null>(p.mortalite || null)
  const [aliment, setAliment] = useState<number | null>(p.aliment_kg)
  const [observation, setObservation] = useState(p.observation ?? '')
  const [erreurs, setErreurs] = useState<Record<string, string>>({})
  const oeufs = (plateaux ?? 0) * OEUFS_PAR_PLATEAU + (enPlus ?? 0)

  async function valider() {
    const e: Record<string, string> = {}
    if (erreurDate(date)) e.date = erreurDate(date)
    // Une seule ponte par bande et par jour : changer la date ne doit pas en écraser une autre.
    else if (ponte.some((x) => x.id !== p.id && !x.supprime_le && x.bande_id === p.bande_id && x.date === date))
      e.date = 'Cette bande a déjà une ponte saisie ce jour-là'
    if ((casses ?? 0) > oeufs) e.casses = 'Plus d’œufs cassés que d’œufs ramassés'
    setErreurs(e)
    if (Object.keys(e).length > 0) return
    await enregistrer('ponte', { ...p, date, oeufs_collectes: oeufs, oeufs_perdus: casses ?? 0, mortalite: mortes ?? 0, aliment_kg: aliment, observation: observation.trim() || null })
    onFini()
  }

  return (
    <form aria-label="Modifier la saisie" className="carte" onSubmit={(e) => { e.preventDefault(); void valider() }}>
      <label>Date<input type="date" value={date} max={aujourdhui()} onChange={(e) => setDate(e.target.value)} aria-invalid={!!erreurs.date} /></label>
      {erreurs.date && <div className="erreur">{erreurs.date}</div>}
      <div className="grille2">
        <ChampMontant libelle="Plateaux de 30" valeur={plateaux} onChange={setPlateaux} />
        <ChampMontant libelle="+ œufs" valeur={enPlus} onChange={setEnPlus} />
      </div>
      <div className="grille2">
        <ChampMontant libelle="Œufs cassés" valeur={casses} onChange={setCasses} erreur={erreurs.casses} />
        <ChampMontant libelle="Poules mortes" valeur={mortes} onChange={setMortes} />
      </div>
      <ChampMontant libelle="Aliment (kg)" valeur={aliment} onChange={setAliment} />
      <label>Observation<textarea rows={2} value={observation} onChange={(e) => setObservation(e.target.value)} /></label>
      <Boutons onFini={onFini} />
    </form>
  )
}

/**
 * Corrige une livraison du bus : les plateaux chargés et l'observation. La date ne change pas (elle fixe les jours de ponte emportés),
 * et ce qui a été livré à chaque client se corrige sur la vente elle-même.
 */
export function ModifierLivraison({ r, onFini }: { r: Ramassage; onFini: () => void }) {
  const { enregistrer } = useDonnees()
  const [plateaux, setPlateaux] = useState<(number | null)[]>(() => r.lignes.map((l) => plateauxComplets(l.charge)))
  const [observation, setObservation] = useState(r.observation ?? '')
  const [erreur, setErreur] = useState('')
  const { repartis } = repartition(r)
  const libelle = (i: number) => {
    const l = r.lignes[i]
    return l.numero > 0 ? `Box ${l.numero}` : r.lignes.length > 1 || l.calibre ? `${nomCalibre(l.calibre)} (plateaux)` : 'Plateaux chargés'
  }

  async function valider() {
    const total = plateaux.reduce<number>((s, n) => s + (n ?? 0), 0)
    if (total < repartis) return setErreur(`${repartis} plateaux sont déjà répartis entre les clients : le chargement ne peut pas être plus petit.`)
    // Les œufs en plus d'un plateau entamé et ceux du matin restent comme ils étaient.
    const lignes = r.lignes.map((l, i) => ({ ...l, charge: (plateaux[i] ?? 0) * OEUFS_PAR_PLATEAU + (l.charge % OEUFS_PAR_PLATEAU) }))
    await enregistrer('ramassages', { ...r, lignes, observation: observation.trim() || null })
    onFini()
  }

  return (
    <form aria-label="Modifier la saisie" className="carte" onSubmit={(e) => { e.preventDefault(); void valider() }}>
      <div className="grille2">
        {r.lignes.map((l, i) => (
          <ChampMontant key={`${l.numero}-${l.calibre ?? ''}`} libelle={libelle(i)} valeur={plateaux[i]}
            onChange={(v) => setPlateaux((p) => p.map((x, j) => (j === i ? v : x)))} />
        ))}
      </div>
      {erreur && <div className="erreur" role="alert">{erreur}</div>}
      <label>Observation<textarea rows={2} value={observation} onChange={(e) => setObservation(e.target.value)} /></label>
      <Boutons onFini={onFini} />
    </form>
  )
}

/** Corrige le recomptage d'une bande : le jour et le nombre de poules comptées. */
export function ModifierRecomptage({ r, onFini }: { r: Recensement; onFini: () => void }) {
  const { enregistrer, recensements } = useDonnees()
  const [date, setDate] = useState(r.date)
  const [effectif, setEffectif] = useState<number | null>(r.effectif)
  const [observation, setObservation] = useState(r.observation ?? '')
  const [erreurs, setErreurs] = useState<Record<string, string>>({})

  async function valider() {
    const e: Record<string, string> = {}
    if (erreurDate(date)) e.date = erreurDate(date)
    else if (recensements.some((x) => x.id !== r.id && !x.supprime_le && x.bande_id === r.bande_id && x.date === date))
      e.date = 'Cette bande a déjà un recomptage ce jour-là'
    if (!effectif || effectif <= 0) e.effectif = 'Nombre de poules obligatoire'
    setErreurs(e)
    if (Object.keys(e).length > 0) return
    await enregistrer('recensements', { ...r, date, effectif: effectif!, observation: observation.trim() || null })
    onFini()
  }

  return (
    <form aria-label="Modifier la saisie" className="carte" onSubmit={(e) => { e.preventDefault(); void valider() }}>
      <label>Date<input type="date" value={date} max={aujourdhui()} onChange={(e) => setDate(e.target.value)} aria-invalid={!!erreurs.date} /></label>
      {erreurs.date && <div className="erreur">{erreurs.date}</div>}
      <ChampMontant libelle="Poules comptées" valeur={effectif} onChange={setEffectif} erreur={erreurs.effectif} />
      <label>Observation<textarea rows={2} value={observation} onChange={(e) => setObservation(e.target.value)} /></label>
      <Boutons onFini={onFini} />
    </form>
  )
}
