// Bundle this small set of local ES modules with Node 24's built-in type stripper.
import {readFileSync,writeFileSync} from 'node:fs'
import {dirname,join} from 'node:path'
import {stripTypeScriptTypes} from 'node:module'
const read=path=>readFileSync(path,'utf8')
const code=['project','input','strokes','objects','pen','storage','recovery','selection','mask','bucket','onion','render','lift','transform','gif','mp4','export','colors','handles','timeline','toolbox','menus','browserDrafts','browser','panels','fileCommands','main'].map(name=>
  stripTypeScriptTypes(read('src/'+name+'.ts')).replace(/^import .*$/gm,'').replace(/^export /gm,'')
).join('\n')
// Keep the offline editor self-contained while leaving source icons easy to swap.
function inlineStyles(path){
  return read(path).replace(/url\("([^"]+\.png)"\)/g,(_,file)=>{
    const png=readFileSync(join(dirname(path),file)).toString('base64')
    return 'url(data:image/png;base64,'+png+')'
  })
}
const styles=read('style.css').replace(/@import "([^"]+)";/g,(_,path)=>inlineStyles(path))
writeFileSync('Animancy.html',read('index.html')
  .replace('<link rel="stylesheet" href="style.css">',()=>'<style>'+styles+'</style>')
  .replace('src="src/main.ts">',()=>'>'+code))
