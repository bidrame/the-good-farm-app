import { formatDate, formatFCFA } from './format'

const INDICATIF = '221'
/** Au-delà, le lien devient trop long pour certains téléphones : on garde les ventes les plus récentes. */
const MAX_LIGNES = 15

/**
 * Numéro au format attendu par WhatsApp (indicatif + numéro, sans + ni espaces).
 * « 77 123 45 67 » → 221771234567 ; « +221… », « 00221… » → 221… ; un numéro étranger (« +33 6… ») est gardé tel quel.
 */
export function numeroWhatsApp(telephone?: string | null): string {
  const brut = (telephone ?? '').trim()
  let num = brut.replace(/\D/g, '')
  if (!num) return ''
  if (num.startsWith('00')) return num.slice(2)
  if (brut.startsWith('+')) return num
  // Numéro sénégalais sans indicatif : 9 chiffres (77, 78, 76, 70, 75, 33…).
  if (num.length === 9) return INDICATIF + num
  if (num.length === 10 && num.startsWith('0')) num = num.slice(1)
  return num.startsWith(INDICATIF) ? num : INDICATIF + num
}

const enFCFA = (n: number) => formatFCFA(n).replace(/\s/g, ' ').replace(/ F$/, ' FCFA')

export type LigneFacture = { date: string; libelle: string; montant: number; reste: number }

/**
 * Relevé du client, prêt à envoyer (les factures numérotées se font dans la page Factures) : les ventes pas encore payées, les paiements déjà reçus, et ce qui reste à payer.
 * Sans vente impayée connue, on n'envoie que le solde.
 */
export function messageFacture(nom: string, solde: number, impayees: LigneFacture[] = []): string {
  const lignes = [...impayees].sort((a, b) => a.date.localeCompare(b.date)).slice(-MAX_LIGNES)
  if (lignes.length === 0) return `Bonjour ${nom}, votre solde à The Good Farm est de ${enFCFA(solde)}. Merci.`
  const du = lignes.reduce((s, l) => s + l.reste, 0)
  return [
    `Bonjour ${nom}, voici votre relevé The Good Farm :`,
    '',
    ...lignes.map((l) => `${formatDate(l.date)} · ${l.libelle} : ${enFCFA(l.montant)}${l.reste < l.montant ? ` (reste ${enFCFA(l.reste)})` : ''}`),
    ...(du > solde ? ['', `Paiements reçus : − ${enFCFA(du - solde)}`] : []),
    '',
    `Reste à payer : ${enFCFA(solde)}`,
    'Merci.',
  ].join('\n')
}

/** Lien WhatsApp avec le relevé du client, prêt à envoyer par l'utilisateur. */
export function lienFacture(nom: string, solde: number, telephone?: string | null, impayees: LigneFacture[] = []): string {
  return `https://wa.me/${numeroWhatsApp(telephone)}?text=${encodeURIComponent(messageFacture(nom, solde, impayees))}`
}

/** Ancien nom : le simple rappel de solde. */
export const lienRappel = (nom: string, solde: number, telephone?: string | null) => lienFacture(nom, solde, telephone)
