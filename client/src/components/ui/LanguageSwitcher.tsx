export default function LanguageSwitcher({ compact }: { compact?: boolean }) {
  if (compact) {
    return (
      <div className="flex items-center justify-between text-xs border border-zinc-800 bg-zinc-950 rounded-xl px-3 py-2 text-zinc-300">
        <span>Language</span>
        <span className="font-bold text-orange-400">🇬🇧 English (UK)</span>
      </div>
    )
  }

  return (
    <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-zinc-900 text-orange-400 border border-zinc-800">
      🇬🇧 English (UK)
    </span>
  )
}
