import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { cpSync, mkdtempSync, mkdirSync, rmSync, writeFileSync, symlinkSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { compose } from '../cli/engine.mjs'

const root = join(import.meta.dirname,'..')
const cli = (...args) => spawnSync(process.execPath,[join(root,'cli/harness.mjs'),...args],{cwd:root,encoding:'utf8'})
const rule = (id,body,strategy='override',scope='verification') =>
  '---\nversion: 1\nrules:\n  '+id+': { scope: '+scope+', strategy: '+strategy+' }\n---\n# Test\n\n## '+id+'\n\n'+body+'\n'

function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(),'harness-'))
  t.after(() => rmSync(dir,{recursive:true,force:true}))
  mkdirSync(join(dir,'.harness'))
  return {dir,write:(file,text) => writeFileSync(join(dir,file),text)}
}

test('example is stable, selects coding and respects a session profile', () => {
  const args = ['compose','--project','examples/project']
  const result = cli(...args)
  assert.equal(result.status,0)
  assert.match(result.stdout,/## coding.tests/)
  assert.match(result.stdout,/## checks.suite/)
  assert.equal(result.stdout,cli(...args,'--shared').stdout)
  const session = cli(...args,'--profile','research')
  assert.match(session.stdout,/## research.checks/)
  assert.doesNotMatch(session.stdout,/## coding.tests/)
})

test('shared mode never reads local preferences, including malformed ones', t => {
  const {dir,write} = fixture(t)
  for (const file of ['core','harness.yaml']) cpSync(join(root,file),join(dir,file),{recursive:true})
  mkdirSync(join(dir,'local'))
  const run = personal => compose({root:dir,project:dir,personal})
  const shared = run(false)
  write('local/preferences.md',rule('checks.depth','PRIVATE_CANARY'))
  assert.match(JSON.stringify(run(true)),/PRIVATE_CANARY/)
  assert.deepEqual(run(false),shared)
  write('local/preferences.md','invalid')
  assert.deepEqual(run(false),shared)
  assert.throws(() => run(true))
  rmSync(join(dir,'core/policies/privacy.md'))
  assert.throws(() => run(false),/Missing/)
})

test('explain traces a temporary override, then restores project selection', t => {
  const {dir,write} = fixture(t)
  write('.harness/project.md',rule('checks.depth','project checks'))
  write('task.md',rule('checks.depth','task checks'))
  const args = ['explain','checks.depth','--json','--project',dir]
  const [trace] = JSON.parse(cli(...args,'--task',join(dir,'task.md')).stdout)
  assert.deepEqual(trace.active,['task checks'])
  assert.deepEqual(trace.candidates.map(c=>c.layer),['task','project','defaults'])
  assert.deepEqual(JSON.parse(cli(...args).stdout)[0].active,['project checks'])
})

test('conflicts report origins and block partial output', t => {
  const {dir,write} = fixture(t)
  write('.harness/project.md',rule('checks.depth','wrong strategy','merge'))
  const report = cli('conflicts','--project',dir)
  assert.equal(report.status,1)
  assert.match(report.stdout,/strategy mismatch/)
  assert.match(report.stdout,/quality.md#checks.depth/)
  const result = cli('compose','--project',dir)
  assert.equal(result.status,1)
  assert.equal(result.stdout,'')
})

test('merge and restrict retain unique contributions and trace duplicates', t => {
  const {dir,write} = fixture(t)
  for (const strategy of ['merge','restrict']) {
    write('.harness/project.md',rule('example.test','project',strategy))
    const get = body => compose({project:dir,task:rule('example.test',body,strategy)})
      .rules.find(r=>r.id==='example.test')
    assert.deepEqual(get('task').active,['task','project'])
    assert.deepEqual(get('project').active,['project'])
    assert.equal(get('project').candidates[1].status,'duplicate')
  }
})

test('rejects invalid config, linked sources and unauthorized scopes', t => {
  const {dir,write} = fixture(t)
  write('.harness/config.yaml','version: 1\nprofile: coding\npriority: 0')
  assert.throws(()=>compose({project:dir}),/configuration/)
  write('.harness/config.yaml','version: 1\nprofile: coding')
  write('.harness/project.md',rule('memory.share','persist','merge','memory'))
  assert.throws(()=>compose({project:dir}),/scope/)
  rmSync(join(dir,'.harness/project.md'))
  symlinkSync(join(root,'README.md'),join(dir,'.harness/project.md'))
  assert.throws(()=>compose({project:dir}),/linked/)
})

test('clean conflict report and invalid command inputs use distinct exits', () => {
  assert.equal(cli('conflicts').status,0)
  assert.equal(cli('explain','unknown.id').status,2)
  assert.equal(cli('compose','--profile','unknown').status,2)
  assert.equal(cli('compose','--shared','--private').status,2)
})
