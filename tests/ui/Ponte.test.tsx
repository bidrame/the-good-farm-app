import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Ponte } from '../../src/ui/pages/Ponte'
import { DonneesFixes, type Actions } from '../../src/data/useDonnees'
import { BANDES, ponte } from '../fixtures/bandes'
import type { Ponte as TPonte } from '../../src/lib/types'

const bandes = BANDES.map((b) => (b.id === 'b4' ? { ...b, effectif_initial: 572, effectif_verifie: true } : b))
const esp = (s: string | null | undefined) => (s ?? '').replace(/\s/g, ' ')

function afficher(pontes: TPonte[] = [], actions: Partial<Actions> = {}) {
  const enregistrer = vi.fn(async (_t: string, l: Record<string, unknown>) => (l.id as string) ?? 'x')
  render(
    <DonneesFixes donnees={{ bandes, ponte: pontes }} actions={{ enregistrer, ...actions }}>
      <Ponte />
    </DonneesFixes>,
  )
  fireEvent.change(screen.getByLabelText('Date'), { target: { value: '2026-10-31' } })
  return { enregistrer, u: userEvent.setup() }
}

type U = ReturnType<typeof userEvent.setup>
const carte = (nom: string) => screen.getByRole('group', { name: nom })
const continuer = (u: U) => u.click(screen.getByRole('button', { name: 'Continuer' }))
const valider = (u: U) => u.click(within(screen.getByRole('region', { name: 'Récapitulatif' })).getByRole('button', { name: /Valider|Enregistrement/ }))

beforeEach(() => sessionStorage.clear())

