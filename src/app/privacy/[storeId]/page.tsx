import { NDJC_PAGE_HORIZONTAL_PADDING } from '../../../ui-packs/ui-pack-clean-neutral-web/common/showcaseLayoutConfig'
import { NDJC_UI_COLORS } from '../../../ui-packs/ui-pack-clean-neutral-web/common/showcaseColorConfig'
import { NDJC_TEXT } from '../../../ui-packs/ui-pack-clean-neutral-web/common/showcaseTextConfig'
import { NDJC_PWA_FONT_FAMILY } from '@/ui-packs/ui-pack-clean-neutral-web/common/showcaseFonts'
import { readPwaPrivacyCloudProfile } from '@/lib/privacy/readPwaPrivacyCloudProfile'
import {
  buildPwaPrivacyPolicyPageModel,
  renderPwaPrivacyPolicyText
} from '@/lib/privacy/pwaPrivacyPolicyTemplate'

export const dynamic = 'force-dynamic'

export default async function PrivacyPage({ params }: { params: Promise<{ storeId: string }> }) {
  const { storeId } = await params

  const cloudProfile = await readPwaPrivacyCloudProfile(storeId)

  const model = buildPwaPrivacyPolicyPageModel({
    storeId,
    appName: cloudProfile?.appName || 'This App',
    merchantEmail: cloudProfile?.merchantEmail || 'Not provided',
    effectiveDate: '2026-04-20'
  })

  const policyText = renderPwaPrivacyPolicyText(model)

  return (
    <main
      style={{
        width: '100%',
        minHeight: '100dvh',
        maxHeight: '100dvh',
        overflowY: 'auto',
        WebkitOverflowScrolling: 'touch',
        background: NDJC_UI_COLORS.pageBackground,
        color: NDJC_UI_COLORS.titleText,
        boxSizing: 'border-box',
        padding: `28px ${NDJC_PAGE_HORIZONTAL_PADDING}px 44px`,
        fontFamily: NDJC_PWA_FONT_FAMILY
      }}
    >
      <section
        style={{
          width: '100%',
          maxWidth: 760,
          margin: '0 auto',
          boxSizing: 'border-box'
        }}
      >
        <h1
          style={{
            margin: 0,
            color: NDJC_UI_COLORS.titleText,
            fontSize: NDJC_TEXT.sizes.page,
            lineHeight: NDJC_TEXT.lineHeights.page,
            fontWeight: NDJC_TEXT.weights.heavy,
            letterSpacing: NDJC_TEXT.letterSpacing
          }}
        >
          Privacy Policy
        </h1>

        <section
          style={{
            width: '100%',
            marginTop: 22,
            padding: 18,
            border: `1px solid ${NDJC_UI_COLORS.border}`,
            borderRadius: 18,
            background: NDJC_UI_COLORS.cardBackground,
            boxSizing: 'border-box'
          }}
        >
          <div
            style={{
              color: '#6b7280',
              fontSize: NDJC_TEXT.sizes.label,
              lineHeight: NDJC_TEXT.lineHeights.label,
              fontWeight: NDJC_TEXT.weights.medium
            }}
          >
            App Name
          </div>
          <div
            style={{
              marginTop: 4,
              color: NDJC_UI_COLORS.titleText,
              fontSize: NDJC_TEXT.sizes.section,
              lineHeight: NDJC_TEXT.lineHeights.body,
              fontWeight: NDJC_TEXT.weights.bold
            }}
          >
            {model.appName}
          </div>

          <div
            style={{
              marginTop: 14,
              color: '#6b7280',
              fontSize: NDJC_TEXT.sizes.label,
              lineHeight: NDJC_TEXT.lineHeights.label,
              fontWeight: NDJC_TEXT.weights.medium
            }}
          >
            Contact
          </div>
          <div
            style={{
              marginTop: 4,
              color: NDJC_UI_COLORS.titleText,
              fontSize: NDJC_TEXT.sizes.label,
              lineHeight: NDJC_TEXT.lineHeights.label,
              fontWeight: NDJC_TEXT.weights.medium,
              wordBreak: 'break-word'
            }}
          >
            {model.merchantEmail}
          </div>

          <div
            style={{
              marginTop: 14,
              color: '#6b7280',
              fontSize: NDJC_TEXT.sizes.label,
              lineHeight: NDJC_TEXT.lineHeights.label,
              fontWeight: NDJC_TEXT.weights.medium
            }}
          >
            Effective Date
          </div>
          <div
            style={{
              marginTop: 4,
              color: NDJC_UI_COLORS.titleText,
              fontSize: NDJC_TEXT.sizes.label,
              lineHeight: NDJC_TEXT.lineHeights.label,
              fontWeight: NDJC_TEXT.weights.medium
            }}
          >
            {model.effectiveDate}
          </div>
        </section>

        <section
          style={{
            width: '100%',
            marginTop: 22,
            padding: 18,
            border: `1px solid ${NDJC_UI_COLORS.border}`,
            borderRadius: 18,
            background: NDJC_UI_COLORS.cardBackground,
            boxSizing: 'border-box'
          }}
        >
          <pre
            style={{
              margin: 0,
              whiteSpace: 'pre-wrap',
              wordBreak: 'break-word',
              color: NDJC_UI_COLORS.bodyText,
              fontFamily: 'inherit',
              fontSize: NDJC_TEXT.sizes.label,
              lineHeight: NDJC_TEXT.lineHeights.label
            }}
          >
            {policyText}
          </pre>
        </section>
      </section>
    </main>
  )
}