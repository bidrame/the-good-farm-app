import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { Accueil } from '../../src/ui/pages/Accueil'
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
      <MemoryRouter><Accueil /></MemoryRouter>
    </DonneesFixes>,
  )
}


beforeEach(() => vi.useFakeTimers({ toFake: ['Date'] }))
afterEach(() => vi.useRealTimers())

describe('Accueil en trois blocs', () => {
  it('répond à trois questions : œufs au magasin, argent du mois, à faire', () => {
    afficher(10, 0, { date: '2026-10-29', oeufs: 300 })
    expect(screen.getAllByRole('region').map((r) => r.getAttribute('aria-label'))).toEqual(['Œufs au magasin', 'Argent de octobre', 'À faire'])
    expect(screen.queryByText('Ventes')).toBeNull() // plus de cartes en double : le détail est dans Caisse
  })

  it('le stock, en plateaux et par calibre, ouvre la page Stock', () => {
    vi.setSystemTime(new Date('2026-10-31T10:00:00'))
    const d = ferme()
    d.ponte = []
    d.transactions = []
    d.reglages = [{ id: 1, stock_depart: { date: '2026-10-29', oeufs: 1210, par_calibre: { gros: 900, petit: 300 } }, boxes: [1, 2, 3, 4].map((numero) => ({ numero, ouvrier_id: null })) }]
    render(<DonneesFixes donnees={d}><MemoryRouter><Accueil /></MemoryRouter></DonneesFixes>)
    expect(esp(screen.getByTestId('stock').textContent)).toBe('40 plateaux + 10')
    expect(screen.getByLabelText('Stock par calibre')).toHaveTextContent('Gros 30Petit 10')
    expect(screen.getByTestId('stock').closest('a')).toHaveAttribute('href', '/stock')
  })

  it('invite à faire l’inventaire quand le stock n’est pas encore connu', () => {
    afficher()
    expect(screen.getByRole('link', { name: /Faire l’inventaire du magasin/ })).toHaveAttribute('href', '/reglages')
  })

  it('dit si la ponte du jour est saisie', () => {
    afficher()
    expect(screen.getByTestId('ponte-du-jour')).toHaveTextContent('Ponte du jour à saisir')
    expect(screen.getByTestId('ponte-du-jour')).toHaveAttribute('href', '/ponte')
  })

  it('argent du mois : ce qui reste en caisse, ce qu’on vous doit, ce que vous devez', () => {
    afficher()
    // Octobre : 68 500 F encaissés, rien de payé ; 11 000 F de crédit client ; 100 000 F d’aliment pas encore payé.
    expect(esp(screen.getByTestId('reste').textContent)).toBe('68 500 F')
    expect(screen.getByTestId('reste').closest('a')).toHaveAttribute('href', '/caisse')
    expect(esp(screen.getByTestId('on-vous-doit').textContent)).toBe('11 000 F')
    expect(screen.getByTestId('on-vous-doit').closest('a')).toHaveAttribute('href', '/clients')
    expect(esp(screen.getByTestId('vous-devez').textContent)).toBe('100 000 F')
    expect(screen.getByTestId('vous-devez').closest('a')).toHaveAttribute('href', '/fournisseurs')
  })

  it('à faire : trois actions au plus, chacune avec son bouton, le reste derrière la cloche', () => {
    vi.setSystemTime(new Date('2026-10-31T19:00:00'))
    const d = ferme()
    d.ponte = [ponte('b4', '2026-10-30', { oeufs_collectes: 520 })]
    d.clients!.push({ id: 'f-sow', nom: 'Aliment Sow' })
    d.transactions!.push(tx({ id: 'dette', date: '2026-09-01', type: 'depense', client_id: 'f-sow', produit_id: 'p-alim', prix_unitaire: 80000, montant_paye: 0 }))
    render(<DonneesFixes donnees={d}><MemoryRouter><Accueil /></MemoryRouter></DonneesFixes>)
    const zone = screen.getByRole('region', { name: 'À faire' })
    expect(zone.querySelectorAll('.a-faire').length).toBeLessThanOrEqual(3)
    expect(zone).not.toHaveTextContent('Ponte du jour pas encore saisie') // déjà dite dans le bloc des œufs
    expect(screen.getByTestId('ponte-du-jour')).toHaveTextContent('Ponte du jour à saisir')
    expect(within(zone).getByRole('link', { name: 'Voir la dette' })).toHaveAttribute('href', '/fournisseurs')
    const cloche = screen.getByRole('link', { name: /^Alertes : \d+ à voir$/ })
    expect(cloche.querySelector('.pastille-nombre')).toHaveClass('danger')
  })

  it('« Vu » range une action et fait monter la suivante', async () => {
    localStorage.clear()
    afficher(19)
    const zone = screen.getByRole('region', { name: 'À faire' })
    const premiere = zone.querySelector('.a-faire')!.textContent
    await userEvent.setup({ advanceTimers: vi.advanceTimersByTime }).click(within(zone).getAllByRole('button', { name: /^Marquer comme vu/ })[0])
    expect(zone.querySelector('.a-faire')?.textContent ?? '').not.toBe(premiere)
    localStorage.clear()
  })

  it('ne répète pas le bandeau d’attente, déjà affiché en haut de chaque écran', () => {
    afficher(10, 2)
    expect(screen.queryByText(/En attente d’envoi/)).toBeNull()
  })
})

