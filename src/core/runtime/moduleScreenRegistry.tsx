'use client'

import React from 'react'
import type { ActiveAssembly } from '@/core/assembly/types'
import type { Navigator } from '@/core/routing/navigator'

export type ModuleUiRenderer = {
  Render: (input: { routeId: string; navigator: Navigator; assembly: ActiveAssembly }) => React.ReactNode
}

const rendererMap = new Map<string, ModuleUiRenderer>()

function key(moduleId: string, uiPackId: string) {
  return `${moduleId}::${uiPackId}`
}

export function registerModuleRenderer(moduleId: string, uiPackId: string, renderer: ModuleUiRenderer) {
  rendererMap.set(key(moduleId, uiPackId), renderer)
}

function resolve(assembly: ActiveAssembly): ModuleUiRenderer | undefined {
  return (
    rendererMap.get(key(assembly.moduleId, assembly.uiPackId)) ||
    rendererMap.get(key(assembly.moduleId, '__default__')) ||
    rendererMap.get(key('__default__', '__default__'))
  )
}

export function ensureCoreRenderersRegistered() {
  const defaultRendererKey = key('__default__', '__default__')

  if (rendererMap.has(defaultRendererKey)) return

  registerModuleRenderer('__default__', '__default__', {
    Render: ({ routeId }) => <div>NDJC: Missing renderer for route={routeId}</div>
  })
}

export function ResolveCoreScreen({
  routeId,
  navigator,
  assembly
}: {
  routeId: string
  navigator: Navigator
  assembly: ActiveAssembly
}) {
  ensureCoreRenderersRegistered()

  const renderer = resolve(assembly)
  if (!renderer) {
    return (
      <div>
        NDJC: Missing renderer. module={assembly.moduleId}, uiPack={assembly.uiPackId}, route={routeId}
      </div>
    )
  }

  return <>{renderer.Render({ routeId, navigator, assembly })}</>
}