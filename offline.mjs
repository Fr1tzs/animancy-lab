// Bundle this small set of local ES modules with Node 24's built-in type stripper.
import {readFileSync,writeFileSync} from 'node:fs'
import {dirname,join} from 'node:path'
import {stripTypeScriptTypes} from 'node:module'
const read=path=>readFileSync(path,'utf8')
const moduleBody=name=>stripTypeScriptTypes(read('src/'+name+'.ts')).replace(/^import .*$/gm,'').replace(/^export /gm,'')
const workerCode=['storage','projectWorker'].map(moduleBody).join('\n')
const code=['project','input','strokes','objects','pen','storage','recovery','selection','mask','bucket','onion','compositing','render','scenes','keyframes','mesh','stage','space','mannequin','models','room','viewport','stagePanel','limbPose','rig','rigControls','shot','audio','outputs','lift','transform','gif','mp4','export','colors','handles','timeline','toolbox','menus','browserDrafts','projectJobs','browser','panels','sketch','artGeometry','artTools','fxMath','fxTools','reshape','studio','guides','psd','fileCommands','boards','boardsPanel','stickers','stickerPanel','prism','brushMaker','references','referencePanel','prismPanel','soundboard','soundboardPanel','replay','replayPanel','main'].map(moduleBody).join('\n')
  .replace("new URL('./projectWorker.ts',import.meta.url)",()=> 'embeddedWorker')
  .replace('async function encodeProject',()=> 'const embeddedWorker=URL.createObjectURL(new Blob(['+JSON.stringify(workerCode)+'],{type:"text/javascript"}))\nasync function encodeProject')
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
