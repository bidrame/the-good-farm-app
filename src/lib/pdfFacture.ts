export { numeroWhatsApp } from './whatsapp'

/** Largeur de rendu de la facture (A4 à 96 ppp), pour une mise en page identique sur tous les téléphones. */
const LARGEUR = 794

/** Photographie la facture affichée et en fait un PDF A4 d'une page, prêt à partager. */
export async function facturePdf(noeud: HTMLElement, nomFichier: string): Promise<File> {
  const [{ toCanvas }, { jsPDF }] = await Promise.all([import('html-to-image'), import('jspdf')])
  // Copie mise en page hors écran à la largeur A4 : le rendu ne dépend pas de la taille du téléphone.
  const boite = document.createElement('div')
  boite.style.cssText = `position:fixed;left:-${LARGEUR * 2}px;top:0;width:${LARGEUR}px;pointer-events:none;`
  const copie = noeud.cloneNode(true) as HTMLElement
  copie.style.cssText += ';width:100%;max-width:none;margin:0;box-shadow:none;border-radius:0;padding:44px 40px 24px;'
  boite.appendChild(copie)
  document.body.appendChild(boite)
  let canvas: HTMLCanvasElement
  try {
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
    try {
      canvas = await toCanvas(copie, { pixelRatio: 2, backgroundColor: '#ffffff' })
    } catch {
      // Certains navigateurs (Samsung Internet et son anti-pistage) refusent de lire la police en ligne :
      // on refait la photo sans l'embarquer, avec la police du téléphone.
      canvas = await toCanvas(copie, { pixelRatio: 2, backgroundColor: '#ffffff', skipFonts: true })
    }
  } finally {
    boite.remove()
  }
  const pdf = new jsPDF({ unit: 'mm', format: 'a4', compress: true })
  const largeurPage = 210, hauteurPage = 297
  let w = largeurPage, h = (canvas.height * w) / canvas.width
  if (h > hauteurPage) { h = hauteurPage; w = (canvas.width * h) / canvas.height }
  pdf.addImage(canvas.toDataURL('image/jpeg', 0.9), 'JPEG', (largeurPage - w) / 2, 0, w, h)
  return new File([pdf.output('blob')], nomFichier, { type: 'application/pdf' })
}

export function telecharger(fichier: File) {
  const url = URL.createObjectURL(fichier)
  const a = document.createElement('a')
  a.href = url
  a.download = fichier.name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 30_000)
}
