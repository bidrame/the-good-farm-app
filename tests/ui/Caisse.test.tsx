import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { Caisse } from '../../src/ui/pages/Caisse'
import { DonneesFixes } from '../../src/data/useDonnees'
import { ferme } from '../fixtures/ferme'
import { ponte } from '../fixtures/bandes'
import { tx } from '../fixtures/tx'

const esp = (s: string | null | undefined) => (s ?? '').replace(/\s/g, ' ')

function afficher(heure = 10, enAttente = 0, stock?: { date: string; oeufs: number }, extra: ReturnType<typeof tx>[] = []) {
  vi.setSystemTime(new Date(`2026-10-31T${String(heure).padStart(2, '0')}:00:00`))
  const d = ferme()
  d.transactions!.push(tx({ id: 'sept', date: '2026-09-15', client_id: 'c-dame', prix_unitaire: 50000 }))
  d.transactions!.push(tx({ id: 'sept-dep', date: '2026-09-15', type: 'depense', client_id: null, produit_id: 'p-alim', prix_unitaire: 40000 }))
  d.ponte = [ponte('b4', '2026-10-30', { oeufs_collectes: 520 })]
  d.transactions!.push(...extra)
  if (stock) d.reglages = [{ id: 1, stock_depart: stock }]
  render(
    <DonneesFixes donnees={d} enAttente={enAttente}>
      <MemoryRouter><Caisse /></MemoryRouter>
    </DonneesFixes>,
  )
}

const carte = (libelle: string) => screen.getAllByText(libelle).map((e) => e.closest('.metrique')).find(Boolean)!

beforeEach(() => vi.useFakeTimers({ toFake: ['Date'] }))
afterEach(() => vi.useRealTimers())

