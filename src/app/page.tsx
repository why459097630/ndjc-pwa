import { loadAssemblyFromPublic } from '@/core/assembly/loader'
import { ShowcasePwaComposition } from '@/app/pwa/ShowcasePwaComposition'

export default async function Page() {
  const assembly = await loadAssemblyFromPublic('/assembly/assembly.json')
  return <ShowcasePwaComposition assembly={assembly} />
}
