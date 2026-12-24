import { loadAssemblyFromPublic, mergeAssemblyRuntimeValues } from '@/core/assembly/loader'
import { ShowcasePwaComposition } from '@/app/pwa/ShowcasePwaComposition'
import { PwaHeadLinks } from './PwaHeadLinks'
import { ShowcaseBootDiagnostics } from '@/pwa/ShowcaseBootDiagnosticsPanel'

// Record when the browser reaches the PWA HTML, before React hydration.
const bootHtmlMark = "try{performance.mark('ndjc.boot.html-parsed')}catch(e){}"

export default async function StorePwaPage({ params }: { params: Promise<{ storeId: string }> }) {
  const { storeId } = await params
  const assembly = await loadAssemblyFromPublic('/assembly/assembly.json')
  const runtimeAssembly = mergeAssemblyRuntimeValues(assembly, {
    storeId,
    privacyUrl: `/privacy/${encodeURIComponent(storeId)}`
  })

  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: bootHtmlMark }} />
      <PwaHeadLinks storeId={storeId} />
      <ShowcaseBootDiagnostics storeId={storeId} />
      <ShowcasePwaComposition assembly={runtimeAssembly} />
    </>
  )
}