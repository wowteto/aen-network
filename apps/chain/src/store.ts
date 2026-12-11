import { appendFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { SignedBlock } from './types.ts'

export class BlockStore {
  private readonly file: string
  constructor(public readonly dir: string) {
    mkdirSync(dir, { recursive: true })
    this.file = join(dir, 'blocks.jsonl')
  }

  load(): SignedBlock[] {
    if (!existsSync(this.file)) return []
    const lines = readFileSync(this.file, 'utf8').split('\n').filter(Boolean)
    const blocks: SignedBlock[] = []
    for (const line of lines) {
      try {
        blocks.push(JSON.parse(line) as SignedBlock)
      } catch {
        // ignore a truncated trailing line
      }
    }
    return blocks.sort((a, b) => a.header.height - b.header.height)
  }

  append(block: SignedBlock): void {
    appendFileSync(this.file, `${JSON.stringify(block)}\n`, 'utf8')
  }
}