describe('Accueil sans alerte', () => {
  it('rien d’urgent : un mot simple, pas de pastille sur la cloche', () => {
    vi.setSystemTime(new Date('2026-10-31T10:00:00'))
    const d = ferme()
    d.bandes = []
    d.reglages = [{ id: 1, derniere_sauvegarde: '2026-10-30' }]
    render(<DonneesFixes donnees={d}><MemoryRouter><Accueil /></MemoryRouter></DonneesFixes>)
    expect(screen.getByText('Rien d’urgent aujourd’hui ✓')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Alertes' }).querySelector('.pastille-nombre')).toBeNull()
  })
})

describe('Recherche', () => {
  it('trouve un client et sa dette, une page, une bande, sans connaître les menus', async () => {
    afficher()
    const u = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    await u.type(screen.getByRole('searchbox', { name: 'Chercher' }), 'dam')
    const res = screen.getByRole('list', { name: 'Résultats' })
    expect(within(res).getByRole('link', { name: /Dame · client · doit 11\s000 F/ })).toHaveAttribute('href', '/clients/c-dame')
    await u.clear(screen.getByRole('searchbox', { name: 'Chercher' }))
    await u.type(screen.getByRole('searchbox', { name: 'Chercher' }), 'stock')
    expect(within(screen.getByRole('list', { name: 'Résultats' })).getByRole('link', { name: /Stock d’œufs/ })).toHaveAttribute('href', '/stock')
    await u.clear(screen.getByRole('searchbox', { name: 'Chercher' }))
    await u.type(screen.getByRole('searchbox', { name: 'Chercher' }), 'bande 4')
    expect(within(screen.getByRole('list', { name: 'Résultats' })).getByRole('link', { name: /BANDE 4/ })).toHaveAttribute('href', '/bandes/b4')
  })

  it('met les personnes d’abord et ne sort pas toutes les bandes pour « ba »', async () => {
    afficher()
    await userEvent.setup({ advanceTimers: vi.advanceTimersByTime }).type(screen.getByRole('searchbox', { name: 'Chercher' }), 'ba')
    const liens = within(screen.getByRole('list', { name: 'Résultats' })).getAllByRole('link')
    expect(liens.slice(0, 2).map((l) => l.textContent)).toEqual([expect.stringContaining('ABABACAR'), expect.stringContaining('Babacar')])
    expect(liens.some((l) => /BANDE/.test(l.textContent ?? ''))).toBe(false)
  })

  it('dit quand rien ne correspond', async () => {
    afficher()
    await userEvent.setup({ advanceTimers: vi.advanceTimersByTime }).type(screen.getByRole('searchbox', { name: 'Chercher' }), 'zzz')
    expect(screen.getByText('Rien ne correspond à « zzz ».')).toBeInTheDocument()
  })
})
