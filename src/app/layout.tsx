import React from 'react'
import type { Metadata, Viewport } from 'next'
import { Inter } from 'next/font/google'
import { GeistSans } from 'geist/font/sans'
import Script from 'next/script'
import { showcaseBootEarlyScript } from '@/pwa/showcaseBootEarlyScript'
import { NDJC_UI_COLORS } from '@/ui-packs/ui-pack-clean-neutral-web/common/showcaseColorConfig'
import { NDJC_TEXT_CSS } from '@/ui-packs/ui-pack-clean-neutral-web/common/showcaseTextConfig'
import { NDJC_PWA_FONT_FAMILY } from '@/ui-packs/ui-pack-clean-neutral-web/common/showcaseFonts'

const inter = Inter({
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-inter'
})

const NDJC_GLOBAL_BROWSER_COMPAT_STYLE = `
*,
*::before,
*::after {
  box-sizing: border-box;
}

html {
  width: 100%;
  max-width: 100%;
  min-width: 0;
  height: 100%;
  min-height: 100%;
  margin: 0;
  padding: 0;
  overflow-x: hidden;
  -webkit-text-size-adjust: 100%;
  text-size-adjust: 100%;
  background: ${NDJC_UI_COLORS.pageBackground};
}

body {
  width: 100%;
  max-width: 100%;
  min-width: 0;
  height: 100%;
  min-height: 100%;
  margin: 0;
  padding: 0;
  overflow-x: hidden;
  background: ${NDJC_UI_COLORS.pageBackground};
}

#__next {
  width: 100%;
  max-width: 100%;
  min-width: 0;
  height: 100%;
  min-height: 100%;
}

img,
svg,
video,
canvas {
  display: block;
  max-width: 100%;
}

button,
input,
textarea,
select {
  font: inherit;
}

input,
textarea,
select {
  font-size: 16px;
}

button {
  -webkit-tap-highlight-color: transparent;
}

a {
  color: inherit;
}

[hidden] {
  display: none !important;
}
`

export const metadata: Metadata = {
  title: 'Customer Hub',
  description: 'A branded customer hub for services, appointments, messages, and updates.',
  applicationName: 'Customer Hub',
  manifest: '/manifest.webmanifest',
  appleWebApp: {
    capable: true,
    title: 'Customer Hub',
    statusBarStyle: 'default'
  },
  formatDetection: {
    telephone: false,
    date: false,
    address: false,
    email: false,
    url: false
  },
  other: {
    'mobile-web-app-capable': 'yes',
    'apple-mobile-web-app-capable': 'yes',
    'apple-mobile-web-app-title': 'Customer Hub',
    'apple-mobile-web-app-status-bar-style': 'default',
    'msapplication-TileColor': NDJC_UI_COLORS.pageBackground,
    'msapplication-tap-highlight': 'no'
  }
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
  viewportFit: 'cover',
  themeColor: NDJC_UI_COLORS.pageBackground
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      className={`${inter.variable} ${GeistSans.variable}`}
      style={{
        width: '100%',
        maxWidth: '100%',
        minWidth: 0,
        height: '100%',
        minHeight: '100%',
        margin: 0,
        padding: 0,
        overflow: 'hidden',
        overflowX: 'hidden',
        overscrollBehavior: 'none',
        overscrollBehaviorY: 'none',
        background: NDJC_UI_COLORS.pageBackground,
        fontFamily: NDJC_PWA_FONT_FAMILY
      }}
    >
      <body
        style={{
          width: '100%',
          maxWidth: '100%',
          minWidth: 0,
          height: '100%',
          minHeight: '100%',
          margin: 0,
          padding: 0,
          overflow: 'hidden',
          overflowX: 'hidden',
          overscrollBehavior: 'none',
          overscrollBehaviorY: 'none',
          background: NDJC_UI_COLORS.pageBackground,
          color: NDJC_UI_COLORS.bodyText,
          fontFamily: 'inherit'
        }}
      >
        <Script id="ndjc-showcase-boot-early" strategy="beforeInteractive" dangerouslySetInnerHTML={{ __html: showcaseBootEarlyScript }} />
        <style
          id="ndjc-global-browser-compat"
          dangerouslySetInnerHTML={{
            __html: NDJC_GLOBAL_BROWSER_COMPAT_STYLE
          }}
        />
        <style id="ndjc-global-typography" dangerouslySetInnerHTML={{ __html: NDJC_TEXT_CSS }} />
        {children}
      </body>
    </html>
  )
}
