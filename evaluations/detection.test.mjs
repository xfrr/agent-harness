import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { detect } from '../cli/detection.mjs'
import { compose } from '../cli/engine.mjs'

const cli = join(import.meta.dirname,'../cli/harness.mjs')
function fixture(t, paths = []) {
  const project = mkdtempSync(join(tmpdir(),'harness-detect-'))
  t.after(() => rmSync(project,{recursive:true,force:true}))
  const put = (file,content = 'NOT_READ_CANARY') => {
    const path = join(project,file)
    mkdirSync(dirname(path),{recursive:true})
    writeFileSync(path,content)
  }
  for (const path of paths) put(path)
  const run = (...args) => spawnSync(process.execPath,[cli,...args],{cwd:project,encoding:'utf8'})
  return {project,put,run}
}

test('multilanguage evidence is deterministic and groups markers by directory',t=>{
  const files = ['api/go.mod','go.work','ui/package.json','ui/tsconfig.json',
    'py/pyproject.toml','rust/Cargo.toml','java/pom.xml','java/build.gradle',
    'kotlin/build.gradle.kts','Dockerfile','infra/main.tf','compose.yaml','infra/vars.tf']
  const {project,run} = fixture(t,files)
  const result = run('detect','--json')
  assert.equal(result.status,0,result.stderr)
  assert.equal(result.stdout,run('detect','--json').stdout)
  assert.doesNotMatch(result.stdout,/NOT_READ_CANARY/)
  const report = JSON.parse(result.stdout)
  assert.deepEqual(report.technologies,['docker','docker-compose','go','jvm','node','python','rust','terraform','typescript'])
  assert.deepEqual(report.evidence.map(e=>e.file),files.sort())
  assert.deepEqual(report.projects.find(p=>p.directory==='ui').technologies,['node','typescript'])
  assert.ok(report.modules.some(m=>m.active.includes('dependencies.go')))
  assert.deepEqual(report.evidence,detect(project).evidence)
})

test('scope excludes parent and sibling markers while preserving root project rules',t=>{
  const {project,run,put} = fixture(t,['go.work','apps/backend/go.mod','apps/web/tsconfig.app.json'])
  put('.harness/project.md',`---
version: 1
rules:
  example.web: {scope: engineering, strategy: merge, activation: conditional, when: {technologies: [typescript]}}
---
# Example
## example.web
Check web contracts.`)
  const backend = compose({project,scope:'apps/backend'})
  const web = compose({project,scope:'apps/web'})
  assert.deepEqual(backend.detection.technologies,['go'])
  assert.deepEqual(web.detection.technologies,['typescript'])
  assert.ok(backend.rules.some(r=>r.id==='dependencies.go'))
  assert.ok(!web.rules.some(r=>r.id==='dependencies.go'))
  assert.ok(web.rules.some(r=>r.id==='example.web'))
  assert.ok(!backend.rules.some(r=>r.id==='example.web'))
  for (const result of [web,backend]) assert.equal(result.rules.filter(r=>r.strategy==='restrict').length,11)
  assert.match(run('explain','dependencies.go','--scope','apps/web').stdout,/inactive/)
  assert.match(run('explain','dependencies.go','--auto').stdout,/module files go.mod/)
})

test('ignore dependencies, generated trees, hidden directories and symlinks', t=>{
  const {project,run} = fixture(t,['node_modules/x/package.json','vendor/lib/go.mod',
    'dist/tsconfig.json','.git/pyproject.toml','target/Cargo.toml','.venv/setup.py','notes.txt'])
  symlinkSync(project,join(project,'loop'))
  symlinkSync(join(project,'notes.txt'),join(project,'go.mod'))
  assert.deepEqual(detect(project).technologies,[])
  for (const scope of ['..','/tmp','loop','vendor','./../x','missing','notes.txt'])
    assert.equal(run('detect','--scope',scope).status,2,scope)
})

test('selectors augment detection without leaking into shared output', t=>{
  const {run} = fixture(t,['services/go app/go.mod'])
  const result = run('compose','--auto','--intent','commit','--json')
  assert.equal(result.status,0,result.stderr)
  const {rules,audience,detection} = JSON.parse(result.stdout)
  assert.equal(audience,'session')
  assert.equal(detection.evidence[0].file,'services/go app/go.mod')
  assert.ok(rules.some(r=>r.id==='git.message'))
  assert.ok(rules.some(r=>r.id==='dependencies.go'))
  assert.equal(run('conflicts','--auto').status,0)
  assert.equal(run('compose','--auto','--shared').status,2)
  assert.equal(run('detect','--private').status,2)
  assert.equal(run('detect','--file','go.mod').status,2)
  assert.doesNotMatch(run('compose','--profile','coding','--select').stdout,/dependencies.go/)
})

test('empty projects are supported and configured profiles take priority over coding fallback',t=>{
  const {put,run} = fixture(t)
  assert.match(run('detect').stdout,/Technologies: none/)
  put('.harness/config.yaml','version: 1\nprofile: research\n')
  put('go.mod')
  const result = JSON.parse(run('detect','--json').stdout)
  assert.equal(result.profile,'research')
  assert.deepEqual(result.technologies,['go'])
  assert.equal(result.modules.length,1)
  assert.doesNotMatch(JSON.stringify(result),/dependencies.go/)
})
