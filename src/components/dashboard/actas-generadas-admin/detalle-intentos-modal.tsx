"use client"

import { useEffect, useState } from "react"
import { format } from "date-fns"
import { es } from "date-fns/locale"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { IconAlertTriangle, IconRefresh, IconHistory } from "@tabler/icons-react"
import { ActaGenerada } from "@/types/actaGenerada"
import { useResetReprocesarActaSolicitudMutation } from "@/store/api/actaSolicitudApi"
import { useGetPageInfoQuery } from "@/store/api/uploadApi"
import { duracionEntre, formatearDuracion } from "@/lib/tiempos-acta"
import { toast } from "@/lib/toast"

interface DetalleIntentosModalProps {
  acta: ActaGenerada | null
  isOpen: boolean
  onClose: () => void
  onSuccess?: () => void
}

const formatearFecha = (fecha?: string | null) => {
  if (!fecha) return "—"
  try {
    return format(new Date(fecha), "dd/MM/yyyy HH:mm:ss", { locale: es })
  } catch {
    return "—"
  }
}

const colorEstado = (estado?: string) => {
  switch (estado) {
    case "pendiente":
      return "bg-yellow-100 text-yellow-800 hover:bg-yellow-100"
    case "procesando":
      return "bg-blue-100 text-blue-800 hover:bg-blue-100"
    case "completada":
    case "generada":
      return "bg-green-100 text-green-800 hover:bg-green-100"
    case "error":
    case "contenido_prohibido":
      return "bg-red-100 text-red-800 hover:bg-red-100"
    default:
      return "bg-gray-100 text-gray-800 hover:bg-gray-100"
  }
}

// Páginas de un archivo .docx (real de Word o estimado por palabras)
function useInfoPaginas(uri?: string) {
  const { data, isLoading, isError } = useGetPageInfoQuery(uri || "", { skip: !uri })
  return { data, isLoading, isError, disponible: !!uri }
}

function TextoPaginas({ info }: { info: ReturnType<typeof useInfoPaginas> }) {
  if (!info.disponible) return <span className="text-muted-foreground">No disponible</span>
  if (info.isLoading) return <span className="text-muted-foreground">Calculando...</span>
  if (info.isError || !info.data) return <span className="text-muted-foreground">—</span>
  const estimado = info.data.fuente === "estimado"
  return (
    <span title={`${info.data.palabras.toLocaleString("es-PE")} palabras${estimado ? " (estimado a ~340 palabras por página)" : " (según Word)"}`}>
      {estimado ? "≈ " : ""}{info.data.paginas} {info.data.paginas === 1 ? "página" : "páginas"}
      <span className="text-muted-foreground"> · {info.data.palabras.toLocaleString("es-PE")} palabras</span>
    </span>
  )
}

