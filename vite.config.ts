import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

const apkDownload = {
  name: 'apk-download',
  configureServer(server: { middlewares: { use: (fn: unknown) => void } }) {
    server.middlewares.use((req, res, next) => {
      if (req.url && req.url.split('?')[0].endsWith('.apk')) {
        res.setHeader('Content-Type', 'application/vnd.android.package-archive')
        res.setHeader('Content-Disposition', 'attachment; filename="shift-workbench.apk"')
      }
      next()
    })
  },
  configurePreviewServer(server: { middlewares: { use: (fn: unknown) => void } }) {
    server.middlewares.use((req, res, next) => {
      if (req.url && req.url.split('?')[0].endsWith('.apk')) {
        res.setHeader('Content-Type', 'application/vnd.android.package-archive')
        res.setHeader('Content-Disposition', 'attachment; filename="shift-workbench.apk"')
      }
      next()
    })
  },
}

export default defineConfig({
  plugins: [react(), apkDownload],
  server: {
    host: true,
    allowedHosts: true,
    port: 3000,
    // The Android project lives inside the repo; without this every Gradle build
    // reloads the page.
    watch: { ignored: ['**/android/**', '**/dist/**'] },
  },
  preview: {
    host: true,
    allowedHosts: true,
    port: 3000,
  },
})
