const http = require('node:http')
const fs = require('node:fs')
const path = require('node:path')
const { createAiPlanHandler } = require('./ai-plan.cjs')

const envFile = path.resolve(__dirname, '..', '.env')
if (fs.existsSync(envFile)) process.loadEnvFile(envFile)
const output = path.resolve(__dirname, '..', 'dist')
const host = process.env.SUDU_HOST || '127.0.0.1'
const port = Number(process.env.SUDU_PORT || 4173)
const handleAiPlan = createAiPlanHandler(host, port)
const contentTypes = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json', '.webmanifest': 'application/manifest+json',
  '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.webp': 'image/webp',
  '.svg': 'image/svg+xml', '.woff2': 'font/woff2',
}

if (!fs.existsSync(path.join(output, 'index.html'))) {
  console.error('The app is missing. Run npm run build first.')
  process.exit(1)
}

http.createServer(async (request, response) => {
  try {
    const { pathname } = new URL(request.url, 'http://localhost')
    if (pathname === '/api/ai-plan') return await handleAiPlan(request, response)
    const file = path.resolve(output, '.' + decodeURIComponent(pathname === '/' ? '/index.html' : pathname))
    if (!file.startsWith(output + path.sep)) {
      response.writeHead(400).end()
      return
    }
    const body = await fs.promises.readFile(file)
    response.writeHead(200, { 'Content-Type': contentTypes[path.extname(file)] || 'application/octet-stream',
      'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff' }).end(body)
  } catch (error) {
    response.writeHead(error.code === 'ENOENT' ? 404 : 400, { 'Content-Type': 'text/plain' })
      .end(error.code === 'ENOENT' ? 'Not found' : 'Invalid request')
  }
}).listen(port, host, () => console.log('Sudu is running at http://' + host + ':' + port))
