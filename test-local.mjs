// Use the same unit tests with Node 24 when npm is unavailable.
import {readFileSync,readdirSync} from 'node:fs'
import {stripTypeScriptTypes} from 'node:module'
import {pathToFileURL} from 'node:url'
for(const file of readdirSync('tests').filter(f=>f.endsWith('.test.ts'))){
  let code=stripTypeScriptTypes(readFileSync('tests/'+file,'utf8'))
  code=code.replace(/(['"])vitest\1/g,"'node:test'").replaceAll('../src/',pathToFileURL(process.cwd()+'/src/').href)
  await import('data:text/javascript,'+encodeURIComponent(code))
}
