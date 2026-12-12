import { LOGO_CORPS, LOGO_DEFS } from '../oeufSvg'

/** Le logo de The Good Farm : la poule fière et ses trois œufs, sans le fond vert de l'icône. */
export function Logo({ taille = 40 }: { taille?: number }) {
  return (
    <svg width={taille} height={taille * 1.13} viewBox="96 52 380 430" aria-hidden="true"
      dangerouslySetInnerHTML={{ __html: `<defs>${LOGO_DEFS}</defs>${LOGO_CORPS}` }} />
  )
}
