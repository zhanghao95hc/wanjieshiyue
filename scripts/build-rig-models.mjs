// Export project-authored geometry, bones, skin weights and clips into editable GLB.
import { build } from 'esbuild';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
const root=resolve(import.meta.dirname,'..'), temp=resolve(root,'node_modules/.cache/rig-source.mjs');
await mkdir(resolve(root,'node_modules/.cache'),{recursive:true});
await build({entryPoints:[resolve(root,'src/scene/rig-source.ts')],bundle:true,format:'esm',platform:'node',packages:'external',outfile:temp});
const {authorCharacter}=await import(pathToFileURL(temp).href+'?v='+Date.now());
globalThis.FileReader=class { readAsArrayBuffer(blob){blob.arrayBuffer().then(v=>{this.result=v;this.onloadend?.();}).catch(e=>this.onerror?.(e));} readAsDataURL(blob){blob.arrayBuffer().then(v=>{this.result='data:'+blob.type+';base64,'+Buffer.from(v).toString('base64');this.onloadend?.();});} };
const out=resolve(root,'public/assets/rigs');await mkdir(out,{recursive:true});const manifest={version:2,authorship:'Project-authored models and animations',materials:{url:'/assets/rigs/materials-v2.webp',source:'imagegen 16-tile refined costume atlas; solid eye and lip materials'},models:{}};
for(const kind of ['zhao','bandit']){const rig=authorCharacter(kind), raw=await new GLTFExporter().parseAsync(rig.group,{binary:true,animations:rig.clips,onlyVisible:false});await writeFile(resolve(out,kind+'.glb'),Buffer.from(raw));
const b=Buffer.from(raw), length=b.readUInt32LE(12), json=JSON.parse(b.subarray(20,20+length).toString());
manifest.models[kind]={url:`/assets/rigs/${kind}.glb`,bytes:b.length,bones:rig.skeleton.bones.length,vertices:rig.mesh.geometry.getAttribute('position').count,triangles:(rig.mesh.geometry.index?.count??rig.mesh.geometry.getAttribute('position').count)/3,drawGroups:rig.mesh.geometry.groups.length,animations:rig.clips.map(c=>({name:c.name,duration:c.duration,tracks:c.tracks.length})),skin:json.skins?.length??0};console.log(kind,manifest.models[kind]);}
await writeFile(resolve(out,'manifest.json'),JSON.stringify(manifest,null,2));
