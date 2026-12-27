import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs'

function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(),'native-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  const home = join(dir,'home')
  const project = join(dir,'project')
  const harness = join(dir,'harness')
  for (const p of [home,project,harness,join(harness,'local')]) mkdirSync(p)
  for (const name of ['cli','core','profiles','package.json','harness.yaml','adapters','node_modules/yaml'])
    cpSync(join(import.meta.dirname,'..',name),join(harness,name),{recursive:true})
  const env = {...process.env,HOME:home,GEMINI_CLI_HOME:'',CODEX_HOME:'',COPILOT_HOME:'',CLAUDE_CONFIG_DIR:''}
  const run = (...args) => spawnSync(process.execPath,[join(harness,'cli/harness.mjs'),...args],
    {cwd:project,env,encoding:'utf8'})
  const prefs = join(harness,'local/preferences.md')
  writeFileSync(prefs,'---\nversion: 1\nrules:\n  reply.language: { scope: conversation, strategy: override }\n---\n# Preferences\n## reply.language\nPRIVATE_CANARY\n')
  return {run,env,prefs,project,home}
}
const read = file=>readFileSync(file,'utf8')

test('five project adapters, four destinations and no private data',t=>{
  const {run,project,prefs} = fixture(t)
  assert.equal(run('init').status,0)
  assert.equal(run('doctor').status,1)
  assert.equal(run('sync','--dry-run').status,0)
  assert.ok(!existsSync(join(project,'AGENTS.md')))
  writeFileSync(join(project,'CLAUDE.md'),'Keep my notes')
  assert.equal(run('sync').status,0)
  assert.match(read(join(project,'CLAUDE.md')),/^Keep my notes/)
  writeFileSync(prefs,'invalid')
  for (const file of ['AGENTS.md','CLAUDE.md','GEMINI.md','.github/copilot-instructions.md']) {
    const body = read(join(project,file))
    assert.match(body,/coding.tests/)
    assert.doesNotMatch(body,/PRIVATE_CANARY/)
    assert.equal(body.match(/harness:start/g).length,1)
  }
  assert.equal(run('check').status,0)
  assert.equal(run('sync').stdout.trim(),'Up to date')
})

test('personal adapters write only personal rules under a temporary home',t=>{
  const {run,home} = fixture(t)
  for (const [agent,file] of Object.entries({codex:'.codex/AGENTS.md',claude:'.claude/CLAUDE.md',
    gemini:'.gemini/GEMINI.md',copilot:'.copilot/copilot-instructions.md'})) {
    const path = join(home,file)
    const result = run('sync','--user','--agent',agent)
    assert.equal(result.status,0,result.stderr)
    assert.doesNotMatch(result.stdout,/PRIVATE_CANARY/)
    assert.match(read(path),/PRIVATE_CANARY/)
    assert.doesNotMatch(read(path),/policy.security/)
    assert.equal(statSync(path).mode & 0o077,0)
    assert.equal(run('check','--user','--agent',agent).status,0)
  }
  assert.equal(run('sync','--user','--agent','cursor').status,2)
  assert.match(run('export','--user','--agent','cursor').stdout,/PRIVATE_CANARY/)
})

test('single agent, Codex override, edits and preflight checks',t=>{
  const {run,project} = fixture(t)
  assert.equal(run('sync','--agent','cursor').status,0)
  assert.equal(run('check','--agent','codex').status,0)
  assert.ok(!existsSync(join(project,'CLAUDE.md')))
  writeFileSync(join(project,'AGENTS.override.md'),'Manual')
  assert.equal(run('sync').status,2)
  rmSync(join(project,'AGENTS.override.md'))
  const file = join(project,'GEMINI.md')
  run('sync','--agent','gemini')
  writeFileSync(file,read(file).replace('policy.security','edited'))
  assert.equal(run('sync').status,2)
  assert.ok(!existsSync(join(project,'CLAUDE.md')))
})

