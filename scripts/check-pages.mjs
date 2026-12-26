// The same Vite build must work at both / and /any-repository-name/.
import assert from 'node:assert/strict'
import {readFileSync,statSync} from 'node:fs'
import {join} from 'node:path'

const dir=process.argv[2]??'dist'
const html=readFileSync(join(dir,'index.html'),'utf8')
const base=new URL('https://example.org/test-project/')
const assets=[...html.matchAll(/<(?:script|link)\b[^>]*?\b(?:src|href)=["']([^"']+)["']/gi)].map(m=>m[1])
for(const ext of ['.js','.css']){
  assert(assets.some(a=>a.endsWith(ext)), 'Missing compiled '+ext+' asset')
}
for(const path of assets){
  const url=new URL(path,base)
  assert(url.href.startsWith(base.href),'Asset outside the Pages project: '+path)
  const asset=join(dir,url.pathname.slice(base.pathname.length))
  const stat=statSync(asset)
  assert(stat.isFile()&&stat.size>0,'Empty asset: '+path)
}
console.log('Verified relative Pages assets:',assets)
