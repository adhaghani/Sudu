const { createRequire } = require('node:module')
const path = require('node:path')

module.exports = function compile(source) {
  const { dependencyRoot } = this.getOptions()
  const requireDependency = createRequire(path.join(path.dirname(dependencyRoot), 'package.json'))
  const ts = requireDependency('typescript')
  return ts.transpileModule(source, {
    fileName: this.resourcePath,
    compilerOptions: {
      module: ts.ModuleKind.ESNext,
      target: ts.ScriptTarget.ES2022,
      jsx: ts.JsxEmit.ReactJSX,
    },
  }).outputText
}