describe('Ponte du jour', () => {
  it('affiche une carte par box en production', () => {
    afficher()
    expect(screen.getAllByRole('group').map((g) => g.getAttribute('aria-label'))).toEqual(['BANDE 3', 'BANDE 4', 'BANDE 5', 'BANDE 6'])
  })

  it('montre d’abord les œufs ramassés, et le taux seulement comme estimation', async () => {
    const { u } = afficher()
    const c = carte('BANDE 4')
    await u.type(within(c).getByLabelText('Plateaux de 30'), '16')
    await u.type(within(c).getByLabelText('+ œufs'), '24')
    expect(within(c).getByTestId('oeufs')).toHaveTextContent('504 œufs')
    expect(within(c).getByTestId('taux')).toHaveTextContent('taux estimé 88 %')
  })

  it('compare les œufs à la moyenne des 7 derniers jours de la bande', async () => {
    const avant = Array.from({ length: 7 }, (_, i) => ponte('b4', `2026-10-${24 + i}`, { oeufs_collectes: 500 }))
    const { u } = afficher(avant)
    await u.type(within(carte('BANDE 4')).getByLabelText('Plateaux de 30'), '13')
    const t = within(carte('BANDE 4')).getByTestId('tendance')
    expect(esp(t.textContent)).toBe('▼ 22 % par rapport à sa moyenne de 7 jours (500)')
    expect(t).toHaveClass('mauvais')
  })

  it('replie les œufs cassés et les poules mortes tant qu’il n’y a rien à noter', async () => {
    const { u } = afficher()
    const c = carte('BANDE 4')
    expect(within(c).queryByLabelText('Poules mortes')).toBeNull()
    await u.click(within(c).getByRole('button', { name: /œufs cassés ou des poules mortes/ }))
    expect(within(c).getByLabelText('Œufs cassés')).toBeInTheDocument()
    expect(within(c).getByLabelText('Poules mortes')).toBeInTheDocument()
  })

  it('peut compter en cartons de 12 plateaux', async () => {
    const { u, enregistrer } = afficher()
    await u.selectOptions(screen.getByLabelText('Compter en'), '360')
    await u.type(within(carte('BANDE 6')).getByLabelText('Cartons de 12 plateaux'), '6')
    await continuer(u)
    await valider(u)
    expect(enregistrer).toHaveBeenCalledWith('ponte', expect.objectContaining({ bande_id: 'b6', oeufs_collectes: 2160 }))
  })

  it('montre un récapitulatif, puis enregistre seulement les bandes saisies, en nombre d’œufs', async () => {
    const { u, enregistrer } = afficher()
    const c = carte('BANDE 4')
    await u.type(within(c).getByLabelText('Plateaux de 30'), '16')
    await u.type(within(c).getByLabelText('+ œufs'), '24')
    await u.click(within(c).getByRole('button', { name: /œufs cassés ou des poules mortes/ }))
    await u.type(within(c).getByLabelText('Œufs cassés'), '6')
    await u.type(within(c).getByLabelText('Poules mortes'), '1')
    await u.type(within(c).getByLabelText('Aliment (kg)'), '65')
    await continuer(u)
    const recap = screen.getByRole('region', { name: 'Récapitulatif' })
    expect(esp(recap.textContent)).toContain('BANDE 4')
    expect(esp(recap.textContent)).toContain('504 œufs (16 plateaux + 24)')
    expect(esp(recap.textContent)).toContain('1 mort ·')
    expect(esp(recap.textContent)).toContain('88 %')
    expect(enregistrer).not.toHaveBeenCalled()
    await valider(u)
    expect(enregistrer).toHaveBeenCalledTimes(1)
    expect(enregistrer).toHaveBeenCalledWith('ponte', expect.objectContaining({
      bande_id: 'b4', date: '2026-10-31', oeufs_collectes: 504, oeufs_perdus: 6, mortalite: 1, aliment_kg: 65,
    }))
    expect(screen.getByText('Ponte enregistrée')).toBeInTheDocument()
  })

  it('revient aux cartes avec « Modifier »', async () => {
    const { u } = afficher()
    await u.type(within(carte('BANDE 4')).getByLabelText('Plateaux de 30'), '16')
    await continuer(u)
    await u.click(screen.getByRole('button', { name: 'Modifier' }))
    expect(within(carte('BANDE 4')).getByLabelText('Plateaux de 30')).toHaveValue('16')
  })

  it('félicite pour un record de la semaine', async () => {
    const { u } = afficher([ponte('b4', '2026-10-30', { oeufs_collectes: 400 }), ponte('b4', '2026-10-29', { oeufs_collectes: 450 })])
    await u.type(within(carte('BANDE 4')).getByLabelText('Plateaux de 30'), '16')
    await continuer(u)
    await valider(u)
    expect(screen.getByText(/Record de la semaine/)).toBeInTheDocument()
  })

  it('reprend une ponte déjà saisie et la met à jour', async () => {
    const { u, enregistrer } = afficher([ponte('b4', '2026-10-31', { id: 'existante', oeufs_collectes: 504 })])
    const c = carte('BANDE 4')
    expect(within(c).getByLabelText('Plateaux de 30')).toHaveValue('16')
    expect(within(c).getByLabelText('+ œufs')).toHaveValue('24')
    await u.clear(within(c).getByLabelText('+ œufs'))
    await u.type(within(c).getByLabelText('+ œufs'), '25')
    await continuer(u)
    await valider(u)
    expect(enregistrer).toHaveBeenCalledWith('ponte', expect.objectContaining({ id: 'existante', oeufs_collectes: 505 }))
  })

  it('pour une bande non comptée, signale l’effectif à vérifier au lieu d’un taux impossible', async () => {
    const { u } = afficher()
    await u.type(within(carte('BANDE 5')).getByLabelText('Plateaux de 30'), '66') // 1 980 œufs pour 620 poules notées
    expect(within(carte('BANDE 5')).getByTestId('taux')).toHaveTextContent('effectif à vérifier')
    expect(within(carte('BANDE 5')).getByTestId('taux')).not.toHaveTextContent('%')
    await continuer(u)
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.getByRole('region', { name: 'Récapitulatif' })).toBeInTheDocument()
  })

  it('demande confirmation quand il y a plus d’œufs que de poules comptées', async () => {
    const { u, enregistrer } = afficher()
    await u.type(within(carte('BANDE 4')).getByLabelText('Plateaux de 30'), '24')
    await continuer(u)
    expect(screen.getByRole('dialog')).toHaveTextContent('Plus d’œufs que de poules')
    await u.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Continuer quand même' }))
    await valider(u)
    expect(enregistrer).toHaveBeenCalledTimes(1)
  })

  it('permet de saisir un jour passé', () => {
    afficher([ponte('b4', '2026-10-30', { oeufs_collectes: 300 })])
    fireEvent.change(screen.getByLabelText('Date'), { target: { value: '2026-10-30' } })
    expect(within(carte('BANDE 4')).getByLabelText('Plateaux de 30')).toHaveValue('10')
  })
})

