import { render, screen, within } from '@testing-library/react'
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

it('sans partage de fichiers, propose d’enregistrer le PDF puis d’ouvrir WhatsApp, chacun d’un toucher', async () => {
  Object.assign(navigator, { canShare: () => false, share: undefined })
  const open = vi.spyOn(window, 'open')
  URL.createObjectURL = vi.fn(() => 'blob:facture')
  URL.revokeObjectURL = vi.fn()
  const d = { ...ferme(), reglages: [{ id: 1, facturation: { nom_commercial: 'Ferme Test' } }],
    factures: [{ id: 'f1', numero: 'TGF-2026-0007', date: '2026-10-21', client_id: 'c-dame', montant: 11000, lignes: [] }] }
  render(<DonneesFixes donnees={d}><MemoryRouter initialEntries={['/factures/f1']}><Routes><Route path="/factures/:id" element={<FactureFiche />} /></Routes></MemoryRouter></DonneesFixes>)
  await userEvent.setup().click(screen.getByRole('button', { name: 'Envoyer par WhatsApp' }))
  const etapes = await screen.findByRole('status', { name: 'Envoi en deux étapes' })
  expect(open).not.toHaveBeenCalled() // une fenêtre ouverte sans toucher serait bloquée
  const pdf = within(etapes).getByRole('link', { name: '1. Enregistrer le PDF' })
  expect(pdf).toHaveAttribute('href', 'blob:facture')
  expect(pdf).toHaveAttribute('download', 'Facture TGF-2026-0007.pdf')
  expect(within(etapes).getByRole('link', { name: '2. Ouvrir WhatsApp' }).getAttribute('href')).toMatch(/^https:\/\/wa\.me\/\d*\?text=Bonjour%20Dame/)
})

function afficherFacture() {
  const d = { ...ferme(), reglages: [{ id: 1, facturation: { nom_commercial: 'Ferme Test' } }],
    factures: [{ id: 'f1', numero: 'TGF-2026-0007', date: '2026-10-21', client_id: 'c-dame', montant: 11000, lignes: [] }] }
  render(<DonneesFixes donnees={d}><MemoryRouter initialEntries={['/factures/f1']}><Routes><Route path="/factures/:id" element={<FactureFiche />} /></Routes></MemoryRouter></DonneesFixes>)
  return userEvent.setup()
}
const refus = () => Object.assign(new Error('Permission denied'), { name: 'NotAllowedError' })

it('si le téléphone refuse encore après « Toucher pour envoyer », passe aux deux touchers au lieu de tourner en rond', async () => {
  const share = vi.fn(async () => { throw refus() })
  Object.assign(navigator, { canShare: () => true, share })
  URL.createObjectURL = vi.fn(() => 'blob:facture')
  URL.revokeObjectURL = vi.fn()
  const u = afficherFacture()
  await u.click(screen.getByRole('button', { name: 'Envoyer par WhatsApp' }))
  await u.click(await screen.findByRole('button', { name: 'Toucher pour envoyer' }))
  const etapes = await screen.findByRole('status', { name: 'Envoi en deux étapes' })
  expect(within(etapes).getByRole('link', { name: '1. Enregistrer le PDF' })).toHaveAttribute('href', 'blob:facture')
  expect(screen.queryByRole('button', { name: 'Toucher pour envoyer' })).toBeNull()
})

it('si le PDF était déjà prêt et que le téléphone refuse, passe tout de suite aux deux touchers', async () => {
  Object.assign(navigator, { canShare: () => true, share: vi.fn(async () => { throw refus() }) })
  URL.createObjectURL = vi.fn(() => 'blob:facture')
  const u = afficherFacture()
  await new Promise((r) => setTimeout(r, 800)) // le PDF se prépare tout seul à l'ouverture
  await u.click(screen.getByRole('button', { name: 'Envoyer par WhatsApp' }))
  expect(await screen.findByRole('status', { name: 'Envoi en deux étapes' })).toBeInTheDocument()
})
