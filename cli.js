#!/usr/bin/env node
import { parseArgs } from 'node:util'
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { project, scan, compare } from './analyze.js'

const usage = 'upgrade-lens PACKAGE OLD_VERSION NEW_VERSION [--project DIR] [--json]'
function install(dir, name, version) {
  mkdirSync(dir)
  writeFileSync(path.join(dir,'package.json'), '{"private":true}')
  const args = ['install', '--ignore-scripts', '--no-audit', '--no-fund',
    '--no-save', '--package-lock=false', '--fetch-retries=1', name + '@' + version]
  const npm = process.env.npm_execpath
  if (npm?.endsWith('npm-cli.js')) execFileSync(process.execPath, [npm,...args], { cwd: dir })
  else execFileSync('npm', args, { cwd: dir })
}

function main() {
  const { positionals, values } = parseArgs({ allowPositionals:true, options:{
    project:{type:'string',default:'.'}, json:{type:'boolean'}, help:{type:'boolean',short:'h'}
  }})
  if (values.help) return console.log(usage)
  const [name, from, to] = positionals
  if (positionals.length !== 3 || !/^(?:@[a-z0-9][a-z0-9._-]*\/)?[a-z0-9][a-z0-9._-]*$/.test(name)
      || ![from,to].every(v => /^\d+\.\d+\.\d+(?:-[\w.-]+)?$/.test(v))) throw Error(usage)
  const root = path.resolve(values.project)
  const parsed = project(root)
  const temp = mkdtempSync(path.join(tmpdir(), 'upgrade-lens-'))
  try {
    function run(version, side) {
      const dir = path.join(temp, side)
      install(dir, name, version)
      return scan(root, parsed, name, dir)
    }
    const before = run(from, 'old')
    if (!before.imports.length) throw Error('No resolvable direct imports of ' + name + ' in baseline')
    const report = { name, from, to, ...compare(before, run(to, 'new')) }
    if (values.json) console.log(JSON.stringify(report, null, 2))
    else {
      console.log(name, from, '→', to)
      for (const d of report.introduced)
        console.log(`${d.file}:${d.line}:${d.column} TS${d.code} ${d.message}`)
      for (const warning of report.warnings) console.log('Review:', warning)
      console.log(`${report.introduced.length} new, ${report.existing.length} existing, ${report.resolved.length} resolved`)
    }
    process.exitCode = report.introduced.length ? 1 : report.warnings.length ? 2 : 0
  } finally {
    rmSync(temp, { recursive:true, force:true })
  }
}
try { main() } catch (error) {
  console.error(error.message)
  process.exitCode = 2
}