test('explicit personal opt-in and configuration directory overrides',t=>{
  const {run,env,home,project} = fixture(t)
  env.CODEX_HOME = join(home,'custom')
  assert.equal(run('sync','--user','--agent','codex').status,0)
  assert.match(read(join(home,'custom/AGENTS.md')),/PRIVATE_CANARY/)
  env.GEMINI_CLI_HOME = join(home,'alternate')
  assert.equal(run('sync','--user','--agent','gemini').status,0)
  assert.match(read(join(home,'alternate/.gemini/GEMINI.md')),/PRIVATE_CANARY/)
  mkdirSync(join(project,'.git'))
  env.CLAUDE_CONFIG_DIR = project
  assert.equal(run('sync','--user','--agent','claude').status,2)
  assert.equal(run('sync','--user').status,2)
  assert.equal(run('sync','--user','--project',project,'--agent','gemini').status,2)
  assert.equal(run('sync','--private').status,2)
  assert.ok(!existsSync(join(project,'CLAUDE.md')))
})

test('progressive mode delivers every applicable rule once per client and retains restrictions', t=>{
  const {run,project,prefs} = fixture(t)
  assert.equal(run('init','--progressive').status,0)
  writeFileSync(prefs,'invalid private preferences')
  const baseline = JSON.parse(run('compose','--auto','--json').stdout)
  const full = JSON.parse(run('compose','--json').stdout)
  const restrictions = full.rules.filter(r => r.strategy === 'restrict')
  assert.equal(restrictions.length,11)
  assert.equal(run('sync','--dry-run').status,0)
  assert.ok(!existsSync(join(project,'.agents')))
  const sync = run('sync')
  assert.equal(sync.status,0,sync.stderr)
  const topics = ['architecture','documentation','git','refactoring','performance','observability']
  const headings = text => [...text.matchAll(/^## (.+)$/gm)].map(m=>m[1]).sort()
  for (const file of ['AGENTS.md','CLAUDE.md','GEMINI.md','.github/copilot-instructions.md']) {
    const base = read(join(project,file))
    assert.deepEqual(headings(base),baseline.rules.map(r=>r.id).sort())
    for (const r of restrictions) assert.ok(base.includes(r.active[0]))
    const folder = file==='CLAUDE.md' ? '.claude' : '.agents'
    const skills = topics.map(topic=>{
      const name = 'harness-' + topic
      const text = read(join(project,folder,'skills',name,'SKILL.md'))
      assert.ok(text.startsWith('---\nname: '+name+'\ndescription: '))
      assert.ok(text.includes('\n---\n'))
      return text
    })
    const combined = [base,...skills].join('\n')
    assert.doesNotMatch(combined,/PRIVATE_CANARY|invalid private preferences/)
    assert.deepEqual(headings(combined),full.rules.map(r=>r.id).filter(id=>id!=='dependencies.go').sort())
  }
  assert.equal(run('sync').stdout.trim(),'Up to date')
  assert.equal(run('doctor').status,0)
})

test('Go evidence routes native rules and skills, obsolete outputs require explicit pruning', t=>{
  const {project,run} = fixture(t)
  run('init','--progressive')
  const marker = join(project,'go.mod')
  writeFileSync(marker,'module example.test/api')
  assert.equal(run('sync').status,0)
  const go = join(project,'.agents/skills/harness-go/SKILL.md')
  assert.match(read(go),/go-cqrsify/)
  assert.match(read(join(project,'.claude/rules/harness-go.md')),/^---\npaths:[\s\S]*go-cqrsify/)
  assert.match(read(join(project,'.cursor/rules/harness-go.mdc')),/alwaysApply: false/)
  assert.match(read(join(project,'.github/instructions/harness-go.instructions.md')),/^---\napplyTo:/)
  rmSync(marker)
  assert.equal(run('check').status,1)
  assert.equal(run('sync').status,2)
  assert.equal(run('sync','--prune','--dry-run').status,0)
  assert.ok(existsSync(go))
  assert.equal(run('sync','--prune').status,0)
  assert.ok(!existsSync(go))
  assert.equal(run('check').status,0)
})

test('progressive skills respect project overrides and refuse user edits before writing', t=>{
  const {project,run} = fixture(t)
  run('init','--progressive')
  writeFileSync(join(project,'.harness/project.md'),`---
version: 1
rules:
  git.message: {scope: artifacts, strategy: override}
---
# Project
## git.message
Only the project format.
`)
  assert.equal(run('sync','--agent','claude').status,0)
  assert.ok(!existsSync(join(project,'.agents')))
  const skill = join(project,'.claude/skills/harness-git/SKILL.md')
  assert.doesNotMatch(read(skill),/## git.message/)
  assert.match(read(join(project,'CLAUDE.md')),/Only the project format/)
  writeFileSync(skill,read(skill)+'personal edit')
  assert.equal(run('sync').status,2)
  assert.ok(!existsSync(join(project,'AGENTS.md')))
  assert.match(read(skill),/personal edit/)
})

test('unmanaged skills and linked paths cannot be overwritten',t=>{
  const {project,home,run} = fixture(t)
  run('init','--progressive')
  const path = join(project,'.agents/skills/harness-git')
  mkdirSync(path,{recursive:true})
  const skill = join(path,'SKILL.md')
  writeFileSync(skill,'existing user skill')
  assert.equal(run('sync').status,2)
  assert.equal(read(skill),'existing user skill')
  symlinkSync(home,join(project,'.claude'))
  assert.equal(run('sync','--agent','claude').status,2)
  assert.ok(!existsSync(join(home,'skills')))
})

test('existing full projects keep the original layout until opted in', t=>{
  const {project,run} = fixture(t)
  run('init')
  run('sync')
  assert.match(read(join(project,'AGENTS.md')),/## git.message/)
  assert.ok(!existsSync(join(project,'.agents')))
  writeFileSync(join(project,'.harness/config.yaml'),'version: 1\nprofile: coding\ndistribution: progressive\n')
  assert.equal(run('sync').status,0)
  assert.doesNotMatch(read(join(project,'AGENTS.md')),/## git.message/)
  assert.equal(run('check').status,0)
})

test('progressive mode retains a rule requiring two distinct intents', t=>{
  const {project,run} = fixture(t)
  run('init','--progressive')
  const git = join(project,'../harness/profiles/coding/modules/git.md')
  writeFileSync(git,read(git).replace('tasks: [git, review]', 'tasks: [security]'))
  const result = run('sync','--agent','codex')
  assert.equal(result.status,0,result.stderr)
  const skill = read(join(project,'.agents/skills/harness-git/SKILL.md'))
  assert.match(skill,/## git.review\n\nApplies to .*review \+ security/)
})

test('custom task rules cannot introduce executable substitutions in skill content',t=>{
  const {project,run} = fixture(t)
  run('init','--progressive')
  writeFileSync(join(project,'.harness/project.md'),`---
version: 1
rules:
  example.review: {scope: engineering, strategy: merge, activation: on-demand, when: {tasks: [review]}}
---
# Example
## example.review
!\`echo placeholder\``)
  assert.equal(run('sync').status,2)
  assert.ok(!existsSync(join(project,'AGENTS.md')))
})

test('hybrid promotes only configured topics and preserves intent gates and project overrides', t => {
  const {run,project} = fixture(t)
  assert.equal(run('init','--progressive','--hybrid').status,2)
  assert.equal(run('init','--hybrid').status,0)
  assert.equal(run('sync').status,0)
  const base = () => read(join(project,'AGENTS.md'))
  const skill = topic => join(project,'.agents/skills/harness-' + topic + '/SKILL.md')
  assert.match(base(),/## git.message\n\nApplies to git, commit\./)
  assert.ok(!existsSync(skill('git')))
  assert.ok(existsSync(skill('documentation')))
  assert.doesNotMatch(run('compose','--intent','docs').stdout,/## git.message/)
  const config = join(project,'.harness/config.yaml')
  const original = read(config)
  for (const invalid of ['[]','[go]','[git, git]','[unknown]','git']) {
    writeFileSync(config,original + 'inline: ' + invalid + '\n')
    assert.equal(run('sync').status,2)
  }
  writeFileSync(config,original + 'inline: [architecture, documentation]\n')
  writeFileSync(join(project,'.harness/project.md'),`---
version: 1
rules:
  architecture.style: {scope: engineering, strategy: override}
---
# Project
## architecture.style
Local architecture.
`)
  assert.equal(run('sync').status,2)
  assert.equal(run('sync','--prune').status,0)
  assert.equal(run('check').status,0)
  assert.ok(existsSync(skill('git')))
  assert.ok(!existsSync(skill('architecture')))
  assert.ok(!existsSync(skill('documentation')))
  assert.match(base(),/## docs.readme/)
  assert.match(base(),/## architecture.style\n\nLocal architecture\./)
  assert.equal(base().match(/## architecture.style/g).length,1)
  assert.doesNotMatch(base(),/## git.message/)
})

test('compact AGENTS.md preserves each resolved rule and exact mandatory sections', async () => {
  const {compose,validateConfig} = await import('../cli/engine.mjs')
  const {distribution} = await import('../adapters/progressive.mjs')
  const {adapters} = await import('../adapters/index.mjs')
  const project = join(import.meta.dirname,'..')
  const plan = compose({project,native:true})
  const compact = read(join(project,'AGENTS.md'))
  assert.equal(plan.compactAgents,true)
  assert.ok(compact.trimEnd().split('\n').length <= 200)
  assert.doesNotMatch(compact,/\b(?:as needed|when appropriate|where appropriate)\b/i)
  assert.match(compact,/`\.\/cli\/harness\.mjs eval lint`/)
  const ids = [...compact.matchAll(/^(?:## |- )([a-z][a-z0-9.]+)(?: — |$)/gm)].map(m => m[1])
  const standard = distribution({...plan,compactAgents:false},Object.keys(adapters))
  const original = standard.get('AGENTS.md')
  assert.deepEqual(ids,[...original.matchAll(/^## (.+)$/gm)].map(m => m[1]))
  for (const {id,strategy,active} of plan.rules) {
    if (!ids.includes(id)) continue // Go guidance can be delivered separately.
    const body = active.join('\n\n')
    const exact = '## ' + id + '\n\n' + body + '\n'
    if (strategy === 'restrict') assert.ok(compact.includes(exact),id)
    const folded = body.replaceAll('\n',' ') + '\n'
    assert.ok(compact.includes(exact) || compact.includes('- ' + id + ' — ' + folded) ||
      compact.includes('## ' + id + '\n' + folded),id)
  }
  for (const [file,body] of distribution(plan,Object.keys(adapters)))
    if (file !== 'AGENTS.md') assert.equal(body,standard.get(file),file)
  assert.throws(() => validateConfig('version: 1\nprofile: coding\ncompactAgents: yes',['coding']))
})

test('compact output keeps Markdown blocks and multiple contributions intact', async () => {
  const {distribution} = await import('../adapters/progressive.mjs')
  const rules = [['First paragraph.\n\nSecond paragraph.'],['Steps\n- first\n- second'],
    ['First  \nSecond'],['Base','Addition']].map((active,i) => ({
      id:'sample.rule'+i,active,strategy:'merge',candidates:[{layer:'project'}]
    }))
  const render = compactAgents => distribution({compactAgents,rules},['codex']).get('AGENTS.md')
  assert.equal(render(true),render(false))
})

test('diff diagnoses quotes and reflow, repair preserves surrounding notes byte for byte',t=>{
  const {run,project} = fixture(t)
  const file = join(project,'AGENTS.md')
  const sync = (...flags) => run('sync','--agent','codex',...flags)
  assert.equal(sync('--diff').status,1)
  assert.ok(!existsSync(file))
  assert.equal(sync().status,0)
  const clean = 'LOCAL_PREFIX\r\n' + read(file) + 'LOCAL_SUFFIX\r\n'
  const changed = clean.replace(/active user[’']s/,s => s.includes('’') ? "active user's" : 'active user’s')
    .replace('before sending','before\nsending').replace('Before sending','Before\nsending')
  writeFileSync(file,changed)
  const preview = sync('--diff')
  assert.equal(preview.status,2)
  assert.match(preview.stdout,/Possible typography change \(quotes, spacing or wrapping\)/)
  assert.match(preview.stdout,/^-Before$/m)
  assert.match(preview.stdout,/^\+Before sending/m)
  assert.doesNotMatch(preview.stdout,/LOCAL_PREFIX|LOCAL_SUFFIX/)
  assert.equal(sync().status,2)
  assert.equal(run('check','--agent','codex').status,2)
  assert.equal(sync('--repair','--dry-run').status,0)
  assert.equal(read(file),changed)
  assert.equal(sync('--repair').status,0)
  assert.equal(read(file),clean)
  assert.equal(sync('--diff').status,0)
  assert.equal(sync('--repair').stdout.trim(),'Up to date')
})

test('repair fails closed on ambiguous markers, missing proof and mixed source changes',t=>{
  const {project,run} = fixture(t)
  run('sync')
  const file = join(project,'AGENTS.md'), other = join(project,'GEMINI.md')
  const clean = read(file)
  const edit = clean.replace('policy.security','other')
  writeFileSync(file,edit)
  assert.match(run('sync','--diff').stdout,/Content differs/)
  const original = read(other)
  for (const bad of [original + '<!-- harness:end -->',original.replace('harness:end','missing'),
    original.replace(/[a-f0-9]{64}/,'0'.repeat(64)),original.replace(/<!-- harness:.* -->/g,'')]) {
    writeFileSync(other,bad)
    assert.equal(run('sync','--repair').status,2)
    assert.equal(read(file),edit)
    assert.equal(read(other),bad)
  }
  writeFileSync(other,original)
  run('init','--progressive')
  assert.equal(run('sync','--repair').status,2)
  assert.equal(read(file),edit)
  assert.equal(run('sync','--repair','--prune').status,2)
  assert.equal(run('sync','--diff','--repair').status,2)
})

test('CRLF conversion and edited skills require explicit repair',t=>{
  const {project,run} = fixture(t)
  run('init','--progressive')
  run('sync')
  const file = join(project,'CLAUDE.md'), skill = join(project,'.claude/skills/harness-git/SKILL.md')
  const clean = read(file), original = read(skill)
  writeFileSync(file,clean.replaceAll('\n','\r\n'))
  writeFileSync(skill,original.replace('git.message','edited'))
  const diff = run('sync','--diff')
  assert.match(diff.stdout,/line endings/)
  assert.match(diff.stdout,/SKILL.md/)
  assert.equal(run('sync').status,2)
  assert.equal(run('sync','--repair').status,0)
  assert.equal(read(file),clean.replace('<!-- harness:end -->\n','<!-- harness:end -->\r\n'))
  assert.equal(read(skill),original)
  assert.equal(run('check').status,0)
})

test('format protection is opt-in, scoped, idempotent and rejects symlinks',t=>{
  const {project,run,home} = fixture(t)
  run('init','--progressive')
  const path = join(project,'.prettierignore')
  const protect = (...flags) => run('sync','--agent','claude','--protect-format',...flags)
  const target = join(home,'notes')
  writeFileSync(target,'keep')
  symlinkSync(target,path)
  assert.equal(protect().status,2)
  assert.equal(read(target),'keep')
  assert.ok(!existsSync(join(project,'CLAUDE.md')))
  rmSync(path)
  assert.equal(protect('--dry-run').status,0)
  assert.ok(!existsSync(path))
  writeFileSync(path,'# preserve\r\n/vendor')
  assert.equal(protect().status,0)
  const result = read(path)
  assert.match(result,/^# preserve\r\n\/vendor\r\n/)
  assert.match(result,/^\/CLAUDE.md$/m)
  assert.match(result,/^\/\.claude\/skills\/harness-git\/SKILL.md$/m)
  assert.doesNotMatch(result,/AGENTS|prettierignore/)
  assert.equal(protect().stdout.trim(),'Up to date')
  assert.equal(read(path),result)
  assert.equal(run('sync','--user','--agent','codex','--diff').status,2)
  assert.equal(run('sync','--user','--agent','codex','--repair').status,2)
  assert.equal(run('check','--diff').status,2)
})
