import { createHash, randomUUID } from 'node:crypto';
import { validateAction, validatePlan } from './core.mjs';

const str = { type:'string' }, num = { type:'number' };
const object = properties => ({type:'object',properties,required:Object.keys(properties),additionalProperties:false});
export const VIDEO_SCHEMA = object({title:str,summary:str,scenes:{type:'array',items:object({id:str,title:str,duration:num,visual:str,voiceover:str,background:str,accent:str,transition:{type:'string',enum:['cut','fade']}})}});
export const videoPlannerSystem = `You are a video editor and story planner. Turn the user's brief or pasted script into a coherent 2–5 scene short film, 15–75 seconds total. Return only the specified JSON. This plan will be reviewed and edited by a human BEFORE any builder starts. Give every scene a short unique lowercase slug id, title, duration in seconds (3–20), precise visual direction, exact voiceover script, hex background and accent colors, and transition (cut or fade). Keep narration speakable in the duration at approximately 2.2 words per second. Voiceover is approved text; do not invent citations or claim recorded audio exists. Visuals are animated vector shapes and typography on 1200×675 frames, no stock footage or image generation. Design a cohesive film, not a slide deck: use graphical transformations, a strong opening and purposeful progression. Describe concrete spatial composition, large readable type and animation in visual. Stay inside x=60..1140,y=45..555; captions occupy y=580..650. Favor a restrained palette, meaningful diagrams and minimal words. The execution graph assigns one independent visuals builder per scene, then a caption timing builder after that scene's visuals, then final sequencing after all scenes and captions. Explain the narrative flow briefly in summary. Never start building or return a finished video.`;
export const videoBuilderSystem = `You edit an approved short video using safe JSON actions. Output ONLY newline-delimited JSON, one object per line. No markdown, arrays or commentary. The approved plan, assignment and completed dependencies are supplied. Never change scene order, duration, title or voiceover. Use your assigned task.kind:
VISUALS: draw 12–35 animated vector elements ONLY for task.sceneId, in 1200×675 coordinates. Each is {"type":"clip","sceneId":"id","start":0,"end":8,"animation":"rise","shape":{"type":"text","x":80,"y":160,"text":"A better way","size":48,"fill":"#f4f1e6","anchor":"start"}}. shape supports rect(x,y,width,height,radius), line(x,y,x2,y2), circle(x,y,radius), polyline(points array), text(x,y,text,size 7–50,anchor start/middle/end); optional stroke/fill hex or none,strokeWidth 0–12,dash boolean. Keep all shapes in x=0..1200,y=0..675; reserve y=580..650 for captions. Times are local to the scene, 0<=start<end<=duration. Animation is none, fade, rise, pop or draw. Stagger important elements; don't make the whole frame appear instantly. Match approved visual directions and palette. No full-frame opaque backgrounds; the player supplies the approved background. No caption text in visual elements.
CAPTIONS: produce ONLY {"type":"caption","sceneId":"id","start":0,"end":2.5,"text":"The first few words"}. Split the approved voiceover into 2–4 readable phrase chunks (max 100 chars each). Concatenating all caption text in time order MUST equal the approved voiceover exactly, ignoring whitespace. Preserve punctuation and spelling. Cover the entire scene without gaps or overlaps. Read the actual visual dependency to choose good caption timing, never edit its shapes.
ASSEMBLY: produce exactly one {"type":"transition","sceneId":"id","style":"fade"} for each approved scene in order. Style MUST match the approved scene transition. All scene visual and caption dependencies are now complete. No other actions. This commits the final sequence.`;

