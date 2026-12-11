'use client'

import Link from 'next/link'
import { AlertTriangle } from 'lucide-react'
import { Button } from '@/components/ui/primitives'

export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="mx-auto flex min-h-dvh max-w-[720px] flex-col justify-center px-6 py-16">
      <div className="mb-4 flex h-10 w-10 items-center justify-center border border-line text-secondary" aria-hidden="true">
        <AlertTriangle size={20} strokeWidth={1.5} />
      </div>
      <h1 className="text-[28px] font-medium leading-9 text-primary">这一步没有完成 / This step did not finish</h1>
      <p className="mt-2 max-w-[56ch] text-[15px] leading-6 text-secondary">
        页面出现异常，未产生扣款。请重试；若持续出现，请提供追踪编号。
        <br />
        The page failed; nothing was charged. Retry — if it repeats, send the trace reference.
      </p>
      <div className="mt-6 flex flex-wrap gap-2">
        <Button variant="primary" onClick={() => reset()}>重试 / Retry</Button>
        <Link href="/workspace" className="inline-flex min-h-11 items-center rounded-[10px] border border-line-strong px-4 text-[15px] text-primary hover:border-line-control">
          返回工作台 / Back to workspace
        </Link>
      </div>
    </div>
  )
}
