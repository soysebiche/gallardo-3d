import { useEffect, useState } from 'react'
import {
  JOINNUS_ABONO_2027_EVENT,
  JOINNUS_ABONO_2027_URL,
  JOINNUS_ABONO_2027_VERIFIED_ON,
  JOINNUS_ABONO_UNAVAILABLE,
  abonoForSector,
  formatSoles,
  tariffPrice,
  tierClass,
  type AbonoTariffId,
} from '../data/joinnusPricing2027'
import { trackEvent } from '../utils/analytics'

const TARIFFS: Array<{ id: AbonoTariffId; label: string }> = [
  { id: 'adulto', label: 'Adulto' },
  { id: 'juv_ad_mayor', label: 'Juv. / Ad. Mayor' },
  { id: 'nino', label: 'Niño' },
]

interface AbonoPricingCardProps {
  sectorId: string
  sectorName: string
}

export function AbonoPricingCard({ sectorId, sectorName }: AbonoPricingCardProps) {
  const pricing = abonoForSector(sectorId)
  const [tariff, setTariff] = useState<AbonoTariffId>('adulto')

  useEffect(() => {
    setTariff('adulto')
  }, [sectorId])

  const price = tariffPrice(pricing, pricing.uniqueTariff ? 'adulto' : tariff)

  const selectTariff = (next: AbonoTariffId) => {
    const nextPrice = tariffPrice(pricing, next)
    if (nextPrice == null) return
    setTariff(next)
    trackEvent('joinnus_price_tier_select', {
      sector: sectorName,
      tier: next,
      price: nextPrice,
    })
  }

  const openJoinnus = () => {
    trackEvent('joinnus_cta_click', {
      sector: sectorName,
      source: 'seat_modal',
      price: price ?? 0,
    })
  }

  return (
    <section className="abono-card glass" aria-label={JOINNUS_ABONO_2027_EVENT}>
      <header className="abono-card-head">
        <div>
          <div className="kicker">{JOINNUS_ABONO_2027_EVENT}</div>
          {pricing.available && pricing.tier && pricing.joinnusLabel ? (
            <p className="abono-sector-line">
              <span className={`abono-tier ${tierClass(pricing.tier)}`}>{pricing.tier}</span>
              <span>{pricing.joinnusLabel}</span>
            </p>
          ) : (
            <p className="abono-sector-line">{sectorName}</p>
          )}
        </div>
        <small>Verificado {JOINNUS_ABONO_2027_VERIFIED_ON}</small>
      </header>

      {pricing.available && pricing.prices && price != null ? (
        <>
          {pricing.uniqueTariff ? (
            <p className="abono-unique">Tarifa única · {formatSoles(pricing.prices.adulto)}</p>
          ) : (
            <div className="abono-tariffs" role="tablist" aria-label="Tarifa del abono">
              {TARIFFS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={tariff === item.id}
                  className={tariff === item.id ? 'active' : ''}
                  onClick={() => selectTariff(item.id)}
                >
                  {item.label}
                </button>
              ))}
            </div>
          )}
          {!pricing.uniqueTariff && <p className="abono-price">{formatSoles(price)}</p>}
          <p className="abono-sub">Abono temporada 2027 (no entrada individual)</p>
        </>
      ) : (
        <p className="abono-unavailable">{JOINNUS_ABONO_UNAVAILABLE}</p>
      )}

      <p className="abono-disclaimer">
        El socio elige su asiento exacto en «Mis entradas» de Joinnus tras la compra. Filas y numeración en 3D siguen siendo estimadas.
      </p>
      <a
        className="abono-cta"
        href={JOINNUS_ABONO_2027_URL}
        target="_blank"
        rel="noopener noreferrer"
        onClick={openJoinnus}
      >
        Ver abono en Joinnus ↗
      </a>
    </section>
  )
}

interface AbonoPriceChipProps {
  sectorId: string
  sectorName: string
  source: 'seated_hud'
}

export function AbonoPriceChip({ sectorId, sectorName, source }: AbonoPriceChipProps) {
  const pricing = abonoForSector(sectorId)
  if (!pricing.available || !pricing.prices) return null
  const price = pricing.prices.adulto
  return (
    <a
      className="abono-hud-chip glass"
      href={JOINNUS_ABONO_2027_URL}
      target="_blank"
      rel="noopener noreferrer"
      onClick={() => {
        trackEvent('joinnus_cta_click', {
          sector: sectorName,
          source,
          price,
        })
      }}
    >
      Abono 2027 · {formatSoles(price)} · Joinnus ↗
    </a>
  )
}

export function abonoMapCaption(sectorId: string, sectorName: string): string {
  const pricing = abonoForSector(sectorId)
  if (!pricing.available || !pricing.prices) {
    return `${sectorName} · ${JOINNUS_ABONO_UNAVAILABLE}`
  }
  return `${pricing.joinnusLabel} · Adulto ${formatSoles(pricing.prices.adulto)}`
}
