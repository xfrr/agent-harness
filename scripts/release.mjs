import { execFileSync } from 'node:child_process'
import { lstatSync, copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { tmpdir } from 'node:os'
import { createHash } from 'node:crypto'
import { root, version } from '../cli/runtime.mjs'
import { repository } from '../cli/github.mjs'
import { stable } from '../cli/semver.mjs'

stable(version())
const out = resolve(process.argv[2] ?? 'dist')
const work = mkdtempSync(join(tmpdir(),'harness-build-'))
const stage = join(work,'source')
try {
  const pkg = JSON.parse(readFileSync(join(root,'package.json')))
  // Ship only tracked runtime sources. Never pack the checkout or local node_modules.
  const paths = execFileSync('git',['ls-files','-z','--','cli','core','profiles','adapters','examples/project/.harness'],
    {cwd:root,encoding:'utf8'}).split('\0').filter(path =>
      /^(cli|adapters)\/(memory\/)?[a-z-]+\.(mjs|cjs)$/.test(path) && !/\/(link|validate)\.mjs$/.test(path) ||
      /^(core|profiles)\/[a-z/-]+\.(md|yaml)$/.test(path) || /^examples\/project\/\.harness\/(config.yaml|project.md)$/.test(path))
  for (const file of [...paths,'harness.yaml','package-lock.json']) {
    if (!lstatSync(join(root,file)).isFile()) throw Error('Expected regular release source')
    mkdirSync(dirname(join(stage,file)),{recursive:true})
    copyFileSync(join(root,file),join(stage,file))
  }
  if (process.env.GITHUB_ACTIONS === 'true') pkg.releaseRepository = repository(process.env.GITHUB_REPOSITORY)
  delete pkg.scripts
  pkg.bundleDependencies = Object.keys(pkg.dependencies)
  writeFileSync(join(stage,'package.json'),JSON.stringify(pkg,null,2))
  const npm = args => execFileSync('npm',[...args,'--ignore-scripts','--offline'],{cwd:stage,encoding:'utf8'})
  npm(['ci','--no-fund','--no-audit'])
  mkdirSync(out,{recursive:true})
  const [{filename}] = JSON.parse(npm(['pack','--cache',join(work,'cache'),'--json','--pack-destination',out]))
  const digest = createHash('sha256').update(readFileSync(join(out,filename))).digest('hex')
  writeFileSync(join(out,filename+'.sha256'),digest+'  '+filename+'\n')
  copyFileSync(join(stage,'cli/github.mjs'),join(out,'install.mjs'))
  console.log(digest,filename)
} finally { rmSync(work,{recursive:true,force:true}) }
