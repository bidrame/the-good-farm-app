import { useState } from 'react'
import { useDonnees } from '../../data/useDonnees'
import { formatDate, formatFCFA } from '../../lib/format'
import { Confirmation } from '../composants/communs'
import { ModifierLivraison, ModifierPaiement, ModifierPonte, ModifierRecomptage } from '../composants/ModifierSaisies'
import { ModifierTransaction } from '../composants/ModifierTransaction'
import { journal, type LigneJournal } from '../lignes'
import { EtatVide, Pastille, Titre } from '../composants/Pastille'
import type { Genre as GenreIcone } from '../icones'

const PAS_LIGNES = 60
const GENRE_ICONE: Record<LigneJournal['genre'], GenreIcone> = { vente: 'vente', depense: 'depense', paiement: 'paiement', ponte: 'ponte', livraison: 'ramassage', recomptage: 'bande' }
// Entrées en vert, sorties en rouge ; le reste est neutre.
const TEINTE_MONTANT: Record<LigneJournal['genre'], string> = { vente: 'entree', paiement: 'entree', depense: 'sortie', ponte: '', livraison: '', recomptage: '' }
/** La Production regroupe la ponte et les recomptages des bandes. */
type Genre = 'tout' | 'vente' | 'depense' | 'paiement' | 'production' | 'livraison'
const dansRubrique = (g: Genre, l: LigneJournal) => g === 'tout' || (g === 'production' ? l.genre === 'ponte' || l.genre === 'recomptage' : l.genre === g)
/** Les rubriques de l'historique : une seule à la fois, d'un toucher. */
const RUBRIQUES: [Genre, string][] = [['tout', 'Tout'], ['vente', 'Ventes'], ['depense', 'Dépenses'], ['paiement', 'Paiements'], ['production', 'Production'], ['livraison', 'Livraisons']]
const JOURS = ['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi']
const nomJour = (d: string) => `${JOURS[new Date(`${d}T12:00:00`).getDay()]} ${formatDate(d)}`

/** « Ventes 120 000 F · Dépenses 60 000 F · 2 100 œufs » : ce que pèsent les lignes, rubrique par rubrique. */
function totaux(lignes: LigneJournal[]): string {
  const somme = (g: LigneJournal['genre'], champ: 'montant' | 'oeufs' | 'plateaux') => lignes.filter((l) => l.genre === g).reduce((s, l) => s + (l[champ] ?? 0), 0)
  return [
    somme('vente', 'montant') ? `Ventes ${formatFCFA(somme('vente', 'montant'))}` : '',
    somme('depense', 'montant') ? `Dépenses ${formatFCFA(somme('depense', 'montant'))}` : '',
    somme('paiement', 'montant') ? `Paiements ${formatFCFA(somme('paiement', 'montant'))}` : '',
    somme('ponte', 'oeufs') ? `${somme('ponte', 'oeufs').toLocaleString('fr-FR')} œufs` : '',
    somme('livraison', 'plateaux') ? `${somme('livraison', 'plateaux').toLocaleString('fr-FR')} plateaux chargés` : '',
  ].filter(Boolean).join(' · ')
}

