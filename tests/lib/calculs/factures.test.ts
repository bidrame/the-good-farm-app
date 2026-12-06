import { dejaRegle, enLettres, infosManquantes, ligneDepuisVente, totalFacture, ventesFacturables } from '../../../src/lib/calculs/factures'
import type { Facture } from '../../../src/lib/types'
import { produit, tx } from '../../fixtures/tx'

describe('montant en lettres', () => {
  it.each([
    [0, 'zéro'], [1, 'un'], [21, 'vingt et un'], [71, 'soixante et onze'], [80, 'quatre-vingts'], [81, 'quatre-vingt-un'],
    [99, 'quatre-vingt-dix-neuf'], [200, 'deux cents'], [230, 'deux cent trente'], [1000, 'mille'], [2300, 'deux mille trois cents'],
    [80000, 'quatre-vingt mille'], [200000, 'deux cent mille'], [1250000, 'un million deux cent cinquante mille'],
    [200000000, 'deux cents millions'], [3000001, 'trois millions un'],
  ])('%i → %s', (n, attendu) => expect(enLettres(n)).toBe(attendu))
})

describe('factures', () => {
  const oeufs = produit('p-oeufs', 'Œufs')
  const v1 = tx({ id: 'v1', client_id: 'c1', date: '2026-11-02', prix_unitaire: 2300, quantite: 10, montant_paye: 10000, calibre: 'gros' })
  const v2 = tx({ id: 'v2', client_id: 'c1', date: '2026-11-05', prix_unitaire: 2400, quantite: 5 })
  const autre = tx({ id: 'v3', client_id: 'c2', date: '2026-11-05', prix_unitaire: 2400, quantite: 5 })
  const dep = tx({ id: 'd1', type: 'depense', client_id: 'c1', date: '2026-11-05', prix_unitaire: 100, quantite: 1 })

  it('fait une ligne par vente avec produit, calibre, date et unité', () => {
    expect(ligneDepuisVente(v1, [oeufs])).toEqual({ designation: 'Œufs (gros) — 02/11/2026', quantite: 10, unite: 'plateau', prix_unitaire: 2300, transaction_id: 'v1' })
  })

  it('ne propose que les ventes du client sur la période, jamais deux fois', () => {
    const f: Facture = { id: 'f1', date: '2026-11-06', client_id: 'c1', lignes: [ligneDepuisVente(v1, [oeufs])], montant: 23000 }
    expect(ventesFacturables('c1', '2026-11-01', '2026-11-30', [v1, v2, autre, dep], []).map((t) => t.id)).toEqual(['v1', 'v2'])
    expect(ventesFacturables('c1', '2026-11-01', '2026-11-30', [v1, v2], [f]).map((t) => t.id)).toEqual(['v2'])
    expect(ventesFacturables('c1', '2026-11-01', '2026-11-30', [v1, v2], [{ ...f, supprime_le: '2026-11-07' }]).map((t) => t.id)).toEqual(['v1', 'v2'])
    expect(ventesFacturables('c1', '2026-11-03', '2026-11-30', [v1, v2], []).map((t) => t.id)).toEqual(['v2'])
  })

  it('calcule le total et ce qui est déjà réglé', () => {
    const lignes = [ligneDepuisVente(v1, [oeufs]), ligneDepuisVente(v2, [oeufs]), { designation: 'Transport', quantite: 1, prix_unitaire: 5000 }]
    expect(totalFacture(lignes)).toBe(40000)
    expect(dejaRegle({ id: 'f', date: '2026-11-06', client_id: 'c1', lignes, montant: 40000 }, [v1, v2])).toBe(10000 + 12000)
  })

  it('signale les informations obligatoires manquantes', () => {
    expect(infosManquantes(null)).toEqual(['nom commercial', 'NINEA', 'RCCM', 'adresse'])
    expect(infosManquantes({ nom_commercial: 'X', ninea: '1', rccm: '2', adresse: 'a' })).toEqual([])
  })
})
