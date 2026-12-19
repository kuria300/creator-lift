// progress worked out by the backend from real events: agreed -> funded -> delivered -> approved & paid
export default function DealProgressBar({ progress, compact = false }) {
  if (!progress) return <span className="text-gray-300">—</span>
  const { percent, steps = [], cancelled } = progress
  const next = steps.find((s) => !s.done)
  const label = cancelled ? 'Cancelled' : next ? `Next: ${next.label}` : 'Done'
  const bar = cancelled ? 'bg-gray-300' : percent === 100 ? 'bg-emerald-500' : 'bg-blue-500'
  return (
    <div className={compact ? 'min-w-[120px]' : ''} title={steps.map((s) => `${s.done ? '✓' : '○'} ${s.label}`).join('\n')}>
      <div className="flex items-center gap-2">
        <div className="flex-1 h-1.5 bg-gray-100 rounded-full overflow-hidden">
          <div className={`h-full rounded-full transition-all duration-500 ${bar}`} style={{ width: `${percent}%` }} />
        </div>
        <span className="text-[11px] font-extrabold text-gray-700 w-8 text-right">{percent}%</span>
      </div>
      <p className="text-[10px] text-gray-400 mt-0.5">{label}</p>
    </div>
  )
}
