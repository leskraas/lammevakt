import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'

/** Puts the script and the styles into the page itself, so that one file, opened anywhere, asks for nothing. */
const inline: Plugin = {
  name: 'one-file',
  enforce: 'post',
  generateBundle(_, bundle) {
    const files = Object.values(bundle)
    const page = files.find((file) => file.fileName.endsWith('.html'))
    if (page?.type !== 'asset') throw new Error('No page was built')
    let script = '', styles = ''
    for (const file of files) {
      if (file.type === 'chunk') script += file.code
      else if (file.fileName.endsWith('.css')) styles += file.source
      if (file !== page) delete bundle[file.fileName]
    }
    page.source = String(page.source)
      .replace(/<script[^>]*><\/script>\s*|<link[^>]*>\s*/g, '')
      .replace('</head>', () => `<style>${styles}</style>\n</head>`)
      .replace('</body>', () => `<script>${script.replaceAll('</script', '<\\/script')}</script>\n</body>`)
    page.fileName = 'lammevakt.html'
  },
}

export default defineConfig({
  root: 'src/example',
  plugins: [react(), inline],
  build: { outDir: '../../dist', emptyOutDir: true, modulePreload: false, rollupOptions: { input: 'src/example/one-file.html', output: { format: 'iife' } } },
})
