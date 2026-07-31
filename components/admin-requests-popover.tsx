"use client"

import { Check, Clock3, KeyRound, ShieldQuestion, X } from "lucide-react"
import * as React from "react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import { getAccessContext } from "@/lib/access-control"
import {
  type AdminRequest,
  fetchAdminRequests,
  resolveAdminRequest,
} from "@/lib/admin-requests"

const requestLabels: Record<AdminRequest["request_type"], string> = {
  REQUEST_GLOBAL_ADMIN: "Acesso de administrador global",
  RESET_PASSWORD: "Definição de nova senha",
  DISABLE_ACCOUNT: "Desativação da conta",
}

export function AdminRequestsPopover() {
  const [open, setOpen] = React.useState(false)
  const [isGlobalAdmin, setIsGlobalAdmin] = React.useState(false)
  const [requests, setRequests] = React.useState<AdminRequest[]>([])
  const [loadingId, setLoadingId] = React.useState<string | null>(null)
  const [passwordRequest, setPasswordRequest] =
    React.useState<AdminRequest | null>(null)
  const [passwordDraft, setPasswordDraft] = React.useState("")

  const load = React.useCallback(async () => {
    try {
      const [context, rows] = await Promise.all([
        getAccessContext(),
        fetchAdminRequests(),
      ])
      setIsGlobalAdmin(context.isGlobalAdmin)
      setRequests(rows)
    } catch {
      // A migration pode ainda não ter sido aplicada; a página exibirá o erro.
    }
  }, [])

  React.useEffect(() => {
    void load()
    const interval = window.setInterval(() => void load(), 20000)
    return () => window.clearInterval(interval)
  }, [load])

  const pending = requests.filter((request) => request.status === "PENDING")

  async function decide(
    request: AdminRequest,
    decision: "APPROVED" | "REJECTED",
    approvedPassword?: string,
  ) {
    if (decision === "APPROVED" && request.request_type === "RESET_PASSWORD") {
      if (!approvedPassword) {
        setPasswordRequest(request)
        setPasswordDraft("")
        return
      }
    }

    const note =
      window.prompt(
        decision === "APPROVED"
          ? "Observação da aprovação (opcional):"
          : "Informe o motivo da rejeição (opcional):",
      ) ?? undefined

    setLoadingId(request.id)
    try {
      await resolveAdminRequest({
        requestId: request.id,
        decision,
        password: approvedPassword,
        resolutionNote: note,
      })
      toast.success(
        decision === "APPROVED"
          ? "Solicitação aprovada."
          : "Solicitação rejeitada.",
      )
      await load()
      setPasswordRequest(null)
      setPasswordDraft("")
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Falha ao resolver solicitação.",
      )
    } finally {
      setLoadingId(null)
    }
  }

  return (
    <Popover
      open={open}
      onOpenChange={(nextOpen) => {
        setOpen(nextOpen)
        if (nextOpen) void load()
      }}
    >
      <PopoverTrigger asChild>
        <Button
          size="icon"
          variant="outline"
          className="relative shrink-0 border-white/15 bg-black/40 text-zinc-100 hover:bg-white/10 hover:text-white"
          aria-label="Abrir solicitações administrativas"
          title="Solicitações administrativas"
        >
          <ShieldQuestion size={18} aria-hidden="true" />
          {pending.length > 0 && (
            <span className="absolute -top-1.5 left-full flex h-5 min-w-5 -translate-x-1/2 items-center justify-center rounded-full border border-[var(--color-border)] bg-[var(--color-text-primary)] px-1 text-[10px] font-bold text-[var(--color-bg)]">
              {pending.length > 99 ? "99+" : pending.length}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        sideOffset={8}
        className="max-h-[min(520px,var(--radix-popover-content-available-height))] w-[min(26rem,calc(100vw-2rem))] overflow-hidden border-white/10 bg-zinc-950/95 p-0 text-white"
      >
        <div className="border-b border-white/10 px-4 py-3">
          <p className="font-semibold">Solicitações</p>
          <p className="mt-1 text-xs text-zinc-500">
            {isGlobalAdmin
              ? "Fila compartilhada entre todos os administradores."
              : "Acompanhe as solicitações enviadas por você."}
          </p>
        </div>
        <div className="max-h-[430px] space-y-2 overflow-y-auto p-3">
          {requests.length === 0 ? (
            <p className="py-8 text-center text-sm text-zinc-500">
              Nenhuma solicitação.
            </p>
          ) : (
            requests.map((request) => (
              <article
                key={request.id}
                className="rounded-xl border border-white/10 bg-white/[0.03] p-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-sm font-medium">
                      {requestLabels[request.request_type]}
                    </p>
                    <p className="mt-1 text-xs text-zinc-400">
                      {request.requester_name || request.requester_email}
                    </p>
                  </div>
                  <span className="flex items-center gap-1 text-[10px] uppercase text-zinc-500">
                    <Clock3 className="h-3 w-3" />
                    {request.status === "PENDING"
                      ? "Pendente"
                      : request.status === "APPROVED"
                        ? "Aprovada"
                        : "Rejeitada"}
                  </span>
                </div>
                {request.reason && (
                  <p className="mt-2 text-xs leading-5 text-zinc-400">
                    {request.reason}
                  </p>
                )}
                {isGlobalAdmin && request.status === "PENDING" && (
                  <div className="mt-3 flex gap-2">
                    <Button
                      size="sm"
                      className="flex-1"
                      disabled={loadingId === request.id}
                      onClick={() => void decide(request, "APPROVED")}
                    >
                      {request.request_type === "RESET_PASSWORD" ? (
                        <KeyRound className="mr-1 h-3.5 w-3.5" />
                      ) : (
                        <Check className="mr-1 h-3.5 w-3.5" />
                      )}
                      Aprovar
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      className="flex-1"
                      disabled={loadingId === request.id}
                      onClick={() => void decide(request, "REJECTED")}
                    >
                      <X className="mr-1 h-3.5 w-3.5" />
                      Rejeitar
                    </Button>
                  </div>
                )}
              </article>
            ))
          )}
        </div>
      </PopoverContent>

      <Dialog
        open={!!passwordRequest}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) {
            setPasswordRequest(null)
            setPasswordDraft("")
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Aprovar nova senha</DialogTitle>
            <DialogDescription>
              Defina uma nova senha para {passwordRequest?.target_email}. A
              senha atual nunca é exibida.
            </DialogDescription>
          </DialogHeader>
          <Input
            type="password"
            autoComplete="new-password"
            value={passwordDraft}
            onChange={(event) => setPasswordDraft(event.target.value)}
            placeholder="Mínimo de 8 caracteres"
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setPasswordRequest(null)}>
              Cancelar
            </Button>
            <Button
              disabled={passwordDraft.length < 8 || !passwordRequest}
              onClick={() => {
                if (passwordRequest) {
                  void decide(passwordRequest, "APPROVED", passwordDraft)
                }
              }}
            >
              Aprovar e definir senha
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Popover>
  )
}