describe('Caisse du mois', () => {
  it('montre une perte en rouge et dit si les montants montent ou baissent', () => {
    afficher(10, 0, undefined, [tx({ id: 'grosse-dep', date: '2026-10-20', type: 'depense', client_id: null, produit_id: 'p-alim', prix_unitaire: 200000, montant_paye: 200000 })])
    // 68 500 F encaissés − 200 000 F payés : la caisse est en perte, avec le signe moins.
    expect(screen.getByTestId('resultat').closest('.vedette')).toHaveClass('vedette-perte')
    expect(esp(screen.getByTestId('resultat').textContent)).toBe('-131 500 F')
    expect(esp(carte('Ventes').textContent)).toContain('▲ 59 % de plus')
  })

  it('garde le bandeau vert quand le mois est gagnant', () => {
    afficher()
    expect(screen.getByTestId('resultat').closest('.vedette')).not.toHaveClass('vedette-perte')
  })

  it('résume le mois en cours avec la variation', () => {
    afficher()
    expect(esp(carte('Ventes').textContent)).toContain('79 500 F')
    expect(esp(carte('Ventes').textContent)).toContain('▲ 59 %')
    expect(esp(carte('Dépenses').textContent)).toContain('60 000 F')
    expect(carte('Dépenses').querySelector('.mauvais')).toHaveTextContent('▲') // des dépenses en hausse, c'est en rouge
  })

  it('en tête, l’argent réellement reçu et payé dans le mois, comparé aux mêmes jours du mois d’avant', () => {
    afficher()
    // Octobre : 79 500 F vendus dont 11 000 F à crédit, aliment de 60 000 F pas encore payé.
    const tete = screen.getByRole('region', { name: 'Caisse de octobre' })
    expect(tete).toHaveTextContent('Mois en cours, au 31 octobre')
    expect(esp(screen.getByTestId('recettes').textContent)).toBe('68 500 F')
    expect(esp(screen.getByTestId('depenses').textContent)).toBe('0 F')
    expect(esp(screen.getByTestId('resultat').textContent)).toBe('68 500 F')
    // Septembre : 50 000 F encaissés.
    expect(esp(screen.getByText(/de plus qu’au/).textContent)).toBe('▲ 18 500 F de plus qu’au 30 septembre')
  })

  it('un mois en cours se compare aux mêmes jours du mois d’avant, pas au mois entier', () => {
    vi.setSystemTime(new Date('2026-10-10T10:00:00'))
    const d = ferme()
    d.transactions = [
      tx({ id: 's1', date: '2026-09-05', client_id: 'c-dame', prix_unitaire: 20000 }),
      tx({ id: 's2', date: '2026-09-25', client_id: 'c-dame', prix_unitaire: 80000 }),
      tx({ id: 'o1', date: '2026-10-08', client_id: 'c-dame', prix_unitaire: 30000 }),
    ]
    d.paiements = []
    render(<DonneesFixes donnees={d}><MemoryRouter><Caisse /></MemoryRouter></DonneesFixes>)
    // Au 10 septembre, 20 000 F seulement : la vente du 25 n'entre pas dans la comparaison.
    expect(esp(screen.getByText(/au 10 septembre$/).textContent)).toBe('▲ 10 000 F de plus qu’au 10 septembre')
    expect(esp(carte('Ventes').textContent)).toContain('▲ 50 %')
  })

  it('dit « autant » quand il reste la même somme qu’aux mêmes jours du mois d’avant', () => {
    vi.setSystemTime(new Date('2026-10-10T10:00:00'))
    const d = ferme()
    d.transactions = [
      tx({ id: 's1', date: '2026-09-05', client_id: 'c-dame', prix_unitaire: 20000 }),
      tx({ id: 'o1', date: '2026-10-08', client_id: 'c-dame', prix_unitaire: 20000 }),
    ]
    d.paiements = []
    render(<DonneesFixes donnees={d}><MemoryRouter><Caisse /></MemoryRouter></DonneesFixes>)
    expect(screen.getByText('Autant qu’au 10 septembre')).toBeInTheDocument()
  })

  it('montre ce qui reste dehors : on vous doit, vous devez', () => {
    afficher()
    // Le crédit de 11 000 F ; les aliments d’octobre (60 000 F) et de septembre (40 000 F), saisis sans fournisseur et pas payés.
    expect(esp(screen.getByTestId('non-encaisse').textContent)).toBe('11 000 F')
    expect(esp(screen.getByTestId('dettes').textContent)).toBe('100 000 F')
    expect(screen.getByTestId('dettes').closest('a')).toHaveAttribute('href', '/fournisseurs')
  })

  it('montre la marge brute : ventes moins les coûts directs (l’aliment d’office)', () => {
    afficher(10, 0, undefined, [tx({ id: 'sal', date: '2026-10-28', type: 'depense', client_id: null, produit_id: 'p-sal', prix_unitaire: 10000 })])
    // Ventes 79 500 − aliment 60 000 ; les salaires ne comptent pas.
    expect(esp(screen.getByTestId('marge-brute').textContent)).toContain('19 500 F25 % des ventes')
  })

  it('sans pourcentage quand les coûts directs dépassent le double des ventes', () => {
    afficher(10, 0, undefined, [tx({ id: 'alim', date: '2026-10-28', type: 'depense', client_id: null, produit_id: 'p-alim', prix_unitaire: 200000 })])
    expect(esp(screen.getByTestId('marge-brute').textContent)).toMatch(/-180 500 F$/)
  })

  it('le bénéfice du mois : ventes moins dépenses, payées ou non', () => {
    afficher()
    expect(esp(screen.getByTestId('benefice').textContent)).toBe('19 500 F')
  })

  it('les cartes Ventes et Dépenses ouvrent la saisie', () => {
    afficher()
    expect(screen.getByRole('link', { name: 'Saisir une vente' })).toHaveAttribute('href', '/saisir')
    expect(screen.getByRole('link', { name: 'Saisir une dépense' })).toHaveAttribute('href', '/saisir?type=depense')
  })
})
