'use client'

import { Moon, Sun } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useI18n } from '@/components/providers'
import { currentTheme, toggleTheme, type Theme } from '@/lib/theme'
import { Button } from '@/components/ui/primitives'

export function ThemeToggle({ compact }: { compact?: boolean }) {
  const { lang } = useI18n()
  const [theme, setTheme] = useState<Theme>('light')

  useEffect(() => {
    setTheme(currentTheme())
  }, [])

  const label = theme === 'dark' ? (lang === 'zh' ? '切换到浅色' : 'Switch to light') : lang === 'zh' ? '切换到深色' : 'Switch to dark'

  return (
    <Button
      variant="quiet"
      size="sm"
      aria-label={label}
      title={label}
      onClick={() => setTheme(toggleTheme())}
      className={compact ? 'w-11 px-0 sm:w-8' : ''}
      icon={theme === 'dark' ? Sun : Moon}
    >
      {compact ? <span className="sr-only">{label}</span> : null}
    </Button>
  )
}
