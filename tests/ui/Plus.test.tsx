import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { Plus } from '../../src/ui/pages/Plus'
import { DonneesFixes } from '../../src/data/useDonnees'
import { ferme } from '../fixtures/ferme'

const esp = (s: string | null | undefined) => (s ?? '').replace(/\s/g, ' ')

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-10-31T10:00:00'))
})
afterEach(() => vi.useRealTimers())

describe('Plus', () => {
  it('met l’argent en premier, chaque page avec son montant', () => {
    render(<DonneesFixes donnees={ferme()}><MemoryRouter><Plus /></MemoryRouter></DonneesFixes>)
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual(['L’argent', 'La ferme', 'Outils'])
    expect(screen.getByRole('link', { name: /Caisse du mois/ })).toHaveAttribute('href', '/caisse')
    // Octobre : 68 500 F encaissés, rien de payé ; 11 000 F de crédit ; 60 000 F d’aliment à payer.
    expect(esp(screen.getByTestId('chiffre-caisse').textContent)).toBe('68 500 F')
    expect(esp(screen.getByTestId('chiffre-clients').textContent)).toBe('11 000 F')
    expect(esp(screen.getByTestId('chiffre-fournisseurs').textContent)).toBe('60 000 F')
  })
})
