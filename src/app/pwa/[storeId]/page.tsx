import { loadAssemblyFromPublic, mergeAssemblyRuntimeValues } from '@/core/assembly/loader'
import { ShowcasePwaComposition } from '@/app/pwa/ShowcasePwaComposition'
import { PwaHeadLinks } from './PwaHeadLinks'
import { ShowcaseBootDiagnostics } from '@/pwa/ShowcaseBootDiagnosticsPanel'

export default async function StorePwaPage({ params }: { params: Promise<{ storeId: string }> }) {
  const { storeId } = await params
  const assembly = await loadAssemblyFromPublic('/assembly/assembly.json')
  const runtimeAssembly = mergeAssemblyRuntimeValues(assembly, {
    storeId,
    privacyUrl: `/privacy/${encodeURIComponent(storeId)}`
  })

  return (
    <>
      <PwaHeadLinks storeId={storeId} />
      <ShowcaseBootDiagnostics storeId={storeId} />
      <ShowcasePwaComposition assembly={runtimeAssembly} diagnosticsStoreId={storeId} />
    </>
  )
}