const cleanText = (v,name,max) => {if(typeof v!=='string'||!v.trim()||v.length>max)throw new Error(`Invalid ${name}.`);return v.trim();};
export function validateVideoPlan(raw) {
  if(!raw||!Array.isArray(raw.scenes)||raw.scenes.length<2||raw.scenes.length>5)throw new Error('Plan needs 2–5 scenes.');
  const ids=new Set();
  const p={title:cleanText(raw.title,'film title',100),summary:cleanText(raw.summary,'summary',1600),scenes:raw.scenes.map(s=>{
    if(!s||!/^[a-z][a-z0-9-]{0,23}$/.test(s.id)||ids.has(s.id))throw new Error('Invalid or duplicate scene ID.');ids.add(s.id);
    if(!Number.isFinite(s.duration)||s.duration<3||s.duration>20)throw new Error('Scene duration must be 3–20 seconds.');
    for(const key of ['background','accent'])if(typeof s[key]!=='string'||!/^#[0-9a-f]{6}$/i.test(s[key]))throw new Error('Use six-digit hex colors.');
    if(!['cut','fade'].includes(s.transition))throw new Error('Invalid transition.');
    const scene={id:s.id,title:cleanText(s.title,'scene title',100),duration:s.duration,visual:cleanText(s.visual,'visual direction',2400),voiceover:cleanText(s.voiceover,'voiceover',600),background:s.background,accent:s.accent,transition:s.transition};
    if(scene.voiceover.split(/\s+/).length>scene.duration*3.2)throw new Error(`Voiceover in “${scene.title}” is too long for its duration.`);
    return scene;
  })};
  if(p.scenes.reduce((n,s)=>n+s.duration,0)>90)throw new Error('Keep the film at or below 90 seconds.');
  const base=(id,title,kind,sceneId,dependsOn,instructions)=>({id,title,kind,sceneId,dependsOn,instructions,region:{x:0,y:0,width:1200,height:675}});
  p.tasks=p.scenes.map((s,i)=>base(`visual-${s.id}`,`${String(i+1).padStart(2,'0')} · ${s.title}`,'visuals',s.id,[],`Animate this approved scene. Visual direction: ${s.visual}`));
  p.tasks.push(...p.scenes.map(s=>base(`captions-${s.id}`,`Captions · ${s.title}`,'captions',s.id,[`visual-${s.id}`],'Time the exact approved voiceover after inspecting this scene’s visual output.')));
  p.tasks.push(base('assembly','Final sequence','assembly',null,p.scenes.flatMap(s=>[`visual-${s.id}`,`captions-${s.id}`]),'Commit the approved scene transitions after every scene and caption task completes.'));
  validatePlan(p);return p;
}
const normalize = text => text.trim().replace(/\s+/g,' ');
export function videoValidator(plan) {
  return (raw,task)=>{
    const scene=plan.scenes.find(s=>s.id===raw?.sceneId);
    if(!scene||(task.sceneId&&scene.id!==task.sceneId))throw new Error('Builder wrote to an unassigned scene.');
    if(task.kind==='assembly'){
      if(raw.type!=='transition'||raw.style!==scene.transition)throw new Error('Assembly changed an approved transition.');
      return {type:'transition',sceneId:scene.id,style:raw.style};
    }
    if(!Number.isFinite(raw.start)||!Number.isFinite(raw.end)||raw.start<0||raw.end>scene.duration||raw.start>=raw.end)throw new Error('Invalid clip timing.');
    const base={type:raw.type,sceneId:scene.id,start:raw.start,end:raw.end};
    if(task.kind==='captions'){
      if(raw.type!=='caption')throw new Error('Caption task emitted non-caption output.');
      return {...base,text:cleanText(raw.text,'caption',100)};
    }
    if(raw.type!=='clip'||!['none','fade','rise','pop','draw'].includes(raw.animation))throw new Error('Invalid scene clip.');
    const shape=validateAction(raw.shape);
    const bottom=shape.type==='polyline'?Math.max(...shape.points.map(p=>p[1])):shape.type==='rect'?shape.y+shape.height:shape.type==='circle'?shape.y+shape.radius:shape.type==='line'?Math.max(shape.y,shape.y2):shape.y;
    if(bottom>675)throw new Error('Clip extends below the video frame.');
    return {...base,animation:raw.animation,shape};
  };
}
export function verifyVideoTask(plan) {
  return (items,task)=>{
    if(task.kind==='visuals'&&items.length<2)throw new Error('Scene needs at least two visual elements.');
    if(task.kind==='captions'){
      const scene=plan.scenes.find(s=>s.id===task.sceneId),sorted=[...items].sort((a,b)=>a.start-b.start);
      if(normalize(sorted.map(a=>a.text).join(' '))!==normalize(scene.voiceover))throw new Error('Captions did not preserve the approved voiceover.');
      let end=0;for(const item of sorted){if(Math.abs(item.start-end)>.03)throw new Error('Caption track has gaps or overlaps.');end=item.end;}
      if(Math.abs(end-scene.duration)>.03)throw new Error('Captions do not cover the scene.');
    }
    if(task.kind==='assembly'&&(items.length!==plan.scenes.length||items.some((a,i)=>a.sceneId!==plan.scenes[i].id)))throw new Error('Assembly changed the approved scene order.');
  };
}

// Server-owned proposals: approval is explicit, bound to a revision, and consumed once.
export class ProposalStore {
  constructor({now=Date.now,ttl=30*60*1000}={}){this.items=new Map();this.now=now;this.ttl=ttl;}
  add(plan,context){
    for(const [id,p] of this.items)if(this.now()-p.created>this.ttl)this.items.delete(id);
    if(this.items.size>=20)this.items.delete(this.items.keys().next().value);
    const canonical=validateVideoPlan(plan),id=randomUUID(),revision=createHash('sha256').update(JSON.stringify(canonical)).digest('hex');
    this.items.set(id,{plan:canonical,revision,context,created:this.now(),used:false});return {proposalId:id,revision,plan:canonical};
  }
  approve(input){
    if(input.approved!==true)throw new Error('Explicit plan approval is required before builders can start.');
    const stored=this.items.get(input.proposalId);
    if(!stored||this.now()-stored.created>this.ttl)throw new Error('This plan expired. Generate a fresh plan.');
    if(stored.used)throw new Error('This plan has already been built. Generate another plan to build again.');
    if(stored.revision!==input.revision)throw new Error('Plan revision changed. Review the current plan first.');
    const p=validateVideoPlan(input.plan);
    if(p.scenes.length!==stored.plan.scenes.length||p.scenes.some(s=>!stored.plan.scenes.some(old=>old.id===s.id)))throw new Error('Scene identities changed. Generate a fresh plan.');
    stored.used=true;return {...stored.context,plan:p};
  }
}
