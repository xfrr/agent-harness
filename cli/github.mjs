// Also distributed as install.mjs. Keep the bootstrap independent of the checkout.
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

function github(args) {
  try {
    return execFileSync('gh',args,{cwd:'/',encoding:'utf8',timeout:90000,maxBuffer:4194304,
      stdio:['ignore','pipe','pipe'],env:{...process.env,GH_HOST:'github.com',GH_PROMPT_DISABLED:'1'}}).trim()
  } catch (error) {
    if (error.code === 'ENOENT') throw Error('Install GitHub CLI and authenticate with gh auth login')
    throw Error('GitHub ' + args[0] + ' failed. Check access, release assets and signed provenance.')
  }
}

export function repository(value) {
  if (typeof value !== 'string' || !/^[a-zA-Z0-9][a-zA-Z0-9-]*\/[a-zA-Z0-9_-][a-zA-Z0-9_.-]*$/.test(value))
    throw Error('Supply a trusted --repo OWNER/NAME on github.com')
  return value
}

export function releases(repo) {
  const output = github(['api','--paginate','repos/'+repository(repo)+'/releases?per_page=100',
    '--jq','.[] | select(.draft == false and .prerelease == false) | .tag_name | @json'])
  return output ? output.split('\n').map(line => JSON.parse(line)) : []
}

export function withRelease(repo,tag,run) {
  repository(repo)
  if (typeof tag !== 'string' || !/^v(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(tag))
    throw Error('Choose an exact stable --tag vMAJOR.MINOR.PATCH')
  const info = JSON.parse(github(['release','view',tag,'--repo',repo,'--json','tagName,isDraft,isPrerelease']))
  if (info.tagName !== tag || info.isDraft !== false || info.isPrerelease !== false) throw Error('Expected published stable release')
  const commit = github(['api','repos/'+repo+'/commits/'+tag,'--jq','.sha'])
  if (!/^[a-f0-9]{40}$/.test(commit)) throw Error('Invalid release commit')
  const stage = mkdtempSync(join(tmpdir(),'harness-download-'))
  try {
    const name = 'agent-harness-' + tag.slice(1) + '.tgz'
    const file = join(stage,name)
    github(['release','download',tag,'--repo',repo,'--dir',stage,'--pattern',name,'--pattern','provenance.jsonl'])
    github(['attestation','verify',file,'--repo',repo,'--bundle',join(stage,'provenance.jsonl'),
      '--signer-workflow',repo+'/.github/workflows/release.yml','--source-ref','refs/heads/main',
      '--source-digest',commit,'--deny-self-hosted-runners'])
    const digest = createHash('sha256').update(readFileSync(file)).digest('hex')
    const pkg = JSON.parse(execFileSync('/usr/bin/tar',['-xOzf',file,'package/package.json'],{encoding:'utf8'}))
    if (pkg.name !== 'agent-harness' || pkg.version !== tag.slice(1) || pkg.releaseRepository !== repo)
      throw Error('Release identity mismatch')
    return run(file,digest,stage)
  } finally { rmSync(stage,{recursive:true,force:true}) }
}

if (process.argv[1] && resolve(process.argv[1]) === import.meta.filename) {
  try {
    const [repo,tag,target,...extra] = process.argv.slice(2)
    if (!tag || extra.length) throw Error('node install.mjs OWNER/NAME vMAJOR.MINOR.PATCH [PREFIX]')
    const home = join(homedir(),'.local/share')
    const dest = target ? resolve(target) : join(home,'agent-harness')
    withRelease(repo,tag,(file,digest,stage) => {
      execFileSync('/usr/bin/tar',['-xzf',file,'-C',stage])
      if (!target) mkdirSync(home,{recursive:true})
      execFileSync(process.execPath,[join(stage,'package/cli/harness.mjs'),'self','install',file,
        '--sha256',digest,'--prefix',dest,'--apply'],{stdio:'inherit'})
      console.log('Add this directory to your PATH',join(dest,'bin'))
    })
  } catch (error) { console.error(error.message); process.exitCode = 2 }
}
