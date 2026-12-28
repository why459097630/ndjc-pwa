import { NDJC_UI_COLORS } from './showcaseColorConfig'

// Shared PWA typography. Component styles should use these values or the roles below.
const letterSpacing = 0

export const NDJC_TEXT = {
  sizes: { small: 12, label: 14, body: 16, section: 18, page: 30 },
  weights: { regular: 400, medium: 600, bold: 700, heavy: 800 },
  lineHeights: { small: '16px', label: '20px', body: '24px', page: '36px' },
  letterSpacing
} as const

export const NDJC_TEXT_STYLES = {
  pageTitle: { fontSize: NDJC_TEXT.sizes.page, fontWeight: NDJC_TEXT.weights.heavy, lineHeight: NDJC_TEXT.lineHeights.page, letterSpacing },
  sectionTitle: { fontSize: NDJC_TEXT.sizes.section, fontWeight: NDJC_TEXT.weights.bold, lineHeight: NDJC_TEXT.lineHeights.body, letterSpacing },
  body: { fontSize: NDJC_TEXT.sizes.body, fontWeight: NDJC_TEXT.weights.regular, lineHeight: NDJC_TEXT.lineHeights.body, letterSpacing },
  fieldLabel: { fontSize: NDJC_TEXT.sizes.label, fontWeight: NDJC_TEXT.weights.medium, lineHeight: NDJC_TEXT.lineHeights.label, letterSpacing },
  input: { fontSize: NDJC_TEXT.sizes.body, fontWeight: NDJC_TEXT.weights.regular, lineHeight: NDJC_TEXT.lineHeights.body, letterSpacing },
  button: { fontSize: NDJC_TEXT.sizes.label, fontWeight: NDJC_TEXT.weights.medium, lineHeight: NDJC_TEXT.lineHeights.label, letterSpacing },
  helper: { fontSize: NDJC_TEXT.sizes.label, fontWeight: NDJC_TEXT.weights.regular, lineHeight: NDJC_TEXT.lineHeights.label, letterSpacing },
  status: { fontSize: NDJC_TEXT.sizes.small, fontWeight: NDJC_TEXT.weights.medium, lineHeight: NDJC_TEXT.lineHeights.small, letterSpacing }
} as const

// Defaults for native elements that do not use a component text style.
export const NDJC_TEXT_CSS = `
body {
  color: ${NDJC_UI_COLORS.bodyText};
  font-size: ${NDJC_TEXT.sizes.body}px;
  font-weight: ${NDJC_TEXT.weights.regular};
  line-height: ${NDJC_TEXT.lineHeights.body};
  letter-spacing: ${NDJC_TEXT.letterSpacing};
}
h1 {
  color: ${NDJC_UI_COLORS.titleText};
  font-size: ${NDJC_TEXT.sizes.page}px;
  font-weight: ${NDJC_TEXT.weights.heavy};
  line-height: ${NDJC_TEXT.lineHeights.page};
  letter-spacing: ${NDJC_TEXT.letterSpacing};
}
h2, h3, h4, h5, h6 {
  color: ${NDJC_UI_COLORS.titleText};
  font-size: ${NDJC_TEXT.sizes.section}px;
  font-weight: ${NDJC_TEXT.weights.bold};
  line-height: ${NDJC_TEXT.lineHeights.body};
  letter-spacing: ${NDJC_TEXT.letterSpacing};
}
button, label {
  font-size: ${NDJC_TEXT.sizes.label}px;
  font-weight: ${NDJC_TEXT.weights.medium};
  line-height: ${NDJC_TEXT.lineHeights.label};
  letter-spacing: ${NDJC_TEXT.letterSpacing};
}
input, textarea, select {
  font-size: ${NDJC_TEXT.sizes.body}px;
  font-weight: ${NDJC_TEXT.weights.regular};
  line-height: ${NDJC_TEXT.lineHeights.body};
  letter-spacing: ${NDJC_TEXT.letterSpacing};
}
`
