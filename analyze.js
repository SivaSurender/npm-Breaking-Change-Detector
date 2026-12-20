import ts from 'typescript'
import path from 'node:path'

const message = d => ts.flattenDiagnosticMessageText(d.messageText, '\n')
export function project(root) {
  const config = path.join(root, 'tsconfig.json')
  let data = { compilerOptions: { strict: true, module: 'NodeNext', target: 'ES2022' } }
  if (ts.sys.fileExists(config)) {
    const read = ts.readConfigFile(config, ts.sys.readFile)
    if (read.error) throw Error(message(read.error))
    data = read.config
  }
  const parsed = ts.parseJsonConfigFileContent(data, ts.sys, root,
    { noEmit: true, allowJs: true, checkJs: true, skipLibCheck: true }, config)
  if (parsed.errors.length) throw Error(parsed.errors.map(message).join('\n'))
  return parsed
}

// Resolve the selected dependency from a clean install. Keep other imports local.
export function scan(root, parsed, name, install) {
  const { options, fileNames } = parsed
  const host = ts.createCompilerHost(options)
  const proxy = path.join(install, 'consumer.ts')
  const hits = new Set()
  const warnings = new Set()
  host.resolveModuleNameLiterals = (literals, file, redirected, opts, source) =>
    literals.map(literal => {
      const spec = literal.text
      const selected = spec === name || spec.startsWith(name + '/')
      const local = !file.includes('/node_modules/') && !file.includes('\\node_modules\\')
      const redirect = selected && local
      const mode = ts.getModeForUsageLocation(source, literal, opts)
      const result = ts.resolveModuleName(spec, redirect ? proxy : file,
        redirect ? { ...opts, paths: undefined, baseUrl: undefined } : opts,
        host, undefined, redirected, mode)
      if (redirect) {
        const resolved = result.resolvedModule?.resolvedFileName
        if (!resolved || !path.resolve(resolved).startsWith(install + path.sep)) {
          warnings.add('Unresolved in isolated installation: ' + spec)
          return { resolvedModule: undefined }
        }
        hits.add(spec)
        if (/\.[cm]?jsx?$/.test(resolved)) warnings.add('No declarations for ' + spec)
      }
      if (!local && file.startsWith(install + path.sep) && !result.resolvedModule &&
          !spec.startsWith('node:')) warnings.add('Unresolved nested import: ' + spec)
      return result
    })
  const program = ts.createProgram(fileNames, options, host)
  const configErrors = program.getOptionsDiagnostics()
  if (configErrors.length) throw Error(configErrors.map(message).join('\n'))
  const diagnostics = [...program.getSyntacticDiagnostics(), ...program.getSemanticDiagnostics()]
    .filter(d => d.file && !program.isSourceFileFromExternalLibrary(d.file))
    .map(d => {
      const pos = d.file.getLineAndCharacterOfPosition(d.start ?? 0)
      return { file: path.relative(root, d.file.fileName), line: pos.line + 1,
        column: pos.character + 1, code: d.code,
        message: message(d).replaceAll(install, '<install>') }
    })
  return { diagnostics, imports: [...hits], warnings: [...warnings] }
}

export function compare(before, after) {
  const key = d => JSON.stringify(d)
  const old = new Set(before.diagnostics.map(key))
  const current = new Set(after.diagnostics.map(key))
  return {
    introduced: after.diagnostics.filter(d => !old.has(key(d))),
    resolved: before.diagnostics.filter(d => !current.has(key(d))),
    existing: after.diagnostics.filter(d => old.has(key(d))),
    before: before.imports, after: after.imports,
    warnings: [...new Set([...before.warnings, ...after.warnings])]
  }
}
