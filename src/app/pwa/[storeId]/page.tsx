import { loadAssemblyFromPublic, mergeAssemblyRuntimeValues } from '@/core/assembly/loader'
import { ShowcasePwaComposition } from '@/app/pwa/ShowcasePwaComposition'
import { PwaHeadLinks } from './PwaHeadLinks'
import { ShowcaseBootDiagnostics } from '@/pwa/ShowcaseBootDiagnosticsPanel'
import { PushDiagnosticsPanel } from '@/pwa/PushDiagnosticsPanel'
import { showcaseBootEarlyScript } from '@/pwa/showcaseBootEarlyScript'

export default async function StorePwaPage({ params }: { params: Promise<{ storeId: string }> }) {
  const { storeId } = await params
  const assembly = await loadAssemblyFromPublic('/assembly/assembly.json')
  const runtimeAssembly = mergeAssemblyRuntimeValues(assembly, {
    storeId,
    privacyUrl: `/privacy/${encodeURIComponent(storeId)}`
  })

  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: showcaseBootEarlyScript }} />
      <PwaHeadLinks storeId={storeId} />
      <ShowcaseBootDiagnostics storeId={storeId} />
      <PushDiagnosticsPanel storeId={storeId} />
      <ShowcasePwaComposition assembly={runtimeAssembly} />
    </>
  )
}