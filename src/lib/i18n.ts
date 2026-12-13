import { bn } from './bn'
import { getState } from './store'

type Vars = Record<string, string | number>

/**
 * English text is the key. Bangla falls back to English for anything not yet
 * translated, so a missing entry never shows a blank.
 */
export function t(text: string, vars?: Vars) {
  const s = getState().settings.language === 'bn' ? (bn[text] ?? text) : text
  return vars ? s.replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k] ?? '')) : s
}

/** Picks the singular or plural English key before translating. */
export const tn = (n: number, one: string, many: string, vars?: Vars) => t(n === 1 ? one : many, { n, ...vars })
