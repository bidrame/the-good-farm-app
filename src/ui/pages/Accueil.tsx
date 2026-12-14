import { IconBell, IconChevronRight } from '@tabler/icons-react'
import { Link } from 'react-router-dom'
import { useDonnees } from '../../data/useDonnees'
import { bandesEnProduction } from '../../lib/calculs/bandes'
import { boxesFerme } from '../../lib/calculs/boxes'
import { CALIBRES, manquesParCalibre, nomCle, NOM_CALIBRE, ORDRE_CLES, stockParCalibre } from '../../lib/calculs/calibres'
import { tresorerieMois } from '../../lib/calculs/bilans'
import { soldesClients } from '../../lib/calculs/credits'
import { OEUFS_PAR_PLATEAU, plateauxComplets, decomposer, stockOeufs } from '../../lib/calculs/oeufs'
import { aujourdhui, formatFCFA } from '../../lib/format'
import { Alerte } from '../composants/communs'
import { Logo } from '../composants/Logo'
import { Pastille } from '../composants/Pastille'
import { Recherche } from '../composants/Recherche'
import { useAlertes } from '../useAlertes'
import { NOMS_MOIS, totalAPayer } from './Caisse'

/** À faire sur l'accueil : les plus urgentes seulement, le reste est derrière la cloche. */
const MAX_A_FAIRE = 3

const enPlateaux = (oeufs: number) => {
  const { lots, restants } = decomposer(oeufs, OEUFS_PAR_PLATEAU)
  return `${lots} plateau${lots > 1 ? 'x' : ''}${restants ? ` + ${restants}` : ''}`
}

/**
 * L'accueil répond à trois questions : combien d'œufs au magasin, où en est l'argent du mois, qu'y a-t-il à faire.
 * Le détail est une touche plus loin (Stock, Caisse, Clients, Fournisseurs, Alertes) ; la recherche mène au reste.
 */
