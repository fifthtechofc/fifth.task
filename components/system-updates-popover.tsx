"use client"

import { CalendarDays, CheckCircle2, History } from "lucide-react"
import * as React from "react"
import { Button } from "@/components/ui/button"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import {
  RELEASE_ANNOUNCEMENTS,
  type ReleaseAnnouncement,
} from "@/lib/release-announcements"
import { supabase } from "@/lib/supabase"

function viewedStorageKey(userId: string) {
  return `fifth-task:viewed-system-updates:${userId}`
}

function readViewedVersions(key: string) {
  try {
    const parsed = JSON.parse(window.localStorage.getItem(key) ?? "[]")
    return new Set(
      Array.isArray(parsed)
        ? parsed.filter((value): value is string => typeof value === "string")
        : [],
    )
  } catch {
    return new Set<string>()
  }
}

function dateLabel(date: string) {
  return new Date(`${date}T12:00:00`).toLocaleDateString("pt-BR", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  })
}

function groupByDay(items: ReleaseAnnouncement[]) {
  const groups = new Map<string, ReleaseAnnouncement[]>()
  for (const item of items) {
    const current = groups.get(item.publishedAt) ?? []
    current.push(item)
    groups.set(item.publishedAt, current)
  }
  return Array.from(groups.entries())
}

export function SystemUpdatesPopover() {
  const [open, setOpen] = React.useState(false)
  const [userId, setUserId] = React.useState<string | null>(null)
  const [viewedVersions, setViewedVersions] = React.useState<Set<string>>(
    new Set(),
  )

  React.useEffect(() => {
    let active = true
    async function load() {
      const {
        data: { user },
      } = await supabase.auth.getUser()
      if (!active || !user) return
      setUserId(user.id)
      setViewedVersions(readViewedVersions(viewedStorageKey(user.id)))
    }
    void load()
    return () => {
      active = false
    }
  }, [])

  const unreadCount = RELEASE_ANNOUNCEMENTS.filter(
    (announcement) => !viewedVersions.has(announcement.version),
  ).length

  function markAllViewed() {
    if (!userId) return
    const versions = RELEASE_ANNOUNCEMENTS.map((item) => item.version)
    try {
      window.localStorage.setItem(
        viewedStorageKey(userId),
        JSON.stringify(versions),
      )
    } catch {
      // A visualização continua funcionando sem armazenamento persistente.
    }
    setViewedVersions(new Set(versions))
  }

  return (
    <Popover
      open={open}
      onOpenChange={(nextOpen) => {
        setOpen(nextOpen)
        if (nextOpen) markAllViewed()
      }}
    >
      <PopoverTrigger asChild>
        <Button
          size="icon"
          variant="outline"
          className="relative shrink-0 border-white/15 bg-black/40 text-zinc-100 hover:bg-white/10 hover:text-white"
          aria-label="Abrir atualizações do sistema"
          title="Atualizações do sistema"
        >
          <History size={18} strokeWidth={2} aria-hidden="true" />
          {unreadCount > 0 && (
            <span className="absolute -top-1.5 left-full flex h-5 min-w-5 -translate-x-1/2 items-center justify-center rounded-full border border-[var(--color-border)] bg-[var(--color-text-primary)] px-1 text-[10px] font-bold leading-none text-[var(--color-bg)] shadow-sm">
              {unreadCount > 99 ? "99+" : unreadCount}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        sideOffset={8}
        className="max-h-[min(560px,var(--radix-popover-content-available-height))] w-[min(26rem,calc(100vw-2rem))] overflow-hidden border border-white/10 bg-zinc-950/95 p-0 text-zinc-100 shadow-2xl shadow-black/40 backdrop-blur-xl"
      >
        <div className="border-b border-white/10 px-4 py-3">
          <p className="font-semibold">Atualizações do sistema</p>
          <p className="mt-1 text-xs text-zinc-500">
            Histórico das melhorias e correções publicadas.
          </p>
        </div>
        <div className="max-h-[460px] overflow-y-auto p-3">
          {groupByDay(RELEASE_ANNOUNCEMENTS).map(([date, announcements]) => (
            <section key={date} className="mb-5 last:mb-0">
              <div className="mb-2 flex items-center gap-2 text-xs font-medium uppercase tracking-[0.14em] text-zinc-500">
                <CalendarDays className="h-3.5 w-3.5" />
                {dateLabel(date)}
              </div>
              <div className="space-y-3 border-l border-white/10 pl-3">
                {announcements.map((announcement) => (
                  <article
                    key={announcement.version}
                    className="rounded-xl border border-white/10 bg-white/[0.03] p-3"
                  >
                    <h3 className="text-sm font-semibold text-white">
                      {announcement.title}
                    </h3>
                    <p className="mt-1 text-xs leading-5 text-zinc-400">
                      {announcement.summary}
                    </p>
                    <ul className="mt-3 space-y-2">
                      {announcement.changes.map((change) => (
                        <li
                          key={change}
                          className="flex items-start gap-2 text-xs leading-5 text-zinc-300"
                        >
                          <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
                          <span>{change}</span>
                        </li>
                      ))}
                    </ul>
                  </article>
                ))}
              </div>
            </section>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  )
}
