import { useId } from 'react'
import { graine } from '../../lib/calculs/factures'
import type { Facturation } from '../../lib/types'

export const ENCRE_DEFAUT = '#1d4f9c'

/** Lignes du cachet, de la plus grosse à la plus petite. Rien n'est écrit en dur : tout vient des réglages. */
export function lignesCachet(f: Facturation): string[] {
  return [
    (f.nom_commercial ?? '').toUpperCase(),
    f.activites ?? '',
    f.adresse_cachet || [f.adresse, f.ville].filter(Boolean).join(' – '),
    f.telephone ? `Tél : ${f.telephone}` : '',
    f.ninea ? `NINEA : ${f.ninea}` : '',
  ].filter((l) => l.trim() !== '')
}

/**
 * Cachet encreur dessiné comme un vrai coup de tampon : bords un peu baveux, manques d'encre,
 * pression inégale, léger biais. `variation` (le numéro de facture) change un peu le coup de tampon d'une facture à l'autre.
 */
export function Cachet({ facturation, variation = '', largeur = 250 }: { facturation: Facturation; variation?: string; largeur?: number }) {
  const id = useId().replace(/:/g, '')
  const lignes = lignesCachet(facturation)
  if (lignes.length === 0) return null
  const hasard = graine(variation || lignes.join('|'))
  const angle = -7 + hasard() * 9
  const encre = facturation.couleur_cachet || ENCRE_DEFAUT
  const seedBord = Math.floor(hasard() * 900)
  const seedTrous = Math.floor(hasard() * 900)
  const seedPression = Math.floor(hasard() * 900)
  // Côté où le tampon a moins appuyé.
  const cx = 0.15 + hasard() * 0.7, cy = 0.15 + hasard() * 0.7

  const W = 320, marge = 16
  const tailles = [30, 17, 17, 18, 17]
  const H = marge * 2 + 12 + lignes.reduce((s, _l, i) => s + (tailles[i] ?? 16) + 8, 0)
  let y = marge + 8

  return (
    <svg className="cachet" viewBox={`-10 -10 ${W + 20} ${H + 20}`} width={largeur} role="img" aria-label={`Cachet ${lignes[0]}`}
      style={{ transform: `rotate(${angle.toFixed(2)}deg)` }}>
      <defs>
        <filter id={`${id}-encre`} x="-5%" y="-5%" width="110%" height="110%">
          {/* Bords qui bavent un peu */}
          <feTurbulence type="fractalNoise" baseFrequency="0.045" numOctaves="2" seed={seedBord} result="bruit" />
          <feDisplacementMap in="SourceGraphic" in2="bruit" scale="3.2" xChannelSelector="R" yChannelSelector="G" result="bave" />
          {/* Grain du caoutchouc et petits manques d'encre */}
          <feTurbulence type="fractalNoise" baseFrequency="0.55" numOctaves="3" seed={seedTrous} result="grain" />
          <feColorMatrix in="grain" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -4.2 3.15" result="trous" />
          <feComposite in="bave" in2="trous" operator="in" result="grene" />
          {/* Pression inégale : de larges zones plus pâles */}
          <feTurbulence type="fractalNoise" baseFrequency="0.012" numOctaves="1" seed={seedPression} result="nappe" />
          <feColorMatrix in="nappe" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 2.4 -0.1" result="pression" />
          <feComposite in="grene" in2="pression" operator="in" />
        </filter>
        <radialGradient id={`${id}-appui`} cx={cx} cy={cy} r="0.9">
          <stop offset="0" stopColor="#fff" stopOpacity="0.62" />
          <stop offset="0.6" stopColor="#fff" stopOpacity="0.92" />
          <stop offset="1" stopColor="#fff" stopOpacity="1" />
        </radialGradient>
        <mask id={`${id}-masque`}>
          <rect x="-10" y="-10" width={W + 20} height={H + 20} fill={`url(#${id}-appui)`} />
        </mask>
      </defs>
      <g mask={`url(#${id}-masque)`}>
        <g filter={`url(#${id}-encre)`} fill={encre} stroke={encre}>
          <rect x="2" y="2" width={W - 4} height={H - 4} rx="10" fill="none" strokeWidth="4" />
          <rect x="10" y="10" width={W - 20} height={H - 20} rx="6" fill="none" strokeWidth="1.6" />
          {lignes.map((l, i) => {
            const t = tailles[i] ?? 16
            y += t + (i === 0 ? 4 : 8)
            const largeurTexte = Math.min(W - 2 * marge - 8, l.length * t * (i === 0 ? 0.62 : 0.52))
            return (
              <text key={i} x={W / 2} y={y} textAnchor="middle" fontSize={t} stroke="none"
                fontFamily="'Arial Narrow', 'Roboto Condensed', 'Helvetica Neue', Arial, sans-serif"
                fontWeight={i === 0 ? 900 : 700} textLength={largeurTexte} lengthAdjust="spacingAndGlyphs">
                {l}
              </text>
            )
          })}
        </g>
      </g>
    </svg>
  )
}

/** Image de la signature, qu'elle ait été enregistrée en SVG ou en photo. */
export function Signature({ image, hauteur = 70 }: { image: string | null | undefined; hauteur?: number }) {
  if (!image) return null
  const src = image.trimStart().startsWith('<svg') ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(image)}` : image
  if (!src.startsWith('data:image/')) return null
  return <img className="signature" src={src} alt="Signature" style={{ height: hauteur, width: 'auto' }} />
}