export function DetalleIntentosModal({ acta, isOpen, onClose, onSuccess }: DetalleIntentosModalProps) {
  const [confirmando, setConfirmando] = useState(false)
  const [resetReprocesar, { isLoading }] = useResetReprocesarActaSolicitudMutation()

  useEffect(() => {
    if (!isOpen) setConfirmando(false)
  }, [isOpen])

  const solicitud = acta?.acta_solicitud ?? null
  const paginasActa = useInfoPaginas(isOpen ? acta?.acta_generada_uri : undefined)
  const paginasModelo = useInfoPaginas(isOpen ? acta?.modelo_uri : undefined)
  const paginasTranscripcion = useInfoPaginas(isOpen ? acta?.transcripcion_uri : undefined)
  const proporcion =
    paginasActa.data && paginasTranscripcion.data && paginasTranscripcion.data.palabras > 0
      ? Math.round((paginasActa.data.palabras / paginasTranscripcion.data.palabras) * 100)
      : null
  const msGeneracion = duracionEntre(solicitud?.fecha_procesamiento, solicitud?.fecha_completado)
  const msTotal = duracionEntre(solicitud?.created_at, solicitud?.fecha_completado)
  const estadoSolicitud = solicitud?.estado
  const noReprocesable = !solicitud || estadoSolicitud === "procesando" || estadoSolicitud === "completada"
  const motivoNoReprocesable = !solicitud
    ? "Esta acta no tiene una solicitud vinculada."
    : estadoSolicitud === "procesando"
      ? "La solicitud se está procesando en este momento."
      : estadoSolicitud === "completada"
        ? "La solicitud ya fue completada."
        : null

  const handleReprocesar = async () => {
    if (!solicitud) return
    try {
      await resetReprocesar(solicitud.id).unwrap()
      toast.success("Solicitud reseteada: intentos en 0 y de vuelta en la cola")
      onSuccess?.()
      onClose()
    } catch (error) {
      const mensaje =
        error && typeof error === "object" && "data" in error
          ? (error.data as { message?: string })?.message
          : undefined
      toast.error(mensaje || "No se pudo reprocesar la solicitud")
    } finally {
      setConfirmando(false)
    }
  }

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <IconHistory className="h-5 w-5" />
            Detalle del acta
          </DialogTitle>
          <DialogDescription>
            Expediente: <span className="font-medium">{acta?.expediente ?? "—"}</span>
          </DialogDescription>
        </DialogHeader>

        {!solicitud ? (
          <p className="text-sm text-muted-foreground">Esta acta no tiene una solicitud de procesamiento vinculada.</p>
        ) : (
          <div className="space-y-4 text-sm">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <p className="text-muted-foreground">Solicitud</p>
                <p className="font-medium">#{solicitud.id}</p>
              </div>
              <div>
                <p className="text-muted-foreground">Intentos</p>
                <p className={`font-medium ${solicitud.intentos >= solicitud.max_intentos ? "text-red-600" : ""}`}>
                  {solicitud.intentos} de {solicitud.max_intentos}
                  {solicitud.intentos >= solicitud.max_intentos && " (agotados)"}
                </p>
              </div>
              <div>
                <p className="text-muted-foreground">Estado de la solicitud</p>
                <Badge className={colorEstado(solicitud.estado)}>{solicitud.estado}</Badge>
              </div>
              <div>
                <p className="text-muted-foreground">Estado del acta</p>
                <Badge className={colorEstado(acta?.estado)}>{acta?.estado}</Badge>
              </div>
              {solicitud.prioridad && (
                <div>
                  <p className="text-muted-foreground">Prioridad</p>
                  <p className="font-medium capitalize">{solicitud.prioridad}</p>
                </div>
              )}
              <div>
                <p className="text-muted-foreground">Creada</p>
                <p className="font-medium">{formatearFecha(solicitud.created_at)}</p>
              </div>
              <div>
                <p className="text-muted-foreground">Último procesamiento</p>
                <p className="font-medium">{formatearFecha(solicitud.fecha_procesamiento)}</p>
              </div>
              <div>
                <p className="text-muted-foreground">Completada</p>
                <p className="font-medium">{formatearFecha(solicitud.fecha_completado)}</p>
              </div>
              <div>
                <p className="text-muted-foreground">Última actualización</p>
                <p className="font-medium">{formatearFecha(solicitud.updated_at)}</p>
              </div>
            </div>

            <div className="rounded-md border p-3">
              <p className="mb-2 font-medium">Tiempos</p>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <p className="text-muted-foreground">Solicitud enviada</p>
                  <p className="font-medium">{formatearFecha(solicitud.created_at)}</p>
                </div>
                <div>
                  <p className="text-muted-foreground">Inicio de generación (Gemini)</p>
                  <p className="font-medium">{formatearFecha(solicitud.fecha_procesamiento)}</p>
                </div>
                <div>
                  <p className="text-muted-foreground">Acta terminada</p>
                  <p className="font-medium">{formatearFecha(solicitud.fecha_completado)}</p>
                </div>
                <div>
                  <p className="text-muted-foreground">Tiempo de generación</p>
                  <p className="font-medium">{formatearDuracion(msGeneracion)}</p>
                </div>
                <div className="col-span-2">
                  <p className="text-muted-foreground">Tiempo total (desde que se envió hasta que terminó, incluye la cola)</p>
                  <p className="font-medium">{formatearDuracion(msTotal)}</p>
                </div>
              </div>
            </div>

            <div className="rounded-md border p-3">
              <p className="mb-2 font-medium">Páginas</p>
              <div className="grid grid-cols-1 gap-2">
                <div className="flex justify-between gap-2">
                  <span className="text-muted-foreground">Transcripción</span>
                  <TextoPaginas info={paginasTranscripcion} />
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-muted-foreground">Acta generada</span>
                  <TextoPaginas info={paginasActa} />
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-muted-foreground">Modelo</span>
                  <TextoPaginas info={paginasModelo} />
                </div>
                {proporcion !== null && (
                  <div className="flex justify-between gap-2 border-t pt-2">
                    <span className="text-muted-foreground">Acta / transcripción</span>
                    <span className="font-medium">{proporcion}%</span>
                  </div>
                )}
              </div>
            </div>

            <div>
              <p className="text-muted-foreground mb-1">Último error</p>
              {solicitud.error_message ? (
                <pre className="max-h-48 overflow-auto whitespace-pre-wrap break-words rounded-md border bg-red-50 p-3 text-xs text-red-800">
                  {solicitud.error_message}
                </pre>
              ) : (
                <p className="font-medium">Sin errores registrados</p>
              )}
            </div>

            {confirmando && (
              <div className="flex items-start gap-2 rounded-md border border-yellow-300 bg-yellow-50 p-3 text-yellow-900">
                <IconAlertTriangle className="h-5 w-5 shrink-0" />
                <p>
                  Se pondrán los intentos en <strong>0</strong> y la solicitud pasará a <strong>pendiente</strong>, así
                  vuelve a la cola y se procesa de nuevo. ¿Continuar?
                </p>
              </div>
            )}
          </div>
        )}

        <DialogFooter className="gap-2">
          {motivoNoReprocesable && solicitud && (
            <p className="mr-auto self-center text-xs text-muted-foreground">{motivoNoReprocesable}</p>
          )}
          <Button variant="outline" onClick={onClose} disabled={isLoading}>
            Cerrar
          </Button>
          {!confirmando ? (
            <Button onClick={() => setConfirmando(true)} disabled={noReprocesable || isLoading}>
              <IconRefresh className="h-4 w-4 mr-2" />
              Resetear intentos y reprocesar
            </Button>
          ) : (
            <Button onClick={handleReprocesar} disabled={isLoading}>
              <IconRefresh className={`h-4 w-4 mr-2 ${isLoading ? "animate-spin" : ""}`} />
              {isLoading ? "Reprocesando..." : "Sí, reprocesar"}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
