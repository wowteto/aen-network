export default function Loading() {
  return (
    <div className="mx-auto w-full max-w-[1200px] px-6 py-12" aria-busy="true">
      <div className="h-3 w-24 animate-pulse rounded bg-surface-sunken" />
      <div className="mt-4 h-10 w-2/3 animate-pulse rounded bg-surface-sunken" />
      <div className="mt-3 h-4 w-1/2 animate-pulse rounded bg-surface-sunken" />
      <div className="mt-10 grid gap-4 md:grid-cols-2">
        {[0, 1, 2, 3].map((index) => (
          <div key={index} className="h-40 animate-pulse rounded-[12px] border border-line bg-surface" />
        ))}
      </div>
    </div>
  )
}
