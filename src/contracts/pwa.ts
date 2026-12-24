export type PwaInstallState =
  | 'unknown'
  | 'standalone'
  | 'installable'
  | 'ios-manual'
  | 'safari-required'
  | 'mac-safari-manual'
  | 'android-manual'
  | 'desktop-manual'
  | 'browser'
  | 'unsupported'

export type PwaInstallSnapshot = {
  installState: PwaInstallState
  installBusy: boolean
}