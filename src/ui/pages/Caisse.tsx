import { Link } from 'react-router-dom'
import { useDonnees } from '../../data/useDonnees'
import { bilanMensuel, margeBruteMois, produitsDirects, tresorerieMois } from '../../lib/calculs/bilans'
import { soldesClients } from '../../lib/calculs/credits'
import { dettesFournisseurs, resteSansFournisseur } from '../../lib/calculs/dettes'
import { aujourdhui, formatFCFA } from '../../lib/format'
import { Compteur } from '../composants/animations'
import { CarteMetrique } from '../composants/communs'
import { Titre } from '../composants/Pastille'

export const NOMS_MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre']

export function moisPrecedent(periode: string): string {
  const [a, m] = periode.split('-').map(Number)
  return m === 1 ? `${a - 1}-12` : `${a}-${String(m - 1).padStart(2, '0')}`
}

const variation = (actuel: number, precedent: number | undefined) => (precedent ? (actuel - precedent) / precedent : null)

/** Tout ce qui reste à payer : dettes fournisseurs et dépenses saisies sans fournisseur pas encore réglées. */
export function totalAPayer(d: Pick<ReturnType<typeof useDonnees>, 'clients' | 'transactions' | 'paiements'>, ref: string): number {
  return dettesFournisseurs(d.clients, d.transactions, d.paiements, ref).total + resteSansFournisseur(d.transactions)
}

/** Garde ce qui date du jour `jour` du mois ou d'avant : pour comparer un mois en cours aux mêmes jours du mois d'avant. */
const jusquAu = <T extends { date: string }>(l: T[], jour: string) => l.filter((x) => x.date.slice(8, 10) <= jour)

/**
 * L'argent du mois : un seul chiffre en tête (ce qui reste en caisse), puis le mois payé ou non, puis ce qui reste dehors.
 * Un mois en cours se compare aux mêmes jours du mois d'avant, pas au mois entier.
 */
export function Caisse() {
  const { transactions, paiements, clients, produits, reglages } = useDonnees()
  const ref = aujourdhui()
  const mois = ref.slice(0, 7)
  const jour = ref.slice(8, 10)
  const nomMois = NOMS_MOIS[Number(mois.slice(5)) - 1]
  const precedent = moisPrecedent(mois)
  const nomMoisPrecedent = NOMS_MOIS[Number(precedent.slice(5)) - 1]
  // Le 31 octobre se compare au 30 septembre, dernier jour du mois.
  const dernierJourAvant = new Date(Number(precedent.slice(0, 4)), Number(precedent.slice(5)), 0).getDate()
  const auMemeJour = `au ${Math.min(Number(jour), dernierJourAvant)} ${nomMoisPrecedent}`
  const txAvant = jusquAu(transactions, jour)
  const ce = bilanMensuel(transactions).find((l) => l.periode === mois) ?? { ventes: 0, depenses: 0, resultat: 0 }
  const avant = bilanMensuel(txAvant).find((l) => l.periode === precedent)
  const onVousDoit = soldesClients(clients, transactions, paiements).filter((s) => s.solde > 0).reduce((t, s) => t + s.solde, 0)
  const vousDevez = totalAPayer({ clients, transactions, paiements }, ref)
  // Le chiffre de tête part de l'argent réellement encaissé et payé dans le mois (ventes et dettes réglées comprises).
  const caisse = tresorerieMois(transactions, paiements, mois)
  const reste = caisse.entre - caisse.sorti
  const caisseAvant = tresorerieMois(txAvant, jusquAu(paiements, jour), precedent)
  // Écart en francs : un pourcentage n'a pas de sens quand le reste est négatif.
  const ecartReste = caisseAvant.entre || caisseAvant.sorti ? reste - (caisseAvant.entre - caisseAvant.sorti) : null
  const marge = margeBruteMois(transactions, mois, produitsDirects(produits, reglages[0]?.couts_directs))

  return (
    <main>
      <Titre genre="paiement">Caisse de {nomMois}</Titre>
      <section aria-label={`Caisse de ${nomMois}`} className={`vedette${reste < 0 ? ' vedette-perte' : ''}`}>
        <div className="discret">Mois en cours, au {Number(jour)} {nomMois}</div>
        <div className="reste">Il reste en caisse</div>
        <div className="grand" data-testid="resultat"><Compteur valeur={reste} format={formatFCFA} /></div>
        {ecartReste != null && (
          <div className="variation">{ecartReste === 0 ? `Autant qu’${auMemeJour}` : `${ecartReste > 0 ? `▲ ${formatFCFA(ecartReste)} de plus` : `▼ ${formatFCFA(-ecartReste)} de moins`} qu’${auMemeJour}`}</div>
        )}
        <div className="bilan-mois">
          <span>Argent reçu</span><strong data-testid="recettes">{formatFCFA(caisse.entre)}</strong>
          <span>Argent payé</span><strong data-testid="depenses">{caisse.sorti ? `− ${formatFCFA(caisse.sorti)}` : formatFCFA(0)}</strong>
        </div>
      </section>

      <h2>Le mois, payé ou pas</h2>
      <div className="grille2">
        <Link to="/saisir" aria-label="Saisir une vente" style={{ color: 'inherit', textDecoration: 'none' }}>
          <CarteMetrique genre="vente" libelle="Ventes" valeur={formatFCFA(ce.ventes)} variation={variation(ce.ventes, avant?.ventes)} />
        </Link>
        <Link to="/saisir?type=depense" aria-label="Saisir une dépense" style={{ color: 'inherit', textDecoration: 'none' }}>
          <CarteMetrique genre="depense" libelle="Dépenses" valeur={formatFCFA(ce.depenses)} variation={variation(ce.depenses, avant?.depenses)} hausseMauvaise />
        </Link>
      </div>
      {avant && <p className="precision-comparaison">Les flèches comparent aux mêmes jours de {nomMoisPrecedent} ({auMemeJour}).</p>}
      <div className="carte" aria-label="Bénéfice du mois">
        <div className="ligne">
          <span>Ventes moins dépenses</span>
          <strong className={ce.resultat < 0 ? 'sortie' : 'entree'} data-testid="benefice">{formatFCFA(ce.resultat)}</strong>
        </div>
        {marge.taux != null && (
          <div className="ligne" data-testid="marge-brute">
            <span>Marge brute<span className="discret sous-libelle">ventes moins aliment et coûts directs</span></span>
            {/* Avec peu de ventes (début de mois), un pourcentage comme −1 200 % n'apprend rien. */}
            <strong className="chiffre-marge">{formatFCFA(marge.marge)}{marge.taux >= -1 && <span className="discret sous-libelle">{Math.round(marge.taux * 100)} % des ventes</span>}</strong>
          </div>
        )}
      </div>

      <h2>Encore dehors</h2>
      <section className="bloc-accueil encore-dehors" aria-label="Encore dehors">
        <Link to="/clients" className="ligne-argent">
          <span>On vous doit<span className="discret sous-libelle">ventes pas encore payées</span></span>
          <strong className="entree" data-testid="non-encaisse">{formatFCFA(onVousDoit)}</strong>
        </Link>
        <Link to="/fournisseurs" className="ligne-argent">
          <span>Vous devez<span className="discret sous-libelle">achats pas encore payés</span></span>
          <strong className="sortie" data-testid="dettes">{formatFCFA(vousDevez)}</strong>
        </Link>
      </section>
    </main>
  )
}
