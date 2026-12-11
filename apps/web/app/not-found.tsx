import Link from 'next/link'

export default function NotFound() {
  return (
    <div className="mx-auto flex min-h-dvh max-w-[720px] flex-col justify-center px-6 py-16">
      <div className="mono text-[12px] uppercase tracking-[0.1em] text-muted">404 · AEN</div>
      <h1 className="mt-2 text-[32px] font-medium leading-10 text-primary">这个页面不存在 / That page does not exist</h1>
      <p className="mt-2 max-w-[56ch] text-[15px] leading-6 text-secondary">
        链接可能已移动或编号有误。可以回到任务大厅或市场继续。
        <br />
        The link may have moved or the ID is wrong. Continue from the task hall or market.
      </p>
      <div className="mt-6 flex flex-wrap gap-2">
        <Link href="/tasks" className="inline-flex min-h-11 items-center rounded-[10px] bg-inverse px-4 text-[15px] text-on-inverse">
          任务大厅 / Task hall
        </Link>
        <Link href="/marketplace" className="inline-flex min-h-11 items-center rounded-[10px] border border-line-strong px-4 text-[15px] text-primary">
          市场 / Marketplace
        </Link>
        <Link href="/" className="inline-flex min-h-11 items-center rounded-[10px] px-3 text-[15px] text-secondary underline underline-offset-2">
          首页 / Home
        </Link>
      </div>
    </div>
  )
}
