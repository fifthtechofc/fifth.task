"use client"

import {
  KeyRound,
  Search,
  Shield,
  ShieldCheck,
  UserRound,
  UserRoundX,
} from "lucide-react"
import * as React from "react"
import { toast } from "sonner"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import { useDashboardLoading } from "@/components/ui/dashboard-shell"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import type { PlatformRole } from "@/lib/access-control"
import { getAccessContext } from "@/lib/access-control"
import {
  createAdminRequest,
  setUserAccountStatus,
  setUserPassword,
} from "@/lib/admin-requests"
import {
  fetchPlatformUsers,
  type PlatformUser,
  setPlatformUserRole,
} from "@/lib/platform-admin"

export default function PlatformUsersAdminPage() {
  const { setLoading: setDashboardLoading } = useDashboardLoading()
  const [users, setUsers] = React.useState<PlatformUser[]>([])
  const [query, setQuery] = React.useState("")
  const [loading, setLoading] = React.useState(true)
  const [savingId, setSavingId] = React.useState<string | null>(null)
  const [isGlobalAdmin, setIsGlobalAdmin] = React.useState(false)
  const [currentUserId, setCurrentUserId] = React.useState("")
  const [passwordTarget, setPasswordTarget] =
    React.useState<PlatformUser | null>(null)
  const [passwordDraft, setPasswordDraft] = React.useState("")

  const load = React.useCallback(async () => {
    setLoading(true)
    setDashboardLoading(true)
    try {
      const context = await getAccessContext()
      setIsGlobalAdmin(context.isGlobalAdmin)
      setCurrentUserId(context.userId)
      setUsers(await fetchPlatformUsers())
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Não foi possível carregar os usuários.",
      )
    } finally {
      setLoading(false)
      setDashboardLoading(false)
    }
  }, [setDashboardLoading])

  React.useEffect(() => {
    void load()
  }, [load])

  const filteredUsers = React.useMemo(() => {
    const normalized = query.trim().toLowerCase()
    if (!normalized) return users
    return users.filter(
      (user) =>
        user.email?.toLowerCase().includes(normalized) ||
        user.full_name?.toLowerCase().includes(normalized),
    )
  }, [query, users])

  async function changeRole(user: PlatformUser, role: PlatformRole) {
    if (!isGlobalAdmin) return
    if (role === user.platform_role) return
    const action =
      role === "GLOBAL_ADMIN"
        ? `promover ${user.email} a administrador global`
        : `remover o acesso administrativo global de ${user.email}`
    if (!window.confirm(`Confirma ${action}?`)) return

    setSavingId(user.id)
    try {
      await setPlatformUserRole(user.id, role)
      setUsers((current) =>
        current.map((item) =>
          item.id === user.id ? { ...item, platform_role: role } : item,
        ),
      )
      toast.success("Permissão global atualizada.")
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Falha ao alterar permissão.",
      )
    } finally {
      setSavingId(null)
    }
  }

  async function changePassword() {
    if (!passwordTarget || passwordDraft.length < 8) return
    setSavingId(passwordTarget.id)
    try {
      await setUserPassword(passwordTarget.id, passwordDraft)
      toast.success("Nova senha definida com sucesso.")
      setPasswordTarget(null)
      setPasswordDraft("")
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Falha ao alterar senha.",
      )
    } finally {
      setSavingId(null)
    }
  }

  async function changeAccountStatus(user: PlatformUser) {
    const nextStatus =
      user.account_status === "DISABLED" ? "ACTIVE" : "DISABLED"
    const verb = nextStatus === "DISABLED" ? "desativar" : "reativar"
    if (!window.confirm(`Confirma ${verb} a conta ${user.email}?`)) return
    setSavingId(user.id)
    try {
      await setUserAccountStatus(user.id, nextStatus)
      setUsers((current) =>
        current.map((item) =>
          item.id === user.id ? { ...item, account_status: nextStatus } : item,
        ),
      )
      toast.success(
        nextStatus === "DISABLED" ? "Conta desativada." : "Conta reativada.",
      )
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Falha ao alterar a conta.",
      )
    } finally {
      setSavingId(null)
    }
  }

  async function requestAction(
    requestType: "REQUEST_GLOBAL_ADMIN" | "RESET_PASSWORD" | "DISABLE_ACCOUNT",
  ) {
    if (!currentUserId) return
    const reason = window.prompt("Explique brevemente o motivo da solicitação:")
    if (reason === null) return
    try {
      await createAdminRequest({
        targetProfileId: currentUserId,
        requestType,
        reason,
      })
      toast.success("Solicitação enviada aos administradores.")
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Falha ao enviar solicitação.",
      )
    }
  }

  if (loading) return null

  return (
    <section className="min-h-full p-6 md:p-8">
      <div className="mx-auto max-w-6xl">
        <div className="flex items-start gap-4">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-[var(--color-border)] bg-[var(--color-muted-surface)]">
            <ShieldCheck className="h-6 w-6 text-[var(--color-text-primary)]" />
          </div>
          <div>
            <p className="text-xs uppercase tracking-[0.28em] text-zinc-500">
              Administração
            </p>
            <h1 className="mt-1 text-3xl font-bold">Usuários da plataforma</h1>
            <p className="mt-2 text-sm text-muted-foreground">
              Consulte os usuários cadastrados. Alterações exigem permissão de
              administrador global.
            </p>
          </div>
        </div>

        <div className="relative mt-8 max-w-xl">
          <Search className="absolute left-3 top-3 h-4 w-4 text-zinc-500" />
          <Input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Buscar por nome ou e-mail"
            className="pl-9"
          />
        </div>

        <div className="mt-6 overflow-hidden rounded-2xl border border-white/10">
          {filteredUsers.map((user) => (
            <div
              key={user.id}
              className="flex flex-col gap-4 border-b border-white/10 bg-black/25 p-4 last:border-b-0 sm:flex-row sm:items-center"
            >
              <Avatar>
                <AvatarImage
                  src={user.avatar_url ?? ""}
                  alt={user.full_name ?? ""}
                />
                <AvatarFallback>
                  {(user.full_name || user.email || "U")
                    .slice(0, 2)
                    .toUpperCase()}
                </AvatarFallback>
              </Avatar>
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">
                  {user.full_name || "Usuário sem nome"}
                </p>
                <p className="truncate text-sm text-muted-foreground">
                  {user.email || "E-mail não informado"}
                </p>
                <p
                  className={`mt-1 text-xs ${
                    user.account_status === "DISABLED"
                      ? "text-red-400"
                      : "text-emerald-400"
                  }`}
                >
                  {user.account_status === "DISABLED"
                    ? "Conta desativada"
                    : "Conta ativa"}
                </p>
              </div>
              {isGlobalAdmin ? (
                <div className="flex flex-wrap items-center gap-2">
                  {user.platform_role === "GLOBAL_ADMIN" ? (
                    <Shield className="h-4 w-4 text-[var(--color-text-primary)]" />
                  ) : (
                    <UserRound className="h-4 w-4 text-zinc-500" />
                  )}
                  <select
                    aria-label={`Permissão global de ${user.email}`}
                    value={user.platform_role}
                    disabled={savingId === user.id}
                    onChange={(event) =>
                      void changeRole(user, event.target.value as PlatformRole)
                    }
                    className="h-10 rounded-md border border-input bg-background px-3 text-sm"
                  >
                    <option value="USER">Usuário</option>
                    <option value="GLOBAL_ADMIN">Administrador global</option>
                  </select>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={savingId === user.id}
                    onClick={() => {
                      setPasswordTarget(user)
                      setPasswordDraft("")
                    }}
                  >
                    <KeyRound className="mr-2 h-4 w-4" />
                    Senha
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={savingId === user.id || user.id === currentUserId}
                    onClick={() => void changeAccountStatus(user)}
                  >
                    <UserRoundX className="mr-2 h-4 w-4" />
                    {user.account_status === "DISABLED"
                      ? "Reativar"
                      : "Desativar"}
                  </Button>
                </div>
              ) : user.id === currentUserId ? (
                <div className="flex flex-wrap gap-2">
                  {user.platform_role !== "GLOBAL_ADMIN" && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => void requestAction("REQUEST_GLOBAL_ADMIN")}
                    >
                      Solicitar acesso admin
                    </Button>
                  )}
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => void requestAction("RESET_PASSWORD")}
                  >
                    Solicitar nova senha
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => void requestAction("DISABLE_ACCOUNT")}
                  >
                    Solicitar desativação
                  </Button>
                </div>
              ) : (
                <span className="text-xs text-zinc-500">
                  Somente visualização
                </span>
              )}
            </div>
          ))}
          {filteredUsers.length === 0 && (
            <div className="p-8 text-center text-sm text-muted-foreground">
              Nenhum usuário encontrado.
            </div>
          )}
        </div>

        <Button variant="outline" className="mt-6" onClick={() => void load()}>
          Atualizar lista
        </Button>
      </div>

      <Dialog
        open={!!passwordTarget}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) {
            setPasswordTarget(null)
            setPasswordDraft("")
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Definir nova senha</DialogTitle>
            <DialogDescription>
              A senha atual não é exibida. Defina uma nova senha para{" "}
              {passwordTarget?.email}.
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
            <Button variant="outline" onClick={() => setPasswordTarget(null)}>
              Cancelar
            </Button>
            <Button
              disabled={
                passwordDraft.length < 8 || savingId === passwordTarget?.id
              }
              onClick={() => void changePassword()}
            >
              Salvar nova senha
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  )
}