describe('Ponte : robustesse', () => {
  it('ne propose plus de corriger une fois la ponte validée', async () => {
    const { u, enregistrer } = afficher()
    await u.type(within(carte('BANDE 4')).getByLabelText('Plateaux de 30'), '16')
    await continuer(u)
    await valider(u)
    expect(enregistrer).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('button', { name: 'Corriger' })).toBeNull()
    await u.click(screen.getByRole('button', { name: 'Retour à l’accueil' }))
    expect(window.location.hash).toBe('#/')
  })

  it('reprend l’id d’une ponte du jour arrivée de l’autre téléphone', async () => {
    const enregistrer = vi.fn(async (_t: string, l: Record<string, unknown>) => (l.id as string) ?? 'x')
    const vue = (pontes: TPonte[]) => <DonneesFixes donnees={{ bandes, ponte: pontes }} actions={{ enregistrer }}><Ponte /></DonneesFixes>
    const { rerender } = render(vue([]))
    fireEvent.change(screen.getByLabelText('Date'), { target: { value: '2026-10-31' } })
    rerender(vue([ponte('b4', '2026-10-31', { id: 'du-conjoint', oeufs_collectes: 500 })]))
    const u = userEvent.setup()
    await u.clear(within(carte('BANDE 4')).getByLabelText('+ œufs'))
    await u.type(within(carte('BANDE 4')).getByLabelText('+ œufs'), '1')
    await continuer(u)
    await valider(u)
    expect(enregistrer).toHaveBeenCalledWith('ponte', expect.objectContaining({ id: 'du-conjoint', bande_id: 'b4' }))
  })

  it('ne plante pas quand les bandes arrivent après l’ouverture de l’écran', () => {
    const { rerender } = render(<DonneesFixes donnees={{ bandes: [], ponte: [] }}><Ponte /></DonneesFixes>)
    fireEvent.change(screen.getByLabelText('Date'), { target: { value: '2026-10-31' } })
    rerender(<DonneesFixes donnees={{ bandes, ponte: [] }}><Ponte /></DonneesFixes>)
    expect(screen.getAllByRole('group')).toHaveLength(4)
  })

  it('bloque le bouton pendant l’enregistrement (pas de double envoi)', async () => {
    const enregistrer = vi.fn(() => new Promise<string>(() => {}))
    const { u } = afficher([], { enregistrer })
    await u.type(within(carte('BANDE 4')).getByLabelText('Plateaux de 30'), '16')
    await continuer(u)
    await valider(u)
    await act(async () => {})
    await valider(u)
    expect(enregistrer).toHaveBeenCalledTimes(1)
  })
})

describe('Aliment repris de la veille', () => {
  const hier = [ponte('b4', '2026-10-30', { oeufs_collectes: 500, aliment_kg: 50 }), ponte('b5', '2026-10-29', { oeufs_collectes: 400, aliment_kg: 75 })]

  it('propose la dernière quantité notée pour chaque bande', () => {
    afficher(hier)
    expect(within(carte('BANDE 4')).getByLabelText('Aliment (kg)')).toHaveValue('50')
    expect(carte('BANDE 4')).toHaveTextContent('= 1 sac de 50 kg · comme le 30/10')
    expect(within(carte('BANDE 5')).getByLabelText('Aliment (kg)')).toHaveValue('75')
    expect(within(carte('BANDE 3')).getByLabelText('Aliment (kg)')).toHaveValue('')
  })

  it('enregistre l’aliment repris avec la ponte, mais rien pour une bande sans ponte saisie', async () => {
    const { u, enregistrer } = afficher(hier)
    await u.type(within(carte('BANDE 4')).getByLabelText('Plateaux de 30'), '17')
    await continuer(u)
    await valider(u)
    expect(enregistrer).toHaveBeenCalledWith('ponte', expect.objectContaining({ bande_id: 'b4', oeufs_collectes: 510, aliment_kg: 50 }))
    expect(enregistrer).toHaveBeenCalledTimes(1) // la BANDE 5 garde ses 75 kg proposés, mais sans ponte rien ne part
  })

  it('± 1 sac ajuste la quantité, qui n’est plus marquée « comme hier »', async () => {
    const { u, enregistrer } = afficher(hier)
    await u.click(screen.getByRole('button', { name: 'BANDE 4 : 1 sac de plus' }))
    expect(within(carte('BANDE 4')).getByLabelText('Aliment (kg)')).toHaveValue('100')
    expect(carte('BANDE 4')).toHaveTextContent('= 2 sacs de 50 kg')
    expect(carte('BANDE 4')).not.toHaveTextContent('comme le')
    await u.type(within(carte('BANDE 4')).getByLabelText('Plateaux de 30'), '17')
    await continuer(u)
    await valider(u)
    expect(enregistrer).toHaveBeenCalledWith('ponte', expect.objectContaining({ bande_id: 'b4', aliment_kg: 100 }))
  })

  it('une nouvelle bande reprend ce que mangeait la précédente dans le même box', async () => {
    const { dernierAliment } = await import('../../src/ui/pages/Ponte')
    const nouvelle = { ...bandes.find((b) => b.id === 'b6')!, id: 'b7', box: 4 }
    expect(dernierAliment(nouvelle, [...bandes, nouvelle], [ponte('b6', '2026-10-30', { aliment_kg: 300 })], '2026-10-31')).toEqual({ kg: 300, date: '2026-10-30' })
  })
})

