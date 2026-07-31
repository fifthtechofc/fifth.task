"use client"

import { CalendarDays, CheckCircle2, Sparkles } from "lucide-react"
import * as React from "react"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { CURRENT_RELEASE_ANNOUNCEMENT } from "@/lib/release-announcements"
import { supabase } from "@/lib/supabase"

function seenStorageKey(userId: string, version: string) {
  return `fifth-task:release-announcement:${userId}:${version}`
}

export function ReleaseAnnouncementDialog() {
  const [open, setOpen] = React.useState(false)
  const [storageKey, setStorageKey] = React.useState<string | null>(null)
  const announcement = CURRENT_RELEASE_ANNOUNCEMENT

  React.useEffect(() => {
    let active = true

    async function checkAnnouncement() {
      const {
        data: { user },
      } = await supabase.auth.getUser()
      if (!active || !user) return

      const key = seenStorageKey(user.id, announcement.version)
      setStorageKey(key)

      try {
        if (window.localStorage.getItem(key) !== "seen") {
          setOpen(true)
        }
      } catch {
        // Se o navegador bloquear storage, ainda mostramos a comunicação.
        setOpen(true)
      }
    }

    void checkAnnouncement()
    return () => {
      active = false
    }
  }, [announcement.version])

  function acknowledge() {
    if (storageKey) {
      try {
        window.localStorage.setItem(storageKey, "seen")
      } catch {
        // O fechamento continua funcionando quando storage não está disponível.
      }
    }
    setOpen(false)
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) acknowledge()
      }}
    >
      <DialogContent className="overflow-hidden border-white/15 bg-zinc-950 text-white sm:max-w-xl">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-white/10 to-transparent" />
        <DialogHeader className="relative">
          <div className="mb-2 flex h-11 w-11 items-center justify-center rounded-2xl border border-[var(--color-border)] bg-[var(--color-muted-surface)]">
            <Sparkles className="h-5 w-5 text-[var(--color-text-primary)]" />
          </div>
          <DialogTitle className="text-2xl">{announcement.title}</DialogTitle>
          <DialogDescription className="text-zinc-300">
            {announcement.summary}
          </DialogDescription>
          <div className="flex items-center gap-2 pt-1 text-xs text-zinc-500">
            <CalendarDays className="h-3.5 w-3.5" />
            Atualização de{" "}
            {new Date(
              `${announcement.publishedAt}T12:00:00`,
            ).toLocaleDateString("pt-BR")}
          </div>
        </DialogHeader>

        <ul className="relative space-y-3 rounded-2xl border border-white/10 bg-white/[0.03] p-4">
          {announcement.changes.map((change) => (
            <li
              key={change}
              className="flex items-start gap-3 text-sm text-zinc-200"
            >
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
              <span>{change}</span>
            </li>
          ))}
        </ul>

        <DialogFooter>
          <Button
            type="button"
            onClick={acknowledge}
            className="w-full sm:w-auto"
          >
            Entendi
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