/** Tout ce qui a été saisi, rangé par rubrique puis par jour ; chaque ligne se modifie ou se supprime. */
export function Historique() {
  const d = useDonnees()
  const [genre, setGenre] = useState<Genre>('tout')
  const [client, setClient] = useState('')
  const [produit, setProduit] = useState('')
  const [du, setDu] = useState('')
  const [au, setAu] = useState('')
  const [nb, setNb] = useState(PAS_LIGNES)
  const [aSupprimer, setASupprimer] = useState<LigneJournal | null>(null)
  const [enEdition, setEnEdition] = useState<string | null>(null)
  // La production et les livraisons n'ont ni client ni produit ; un paiement n'a pas de produit.
  const avecClient = genre !== 'production' && genre !== 'livraison'
  const avecProduit = avecClient && genre !== 'paiement'
  const changerRubrique = (g: Genre) => { setGenre(g); setNb(PAS_LIGNES); setEnEdition(null) }

  const lignes = journal(d)
    .filter((l) => !l.supprime_le)
    .filter((l) => dansRubrique(genre, l))
    .filter((l) => !avecClient || !client || l.client_id === client)
    .filter((l) => !avecProduit || !produit || l.produit_id === produit)
    .filter((l) => (!du || l.date >= du) && (!au || l.date <= au))
  const visibles = lignes.slice(0, nb)
  const jours = [...new Set(visibles.map((l) => l.date))]
  const cle = (l: LigneJournal) => `${l.table}-${l.id}`

  return (
    <main>
      <Titre genre="historique">Historique</Titre>
      <div className="puces rubriques" role="group" aria-label="Rubrique">
        {RUBRIQUES.map(([g, nom]) => (
          <button key={g} type="button" className={genre === g ? 'choisi' : ''} aria-pressed={genre === g} onClick={() => changerRubrique(g)}>{nom}</button>
        ))}
      </div>
      <div className="grille2">
        <label>Du<input type="date" value={du} onChange={(e) => setDu(e.target.value)} /></label>
        <label>Au<input type="date" value={au} onChange={(e) => setAu(e.target.value)} /></label>
      </div>
      {avecClient && (
        <label>
          Client ou fournisseur
          <select value={client} onChange={(e) => setClient(e.target.value)}>
            <option value="">Tous</option>
            {[...d.clients].filter((c) => !c.supprime_le).sort((a, b) => a.nom.localeCompare(b.nom)).map((c) => <option key={c.id} value={c.id}>{c.nom}</option>)}
          </select>
        </label>
      )}
      {avecProduit && (
        <label>
          Produit
          <select value={produit} onChange={(e) => setProduit(e.target.value)}>
            <option value="">Tous</option>
            {d.produits.filter((p) => !p.supprime_le && (genre === 'tout' || p.type === genre)).map((p) => (
              <option key={p.id} value={p.id}>{p.nom}{genre === 'tout' ? ` (${p.type === 'vente' ? 'vente' : 'dépense'})` : ''}</option>
            ))}
          </select>
        </label>
      )}

      <p className="resume-historique" data-testid="resume">
        <strong>{lignes.length} saisie{lignes.length > 1 ? 's' : ''}</strong>
        {totaux(lignes) && <span className="discret sous-libelle">{totaux(lignes)}</span>}
      </p>
      {lignes.length === 0 && <EtatVide genre="historique" message="Aucune saisie ne correspond à ces filtres." />}
      {jours.map((jour) => {
        const duJour = visibles.filter((l) => l.date === jour)
        return (
          <section key={jour} aria-label={nomJour(jour)} className="jour-historique">
            <h2>{nomJour(jour)}</h2>
            <div className="discret total-jour">{totaux(duJour)}</div>
            {duJour.map((l) => (
              <article key={cle(l)} className="carte">
                <div className="entete-ligne">
                  <Pastille genre={GENRE_ICONE[l.genre]} petite />
                  <strong>{l.titre}</strong>
                </div>
                <div className={TEINTE_MONTANT[l.genre]}>{l.detail}</div>
                <div className="ligne" style={{ padding: 0 }}>
                  <span className="discret">par {l.auteur}</span>
                  <span style={{ display: 'flex', gap: 32 }}>
                    <button className="lien" onClick={() => setEnEdition(enEdition === cle(l) ? null : cle(l))}>Modifier</button>
                    <button className="lien" onClick={() => setASupprimer(l)}>Supprimer</button>
                  </span>
                </div>
                {enEdition === cle(l) && l.table === 'transactions' && (
                  <ModifierTransaction t={d.transactions.find((t) => t.id === l.id)!} onFini={() => setEnEdition(null)} />
                )}
                {enEdition === cle(l) && l.table === 'paiements' && (
                  <ModifierPaiement p={d.paiements.find((p) => p.id === l.id)!} onFini={() => setEnEdition(null)} />
                )}
                {enEdition === cle(l) && l.table === 'ramassages' && (
                  <ModifierLivraison r={d.ramassages.find((r) => r.id === l.id)!} onFini={() => setEnEdition(null)} />
                )}
                {enEdition === cle(l) && l.table === 'recensements' && (
                  <ModifierRecomptage r={d.recensements.find((r) => r.id === l.id)!} onFini={() => setEnEdition(null)} />
                )}
                {enEdition === cle(l) && l.table === 'ponte' && (
                  <ModifierPonte p={d.ponte.find((p) => p.id === l.id)!} onFini={() => setEnEdition(null)} />
                )}
              </article>
            ))}
          </section>
        )
      })}
      {lignes.length > nb && (
        <button style={{ width: '100%' }} onClick={() => setNb((n) => n + PAS_LIGNES)}>Voir les saisies plus anciennes</button>
      )}

      {aSupprimer && (
        <Confirmation
          message={`Supprimer « ${aSupprimer.titre} » du ${formatDate(aSupprimer.date)} ? Elle restera 30 jours dans la corbeille.`}
          oui="Supprimer"
          onOui={async () => {
            await d.supprimer(aSupprimer.table, aSupprimer.id)
            setASupprimer(null)
          }}
          onNon={() => setASupprimer(null)}
        />
      )}
    </main>
  )
}
