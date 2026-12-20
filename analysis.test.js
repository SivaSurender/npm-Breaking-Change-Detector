import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { project, scan, compare } from './analyze.js'

const temp = mkdtempSync(path.join(tmpdir(), 'lens-test-'))
after(() => rmSync(temp, {recursive:true, force:true}))
const app = path.join(temp, 'app')
mkdirSync(app)
writeFileSync(path.join(app,'index.ts'), `import { find, gone } from '@demo/api'
find(42)
gone()
const unrelated: number = 'bad'
`)
writeFileSync(path.join(app,'client.js'), `import { find } from '@demo/api'
find(23)
`)
function build(side, declaration) {
  const dir = path.join(temp, side)
  const pkg = path.join(dir, 'node_modules/@demo/api')
  mkdirSync(pkg, {recursive:true})
  writeFileSync(path.join(pkg,'package.json'), JSON.stringify({ name:'@demo/api',types:'index.d.ts' }))
  writeFileSync(path.join(pkg,'index.d.ts'), declaration)
  return scan(app, project(app), '@demo/api', dir)
}
const old = build('before','export function find(id:number): void; export function gone(): void;')
const next = build('after','export function find(id:string): void;')
const diff = compare(old,next)
test('resolves scoped packages', () => assert.deepEqual(diff.before,['@demo/api']))
test('excludes existing errors', () => assert.deepEqual(diff.existing.map(d=>d.code),[2322]))
test('reports removed exports', () => assert.ok(diff.introduced.some(d=>d.code===2305)))
for (const file of ['client.js','index.ts']) {
  test('changed argument in '+file, () =>
    assert.ok(diff.introduced.some(d=>d.file===file && d.line===2 && d.code===2345)))
}
test('compatible result', () => assert.equal(compare(old,old).introduced.length,0))
test('reverse upgrade resolves errors', () => assert.equal(compare(next,old).resolved.length,3))
test('unresolved target raises a warning', () => {
  const result = scan(app, project(app), '@demo/api', path.join(temp,'missing'))
  assert.ok(result.warnings.length)
  assert.equal(result.imports.length,0)
})
