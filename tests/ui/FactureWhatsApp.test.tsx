import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { DonneesFixes } from '../../src/data/useDonnees'
import { FactureFiche } from '../../src/ui/pages/Factures'
import { ferme } from '../fixtures/ferme'

const fichier = new File(['%PDF'], 'Facture TGF-2026-0007.pdf', { type: 'application/pdf' })
vi.mock('../../src/lib/pdfFacture', async (orig) => ({ ...(await orig<typeof import('../../src/lib/pdfFacture')>()), facturePdf: vi.fn(async () => fichier) }))

it('partage la facture en PDF vers WhatsApp', async () => {
  const share = vi.fn(async () => {})
  Object.assign(navigator, { canShare: () => true, share })
  const d = { ...ferme(), reglages: [{ id: 1, facturation: { nom_commercial: 'Ferme Test' } }],
    factures: [{ id: 'f1', numero: 'TGF-2026-0007', date: '2026-10-21', client_id: 'c-dame', montant: 11000, lignes: [] }] }
  render(<DonneesFixes donnees={d}><MemoryRouter initialEntries={['/factures/f1']}><Routes><Route path="/factures/:id" element={<FactureFiche />} /></Routes></MemoryRouter></DonneesFixes>)
  await userEvent.setup().click(screen.getByRole('button', { name: 'Envoyer par WhatsApp' }))
  expect(share).toHaveBeenCalledWith(expect.objectContaining({ files: [fichier], text: expect.stringContaining('facture TGF-2026-0007') }))
})
