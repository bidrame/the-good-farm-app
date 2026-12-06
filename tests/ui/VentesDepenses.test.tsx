import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { DonneesFixes, type Donnees } from '../../src/data/useDonnees'
import { NouvelleFacture } from '../../src/ui/pages/Factures'
import { VentesDepenses } from '../../src/ui/pages/VentesDepenses'
import { ferme } from '../fixtures/ferme'

const esp = (s: string | null) => (s ?? '').replace(/\s/g, ' ')

function afficher(plus: Partial<Donnees> = {}) {
  const d = { ...ferme(), reglages: [{ id: 1, facturation: { nom_commercial: 'X', ninea: '1', rccm: '2', adresse: 'a' } }], ...plus }
  render(
    <DonneesFixes donnees={d}>
      <MemoryRouter initialEntries={['/ventes']}>
        <Routes>
          <Route path="/ventes" element={<VentesDepenses />} />
          <Route path="/factures/nouvelle" element={<NouvelleFacture />} />
        </Routes>
      </MemoryRouter>
    </DonneesFixes>,
  )
  return userEvent.setup()
}

describe('Ventes et dépenses', () => {
  it('liste les ventes avec leurs totaux, puis les dépenses', async () => {
    const u = afficher()
    await u.click(screen.getByRole('button', { name: 'Tout' }))
    expect(within(screen.getByRole('region', { name: 'Liste des ventes' })).getAllByRole('checkbox')).toHaveLength(6)
    expect(esp(screen.getByTestId('total-liste').textContent)).toBe('79 500 F')
    await u.click(screen.getByRole('button', { name: 'Dépenses' }))
    expect(esp(screen.getByTestId('total-liste').textContent)).toBe('60 000 F')
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument()
  })

  it('fait une facture avec les ventes cochées d’un même client', async () => {
    const u = afficher({ factures: [{ id: 'f1', numero: 'TGF-2026-0001', date: '2026-10-22', client_id: 'c-ass', montant: 10000, lignes: [{ designation: 'x', quantite: 4, prix_unitaire: 2500, transaction_id: 't5' }] }] })
    await u.click(screen.getByRole('button', { name: 'Tout' }))
    expect(screen.getByRole('link', { name: 'Facture TGF-2026-0001' })).toBeInTheDocument()
    await u.click(screen.getByRole('checkbox', { name: /01\/10\/2026 à Babacar/ }))
    await u.click(screen.getByRole('checkbox', { name: /21\/10\/2026 à Dame/ }))
    expect(screen.getByRole('status')).toHaveTextContent('un seul client')
    await u.click(screen.getByRole('checkbox', { name: /22\/10\/2026 à Dame/ }))
    expect(esp(screen.getByRole('region', { name: 'Facturer la sélection' }).textContent)).toContain('2 vente(s) · Dame')
    await u.click(screen.getByRole('button', { name: 'Faire la facture' }))
    const ventes = screen.getByRole('region', { name: 'Ventes à facturer' })
    expect(within(ventes).getAllByRole('checkbox').filter((c) => (c as HTMLInputElement).checked)).toHaveLength(2)
    expect(esp(screen.getByTestId('total-facture').textContent)).toBe('17 000 F')
  })
})
