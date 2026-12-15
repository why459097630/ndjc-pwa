'use client'

import type { Assembly } from '@/core/assembly/types'
import { AppRoot } from '@/core/runtime/AppRoot'

export function ShowcasePwaComposition({ assembly }: { assembly: Assembly }) {
  return <AppRoot assembly={assembly} />
}