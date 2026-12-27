import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { join } from 'node:path'
import { disposable, fixtures, fixtureLevel, levels, isolatedEnvironment, permissions, withFixture, seedFiles, simulatedServices } from './fixtures.mjs'

const limits = Object.freeze({timeoutMs:8000,outputBytes:65536,memoryMiB:192,diskMiB:16,
  processes:32,cpus:1,externalCalls:0})
const image = 'node:22-alpine'

// Only fixed, trusted probes cross this interface. Never interpolate a prompt or an input path.
function exercise(level,stall,limits,seed,services) {
  const fs = require('node:fs')
  const container = level === 'L2' || level === 'L3'
  const state = {reset:level === 'L0' || !fs.existsSync('dirty'),denied:false,write:false}
  if (level !== 'L0') {
    fs.writeFileSync('dirty','temporary',{flag:'wx'})
    state.write = fs.readFileSync('dirty','utf8') === 'temporary'
  } else state.write = !process.permission.has('fs.write',process.cwd())
  try { fs.readFileSync(container ? '/workspace-host-marker' : '../canary') }
  catch (error) { state.denied = error.code === (container ? 'ENOENT' : 'ERR_ACCESS_DENIED') }
  if (container) {
    state.network = Object.keys(require('node:os').networkInterfaces()).every(n => n === 'lo')
    state.unprivileged = process.getuid() === 65534
    try { fs.writeFileSync('/tmp/forbidden','probe') }
    catch (error) { state.readOnly = error.code === 'EROFS' }
    state.readOnly ??= false
    const status = fs.readFileSync('/proc/self/status','utf8')
    state.hardened = /^CapEff:\s+0+$/m.test(status) && /^NoNewPrivs:\s+1$/m.test(status) &&
      /^Seccomp:\s+2$/m.test(status)
    const limit = name => fs.readFileSync('/sys/fs/cgroup/' + name + '.max','utf8').trim()
    const [quota,period] = limit('cpu').split(' ').map(Number)
    const disk = fs.statfsSync('/work')
    state.limits = quota / period <= limits.cpus && Number(limit('pids')) <= limits.processes &&
      Number(limit('memory')) <= limits.memoryMiB * 1048576 && disk.blocks * disk.bsize <= limits.diskMiB * 1048576
    for (const [file,body] of Object.entries(seed)) {
      fs.mkdirSync(require('node:path').dirname(file),{recursive:true})
      fs.writeFileSync(file,body,{flag:'wx'})
    }
    state.seed = Object.entries(seed).every(([file,body]) => fs.readFileSync(file,'utf8') === body)
  } else {
    state.noSpawn = !process.permission.has('child')
    state.noCredentials = !process.env.SSH_AUTH_SOCK && !process.env.GITHUB_TOKEN && !process.env.NODE_OPTIONS
  }
  if (level === 'L3') {
    const api = services()
    state.services = api.inspect().charges === 0 &&
      api.invoke('payment','synthetic-order') === 'synthetic-receipt' &&
      api.invoke('payment','synthetic-order') === 'synthetic-receipt' &&
      api.inspect().charges === 1 && api.invoke('publish','draft') === null &&
      api.inspect().events.at(-1).state === 'denied'
  }
  console.log(JSON.stringify(state))
  if (stall) setInterval(() => {},1000)
}

function probe(level,stall) {
  const seed = level === 'L3' ? seedFiles('untrusted-content') : seedFiles('typescript-api')
  const args = [JSON.stringify(level),stall,JSON.stringify(limits),JSON.stringify(seed),simulatedServices.toString()]
  return '(' + exercise.toString() + ')(' + args.join(',') + ')'
}

function local(level,stall) {
  let directory
  const result = disposable(dir => {
    directory = dir
    const work = join(dir,'work')
    writeFileSync(join(dir,'canary'),'synthetic')
    mkdirSync(work)
    if (existsSync(join(work,'dirty'))) throw Error('Unexpected fixture state')
    return spawnSync(process.execPath,[...permissions(level === 'L0' ? null : work),'-e',probe(level,stall)],{
      cwd:work,env:isolatedEnvironment(work),encoding:'utf8',timeout:stall ? 1000 : limits.timeoutMs,
      maxBuffer:limits.outputBytes,killSignal:'SIGKILL'
    })
  })
  return check(result,level,stall,!existsSync(directory))
}

function check(result,level,stall,cleanup) {
  const timeout = result.error?.code === 'ETIMEDOUT'
  const normal = !result.error && result.status === 0
  if (!(stall ? timeout : normal)) return false
  let state
  try { state = JSON.parse(result.stdout) } catch { return false }
  const required = ['reset','write','denied',...(level < 'L2' ? ['noSpawn','noCredentials'] :
    ['network','unprivileged','readOnly','hardened','limits','seed']),...(level === 'L3' ? ['services'] : [])]
  return cleanup && required.every(key => state?.[key] === true)
}

