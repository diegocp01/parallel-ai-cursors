import { DrawingCursor } from './cursor-trails.mjs';
import { demoPlan, demoActions } from './demo.mjs';
import { USE_CASES, demoVideoPlan, videoDemoActions, researchPlan, researchActions, websitePlan, websiteActions } from './examples.mjs';
import { VideoUI, download } from './video-ui.mjs';
import { WebsiteUI, websiteCSS } from './website-ui.mjs';
const $=id=>document.getElementById(id),NS='http://www.w3.org/2000/svg';
const colors=['#b44632','#277454','#456abb','#914f9d','#99660c','#13747b','#ac4776','#455785','#67752a','#855034','#6954a2','#32789b'];
let mode='live',useCase='architecture',running=false,exporting=false,controller,config,started=0,timer,plan,pendingProposal=null;
let statuses=new Map(),layers=new Map(),cursors=new Map(),taskCounts=new Map(),usages=new Map();
let showRegions=false,zoom=1,view={x:0,y:0,width:1200,height:800},drag;
const node=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!=null)n.textContent=text;return n;};
const svg=(tag,attrs={})=>{const n=document.createElementNS(NS,tag);for(const [k,v] of Object.entries(attrs))n.setAttribute(k,String(v));return n;};
const webStyle=node('style');webStyle.textContent=websiteCSS.replace(/body\{/g,'.website-stage{');document.head.append(webStyle);
const website=new WebsiteUI($('website-page'));
const video=new VideoUI({onApprove:approveVideo,onRevise:()=>{toggleControls(true);$('prompt').focus();},onNotice:notice,onBusy:value=>{exporting=value;setRunning(value);if(!value)updateCredentials();}});
function toggleControls(open){$('controls').hidden=!open;$('toggle-controls').setAttribute('aria-expanded',String(open));$('toggle-controls').setAttribute('aria-label',open?'Close controls':'Open controls');}
$('toggle-controls').onclick=()=>toggleControls($('controls').hidden);$('video-new').onclick=()=>toggleControls(true);
$('close-controls').onclick=()=>{toggleControls(false);$('toggle-controls').focus();};
document.addEventListener('keydown',e=>{if(e.key==='Escape'){toggleControls(false);notice('');$('toggle-controls').focus();}});
function paint(s){
  const attrs={stroke:s.stroke??'#414c45',fill:s.fill??'none','stroke-width':s.strokeWidth??1.5,'stroke-linecap':'round','stroke-linejoin':'round',class:'drawing-shape'};if(s.dash)attrs['stroke-dasharray']='5 5';let n;
  if(s.type==='rect')n=svg('rect',{...attrs,x:s.x,y:s.y,width:s.width,height:s.height,rx:s.radius??0});
  if(s.type==='line')n=svg('line',{...attrs,x1:s.x,y1:s.y,x2:s.x2,y2:s.y2});
  if(s.type==='circle')n=svg('circle',{...attrs,cx:s.x,cy:s.y,r:s.radius});
  if(s.type==='polyline')n=svg('polyline',{...attrs,points:s.points.map(p=>p.join(',')).join(' ')});
  if(s.type==='text'){n=svg('text',{x:s.x,y:s.y,fill:s.fill??'#414c45','font-size':s.size??13,'font-family':'Arial, sans-serif','text-anchor':s.anchor??'start','letter-spacing':'.5',class:'drawing-shape'});n.textContent=s.text;}return n;
}
function clearCursors(){
  for(const cursor of cursors.values())cursor.finish();
  cursors.clear();
  $('trails').replaceChildren();
  $('cursors').replaceChildren();
}
function setupLayers(p){
  clearCursors();
  $('drawing').replaceChildren();$('regions').replaceChildren();layers.clear();taskCounts.clear();
  p.tasks.forEach((task,i)=>{const layer=svg('g',{'data-task':task.id});$('drawing').append(layer);layers.set(task.id,layer);taskCounts.set(task.id,0);$('regions').append(svg('rect',{...task.region,fill:'none',stroke:colors[i % colors.length],'stroke-width':1,'stroke-dasharray':'6 5',opacity:.4}));});$('regions').style.display=showRegions?'':'none';
}
function createCursor(task,i){const color=colors[i % colors.length],g=svg('g',{class:'agent-cursor','data-cursor':task.id}),label=task.title.length>23?task.title.slice(0,22)+'…':task.title;
  const tag=svg('g'), width=label.length*6.5+18;
  tag.append(svg('rect',{x:15,y:22,width,height:23,rx:5,fill:color}));
  const text=svg('text',{x:24,y:37});text.textContent=label;tag.append(text);
  g.append(svg('path',{d:'M0 0 L5 24 L11 16 L21 14 Z',fill:color,stroke:'#fff','stroke-width':1.6}),tag);
  const trails=svg('g',{'data-trail':task.id});
  $('trails').append(trails);$('cursors').append(g);
  const cursor=new DrawingCursor(g,trails,color);
  cursors.set(task.id,cursor);cursor.position(task.region.x+20,task.region.y+20);
}
function draw(taskId,shape,move=true){
  taskCounts.set(taskId,(taskCounts.get(taskId)||0)+1);
  if(useCase==='video')video.draw(taskId,shape);
  else if(useCase==='website')website.draw(taskId,shape);
  else{const layer=layers.get(taskId),n=paint(shape);if(!layer||!n)return;layer.append(n);if(move)cursors.get(taskId)?.draw(n);}
  updateStats();
}
function updateStats(){$('shape-count').textContent=[...taskCounts.values()].reduce((a,b)=>a+b,0);$('active-count').textContent=[...statuses.values()].filter(s=>s==='running').length;$('queue-progress').textContent=plan?`${[...statuses.values()].filter(s=>s==='done').length} / ${plan.tasks.length}`:'—';}
const formatTime=ms=>{const s=Math.floor(ms/1000);return `${String(Math.floor(s/60)).padStart(2,'0')}:${String(s%60).padStart(2,'0')}`;};
function log(message,error=false){const row=node('div',`log-item${error?' error':''}`);row.append(node('time','',started?formatTime(Date.now()-started):'—'),node('span','',message));$('event-log').append(row);while($('event-log').children.length>60)$('event-log').firstChild.remove();$('event-log').scrollTop=$('event-log').scrollHeight;}
function notice(message){$('notice').textContent=message;$('notice').hidden=!message;}
function updateTask(task,status,message){
  statuses.set(task.id,status);const i=plan.tasks.indexOf(task);let card=$(`task-${task.id}`);if(!card){card=node('div','task-card');card.id=`task-${task.id}`;card.style.setProperty('--task-color',colors[i % colors.length]);$('task-list').append(card);}card.className=`task-card ${status}`;card.replaceChildren();
  const top=node('div','task-top');top.append(node('span','task-arrow','↗'),node('strong','task-title',task.title),node('span','task-state',({waiting:'○',running:'◉',done:'✓',failed:'!',blocked:'–',stopped:'■'})[status]));
  const meta=node('div','task-meta');meta.append(node('span','',`Cursor ${String(i+1).padStart(2,'0')}`),node('span','',({waiting:task.dependsOn.length?'Waiting on dependencies':'Queued',running:'Building',done:'Complete',failed:'Failed',blocked:'Blocked',stopped:'Stopped'})[status]));card.append(top,meta);
  if(task.dependsOn.length)card.append(node('div','task-deps',`↳ After ${task.dependsOn.map(id=>plan.tasks.find(t=>t.id===id)?.title||id).join(' + ')}`));if(message)card.append(node('div','task-error',message));
  if(useCase==='video')video.status(task,status,colors[i % colors.length]);else if(useCase==='website')website.status(task,status,colors[i % colors.length]);else{if(status==='running'&&!cursors.has(task.id))createCursor(task,i);if(status==='done')cursors.get(task.id)?.complete();if(['failed','blocked','stopped'].includes(status))cursors.get(task.id)?.finish();}updateStats();
}
function invalidateProposal(){pendingProposal=null;$('video-review').hidden=true;if(useCase==='video')$('video-stage').hidden=false;}
function setMode(next){if(running)return;mode=next;invalidateProposal();document.querySelectorAll('[data-mode]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.mode===mode)));updateCredentials();}
function updateCredentials(){
  const ready=config?.credentials.openai;$('credential-status').classList.toggle('ready',mode==='demo'||ready);
  $('credential-status').textContent=mode==='demo'?`Scripted ${USE_CASES[useCase].name.toLowerCase()} example. No API calls.`:ready?'OpenAI key configured.':!config?'Checking API connections…':'Add OPENAI_API_KEY to .env.local.';
  $('start').querySelector('span').textContent=useCase==='video'?(pendingProposal?'Generate a new plan':'Create scene plan'):mode==='demo'?'Run offline demo':'Start building';
}
function modelName(id){
  return id.replace(/^gpt-(\d+(?:\.\d+)*)(?:-([a-z]))?/i,
    (_,version,initial)=>'GPT-'+version+(initial?' '+initial.toUpperCase():''));
}
function showModels(models){
  const planner=modelName(models.planner);
  const capitalize=value=>value[0].toUpperCase()+value.slice(1);
  $('model-note').textContent=`${planner} · ${capitalize(models.effort)} → ${modelName(models.builder)} · ${capitalize(models.tier)}`;
  $('planning-label').textContent=mode==='demo'?'Preparing offline demo…':`${planner} planning…`;
}
let planningStarted;
function updateTimers(){
  $('elapsed').textContent=formatTime(Date.now()-started);
  if(!$('planning-overlay').hidden){
    $('planning-time').textContent=formatTime(performance.now()-planningStarted);
  }
}
async function refreshConfig(){try{const res=await fetch('/api/config');if(!res.ok)throw new Error();config=await res.json();if(!running)showModels(config.models);updateCredentials();}catch{$('credential-status').classList.remove('ready');$('credential-status').textContent='Cannot reach the local server.';}}
function setRunning(value){running=value;$('start').hidden=value;$('stop').hidden=!value;$('prompt').disabled=value;$('concurrency').disabled=value;$('use-case').disabled=value;$('video-new').hidden=value||useCase!=='video';document.querySelectorAll('[data-mode]').forEach(b=>b.disabled=value);$('session-led').className=`status-dot${value?' running':''}`;video.reviewBusy(value);}
function initPlan(p){plan=p;statuses.clear();taskCounts.clear();if(useCase==='video')video.reset(p);else if(useCase==='website')website.reset(p);else setupLayers(p);$('task-list').replaceChildren();$('task-count').textContent=p.tasks.length;$('canvas-title').textContent=p.title;$('plan-summary').textContent=p.summary;p.tasks.forEach(t=>updateTask(t,'waiting'));}
function handle(event){
  if(event.type==='session')showModels(event.models);
  if(event.type==='phase'){
    const planning=event.phase==='planning';
    if(planning){
      planningStarted=performance.now();
      $('planning-time').textContent='00:00';
      log($('planning-label').textContent);
    }
    $('planning-overlay').hidden=!planning;
    $('planner-status').textContent=planning?$('planning-label').textContent:'Plan ready';
    $('session-status').textContent=planning?'Mapping the work':'Building together';
  }
  if(event.type==='proposal'){pendingProposal=event;video.proposal(event);$('planning-overlay').hidden=true;$('planner-status').textContent='Awaiting your approval';$('session-status').textContent='Review the scenes and voiceover';log('Scene plan ready. No builders have started.');}
  if(event.type==='plan'){initPlan(event.plan);log(`${plan.tasks.length} tasks ready. Dependencies mapped.`);}
  if(event.type==='task'){const t=plan.tasks.find(t=>t.id===event.id);if(!t)return;updateTask(t,event.status,event.message);if(['running','done','failed','blocked'].includes(event.status))log(`${t.title}: ${event.message||({running:'started',done:'finished',blocked:'dependency failed'})[event.status]||'failed'}.`,['failed','blocked'].includes(event.status));}
  if(event.type==='draw')draw(event.taskId,event.shape);
  if(event.type==='rollback'){if(useCase==='video')video.rollback(event.taskId);else if(useCase==='website')website.rollback(event.taskId);else layers.get(event.taskId)?.replaceChildren();taskCounts.set(event.taskId,0);updateStats();}
  if(event.type==='usage'){const key=event.taskId?'task:'+event.taskId:'planner';usages.set(key,{...usages.get(key),...event});$('token-count').textContent=`${[...usages.values()].reduce((sum,u)=>sum+(u.total_tokens??((u.input_tokens||0)+(u.output_tokens||0))),0).toLocaleString()} tokens`;if(event.serviceTier){$('provider-status').textContent=`Served: ${event.serviceTier}`;if(event.serviceTier!=='ultrafast')log(`Provider served ${event.serviceTier} (requested Ultrafast).`);}}
  if(event.type==='finished'){
    if(event.status==='awaiting-approval'){updateCredentials();return;}
    const complete=event.status==='complete';$('session-status').textContent=complete?'Built together. Ready to explore.':'Finished with incomplete tasks';$('canvas-stamp').textContent=mode==='demo'?'Offline demo · scripted example':'Live API session complete';$('canvas-subtitle').textContent=complete?'Complete':'Partial';if(useCase==='video')video.finish(complete);log(complete?`Session complete. ${event.shapes} items built.`:'Some tasks failed; independent work was kept.',!complete);if(!complete)notice('Some tasks failed. Dependent tasks were blocked; see Session details.');
  }
  if(event.type==='failure')throw new Error(event.message);
}
async function execute(path,payload){
  if(running)return;notice('');controller=new AbortController();setRunning(true);toggleControls(false);started=Date.now();
  if(path!=='/api/video/build'){usages.clear();$('token-count').textContent='0 tokens';$('event-log').replaceChildren();}
  $('provider-status').textContent=mode==='demo'?'No API calls':path==='/api/video/plan'?'Requesting plan':'Requesting Ultrafast';$('mode-badge').textContent=mode==='demo'?'OFFLINE DEMO':'LIVE API';$('canvas-subtitle').textContent='Session in progress';$('elapsed').textContent='00:00';timer=setInterval(updateTimers,250);
  if(path==='/api/video/build')log('Plan approved. Starting dependency-aware builders.');
  let terminal=false;
  try{
    const res=await fetch(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload),signal:controller.signal});
    if(!res.ok){const error=await res.json();throw new Error(error.error||'Unable to start session.');}
    if(path==='/api/video/build')pendingProposal=null;
    const reader=res.body.getReader(),decoder=new TextDecoder();let buffer='';
    while(true){const {value,done}=await reader.read();if(done)break;buffer+=decoder.decode(value,{stream:true});let end;while((end=buffer.indexOf('\n\n'))!==-1){const block=buffer.slice(0,end);buffer=buffer.slice(end+2);const data=block.split('\n').filter(l=>l.startsWith('data:')).map(l=>l.slice(5).trim()).join('\n');if(!data)continue;const message=JSON.parse(data);handle(message);if(message.type==='finished')terminal=true;}}
    if(!terminal)throw new Error('Connection ended before the session completed.');
  }catch(error){const cancelled=controller.signal.aborted,message=cancelled?'Session stopped. Partial work is kept.':error.message;$('session-status').textContent=cancelled?'Session stopped':'Session interrupted';$('canvas-subtitle').textContent=cancelled?'Stopped':'Interrupted';if(!$('planning-overlay').hidden)$('planner-status').textContent=cancelled?'Stopped':'Interrupted';if(plan)for(const task of plan.tasks)if(['running','waiting'].includes(statuses.get(task.id)))updateTask(task,'stopped');log(message,!cancelled);if(!cancelled)notice(message);}
  finally{clearInterval(timer);setRunning(false);$('planning-overlay').hidden=true;$('elapsed').textContent=formatTime(Date.now()-started);updateCredentials();}
}
async function run(event){
  event.preventDefault();if(running)return;await refreshConfig();
  if(mode==='live'&&!config?.credentials.openai){notice('Add the missing API key to .env.local, or choose Offline demo.');return;}
  const prompt=$('prompt').value.trim();if(!prompt){notice('Write a brief first.');return;}
  if(useCase==='video')invalidateProposal();await execute(useCase==='video'?'/api/video/plan':'/api/run',{prompt,mode,useCase,concurrency:Number($('concurrency').value)});
}
async function approveVideo(input){
  if(running||!pendingProposal)return;await refreshConfig();if(mode==='live'&&!config?.credentials.openai){notice('Add OPENAI_API_KEY before approving a live build.');return;}
  await execute('/api/video/build',{proposalId:input.proposalId,revision:input.revision,plan:input.plan,approved:true});
}
function selectCase(next){
  if(running)return;clearCursors();video.stop();useCase=next;invalidateProposal();plan=null;statuses.clear();taskCounts.clear();notice('');$('task-list').replaceChildren();$('task-count').textContent='0';$('prompt').value=USE_CASES[next].brief;$('use-case-hint').classList.toggle('sr-only',next==='canvas'||next==='architecture');
  $('use-case-hint').textContent=({canvas:'Describe what the cursors should build together.',architecture:'An architectural drawing built together.',video:'Review scenes and voiceover text before any builders start.',research:'Organize evidence, assumptions, and open questions. No web browsing.',website:'Build and export a standalone HTML landing page.'})[next];
  $('canvas-stage').hidden=next==='video'||next==='website';$('video-stage').hidden=next!=='video';$('website-stage').hidden=next!=='website';$('video-new').hidden=next!=='video';$('export').hidden=next==='video';$('export').querySelector('span').textContent=next==='website'?'Export HTML':'Export SVG';$('mode-badge').textContent=next==='canvas'?'':'EXAMPLE';for(const id of ['zoom-tools','fit'])$(id).hidden=next==='video'||next==='website';
  if(next==='video'){
    const p=structuredClone(demoVideoPlan);p.tasks=[];video.reset(p);
    for(const scene of p.scenes)for(const kind of ['visuals','captions']){const t={id:`${kind}-${scene.id}`,kind,sceneId:scene.id};for(const action of videoDemoActions(t,p))video.draw(t.id,action);}video.finish(true);$('video-label').textContent='Example · '+p.title;
  }else if(next==='website'){website.reset(websitePlan);for(const t of websitePlan.tasks)for(const a of websiteActions(t.id))draw(t.id,a,false);}
  else if(next==='canvas'){
    setupLayers({tasks:[]});
    fit();
  }else{
    const preview=next==='research'?researchPlan:demoPlan;
    const actions=next==='research'?researchActions:demoActions;
    setupLayers(preview);
    for(const task of preview.tasks)for(const action of actions(task.id))draw(task.id,action,false);
  }
  $('canvas-title').textContent=USE_CASES[next].name;
  $('canvas-subtitle').textContent=next==='canvas'?'Blank canvas':'Example';
  $('canvas-stamp').textContent='';
  $('session-status').textContent=next==='canvas'?'Ready when you are':'Example · no API calls';
  $('planner-status').textContent='Standby';$('plan-summary').textContent='Create a new session from your brief.';updateCredentials();updateStats();
}
function updateView(){$('canvas').setAttribute('viewBox',`${view.x} ${view.y} ${view.width} ${view.height}`);$('zoom-reset').textContent=`${Math.round(zoom*100)}%`;}
function setZoom(next){next=Math.max(.5,Math.min(3,next));const cx=view.x+view.width/2,cy=view.y+view.height/2;zoom=next;view={x:cx-600/zoom,y:cy-400/zoom,width:1200/zoom,height:800/zoom};updateView();}
function fit(){zoom=1;view={x:0,y:0,width:1200,height:800};updateView();}
$('zoom-in').onclick=()=>setZoom(zoom+.2);$('zoom-out').onclick=()=>setZoom(zoom-.2);$('zoom-reset').onclick=fit;$('fit').onclick=fit;
$('canvas').addEventListener('pointerdown',e=>{if(e.button!==0)return;drag={x:e.clientX,y:e.clientY,vx:view.x,vy:view.y};$('canvas').setPointerCapture(e.pointerId);});
$('canvas').addEventListener('pointermove',e=>{if(!drag)return;const b=$('canvas').getBoundingClientRect(),ratio=Math.max(view.width/b.width,view.height/b.height);view.x=drag.vx-(e.clientX-drag.x)*ratio;view.y=drag.vy-(e.clientY-drag.y)*ratio;updateView();});
$('canvas').addEventListener('pointerup',()=>drag=null);$('canvas').addEventListener('pointercancel',()=>drag=null);
$('toggle-regions').onclick=()=>{showRegions=!showRegions;$('regions').style.display=showRegions?'':'none';$('toggle-regions').setAttribute('aria-pressed',String(showRegions));};
$('brief-form').addEventListener('submit',run);$('stop').onclick=()=>{controller?.abort();video.stop();};
function updateCursorCount(){
  const slider=$('concurrency');
  $('builder-count').value=slider.value;
  slider.style.setProperty('--progress',100*(slider.value-slider.min)/(slider.max-slider.min)+'%');
}
updateCursorCount();
$('concurrency').addEventListener('input',()=>{updateCursorCount();invalidateProposal();updateCredentials();});
$('prompt').addEventListener('input',()=>{invalidateProposal();updateCredentials();});
$('use-case').onchange=e=>selectCase(e.target.value);document.querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>setMode(b.dataset.mode));
$('export').onclick=()=>{if(useCase==='website'){download(website.export(),'text/html','parallel-website.html');return;}const exported=svg('svg',{xmlns:NS,viewBox:'0 0 1200 800',width:1200,height:800}),title=svg('title');title.textContent=$('canvas-title').textContent;exported.append(title,svg('rect',{width:1200,height:800,fill:'#f8f7f0'}),$('drawing').cloneNode(true));download(new XMLSerializer().serializeToString(exported),'image/svg+xml','parallel-canvas.svg');log('Drawing exported as SVG.');};
selectCase('canvas');refreshConfig();window.addEventListener('focus',refreshConfig);
