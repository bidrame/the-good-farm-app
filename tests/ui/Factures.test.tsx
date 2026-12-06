import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { DonneesFixes, type Donnees } from '../../src/data/useDonnees'
import { FactureFiche, FacturationReglages, Factures, NouvelleFacture } from '../../src/ui/pages/Factures'
import { ferme } from '../fixtures/ferme'

const esp = (s: string | null) => (s ?? '').replace(/\s/g, ' ')
const IDENTITE = { nom_commercial: 'Ferme Test', ninea: '000111222', rccm: 'SN.DKR.2023.A.1', adresse: 'Quartier X', ville: 'Dakar', signature: '<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0L10 10"/></svg>' }

function afficher(chemin: string, plus: Partial<Donnees> = {}) {
  const d = { ...ferme(), reglages: [{ id: 1, facturation: IDENTITE }], ...plus }
  const enregistrer = vi.fn(async (_t: string, l: Record<string, unknown>) => (l.id as string) ?? 'x')
  render(
    <DonneesFixes donnees={d} actions={{ enregistrer }}>
      <MemoryRouter initialEntries={[chemin]}>
        <Routes>
          <Route path="/factures" element={<Factures />} />
          <Route path="/factures/nouvelle" element={<NouvelleFacture />} />
          <Route path="/factures/reglages" element={<FacturationReglages />} />
          <Route path="/factures/:id" element={<FactureFiche />} />
        </Routes>
      </MemoryRouter>
    </DonneesFixes>,
  )
  return { enregistrer, u: userEvent.setup() }
}

