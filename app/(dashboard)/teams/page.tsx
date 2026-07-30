"use client"

import { Archive, Crown, Pencil, Plus, Shield, Trash2 } from "lucide-react"
import Link from "next/link"
import { useSearchParams } from "next/navigation"
import { useCallback, useEffect, useMemo, useState } from "react"
import { toast } from "sonner"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import { useDashboardLoading } from "@/components/ui/dashboard-shell"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import type { TeamRole } from "@/lib/access-control"
import { getAccessContext, isTeamAdmin } from "@/lib/access-control"
import { getTeamMembers, type TeamMember } from "@/lib/profile"
import { supabase } from "@/lib/supabase"
import {
  addTeamMember,
  archiveTeam,
  fetchTeams,
  removeTeamMember,
  setTeamMemberRole,
  type Team,
  updateTeam,
} from "@/lib/teams"

type MemberEntry = TeamMember & { teamRole: TeamRole }

export default function TeamsPage() {
  const searchParams = useSearchParams()
  const teamId = searchParams.get("teamId")
  const { setLoading: setDashboardLoading } = useDashboardLoading()
  const [teams, setTeams] = useState<Team[]>([])
  const [team, setTeam] = useState<Team | null>(null)
  const [members, setMembers] = useState<MemberEntry[]>([])
  const [profiles, setProfiles] = useState<TeamMember[]>([])
  const [currentUserId, setCurrentUserId] = useState("")
  const [canManage, setCanManage] = useState(false)
  const [loading, setLoading] = useState(true)
  const [editing, setEditing] = useState(false)
  const [name, setName] = useState("")
  const [description, setDescription] = useState("")
  const [selectedProfileId, setSelectedProfileId] = useState("")

  const load = useCallback(async () => {
    setLoading(true)
    setDashboardLoading(true)
    try {
      const [context, visibleTeams, allProfiles] = await Promise.all([
        getAccessContext(),
        fetchTeams(),
        getTeamMembers(),
      ])
      setCurrentUserId(context.userId)
      setTeams(visibleTeams)
      setProfiles(allProfiles)

      if (!teamId) {
        setTeam(null)
        setMembers([])
        setCanManage(false)
        return
      }

      const selectedTeam = visibleTeams.find((item) => item.id === teamId)
      if (!selectedTeam) {
        throw new Error("Você não possui acesso a esta equipe.")
      }

      const [{ data, error }, manageable] = await Promise.all([
        supabase
          .from("team_members")
          .select("profile_id,role")
          .eq("team_id", teamId),
        isTeamAdmin(teamId, context.userId),
      ])
      if (error) throw new Error(error.message)
      const profileMap = new Map(
        allProfiles.map((profile) => [profile.id, profile]),
      )
      const entries = (data ?? [])
        .map((row) => {
          const profile = profileMap.get(String(row.profile_id))
          if (!profile) return null
          return {
            ...profile,
            teamRole: row.role as TeamRole,
          } satisfies MemberEntry
        })
        .filter((entry): entry is MemberEntry => entry !== null)
        .sort((a, b) =>
          a.teamRole === b.teamRole
            ? a.name.localeCompare(b.name)
            : a.teamRole === "ADMIN"
              ? -1
              : 1,
        )

      setTeam(selectedTeam)
      setName(selectedTeam.name)
      setDescription(selectedTeam.description ?? "")
      setMembers(entries)
      setCanManage(context.isGlobalAdmin || manageable)
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Não foi possível carregar equipes.",
      )
      setTeam(null)
    } finally {
      setLoading(false)
      setDashboardLoading(false)
    }
  }, [setDashboardLoading, teamId])

  useEffect(() => {
    void load()
  }, [load])

  const availableProfiles = useMemo(() => {
    const memberIds = new Set(members.map((member) => member.id))
    return profiles.filter((profile) => !memberIds.has(profile.id))
  }, [members, profiles])

  async function saveTeam() {
    if (!team || !name.trim()) return
    try {
      await updateTeam({ teamId: team.id, name, description })
      toast.success("Equipe atualizada.")
      setEditing(false)
      await load()
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Falha ao editar equipe.",
      )
    }
  }

  async function addMember() {
    if (!team || !selectedProfileId) return
    try {
      await addTeamMember({
        teamId: team.id,
        profileId: selectedProfileId,
        role: "COLLABORATOR",
      })
      toast.success("Membro adicionado.")
      setSelectedProfileId("")
      await load()
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Falha ao adicionar membro.",
      )
    }
  }

  async function changeRole(member: MemberEntry, role: TeamRole) {
    if (!team || member.teamRole === role) return
    if (
      member.teamRole === "ADMIN" &&
      !window.confirm("Confirma alterar este administrador para colaborador?")
    ) {
      return
    }
    try {
      await setTeamMemberRole(team.id, member.id, role)
      toast.success("Role atualizado.")
      await load()
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Falha ao alterar role.",
      )
    }
  }

  async function removeMember(member: MemberEntry) {
    if (!team) return
    if (!window.confirm(`Remover ${member.name} desta equipe?`)) return
    try {
      await removeTeamMember(team.id, member.id)
      toast.success("Membro removido. O acesso foi revogado.")
      if (member.id === currentUserId) {
        window.location.href = "/teams"
        return
      }
      await load()
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Falha ao remover membro.",
      )
    }
  }

  async function handleArchive() {
    if (!team || !window.confirm(`Arquivar a equipe ${team.name}?`)) return
    try {
      await archiveTeam(team.id)
      toast.success("Equipe arquivada.")
      window.location.href = "/teams"
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Falha ao arquivar equipe.",
      )
    }
  }

  if (loading) return null

  if (!teamId) {
    return (
      <section className="min-h-full p-6 md:p-8">
        <div className="mx-auto max-w-6xl">
          <p className="text-xs uppercase tracking-[0.28em] text-zinc-500">
            Equipes
          </p>
          <h1 className="mt-2 text-3xl font-bold">Suas equipes</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Você vê somente equipes das quais participa. Administradores globais
            veem todas.
          </p>
          <div className="mt-8 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {teams.map((item) => (
              <Link
                key={item.id}
                href={`/teams?teamId=${encodeURIComponent(item.id)}`}
                className="rounded-3xl border border-white/10 bg-black/30 p-6 transition hover:border-white/25"
              >
                <div className="flex items-center justify-between">
                  <h2 className="font-semibold">{item.name}</h2>
                  <Shield className="h-4 w-4 text-zinc-400" />
                </div>
                <p className="mt-3 line-clamp-2 text-sm text-muted-foreground">
                  {item.description || "Sem descrição."}
                </p>
              </Link>
            ))}
            {teams.length === 0 && (
              <p className="text-sm text-muted-foreground">
                Você ainda não participa de nenhuma equipe.
              </p>
            )}
          </div>
        </div>
      </section>
    )
  }

  if (!team) {
    return (
      <section className="p-8">
        <h1 className="text-2xl font-semibold">Acesso negado</h1>
        <p className="mt-2 text-muted-foreground">
          Você não possui acesso a esta equipe.
        </p>
        <Button asChild className="mt-6">
          <Link href="/teams">Voltar</Link>
        </Button>
      </section>
    )
  }

  return (
    <section className="min-h-full p-6 md:p-8">
      <div className="mx-auto max-w-6xl">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-xs uppercase tracking-[0.28em] text-zinc-500">
              Equipe
            </p>
            <h1 className="mt-2 text-3xl font-bold">{team.name}</h1>
            <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
              {team.description || "Sem descrição."}
            </p>
          </div>
          {canManage && (
            <div className="flex gap-2">
              <Button variant="outline" onClick={() => setEditing(true)}>
                <Pencil className="mr-2 h-4 w-4" /> Editar
              </Button>
              <Button variant="outline" onClick={() => void handleArchive()}>
                <Archive className="mr-2 h-4 w-4" /> Arquivar
              </Button>
            </div>
          )}
        </div>

        {editing && canManage && (
          <div className="mt-6 space-y-3 rounded-2xl border p-4">
            <Input
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
            <Textarea
              value={description}
              onChange={(event) => setDescription(event.target.value)}
            />
            <div className="flex gap-2">
              <Button onClick={() => void saveTeam()}>Salvar</Button>
              <Button variant="outline" onClick={() => setEditing(false)}>
                Cancelar
              </Button>
            </div>
          </div>
        )}

        {canManage && (
          <div className="mt-8 flex flex-wrap gap-2 rounded-2xl border p-4">
            <select
              aria-label="Usuário cadastrado"
              value={selectedProfileId}
              onChange={(event) => setSelectedProfileId(event.target.value)}
              className="h-10 min-w-64 flex-1 rounded-md border border-input bg-background px-3 text-sm"
            >
              <option value="">Selecione um usuário cadastrado</option>
              {availableProfiles.map((profile) => (
                <option key={profile.id} value={profile.id}>
                  {profile.name}
                </option>
              ))}
            </select>
            <Button
              onClick={() => void addMember()}
              disabled={!selectedProfileId}
            >
              <Plus className="mr-2 h-4 w-4" /> Adicionar membro
            </Button>
          </div>
        )}

        <div className="mt-8 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {members.map((member) => (
            <article
              key={member.id}
              className="rounded-3xl border border-white/10 bg-black/30 p-5"
            >
              <div className="flex items-center gap-3">
                <Avatar>
                  <AvatarImage src={member.imageSrc} alt={member.name} />
                  <AvatarFallback>
                    {member.name.slice(0, 2).toUpperCase()}
                  </AvatarFallback>
                </Avatar>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{member.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {member.teamRole === "ADMIN"
                      ? "Administrador"
                      : "Colaborador"}
                  </p>
                </div>
                {member.teamRole === "ADMIN" && <Crown className="h-4 w-4" />}
              </div>
              {canManage && (
                <div className="mt-4 flex gap-2">
                  <select
                    aria-label={`Role de ${member.name}`}
                    value={member.teamRole}
                    onChange={(event) =>
                      void changeRole(member, event.target.value as TeamRole)
                    }
                    className="h-9 min-w-0 flex-1 rounded-md border border-input bg-background px-2 text-xs"
                  >
                    <option value="ADMIN">Admin</option>
                    <option value="COLLABORATOR">Colaborador</option>
                  </select>
                  <Button
                    variant="outline"
                    size="icon"
                    aria-label={`Remover ${member.name}`}
                    onClick={() => void removeMember(member)}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              )}
            </article>
          ))}
        </div>
      </div>
    </section>
  )
}
