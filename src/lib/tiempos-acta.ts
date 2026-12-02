// Utilidades para mostrar tiempos de generación de actas
export const duracionEntre = (desde?: string | null, hasta?: string | null): number | null => {
  if (!desde || !hasta) return null
  const ms = new Date(hasta).getTime() - new Date(desde).getTime()
  return Number.isFinite(ms) && ms >= 0 ? ms : null
}

export const formatearDuracion = (ms: number | null): string => {
  if (ms === null) return "—"
  const totalSeg = Math.round(ms / 1000)
  const h = Math.floor(totalSeg / 3600)
  const m = Math.floor((totalSeg % 3600) / 60)
  const s = totalSeg % 60
  if (h > 0) return `${h} h ${m} min`
  if (m > 0) return `${m} min ${s} s`
  return `${s} s`
}
