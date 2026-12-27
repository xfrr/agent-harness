#!/usr/bin/env node
// The launcher is installed once. Each process reads one atomic snapshot.
const fs = require('node:fs')
const { join, dirname } = require('node:path')
const { pathToFileURL } = require('node:url')
const prefix = dirname(dirname(fs.realpathSync(process.argv[1])))
const {current} = JSON.parse(fs.readFileSync(join(prefix,'state.json'),'utf8'))
if (!/^\d+\.\d+\.\d+$/.test(current.version)) throw Error('Invalid release state')
const load = name => import(pathToFileURL(join(prefix,'releases',current.version,'cli',name)))
load('runtime.mjs').then(runtime => {
  runtime.installedAt(prefix)
  return load('harness.mjs')
}).catch(error => { console.error(error.message); process.exitCode = 2 })
