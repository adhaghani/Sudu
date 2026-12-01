const { createHash } = require('node:crypto')
const fs = require('node:fs')
const path = require('node:path')
const { createRequire } = require('node:module')

const root = path.resolve(__dirname, '..')
const output = path.join(root, 'dist')
const dependencyRoot = process.env.SUDU_DEPS || path.join(root, 'node_modules')
const requireDependency = createRequire(path.join(path.dirname(dependencyRoot), 'package.json'))
const ts = requireDependency('typescript')

function typeCheck() {
  const directory = path.join(root, 'src')
  const files = fs.readdirSync(directory).filter(file => /\.tsx?$/.test(file))
    .map(file => path.join(directory, file))
  const options = {
    target: ts.ScriptTarget.ES2022,
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    jsx: ts.JsxEmit.ReactJSX,
    strict: true,
    noEmit: true,
    skipLibCheck: true,
    allowImportingTsExtensions: true,
    lib: ['lib.es2023.d.ts', 'lib.dom.d.ts', 'lib.dom.iterable.d.ts'],
    typeRoots: [path.join(dependencyRoot, '@types')],
    paths: {
      'react': [path.join(dependencyRoot, '@types/react/index.d.ts')],
      'react/jsx-runtime': [path.join(dependencyRoot, '@types/react/jsx-runtime.d.ts')],
      'react-dom/client': [path.join(dependencyRoot, '@types/react-dom/client.d.ts')],
      'lucide-react': [path.join(dependencyRoot, 'lucide-react')],
    },
  }
  const program = ts.createProgram(files, options)
  const errors = ts.getPreEmitDiagnostics(program)
  if (!errors.length) return
  console.error(ts.formatDiagnosticsWithColorAndContext(errors, {
    getCanonicalFileName: value => value,
    getCurrentDirectory: () => root,
    getNewLine: () => '\n',
  }))
  process.exitCode = 1
}

function prepareOffline() {
  fs.cpSync(path.join(root, 'public'), output, { recursive: true })
  const entry = fs.readdirSync(output).find(file => /^app-[a-f0-9]+\.js$/.test(file))
  if (!entry) throw new Error('Sudu’s main bundle is missing.')
  const index = path.join(output, 'index.html')
  fs.writeFileSync(index, fs.readFileSync(index, 'utf8').replace('./app.js', './' + entry))
  const files = fs.readdirSync(output, { recursive: true, withFileTypes: true }).filter(entry => entry.isFile())
    .map(entry => path.relative(output, path.join(entry.parentPath, entry.name)).split(path.sep).join('/'))
    .filter(file => file !== 'sw.js' && file !== '_headers' && !file.endsWith('.txt')).sort()
  const hash = createHash('sha256')
  for (const file of files) hash.update(file).update(fs.readFileSync(path.join(output, file)))
  const manifest = files.map(file => './' + file)
  const source = fs.readFileSync(path.join(__dirname, 'service-worker.js'), 'utf8')
  hash.update(source)
  const worker = source.replace('__SUDU_VERSION__', hash.digest('hex').slice(0, 12))
    .replace('__SUDU_ASSETS__', JSON.stringify(manifest))
  fs.writeFileSync(path.join(output, 'sw.js'), worker)
}

async function build() {
  typeCheck()
  if (process.exitCode || process.argv.includes('--check')) return
  const { validateCatalogue } = await import('../src/catalogue.ts')
  validateCatalogue(JSON.parse(fs.readFileSync(path.join(root, 'public/catalogue.json'), 'utf8')))
  const webpack = process.env.SUDU_WEBPACK
    ? require(process.env.SUDU_WEBPACK).webpack
    : requireDependency('webpack')
  const compiler = webpack({
    mode: 'production',
    context: root,
    entry: './src/main.tsx',
    output: { path: output, clean: true, filename: 'app-[contenthash:8].js', chunkFilename: 'worker-[contenthash:8].js' },
    resolve: { extensions: ['.tsx', '.ts', '.js'], modules: [dependencyRoot, 'node_modules'] },
    module: { rules: [{
      test: /\.tsx?$/,
      exclude: /node_modules/,
      use: { loader: path.join(__dirname, 'ts-loader.cjs'), options: { dependencyRoot } },
    }] },
    optimization: { minimize: !process.env.SUDU_WEBPACK },
    performance: { hints: false },
  })
  compiler.run((error, stats) => compiler.close(closeError => {
    if (error || closeError || !stats || stats.hasErrors()) {
      console.error(error || closeError || stats?.toString({ all: false, errors: true }))
      process.exitCode = 1
      return
    }
    prepareOffline()
    console.log('Sudu built. Static files are in dist/.')
  }))
}

build().catch(error => {
  console.error(error)
  process.exitCode = 1
})
