export const JOINNUS_ABONO_2027_URL = 'https://www.joinnus.com/events/futbol/lima-abono-socio-pascion-2027-80716'
export const JOINNUS_ABONO_2027_VERIFIED_ON = '24 dic 2026'
export const JOINNUS_ABONO_2027_EVENT = 'Abono Socio PaSCión 2027'
export const JOINNUS_ABONO_UNAVAILABLE = 'No disponible en la venta pública actual del Abono Socio PaSCión 2027'

export type AbonoTierId = 'SP VIP' | 'SP Oro' | 'SP Plata' | 'SP Bronce'
export type AbonoTariffId = 'adulto' | 'juv_ad_mayor' | 'nino'

export interface AbonoTariffPrices {
  adulto: number
  juvAdMayor: number | null
  nino: number | null
}

export interface SectorAbonoPricing {
  sectorId: string
  available: boolean
  tier: AbonoTierId | null
  joinnusLabel: string | null
  prices: AbonoTariffPrices | null
  uniqueTariff: boolean
}

interface SaleSector {
  tier: AbonoTierId
  joinnusLabel: string
  prices: AbonoTariffPrices
  uniqueTariff?: boolean
}

/** Official public sale rows from Joinnus, verified 24 dic 2026. */
const SALE: Record<string, SaleSector> = {
  'occidente-vip': {
    tier: 'SP VIP',
    joinnusLabel: 'Occidente VIP',
    prices: { adulto: 1899.9, juvAdMayor: 1499.9, nino: 1299.9 },
  },
  'occidente-a': {
    tier: 'SP Oro',
    joinnusLabel: 'Occidente Butaca Zona A',
    prices: { adulto: 1499.9, juvAdMayor: 1199.9, nino: 999.9 },
  },
  'occidente-b': {
    tier: 'SP Oro',
    joinnusLabel: 'Occidente Central Zona B',
    prices: { adulto: 1499.9, juvAdMayor: 1199.9, nino: 999.9 },
  },
  'occidente-c': {
    tier: 'SP Oro',
    joinnusLabel: 'Occidente Central Zona C',
    prices: { adulto: 1299.9, juvAdMayor: 999.9, nino: 849.9 },
  },
  'occidente-d': {
    tier: 'SP Oro',
    joinnusLabel: 'Occidente Central Zona D',
    prices: { adulto: 1199.9, juvAdMayor: 929.9, nino: 799.9 },
  },
  'occidente-lateral': {
    tier: 'SP Oro',
    joinnusLabel: 'Occidente Lateral',
    prices: { adulto: 1099.9, juvAdMayor: 849.9, nino: 699.9 },
  },
  // Joinnus 2027 lists “Oriente Central Butaca”; the app sector is Oriente Central Butaca 1955.
  'oriente-1955': {
    tier: 'SP Plata',
    joinnusLabel: 'Oriente Central Butaca',
    prices: { adulto: 799.9, juvAdMayor: 599.9, nino: 529.9 },
  },
  'oriente-lateral': {
    tier: 'SP Plata',
    joinnusLabel: 'Oriente Lateral',
    prices: { adulto: 599.9, juvAdMayor: 499.9, nino: 419.9 },
  },
  'popular-norte': {
    tier: 'SP Bronce',
    joinnusLabel: 'Popular',
    prices: { adulto: 419.9, juvAdMayor: null, nino: null },
    uniqueTariff: true,
  },
}

const UNAVAILABLE_SECTOR_IDS = [
  'experienscia-platino',
  'palco-platino',
  'occidente-conadis',
  'oriente-central',
] as const

function unavailable(sectorId: string): SectorAbonoPricing {
  return {
    sectorId,
    available: false,
    tier: null,
    joinnusLabel: null,
    prices: null,
    uniqueTariff: false,
  }
}

export const SECTOR_ABONO_2027: Record<string, SectorAbonoPricing> = {
  ...Object.fromEntries(
    Object.entries(SALE).map(([sectorId, sale]) => [
      sectorId,
      {
        sectorId,
        available: true,
        tier: sale.tier,
        joinnusLabel: sale.joinnusLabel,
        prices: sale.prices,
        uniqueTariff: Boolean(sale.uniqueTariff),
      } satisfies SectorAbonoPricing,
    ]),
  ),
  ...Object.fromEntries(UNAVAILABLE_SECTOR_IDS.map((sectorId) => [sectorId, unavailable(sectorId)])),
}

export function abonoForSector(sectorId: string): SectorAbonoPricing {
  return SECTOR_ABONO_2027[sectorId] ?? unavailable(sectorId)
}

export function formatSoles(amount: number): string {
  const [whole, fraction] = amount.toFixed(2).split('.')
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',')
  return `S/ ${grouped}.${fraction}`
}

export function adultPriceLabel(sectorId: string): string | null {
  const pricing = abonoForSector(sectorId)
  if (!pricing.available || !pricing.prices) return null
  return formatSoles(pricing.prices.adulto)
}

export function tariffPrice(pricing: SectorAbonoPricing, tariff: AbonoTariffId): number | null {
  if (!pricing.available || !pricing.prices) return null
  if (tariff === 'adulto') return pricing.prices.adulto
  if (tariff === 'juv_ad_mayor') return pricing.prices.juvAdMayor
  return pricing.prices.nino
}

export function tierClass(tier: AbonoTierId): string {
  if (tier === 'SP VIP') return 'vip'
  if (tier === 'SP Oro') return 'oro'
  if (tier === 'SP Plata') return 'plata'
  return 'bronce'
}
