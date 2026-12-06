import type { DateISO, Facture, Facturation, LigneFacture, Produit, Transaction } from '../types'
import { nomCalibre } from './calibres'

export const totalLigne = (l: LigneFacture) => Math.round(l.quantite * l.prix_unitaire)
export const totalFacture = (lignes: LigneFacture[]) => lignes.reduce((s, l) => s + totalLigne(l), 0)

const NOM_UNITE: Record<string, string> = { plaque: 'plateau', unite: 'unité', kg: 'kg', forfait: 'forfait', autre: '' }

/** Ventes déjà portées sur une facture non supprimée (on ne facture pas deux fois). */
export function ventesDejaFacturees(factures: Facture[], sauf?: string): Set<string> {
  const s = new Set<string>()
  for (const f of factures) {
    if (f.supprime_le || f.id === sauf) continue
    for (const l of f.lignes ?? []) if (l.transaction_id) s.add(l.transaction_id)
  }
  return s
}

/** Ventes d'un client sur la période, pas encore facturées, de la plus ancienne à la plus récente. */
export function ventesFacturables(clientId: string, du: DateISO, au: DateISO, txs: Transaction[], factures: Facture[]): Transaction[] {
  const deja = ventesDejaFacturees(factures)
  return txs
    .filter((t) => t.type === 'vente' && t.client_id === clientId && !t.supprime_le && t.date >= du && t.date <= au && !deja.has(t.id))
    .sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id))
}

/** Une ligne de facture par vente : « Œufs (gros) — 12/11/2026 ». */
export function ligneDepuisVente(t: Transaction, produits: Produit[]): LigneFacture {
  const p = produits.find((x) => x.id === t.produit_id)
  const calibre = t.calibre ? ` (${nomCalibre(t.calibre).toLowerCase()})` : ''
  const [a, m, j] = t.date.split('-')
  return {
    designation: `${p?.nom ?? 'Article'}${calibre} — ${j}/${m}/${a}`,
    quantite: t.quantite,
    unite: p ? NOM_UNITE[p.unite] ?? '' : '',
    prix_unitaire: t.prix_unitaire,
    transaction_id: t.id,
  }
}

/** Ce que le client a déjà réglé sur les ventes de la facture. */
export function dejaRegle(f: Facture, txs: Transaction[]): number {
  let s = 0
  for (const l of f.lignes ?? []) {
    const t = l.transaction_id ? txs.find((x) => x.id === l.transaction_id && !x.supprime_le) : undefined
    if (t) s += Math.min(t.montant_paye, totalLigne(l))
  }
  return s
}

const UNITES = ['zéro', 'un', 'deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit', 'neuf', 'dix', 'onze', 'douze', 'treize', 'quatorze', 'quinze', 'seize']
const DIZAINES = ['', 'dix', 'vingt', 'trente', 'quarante', 'cinquante', 'soixante', 'soixante', 'quatre-vingt', 'quatre-vingt']

function moinsDeCent(n: number, final: boolean): string {
  if (n <= 16) return UNITES[n]
  if (n < 20) return `dix-${UNITES[n - 10]}`
  const d = Math.floor(n / 10), u = n % 10
  if (d === 7 || d === 9) {
    const reste = n - (d === 7 ? 60 : 80)
    return d === 7 && reste === 11 ? 'soixante et onze' : `${DIZAINES[d]}-${moinsDeCent(reste, final)}`
  }
  if (u === 0) return d === 8 ? (final ? 'quatre-vingts' : 'quatre-vingt') : DIZAINES[d]
  if (u === 1 && d !== 8) return `${DIZAINES[d]} et un`
  return `${DIZAINES[d]}-${UNITES[u]}`
}

/** `final` : rien ne suit, ou seulement « millions »/« milliards » (noms) : « deux cents », « quatre-vingts ». */
function moinsDeMille(n: number, final: boolean): string {
  const c = Math.floor(n / 100), r = n % 100
  if (c === 0) return moinsDeCent(r, final)
  const cents = c === 1 ? 'cent' : `${UNITES[c]} cent${r === 0 && final ? 's' : ''}`
  return r === 0 ? cents : `${cents} ${moinsDeCent(r, final)}`
}

/** Montant en toutes lettres, pour « Arrêtée la présente facture à la somme de… » : 1 250 000 → « un million deux cent cinquante mille ». */
export function enLettres(n: number): string {
  n = Math.round(Math.abs(n))
  if (n === 0) return 'zéro'
  const parties: string[] = []
  const milliards = Math.floor(n / 1e9), millions = Math.floor((n % 1e9) / 1e6), milliers = Math.floor((n % 1e6) / 1000), reste = n % 1000
  if (milliards) parties.push(`${moinsDeMille(milliards, true)} milliard${milliards > 1 ? 's' : ''}`)
  if (millions) parties.push(`${moinsDeMille(millions, true)} million${millions > 1 ? 's' : ''}`)
  if (milliers) parties.push(milliers === 1 ? 'mille' : `${moinsDeMille(milliers, false)} mille`)
  if (reste) parties.push(moinsDeMille(reste, true))
  return parties.join(' ')
}

/** Ce qu'il faut absolument sur une facture : sans ces informations, elle n'est pas prête. */
export function infosManquantes(f: Facturation | null | undefined): string[] {
  const m: string[] = []
  if (!f?.nom_commercial) m.push('nom commercial')
  if (!f?.ninea) m.push('NINEA')
  if (!f?.rccm) m.push('RCCM')
  if (!f?.adresse) m.push('adresse')
  return m
}

/** Petit générateur pseudo-aléatoire stable : même facture = même cachet, factures différentes = cachets un peu différents. */
export function graine(texte: string): () => number {
  let h = 2166136261
  for (let i = 0; i < texte.length; i++) h = Math.imul(h ^ texte.charCodeAt(i), 16777619)
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507)
    h = Math.imul(h ^ (h >>> 13), 3266489909)
    return ((h ^= h >>> 16) >>> 0) / 4294967296
  }
}
