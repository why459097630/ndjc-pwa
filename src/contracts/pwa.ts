export type PwaInstallState =
  | 'unknown'
  | 'standalone'
  | 'installable'
  | 'ios-manual'
  | 'safari-required'
  | 'browser'
  | 'unsupported'

export type PwaInstallSnapshot = {
  installState: PwaInstallState
  installBusy: boolean
}