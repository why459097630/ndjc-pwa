const path = require('node:path')
const font = path.resolve(__dirname, '../../node_modules/geist/dist/fonts/geist-sans/Geist-Regular.woff2')

// Keep the icon browser tests independent of Google Fonts availability.
module.exports = new Proxy({}, {
  get: () => '/* latin */\n@font-face {\n font-family: Inter;\n font-style: normal;\n font-weight: 100 900;\n src: url(' + font + ') format("woff2");\n}'
})