describe('Factures', () => {
  it('crée une facture à partir des ventes non facturées du client', async () => {
    const { u, enregistrer } = afficher('/factures/nouvelle?client=c-dame')
    const ventes = screen.getByRole('region', { name: 'Ventes à facturer' })
    await u.clear(screen.getByLabelText('Ventes du'))
    await u.type(screen.getByLabelText('Ventes du'), '2026-10-01')
    expect(within(ventes).getAllByRole('checkbox')).toHaveLength(2)
    await u.click(within(ventes).getAllByRole('checkbox')[1])
    expect(esp(screen.getByTestId('total-facture').textContent)).toBe('11 000 F')
    await u.click(screen.getByRole('button', { name: 'Ajouter un produit' }))
    await u.click(screen.getByRole('button', { name: 'Autre…' }))
    await u.type(screen.getByLabelText('Désignation'), 'Livraison')
    await u.type(screen.getByLabelText('Prix unitaire'), '2000')
    expect(esp(screen.getByTestId('total-facture').textContent)).toBe('13 000 F')
    await u.click(screen.getByRole('button', { name: 'Créer la facture' }))
    expect(screen.getByRole('alert')).toHaveTextContent('numéro de téléphone')
    await u.type(screen.getByLabelText(/Votre numéro de téléphone/), '77 000 00 02')
    await u.click(screen.getByRole('button', { name: 'Créer la facture' }))
    expect(screen.getByRole('alert')).toHaveTextContent('tampon PAYÉ')
    await u.click(within(screen.getByRole('group', { name: /tampon/ })).getByRole('button', { name: 'Oui, payée' }))
    await u.click(screen.getByRole('button', { name: 'Créer la facture' }))
    expect(enregistrer).toHaveBeenCalledWith('factures', expect.objectContaining({
      client_id: 'c-dame', montant: 13000, emetteur: { telephone: '77 000 00 02' }, tampon_paye: true,
      lignes: [expect.objectContaining({ transaction_id: 't3', quantite: 5, prix_unitaire: 2200 }), expect.objectContaining({ designation: 'Livraison', prix_unitaire: 2000 })],
    }))
    expect(enregistrer.mock.calls[0][1]).not.toHaveProperty('numero')
    expect(enregistrer.mock.calls[0][1]).not.toHaveProperty('echeance')
  })

  it('affiche la facture avec NINEA, RCCM, montant en lettres, cachet et signature', () => {
    afficher('/factures/f1', {
      factures: [{ id: 'f1', numero: 'TGF-2026-0007', date: '2026-10-21', client_id: 'c-dame', montant: 11000, emetteur: { telephone: '77 000 00 02' }, tampon_paye: true, lignes: [{ designation: 'Œufs — 21/10/2026', quantite: 5, unite: 'plateau', prix_unitaire: 2200, transaction_id: 't3' }] }],
    })
    const doc = screen.getByRole('article', { name: 'Facture' })
    const texte = esp(doc.textContent)
    expect(texte).toContain('TGF-2026-0007')
    expect(texte).toContain('NINEA 000111222')
    expect(texte).toContain('RCCM SN.DKR.2023.A.1')
    expect(texte).toContain('onze mille (11 000) francs CFA')
    expect(texte).toContain('Tél. 77 000 00 02')
    expect(texte).toContain('Le Gérant')
    expect(within(doc).getByRole('img', { name: 'Tampon PAYÉ' })).toBeInTheDocument()
    expect(texte).toContain('5 plateaux')
    expect(within(doc).getByRole('img', { name: 'Cachet FERME TEST' })).toBeInTheDocument()
    expect(within(doc).getByRole('img', { name: 'Signature' })).toHaveAttribute('src', expect.stringMatching(/^data:image\/svg\+xml/))
    expect(screen.getByRole('button', { name: 'Imprimer / PDF' })).toBeEnabled()
  })

  it('ajoute un produit de la liste avec son calibre, et l’enregistre comme vente', async () => {
    const { u, enregistrer } = afficher('/factures/nouvelle?client=c-dame')
    await u.click(screen.getByRole('button', { name: 'Ajouter un produit' }))
    const ligne = screen.getByRole('group', { name: 'Produit 1' })
    await u.click(within(ligne).getByRole('button', { name: 'Œufs' }))
    expect(within(ligne).getByLabelText('Prix unitaire')).toHaveValue('2200')
    await u.click(within(ligne).getByRole('button', { name: 'Gros' }))
    await u.clear(within(ligne).getByLabelText('Quantité (plateaux)'))
    await u.type(within(ligne).getByLabelText('Quantité (plateaux)'), '10')
    await u.type(screen.getByLabelText(/Votre numéro de téléphone/), '77 000 00 02')
    await u.click(within(screen.getByRole('group', { name: /tampon/ })).getByRole('button', { name: 'Non' }))
    await u.click(screen.getByRole('button', { name: 'Créer la facture' }))
    expect(enregistrer).toHaveBeenCalledWith('transactions', expect.objectContaining({
      type: 'vente', client_id: 'c-dame', produit_id: 'p-oeufs', calibre: 'gros', quantite: 10, prix_unitaire: 2200, montant: 22000, montant_paye: 0,
    }))
    const facture = enregistrer.mock.calls.find((c) => c[0] === 'factures')![1] as { lignes: { designation: string; transaction_id: string }[] }
    expect(facture.lignes.at(-1)!.designation).toMatch(/^Œufs \(gros\)/)
  })

  it('complète le nom du client pour la facture et le garde sur sa fiche', async () => {
    const { u, enregistrer } = afficher('/factures/nouvelle?client=c-dame')
    const champ = screen.getByLabelText(/Nom sur la facture/)
    expect(champ).toHaveValue('Dame')
    await u.clear(champ)
    await u.type(champ, 'Dame Diop, Boutique Keur Dame')
    await u.click(screen.getByRole('button', { name: 'Toutes les ventes' }))
    await u.type(screen.getByLabelText(/Votre numéro de téléphone/), '77 000 00 02')
    await u.click(within(screen.getByRole('group', { name: /tampon/ })).getByRole('button', { name: 'Non' }))
    await u.click(screen.getByRole('button', { name: 'Créer la facture' }))
    expect(enregistrer).toHaveBeenCalledWith('clients', expect.objectContaining({ id: 'c-dame', nom: 'Dame', nom_facture: 'Dame Diop, Boutique Keur Dame' }))
    expect(enregistrer).toHaveBeenCalledWith('factures', expect.objectContaining({ client_nom: 'Dame Diop, Boutique Keur Dame' }))
  })

  it('corrige le nom du client sur une facture existante', async () => {
    const { u, enregistrer } = afficher('/factures/f1', {
      factures: [{ id: 'f1', numero: 'TGF-2026-0007', date: '2026-10-21', client_id: 'c-dame', montant: 0, lignes: [] }],
    })
    await u.click(screen.getByRole('button', { name: 'Corriger le nom du client' }))
    await u.type(screen.getByLabelText('Nom sur la facture'), ' Diop')
    await u.click(screen.getByRole('button', { name: 'Enregistrer' }))
    expect(enregistrer).toHaveBeenCalledWith('factures', expect.objectContaining({ id: 'f1', numero: 'TGF-2026-0007', client_nom: 'Dame Diop' }))
  })

  it('refuse un produit incomplet', async () => {
    const { u, enregistrer } = afficher('/factures/nouvelle?client=c-dame')
    await u.click(screen.getByRole('button', { name: 'Ajouter un produit' }))
    await u.click(within(screen.getByRole('group', { name: 'Produit 1' })).getByRole('button', { name: 'Œufs' }))
    await u.type(screen.getByLabelText(/Votre numéro de téléphone/), '77 000 00 02')
    await u.click(within(screen.getByRole('group', { name: /tampon/ })).getByRole('button', { name: 'Non' }))
    await u.click(screen.getByRole('button', { name: 'Créer la facture' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Complétez chaque produit')
    expect(enregistrer).not.toHaveBeenCalled()
  })

  it('propose d’anciennes ventes et le numéro déjà utilisé', async () => {
    const { u } = afficher('/factures/nouvelle?client=c-bab', {
      factures: [{ id: 'f0', numero: 'TGF-2026-0001', date: '2026-09-01', client_id: 'c-dame', montant: 1, lignes: [], emetteur: { telephone: '77 000 00 02' } }],
    })
    expect(screen.getByLabelText(/Votre numéro de téléphone/)).toHaveValue('77 000 00 02')
    await u.click(screen.getByRole('button', { name: 'Toutes les ventes' }))
    expect(within(screen.getByRole('region', { name: 'Ventes à facturer' })).getAllByRole('checkbox')).toHaveLength(2)
  })

  it('attend le numéro du serveur avant l’impression', () => {
    afficher('/factures/f1', { factures: [{ id: 'f1', date: '2026-10-21', client_id: 'c-dame', montant: 0, lignes: [] }] })
    expect(screen.getByRole('button', { name: 'Imprimer / PDF' })).toBeDisabled()
  })

  it('rappelle les informations manquantes et les enregistre dans les réglages', async () => {
    const { u, enregistrer } = afficher('/factures', { reglages: [{ id: 1 }] })
    expect(esp(screen.getByRole('status').textContent)).toContain('nom commercial, NINEA, RCCM, adresse')
    screen.getByRole('link', { name: /Mes informations de facturation/ })
    const r = afficher('/factures/reglages', { reglages: [{ id: 1 }] })
    await r.u.type(screen.getAllByLabelText('NINEA').at(-1)!, '123456789')
    await r.u.click(screen.getAllByRole('button', { name: 'Enregistrer' }).at(-1)!)
    expect(r.enregistrer).toHaveBeenCalledWith('reglages', { id: 1, facturation: expect.objectContaining({ ninea: '123456789' }) })
    expect(enregistrer).not.toHaveBeenCalled()
    void u
  })
})
