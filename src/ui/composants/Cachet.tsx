import { useId } from 'react'
import { graine } from '../../lib/calculs/factures'
import type { Facturation } from '../../lib/types'

export const ENCRE_DEFAUT = '#c3242b'

/** Lignes gravées au centre du cachet : l'adresse (coupée aux « – »), puis le NINEA. */
export function centreCachet(f: Facturation): string[] {
  const adresse = f.adresse_cachet || [f.adresse, f.ville].filter(Boolean).join(' – ')
  return [...adresse.split(/\s+[–-]\s+/).filter(Boolean), f.ninea ? `NINEA ${f.ninea}` : ''].filter((l) => l.trim() !== '').slice(0, 4)
}

/**
 * Cachet rond encreur, dessiné comme un vrai coup de tampon : nom en couronne, activités en bas,
 * adresse et NINEA au centre ; bords baveux, manques d'encre, pression inégale, léger biais.
 * `variation` (le numéro de facture) change un peu le coup de tampon d'une facture à l'autre.
 */
export function Cachet({ facturation, variation = '', largeur = 190 }: { facturation: Facturation; variation?: string; largeur?: number }) {
  const id = useId().replace(/:/g, '')
  const nom = (facturation.nom_commercial ?? '').toUpperCase()
  if (!nom) return null
  const bas = (facturation.activites ?? '').toUpperCase().replace(/\s+[–-]\s+/g, ' • ')
  const centre = centreCachet(facturation)
  const hasard = graine(variation || nom)
  const angle = -14 + hasard() * 22
  const encre = facturation.couleur_cachet || ENCRE_DEFAUT
  const seed = (n: number) => Math.floor(hasard() * 900) + n
  const cx = 0.2 + hasard() * 0.6, cy = 0.2 + hasard() * 0.6

  // Géométrie (unités SVG) : cercle de 200 de diamètre.
  const R = 96, rTexte = 78, rInterieur = 62
  const longueurHaut = Math.PI * rTexte * 0.86
  const longueurBas = Math.PI * rTexte * 0.62
  const tailleCentre = centre.length > 3 ? 11.5 : 13

  return (
    <svg className="cachet" viewBox="-6 -6 212 212" width={largeur} height={largeur} role="img" aria-label={`Cachet ${nom}`}
      style={{ transform: `rotate(${angle.toFixed(2)}deg)` }}>
      <defs>
        <path id={`${id}-haut`} d={`M ${100 - rTexte},100 A ${rTexte},${rTexte} 0 0 1 ${100 + rTexte},100`} />
        <path id={`${id}-bas`} d={`M ${100 - rTexte + 2},100 A ${rTexte - 2},${rTexte - 2} 0 0 0 ${100 + rTexte - 2},100`} />
        <filter id={`${id}-encre`} x="-5%" y="-5%" width="110%" height="110%">
          <feTurbulence type="fractalNoise" baseFrequency="0.06" numOctaves="2" seed={seed(1)} result="bruit" />
          <feDisplacementMap in="SourceGraphic" in2="bruit" scale="2.6" xChannelSelector="R" yChannelSelector="G" result="bave" />
          <feTurbulence type="fractalNoise" baseFrequency="0.6" numOctaves="3" seed={seed(2)} result="grain" />
          <feColorMatrix in="grain" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -4.2 3.15" result="trous" />
          <feComposite in="bave" in2="trous" operator="in" result="grene" />
          <feTurbulence type="fractalNoise" baseFrequency="0.018" numOctaves="1" seed={seed(3)} result="nappe" />
          <feColorMatrix in="nappe" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 2.4 -0.1" result="pression" />
          <feComposite in="grene" in2="pression" operator="in" />
        </filter>
        <radialGradient id={`${id}-appui`} cx={cx} cy={cy} r="0.85">
          <stop offset="0" stopColor="#fff" stopOpacity="0.6" />
          <stop offset="0.65" stopColor="#fff" stopOpacity="0.95" />
          <stop offset="1" stopColor="#fff" stopOpacity="1" />
        </radialGradient>
        <mask id={`${id}-masque`}>
          <rect x="-6" y="-6" width="212" height="212" fill={`url(#${id}-appui)`} />
        </mask>
      </defs>
      <g mask={`url(#${id}-masque)`}>
        <g filter={`url(#${id}-encre)`} fill={encre} stroke={encre}
          fontFamily="'Arial Narrow', 'Roboto Condensed', 'Helvetica Neue', Arial, sans-serif" fontWeight={800}>
          <circle cx="100" cy="100" r={R} fill="none" strokeWidth="4.2" />
          <circle cx="100" cy="100" r={R - 6} fill="none" strokeWidth="1.4" />
          <circle cx="100" cy="100" r={rInterieur} fill="none" strokeWidth="1.6" />
          <text fontSize="19" stroke="none" letterSpacing="1">
            <textPath href={`#${id}-haut`} startOffset="50%" textAnchor="middle" textLength={longueurHaut} lengthAdjust="spacingAndGlyphs">{nom}</textPath>
          </text>
          {bas && (
            <text fontSize="11" stroke="none" dominantBaseline="hanging">
              <textPath href={`#${id}-bas`} startOffset="50%" textAnchor="middle" textLength={Math.min(longueurBas, bas.length * 6.6)} lengthAdjust="spacingAndGlyphs">{bas}</textPath>
            </text>
          )}
          <text x="15" y="104" fontSize="11" stroke="none" textAnchor="middle">★</text>
          <text x="185" y="104" fontSize="11" stroke="none" textAnchor="middle">★</text>
          {centre.map((l, i) => {
            const y = 100 + (i - (centre.length - 1) / 2) * (tailleCentre + 4) + tailleCentre / 3
            return (
              <text key={i} x="100" y={y} fontSize={tailleCentre} stroke="none" textAnchor="middle"
                textLength={Math.min(rInterieur * 1.62, l.length * tailleCentre * 0.56)} lengthAdjust="spacingAndGlyphs">{l}</text>
            )
          })}
        </g>
      </g>
    </svg>
  )
}

