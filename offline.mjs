// Bundle this small set of local ES modules with Node 24's built-in type stripper.
import {readFileSync,writeFileSync} from 'node:fs'
import {stripTypeScriptTypes} from 'node:module'
const read=path=>readFileSync(path,'utf8')
const code=['project','storage','selection','render','gif','mp4','export','main'].map(name=>
  stripTypeScriptTypes(read('src/'+name+'.ts')).replace(/^import .*$/gm,'').replace(/^export /gm,'')
).join('\n')
writeFileSync('Animancy.html',read('index.html')
  .replace('<link rel="stylesheet" href="style.css">',()=>'<style>'+read('style.css')+'</style>')
  .replace('src="src/main.ts">',()=>'>'+code))
