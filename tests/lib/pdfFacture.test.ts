import { numeroWhatsApp } from '../../src/lib/pdfFacture'

it('met le numéro au format international pour WhatsApp', () => {
  expect(numeroWhatsApp('77 123 45 67')).toBe('221771234567')
  expect(numeroWhatsApp('+221 77 123 45 67')).toBe('221771234567')
  expect(numeroWhatsApp('00221771234567')).toBe('221771234567')
  expect(numeroWhatsApp('')).toBe('')
  expect(numeroWhatsApp(null)).toBe('')
})