/** Tampon « PAYÉ » rectangulaire, même encre et même rendu tamponné que le cachet. */
export function TamponPaye({ date, variation = '', couleur = ENCRE_DEFAUT, largeur = 170 }: { date?: string; variation?: string; couleur?: string; largeur?: number }) {
  const id = useId().replace(/:/g, '')
  const hasard = graine(`paye-${variation}`)
  const angle = -18 + hasard() * 10
  const s = Math.floor(hasard() * 900)
  return (
    <svg className="tampon-paye" viewBox="-4 -4 228 98" width={largeur} role="img" aria-label="Tampon PAYÉ"
      style={{ transform: `rotate(${angle.toFixed(1)}deg)` }}>
      <defs>
        <filter id={`${id}-p`} x="-5%" y="-10%" width="110%" height="120%">
          <feTurbulence type="fractalNoise" baseFrequency="0.06" numOctaves="2" seed={s} result="b" />
          <feDisplacementMap in="SourceGraphic" in2="b" scale="2.4" xChannelSelector="R" yChannelSelector="G" result="v" />
          <feTurbulence type="fractalNoise" baseFrequency="0.55" numOctaves="3" seed={s + 7} result="g" />
          <feColorMatrix in="g" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -4 3.05" result="t" />
          <feComposite in="v" in2="t" operator="in" />
        </filter>
      </defs>
      <g filter={`url(#${id}-p)`} fill={couleur} stroke={couleur} fontFamily="'Arial Black', 'Helvetica Neue', Arial, sans-serif">
        <rect x="2" y="2" width="216" height="86" rx="8" fill="none" strokeWidth="5" />
        <text x="110" y={date ? 56 : 64} fontSize="50" fontWeight="900" textAnchor="middle" stroke="none" letterSpacing="6">PAYÉ</text>
        {date && <text x="110" y="78" fontSize="14" fontWeight="700" textAnchor="middle" stroke="none" letterSpacing="2">{date}</text>}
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
