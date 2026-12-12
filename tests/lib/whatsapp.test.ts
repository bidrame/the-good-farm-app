import { lienFacture, lienRappel, messageFacture, numeroWhatsApp } from '../../src/lib/whatsapp'

const message = 'Bonjour Dame, votre solde à The Good Farm est de 22 000 FCFA. Merci.'
const texte = (l: string) => decodeURIComponent(l.split('text=')[1]).replace(/\s/g, ' ')

describe('numeroWhatsApp', () => {
  it.each([
    ['77 123 45 67', '221771234567'],
    ['771234567', '221771234567'],
    ['+221 77 123 45 67', '221771234567'],
    ['221771234567', '221771234567'],
    ['00221 77 123 45 67', '221771234567'], // avant : 22100221…, numéro introuvable
    ['+33 6 12 34 56 78', '33612345678'], // numéro étranger gardé tel quel
    ['0033 6 12 34 56 78', '33612345678'],
    ['33 820 12 34', '221338201234'], // fixe sénégalais
    ['', ''],
  ])('%s → %s', (tel, attendu) => expect(numeroWhatsApp(tel)).toBe(attendu))
})

describe('lienRappel', () => {
  it('ajoute l’indicatif du Sénégal à un numéro local', () => {
    const l = lienRappel('Dame', 22000, '77 123 45 67')
    expect(l.startsWith('https://wa.me/221771234567?text=')).toBe(true)
    expect(texte(l)).toBe(message)
  })
  it('laisse choisir le contact sans numéro', () => {
    expect(lienRappel('Dame', 22000)).toMatch(/^https:\/\/wa\.me\/\?text=/)
  })
})

describe('relevé', () => {
  it('détaille les ventes impayées, les paiements reçus et le reste à payer', () => {
    const m = messageFacture('Dame', 30000, [
      { date: '2026-12-05', libelle: 'Œufs × 10', montant: 23000, reste: 23000 },
      { date: '2026-12-01', libelle: 'Œufs × 5', montant: 11500, reste: 11500 },
    ]).replace(/ | /g, ' ')
    expect(m.split('\n')).toEqual([
      'Bonjour Dame, voici votre relevé The Good Farm :',
      '',
      '01/12/2026 · Œufs × 5 : 11 500 FCFA',
      '05/12/2026 · Œufs × 10 : 23 000 FCFA',
      '',
      'Paiements reçus : − 4 500 FCFA',
      '',
      'Reste à payer : 30 000 FCFA',
      'Merci.',
    ])
  })
  it('donne un lien qui garde les retours à la ligne', () => {
    const l = lienFacture('Dame', 11500, '77 123 45 67', [{ date: '2026-12-01', libelle: 'Œufs × 5', montant: 11500, reste: 11500 }])
    expect(l).toMatch(/^https:\/\/wa\.me\/221771234567\?text=/)
    expect(l).toContain('%0A')
  })
})