export function Accueil() {
  const { transactions, paiements, clients, produits, bandes, ponte, reglages } = useDonnees()
  const ref = aujourdhui()
  const r = reglages[0]
  const nomMois = NOMS_MOIS[Number(ref.slice(5, 7)) - 1]

  const stock = r?.stock_depart ? Math.max(0, stockOeufs({ pontes: ponte, transactions, produits, depart: r.stock_depart })) : null
  const donneesStock = r?.stock_depart ? { pontes: ponte, transactions, produits, depart: r.stock_depart, bandes, boxes: boxesFerme(r, bandes) } : null
  const calibres = donneesStock ? stockParCalibre(donneesStock) : {}
  const manques = donneesStock ? manquesParCalibre(donneesStock) : {}
  const enProd = bandesEnProduction(bandes, ponte, ref)
  const ponteDuJour = ponte.filter((p) => p.date === ref && !p.supprime_le)
  const saisies = enProd.filter((b) => ponteDuJour.some((p) => p.bande_id === b.id)).length
  const oeufsDuJour = ponteDuJour.reduce((s, p) => s + p.oeufs_collectes - p.oeufs_perdus, 0)

  const caisse = tresorerieMois(transactions, paiements, ref.slice(0, 7))
  const reste = caisse.entre - caisse.sorti
  const onVousDoit = soldesClients(clients, transactions, paiements).filter((s) => s.solde > 0).reduce((t, s) => t + s.solde, 0)
  const vousDevez = totalAPayer({ clients, transactions, paiements }, ref)

  const { nouvelles, marquerVue } = useAlertes()
  // La ponte du jour a déjà sa ligne dans le bloc des œufs : pas besoin de la répéter dans « À faire ».
  const autres = nouvelles.filter((a) => a.code !== 'ponte_non_saisie')
  const aFaire = autres.slice(0, MAX_A_FAIRE)

  return (
    <main className="accueil">
      <header className="entete-accueil">
        <Logo taille={38} />
        <h1>The Good Farm</h1>
        <Link to="/alertes" className="cloche" aria-label={nouvelles.length ? `Alertes : ${nouvelles.length} à voir` : 'Alertes'}>
          <IconBell size={24} stroke={1.75} aria-hidden="true" />
          {nouvelles.length > 0 && (
            <span className={`pastille-nombre ${nouvelles.some((a) => a.niveau === 'danger') ? 'danger' : 'attention'}`} aria-hidden="true">{nouvelles.length}</span>
          )}
        </Link>
      </header>

      <Recherche />

      <section className="bloc-accueil" aria-label="Œufs au magasin">
        {stock != null ? (
          <Link to="/stock" className="bloc-lien">
            <span className="bloc-titre"><Pastille genre="stock" petite />Œufs au magasin<IconChevronRight className="chevron" size={18} aria-hidden="true" /></span>
            <span className="bloc-chiffre" data-testid="stock">{enPlateaux(stock)}</span>
            {CALIBRES.some((c) => calibres[c] || manques[c]) && (
              <span className="stock-calibres" aria-label="Stock par calibre">
                {ORDRE_CLES.map((k) => k !== 'autre' && manques[k]
                  ? <span key={k} className="calibre-manque" title="À vérifier"><span className={`pastille-calibre ${k}`}>{NOM_CALIBRE[k]}</span> −{plateauxComplets(manques[k]!)} ⚠</span>
                  : calibres[k] ? <span key={k}><span className={`pastille-calibre ${k}`}>{nomCle(k)}</span> {plateauxComplets(calibres[k]!)}</span> : null)}
              </span>
            )}
          </Link>
        ) : (
          <Link to="/reglages" className="bloc-lien">
            <span className="bloc-titre"><Pastille genre="stock" petite />Œufs au magasin</span>
            <span className="lien-action">Faire l’inventaire du magasin</span>
          </Link>
        )}
        {enProd.length > 0 && (
          <Link to="/ponte" className={`ligne-ponte${saisies === enProd.length ? ' faite' : ''}`} data-testid="ponte-du-jour">
            {saisies === enProd.length
              ? <>Ponte du jour saisie ✓ <strong>{enPlateaux(oeufsDuJour)}</strong></>
              : saisies === 0 ? <>Ponte du jour à saisir</> : <>Ponte du jour : {saisies} bande{saisies > 1 ? 's' : ''} sur {enProd.length}</>}
          </Link>
        )}
      </section>

      <section className="bloc-accueil" aria-label={`Argent de ${nomMois}`}>
        <Link to="/caisse" className="bloc-lien">
          <span className="bloc-titre"><Pastille genre="paiement" petite />Argent de {nomMois}<IconChevronRight className="chevron" size={18} aria-hidden="true" /></span>
          <span className="libelle-chiffre">Il reste en caisse</span>
          <span className={`bloc-chiffre${reste < 0 ? ' sortie' : ''}`} data-testid="reste">{formatFCFA(reste)}</span>
        </Link>
        <Link to="/clients" className="ligne-argent">
          <span>On vous doit</span><strong className={onVousDoit > 0 ? 'entree' : ''} data-testid="on-vous-doit">{formatFCFA(onVousDoit)}</strong>
        </Link>
        <Link to="/fournisseurs" className="ligne-argent">
          <span>Vous devez</span><strong className={vousDevez > 0 ? 'sortie' : ''} data-testid="vous-devez">{formatFCFA(vousDevez)}</strong>
        </Link>
      </section>

      <section className="bloc-accueil" aria-label="À faire">
        <h2 className="bloc-titre">À faire</h2>
        {aFaire.length === 0 && <p className="tout-va-bien" role="status">Rien d’urgent aujourd’hui ✓</p>}
        {aFaire.map((a) => (
          <div key={a.cle} className="a-faire">
            <Alerte alerte={a} />
            <div className="actions-alerte">
              {a.action && <Link to={a.action.vers} className="bouton-lien">{a.action.libelle}</Link>}
              <button onClick={() => marquerVue(a.cle)} aria-label={`Marquer comme vu : ${a.message}`}>Vu</button>
            </div>
          </div>
        ))}
        {autres.length > MAX_A_FAIRE && (
          <Link to="/alertes" className="lien-action">Voir les {nouvelles.length} alertes</Link>
        )}
      </section>
    </main>
  )
}