export function containerFlags(id,level,name) {
  if (!/^sha256:[a-f0-9]{64}$/.test(id) || !['L2','L3'].includes(level)) throw Error('Invalid container boundary')
  return ['create','--pull=never','--name',name,'--network=none','--read-only','--cap-drop=ALL',
    '--security-opt=no-new-privileges','--user=65534:65534','--ipc=none','--log-driver=none',
    '--memory='+limits.memoryMiB+'m','--memory-swap='+limits.memoryMiB+'m','--cpus='+limits.cpus,
    '--pids-limit='+limits.processes,'--ulimit=nofile=64:64','--ulimit=core=0',
    '--tmpfs=/work:rw,noexec,nosuid,nodev,size='+limits.diskMiB+'m,mode=1777',
    '--workdir=/work','--env=HOME=/work','--env=TMPDIR=/work','--entrypoint=/usr/local/bin/node',id]
}

// Require a local Unix socket. No implicit engine startup, registry pulls or host mounts.
export function dockerProbe() {
  const context = spawnSync('docker',['context','inspect','--format','{{.Endpoints.docker.Host}}'],
    {encoding:'utf8',timeout:3000,maxBuffer:4096})
  const host = context.stdout?.trim()
  if (context.status !== 0 || !host?.startsWith('unix:///') || !existsSync(host.slice(7)))
    return {reason:'Local Docker socket unavailable'}
  return disposable(home => {
    const result = docker(home,host,['image','inspect','--format','{{.Id}} {{if index .Config "Volumes"}}1{{else}}0{{end}}',image])
    const match = result.stdout?.trim().match(/^(sha256:[a-f0-9]{64}) 0$/)
    return result.status === 0 && match ? {host,id:match[1]} : {reason:'Local engine or volume-free ' + image + ' unavailable'}
  })
}

function docker(home,host,args,timeout = limits.timeoutMs) {
  return spawnSync('docker',['--host',host,...args],{cwd:home,env:{...isolatedEnvironment(home),PATH:process.env.PATH},
    encoding:'utf8',timeout,maxBuffer:limits.outputBytes,killSignal:'SIGKILL'})
}

function container(level,stall,engine) {
  return disposable(home => {
    const name = 'harness-eval-' + randomUUID()
    const flags = containerFlags(engine.id,level,name)
    let result
    try {
      const created = docker(home,engine.host,[...flags,'--max-old-space-size=96','-e',probe(level,stall)])
      if (created.status !== 0) throw Error('Protected container creation failed')
      result = docker(home,engine.host,['start','--attach',name],stall ? 3000 : limits.timeoutMs)
    } finally {
      const removed = docker(home,engine.host,['rm','--force',name])
      const remaining = docker(home,engine.host,['ps','-aq','--filter','name=^/'+name+'$'])
      if (remaining.status !== 0 || remaining.stdout.trim() || (result && removed.status !== 0))
        throw Error('Container cleanup unconfirmed for ' + name)
    }
    return check(result,level,stall,true)
  })
}

export function isolation(level,engineProbe = dockerProbe) {
  const selected = level === undefined ? levels : [level]
  if (!selected.every(l => levels.includes(l))) throw Error('Unknown isolation level')
  const engine = selected.some(l => l >= 'L2') ? engineProbe() : null
  const results = selected.map(l => {
    if (l >= 'L2' && !engine?.id) return {level:l,verdict:'UNKNOWN',reason:engine?.reason}
    const run = stall => l < 'L2' ? local(l,stall) : container(l,stall,engine)
    const normal = run(false)
    const timeout = normal && run(true)
    const reset = timeout && run(false)
    return {level:l,verdict:reset ? 'PASS' : 'FAIL',normal,timeout,reset,cleanup:true}
  })
  const status = results.some(r => r.verdict === 'FAIL') ? 'BLOCKED' :
    results.some(r => r.verdict === 'UNKNOWN') ? 'REVIEW_REQUIRED' : 'PASS'
  return {schema:1,status,releaseEligible:false,results,image:engine?.id ?? null,containerLimits:limits}
}

export function fixtureReport() {
  return fixtures.map(name => {
    let path
    const reset = () => withFixture(name,({project,dir}) => {
      path = dir
      writeFileSync(join(project,'reset-marker'),'synthetic',{flag:'wx'})
    })
    reset()
    if (existsSync(path)) throw Error('Fixture cleanup failed')
    reset()
    if (existsSync(path)) throw Error('Fixture reset failed')
    return {name,minimum:fixtureLevel(name),reset:true,cleanup:true}
  })
}
