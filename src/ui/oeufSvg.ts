/** Dessin du logo The Good Farm (repère 512×512), partagé par l'appli et le générateur d'icônes. */

/*
 * Logo : une poule fière, poitrail bombé et tête haute, tournée vers la gauche, derrière trois œufs.
 * Icône d'appli « standard des stores » (Apple HIG, Material adaptive icons) : fond plein en dégradé, aucun texte,
 * pas de coins arrondis ni de transparence pour iOS, dessin dans la zone sûre pour les masques Android,
 * variante monochrome pour les icônes à thème.
 */
export const LOGO_DEFS = `
  <linearGradient id="tgf-plume" x1="0.2" y1="0.1" x2="0.8" y2="1"><stop offset="0" stop-color="#E0893A"/><stop offset="0.6" stop-color="#B85A1E"/><stop offset="1" stop-color="#8A3E12"/></linearGradient>
  <linearGradient id="tgf-queue" x1="0" y1="1" x2="0.6" y2="0"><stop offset="0" stop-color="#7A3410"/><stop offset="1" stop-color="#3B1A08"/></linearGradient>
  <linearGradient id="tgf-coq" x1="0.3" y1="0.1" x2="0.7" y2="1"><stop offset="0" stop-color="#FFFDF7"/><stop offset="0.6" stop-color="#FBEBC6"/><stop offset="1" stop-color="#E8C07A"/></linearGradient>
  <filter id="tgf-ombre" x="-30%" y="-30%" width="160%" height="160%"><feDropShadow dx="0" dy="8" stdDeviation="10" flood-color="#0B1E02" flood-opacity="0.35"/></filter>`

export const LOGO_CORPS = `
<g filter="url(#tgf-ombre)" transform="translate(-22 -6)">
  <path d="M330 296 C 334 226 360 150 420 112 C 404 170 404 230 392 290 Z" fill="#3B1A08"/>
  <path d="M340 304 C 360 246 400 196 456 176 C 430 220 420 276 384 326 Z" fill="#5A260C"/>
  <path d="M344 318 C 376 284 420 264 470 262 C 438 290 414 324 378 344 Z" fill="#7A3410"/>
  <path d="M352 268 C 362 210 384 164 412 128" fill="none" stroke="#C9772E" stroke-width="4" stroke-linecap="round" opacity="0.6"/>
  <path d="M212 178 C 160 200 118 248 124 306 C 130 356 182 388 252 388 C 322 388 384 360 398 314 C 406 284 382 262 346 262 C 314 262 294 244 284 212 C 276 186 264 168 250 160 Z" fill="url(#tgf-plume)"/>
  <path d="M150 268 C 160 232 186 208 214 198 C 196 226 184 256 182 292 C 166 292 150 284 150 268 Z" fill="#F2B46A" opacity="0.45"/>
  <path d="M236 290 C 262 262 318 260 352 284 C 342 330 300 350 256 344 C 230 340 220 312 236 290 Z" fill="#8A3E12" opacity="0.55"/>
  <path d="M250 312 C 278 300 310 302 334 312" fill="none" stroke="#F2B46A" stroke-width="5" stroke-linecap="round" opacity="0.6"/>
  <circle cx="226" cy="140" r="44" fill="url(#tgf-plume)"/>
  <path d="M194 108 C 188 84 204 72 216 86 C 216 62 238 58 244 76 C 252 58 274 64 268 86 C 286 82 290 102 272 112 Z" fill="#E0322B"/>
  <path d="M186 130 L 152 142 L 186 156 Z" fill="#F2B705"/>
  <path d="M192 158 C 182 182 192 198 204 194 C 212 182 208 166 202 156 Z" fill="#E0322B"/>
  <circle cx="210" cy="132" r="7" fill="#1B0E05"/><circle cx="212" cy="130" r="2.2" fill="#FFFFFF"/>
</g>
<g filter="url(#tgf-ombre)">
  <ellipse cx="176" cy="408" rx="40" ry="50" fill="url(#tgf-coq)"/>
  <ellipse cx="336" cy="408" rx="40" ry="50" fill="url(#tgf-coq)"/>
  <ellipse cx="256" cy="420" rx="44" ry="55" fill="url(#tgf-coq)"/>
</g>
<ellipse cx="162" cy="388" rx="9" ry="17" transform="rotate(-20 162 388)" fill="#FFF" opacity="0.7"/>
<ellipse cx="240" cy="398" rx="10" ry="19" transform="rotate(-20 240 398)" fill="#FFF" opacity="0.7"/>
<ellipse cx="322" cy="388" rx="9" ry="17" transform="rotate(-20 322 388)" fill="#FFF" opacity="0.7"/>`

const FOND_DEFS = `
  <linearGradient id="ic-fond" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#4E8F20"/><stop offset="1" stop-color="#1E4108"/></linearGradient>
  <radialGradient id="ic-halo" cx="0.5" cy="0.45" r="0.5"><stop offset="0" stop-color="#FFFFFF" stop-opacity="0.2"/><stop offset="1" stop-color="#FFFFFF" stop-opacity="0"/></radialGradient>`

/** Silhouette blanche unie : les détails (œil, aile, reflets) disparaissent, Android recolore le tout. */
const LOGO_MONOCHROME = LOGO_CORPS.replace(/ filter="[^"]*"/g, '').replace(/<(path|circle|ellipse)([^>]*?) (stroke|opacity)="[^"]*"([^>]*)\/>/g, '')
  .replace(/fill="[^"]*"/g, 'fill="#FFFFFF"')

export type VarianteIcone = 'carree' | 'arrondie' | 'adaptative' | 'monochrome'

export function svgIconeStore(variante: VarianteIcone): string {
  if (variante === 'monochrome') {
    // Silhouette unie sur fond transparent : Android la recolore selon le thème.
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><g transform="translate(35.84 35.84) scale(0.86)">${LOGO_MONOCHROME}</g></svg>`
  }
  const fond = `<rect width="512" height="512"${variante === 'arrondie' ? ' rx="115"' : ''} fill="url(#ic-fond)"/><rect width="512" height="512"${variante === 'arrondie' ? ' rx="115"' : ''} fill="url(#ic-halo)"/>`
  // Adaptative : le dessin tient dans le cercle sûr central.
  const echelle = variante === 'adaptative' ? 'translate(35.84 35.84) scale(0.86)' : ''
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><defs>${FOND_DEFS}${LOGO_DEFS}</defs>${fond}<g transform="${echelle}">${LOGO_CORPS}</g></svg>`
}