describe('Bouton Continuer et comparaison avec hier', () => {
  it('reste inactif tant qu’aucune ponte n’est saisie, même avec l’aliment repris', async () => {
    const { u } = afficher([ponte('b4', '2026-10-30', { oeufs_collectes: 500, aliment_kg: 50 })])
    expect(screen.getByRole('button', { name: 'Continuer' })).toBeDisabled()
    expect(screen.getByText('Saisissez les œufs d’au moins une bande pour continuer.')).toBeInTheDocument()
    await u.type(within(carte('BANDE 4')).getByLabelText('Plateaux de 30'), '17')
    expect(screen.getByRole('button', { name: 'Continuer' })).toBeEnabled()
  })

  it('montre hier et aujourd’hui côte à côte, pour la bande et pour la ferme', async () => {
    const { u } = afficher([ponte('b4', '2026-10-30', { oeufs_collectes: 510 })])
    await u.type(within(carte('BANDE 4')).getByLabelText('Plateaux de 30'), '19')
    expect(within(carte('BANDE 4')).getByTestId('hier-auj')).toHaveTextContent('Hier : 17 plateauxAujourd’hui : 19 plateaux (+2)')
    expect(screen.getByTestId('hier-auj-ferme')).toHaveTextContent('Hier : 17 plateauxAujourd’hui : 19 plateaux (+2)')
    await u.type(within(carte('BANDE 5')).getByLabelText('Plateaux de 30'), '10')
    expect(within(carte('BANDE 5')).getByTestId('hier-auj')).toHaveTextContent('Hier : non saisi')
  })
})

describe('Brouillon de la ponte', () => {
  it('garde les chiffres tapés si on quitte l’écran puis qu’on revient', async () => {
    const { u } = afficher()
    await u.type(within(carte('BANDE 4')).getByLabelText('Plateaux de 30'), '16')
    cleanup()
    afficher()
    expect(within(carte('BANDE 4')).getByLabelText('Plateaux de 30')).toHaveValue('16')
  })

  it('garde un brouillon par jour quand on change de date', async () => {
    const { u } = afficher()
    await u.type(within(carte('BANDE 4')).getByLabelText('Plateaux de 30'), '16')
    fireEvent.change(screen.getByLabelText('Date'), { target: { value: '2026-10-30' } })
    expect(within(carte('BANDE 4')).getByLabelText('Plateaux de 30')).toHaveValue('')
    fireEvent.change(screen.getByLabelText('Date'), { target: { value: '2026-10-31' } })
    expect(within(carte('BANDE 4')).getByLabelText('Plateaux de 30')).toHaveValue('16')
  })

  it('oublie le brouillon une fois la ponte validée', async () => {
    const { u } = afficher()
    await u.type(within(carte('BANDE 4')).getByLabelText('Plateaux de 30'), '16')
    await continuer(u)
    await valider(u)
    expect(screen.getByText('Ponte enregistrée')).toBeInTheDocument()
    const brouillons = Object.keys(sessionStorage).filter((k) => k.startsWith('brouillon-ponte')).map((k) => sessionStorage.getItem(k))
    expect(brouillons.every((b) => b === '{}')).toBe(true)
  })
})
