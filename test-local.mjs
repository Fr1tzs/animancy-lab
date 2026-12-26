// Same test bodies, with the Node test runner when npm is unavailable.
import {readFileSync} from 'node:fs'
import {stripTypeScriptTypes} from 'node:module'
import {pathToFileURL} from 'node:url'
let code=stripTypeScriptTypes(readFileSync('tests/project.test.ts','utf8'))
code=code.replace("'vitest'","'node:test'").replaceAll('../src/',pathToFileURL(process.cwd()+'/src/').href)
await import('data:text/javascript,'+encodeURIComponent(code))
