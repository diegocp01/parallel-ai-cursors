import { DrawingCursor } from './cursor-trails.mjs';
import { demoPlan, demoActions } from './demo.mjs';
import { USE_CASES, demoVideoPlan, videoDemoActions, researchPlan, researchActions, websitePlan, websiteActions } from './examples.mjs';
import { VideoUI, download } from './video-ui.mjs';
import { WebsiteUI, websiteCSS } from './website-ui.mjs';
const $=id=>document.getElementById(id),NS='http://www.w3.org/2000/svg';
const palette=['#b44632','#277454','#456abb','#914f9d','#99660c','#13747b','#ac4776','#455785','#67752a','#855034','#6954a2','#32789b'];
let mode='live',useCase='architecture',running=false,exporting=false,controller,config,started=0,timer,pendingProposal=null;
const node=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!=null)n.textContent=text;return n;};
const svg=(tag,attrs={})=>{const n=document.createElementNS(NS,tag);for(const [k,v] of Object.entries(attrs))n.setAttribute(k,String(v));return n;};
const webStyle=node('style');webStyle.textContent=websiteCSS.replace(/body\{/g,'.website-stage{');document.head.append(webStyle);
const video=new VideoUI({onApprove:approveVideo,onRevise:()=>{toggleControls(true);$('prompt').focus();},onNotice:notice,onBusy:value=>{exporting=value;setRunning(value);if(!value)updateCredentials();}});
function toggleControls(open){if(open)$('prompt').blur();$('controls').hidden=!open;$('toggle-controls').setAttribute('aria-expanded',String(open));$('toggle-controls').setAttribute('aria-label',open?'Close controls':'Open controls');}
$('toggle-controls').onclick=()=>toggleControls($('controls').hidden);$('video-new').onclick=()=>$('prompt').focus();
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
const formatTime=ms=>{const s=Math.floor(ms/1000);return `${String(Math.floor(s/60)).padStart(2,'0')}:${String(s%60).padStart(2,'0')}`;};
function notice(message){$('notice').textContent=message;$('notice').hidden=!message;}
function invalidateProposal(){pendingProposal=null;$('video-review').hidden=true;if(useCase==='video')$('video-stage').hidden=false;}
function setMode(next){if(running)return;mode=next;for(const pane of activePanes())pane.configure();invalidateProposal();document.querySelectorAll('[data-mode]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.mode===mode)));updateCredentials();}
function updateCredentials(){
  const keys = config?.credentials;
  const ready = keys?.openai && (keys.anthropic || useCase === 'video');
  $('credential-status').classList.toggle('ready', mode === 'demo' || ready);
  $('credential-status').textContent = mode === 'demo' ? 'Same scripted demo on both sides. No API calls.'
    : !keys ? 'Checking API connections…'
    : !keys.openai ? 'Add OPENAI_API_KEY to .env.local for Astra and Sol.'
    : !ready ? 'Add ANTHROPIC_API_KEY to .env.local for Fable and Opus.'
    : 'API keys configured.';
  const action=useCase==='video'?(pendingProposal?'Generate a new plan':'Create scene plan'):mode==='demo'?'Run offline demo':'Start building';
  $('prompt').hidden=running||mode==='demo';
  $('start').title=action;
  $('start').querySelector('span').textContent=action;
  $('start').querySelector('span').classList.toggle('sr-only',mode!=='demo');
  $('start').disabled=mode==='live'&&!$('prompt').value.trim();
}
function modelName(id){
  if(id.startsWith('claude-opus-')) return 'Claude Opus '+id.slice(12).replaceAll('-','.');
  if(id.startsWith('claude-fable-')) return 'Claude Fable '+id.slice(13).replaceAll('-','.');
  return id.replace(/^gpt-(\d+(?:\.\d+)*)(?:-([a-z]))?/i,
    (_,version,initial)=>'GPT-'+version+(initial?' '+initial.toUpperCase():''));
}
async function refreshConfig(){try{const res=await fetch('/api/config');if(!res.ok)throw new Error();config=await res.json();if(!running)for(const pane of activePanes())pane.configure();updateCredentials();}catch{$('credential-status').classList.remove('ready');$('credential-status').textContent='Cannot reach the local server.';}}
function setRunning(value){running=value;$('start').hidden=value;$('stop').hidden=!value;$('prompt').hidden=value||mode==='demo';$('prompt').disabled=value;$('concurrency').disabled=value;$('use-case').disabled=value;$('video-new').hidden=value||useCase!=='video';document.querySelectorAll('[data-mode]').forEach(b=>b.disabled=value);video.reviewBusy(value);}
// Keep drawing IDs, animation queues, dependencies and usage local to each result.
function createPane(side, panel, tools) {
  const prefix = side === 'astra' ? '' : side + '-';
  for (const root of [panel, tools]) {
    for (const element of root.querySelectorAll('[id]')) {
      element.dataset.paneId = element.id;
      element.id = prefix + element.id;
    }
  }
  const $ = id => document.getElementById(prefix + id);
  panel.dataset.side = side;
  const website = new WebsiteUI($('website-page'), prefix);
  const colors = side === 'astra' ? palette : [...palette.slice(6), ...palette.slice(0,6)];
  let plan, resultMode, requestedTier;
  let statuses=new Map(),layers=new Map(),cursors=new Map(),taskCounts=new Map(),usages=new Map();
  let showRegions=false,zoom=1,view={x:0,y:0,width:1200,height:800},drag;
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
  function log(message,error=false){const row=node('div',`log-item${error?' error':''}`);row.append(node('time','',started?formatTime(Date.now()-started):'—'),node('span','',message));$('event-log').append(row);while($('event-log').children.length>60)$('event-log').firstChild.remove();$('event-log').scrollTop=$('event-log').scrollHeight;}
  function notice(message){$('pane-notice').textContent=message;$('pane-notice').hidden=!message;}
  function updateTask(task,status,message){
    statuses.set(task.id,status);const i=plan.tasks.indexOf(task);let card=$(`task-${task.id}`);if(!card){card=node('div','task-card');card.id=prefix+`task-${task.id}`;card.style.setProperty('--task-color',colors[i % colors.length]);$('task-list').append(card);}card.className=`task-card ${status}`;card.replaceChildren();
    const top=node('div','task-top');top.append(node('span','task-arrow','↗'),node('strong','task-title',task.title),node('span','task-state',({waiting:'○',running:'◉',done:'✓',failed:'!',blocked:'–',stopped:'■'})[status]));
    const meta=node('div','task-meta');meta.append(node('span','',`Cursor ${String(i+1).padStart(2,'0')}`),node('span','',({waiting:task.dependsOn.length?'Waiting on dependencies':'Queued',running:'Building',done:'Complete',failed:'Failed',blocked:'Blocked',stopped:'Stopped'})[status]));card.append(top,meta);
    if(task.dependsOn.length)card.append(node('div','task-deps',`↳ After ${task.dependsOn.map(id=>plan.tasks.find(t=>t.id===id)?.title||id).join(' + ')}`));if(message)card.append(node('div','task-error',message));
    if(useCase==='video')video.status(task,status,colors[i % colors.length]);else if(useCase==='website')website.status(task,status,colors[i % colors.length]);else{if(status==='running'&&!cursors.has(task.id))createCursor(task,i);if(status==='done')cursors.get(task.id)?.complete();if(['failed','blocked','stopped'].includes(status))cursors.get(task.id)?.finish();}updateStats();
  }
  function showModels(models){
    const planner=modelName(models.planner);
    requestedTier=models.tier;
    const capitalize=value=>value[0].toUpperCase()+value.slice(1);
    const lead=`${planner} (${capitalize(models.plannerEffort || models.effort)})`;
    const builder=`${modelName(models.builder)} (${capitalize(models.effort)})`;
    $('pane-name').replaceChildren(node('span','',lead),node('span','',' → '+builder));
    $('pane-demo').hidden=(resultMode || mode)!=='demo';
    panel.setAttribute('aria-label',`Planner ${lead}, executor ${builder}`);
    $('model-note').textContent=`${lead} → ${builder} · ${capitalize(models.tier)}`;
    $('planning-label').textContent=mode==='demo'?'Preparing offline demo…':`${planner} planning…`;
  }
  let planningStarted, buildStarted, finishedAt;
  function updateTimers(){
    const now=finishedAt ?? Date.now();
    $('elapsed').textContent=formatTime(now-started);
    if(buildStarted) $('pane-time').textContent='Build '+formatTime(now-buildStarted);
    if(planningStarted) $('planning-time').textContent=formatTime(now-planningStarted);
  }
  function initPlan(p){plan=p;statuses.clear();taskCounts.clear();if(useCase==='video')video.reset(p);else if(useCase==='website')website.reset(p);else setupLayers(p);$('task-list').replaceChildren();$('task-count').textContent=p.tasks.length;$('canvas-title').textContent=p.title;$('plan-summary').textContent=p.summary;p.tasks.forEach(t=>updateTask(t,'waiting'));}
  function handle(event){
    if(event.type==='session')showModels(event.models);
    if(event.type==='phase'){
      const waiting=event.phase==='waiting';
      $('planning-overlay').hidden=event.phase==='building';
      $('planning-overlay').classList.toggle('waiting',waiting);
      if(event.phase==='planning'){
        planningStarted=event.time;
        $('planner-status').textContent=$('planning-label').textContent;
        $('session-status').textContent='Mapping the work';
        log($('planning-label').textContent);
      }else if(waiting){
        const seconds=((event.time-planningStarted)/1000).toFixed(1);
        $('planning-time').textContent=formatTime(event.time-planningStarted);
        planningStarted=null;
        $('planner-status').textContent='Plan ready in '+seconds+'s';
        $('session-status').textContent=$('planning-label').textContent=
          'Ready · Waiting for '+(side==='astra'?'Fable':'Astra');
        $('provider-status').textContent=mode==='demo'?'No API calls':'Plan ready';
        log($('planner-status').textContent);
      }else{
        planningStarted=null;
        buildStarted=event.buildStart;
        $('session-status').textContent='Building together';
        if(mode==='live') $('provider-status').textContent='Requested '+requestedTier;
      }
      updateTimers();
    }
    if(event.type==='proposal'){pendingProposal=event;video.proposal(event);$('planning-overlay').hidden=true;$('planner-status').textContent='Awaiting your approval';$('session-status').textContent='Review the scenes and voiceover';log('Scene plan ready. No builders have started.');}
    if(event.type==='plan'){initPlan(event.plan);log(`${plan.tasks.length} tasks ready. Dependencies mapped.`);}
    if(event.type==='task'){const t=plan.tasks.find(t=>t.id===event.id);if(!t)return;updateTask(t,event.status,event.message);if(['running','done','failed','blocked'].includes(event.status))log(`${t.title}: ${event.message||({running:'started',done:'finished',blocked:'dependency failed'})[event.status]||'failed'}.`,['failed','blocked'].includes(event.status));}
    if(event.type==='draw')draw(event.taskId,event.shape);
    if(event.type==='rollback'){if(useCase==='video')video.rollback(event.taskId);else if(useCase==='website')website.rollback(event.taskId);else layers.get(event.taskId)?.replaceChildren();taskCounts.set(event.taskId,0);updateStats();}
    if(event.type==='usage' && !event.taskId && Number.isFinite(event.output_tokens)){
      log(`Planner used ${(event.input_tokens||0).toLocaleString()} input and ${event.output_tokens.toLocaleString()} output tokens.`);
    }
    if(event.type==='usage'){const key=event.taskId?'task:'+event.taskId:'planner';usages.set(key,{...usages.get(key),...event});$('token-count').textContent=`${[...usages.values()].reduce((sum,u)=>sum+(u.total_tokens??((u.input_tokens||0)+(u.output_tokens||0))),0).toLocaleString()} tokens`;if(event.serviceTier){$('provider-status').textContent=`Served: ${event.serviceTier}`;if(event.serviceTier!==requestedTier)log(`Provider served ${event.serviceTier} (requested ${requestedTier}).`,true);}}
    if(event.type==='finished'){
      finishedAt=event.time;
      if(event.status==='awaiting-approval'){updateCredentials();return;}
      const complete=event.status==='complete';$('session-status').textContent=complete?'Built together. Ready to explore.':'Finished with incomplete tasks';$('canvas-stamp').textContent=mode==='demo'?'Offline demo · scripted example':'Live API session complete';$('canvas-subtitle').textContent=complete?'Complete':'Partial';if(useCase==='video')video.finish(complete);log(complete?`Session complete. ${event.shapes} items built.`:'Some tasks failed; independent work was kept.',!complete);if(!complete)notice('Some tasks failed. Dependent tasks were blocked; see Session details.');
    }
  }
  function configure() {
    if (config) showModels(useCase === 'video' ? config.models : config.comparison[side]);
  }

  function reset(next, preview=true) {
    resultMode=preview?(next==='canvas'?null:'demo'):mode;
    configure();
    clearCursors();
    plan=null;
    statuses.clear();
    taskCounts.clear();
    notice('');
    $('pane-time').textContent='';
    $('task-list').replaceChildren();
    $('task-count').textContent='0';
    $('canvas-stage').hidden=next==='video'||next==='website';if($('video-stage'))$('video-stage').hidden=next!=='video';$('website-stage').hidden=next!=='website';$('export').hidden=next==='video';$('export').querySelector('span').textContent=next==='website'?'Export HTML':'Export SVG';for(const id of ['zoom-tools','fit'])$(id).hidden=next==='video'||next==='website';
    if(!preview){
      if(next==='website')$('website-page').replaceChildren();
      else setupLayers({tasks:[]});
      fit();
    }else if(next==='video'){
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
  $('export').onclick=()=>{if(useCase==='website'){download(website.export(),'text/html',side+'-website.html');return;}const exported=svg('svg',{xmlns:NS,viewBox:'0 0 1200 800',width:1200,height:800}),title=svg('title');title.textContent=$('canvas-title').textContent;exported.append(title,svg('rect',{width:1200,height:800,fill:'#f8f7f0'}),$('drawing').cloneNode(true));download(new XMLSerializer().serializeToString(exported),'image/svg+xml',side+'-canvas.svg');log('Drawing exported as SVG.');};
  function begin(path) {
    planningStarted=buildStarted=finishedAt=null;
    if(path==='/api/compare')reset(useCase,false);
    if(path!=='/api/video/build'){
      usages.clear();
      $('token-count').textContent='0 tokens';
      $('event-log').replaceChildren();
    }
    $('session-led').classList.add('running');
    $('provider-status').textContent=mode==='demo'?'No API calls':'Requesting plan';
    $('canvas-subtitle').textContent='Session in progress';
    updateTimers();
  }
  function end(error) {
    updateTimers();
    $('session-led').classList.remove('running');
    $('planning-overlay').hidden=true;
    if(!error)return;
    const cancelled=controller.signal.aborted;
    const status=cancelled?'Stopped':'Interrupted';
    $('session-status').textContent=$('canvas-subtitle').textContent=status;
    if (!plan) $('planner-status').textContent=status;
    if (!buildStarted) $('provider-status').textContent='No builders started';
    $('pane-time').textContent=status;
    for(const task of plan?.tasks || []){
      if(['running','waiting'].includes(statuses.get(task.id)))updateTask(task,'stopped');
    }
    log(cancelled?'Session stopped.':error,!cancelled);
    if(!cancelled)notice(error);
  }
  return {panel, tools, configure, reset, begin, updateTimers, handle, end};
}

const panel = document.querySelector('.canvas-panel');
const paneTools = document.querySelector('.pane-tools');
const secondPanel = panel.cloneNode(true);
const secondTools = paneTools.cloneNode(true);
secondPanel.querySelector('#video-stage').remove();
secondPanel.querySelector('#video-review').remove();
secondPanel.querySelector('[fill="url(#dot-grid)"]').setAttribute('fill', 'url(#fable-dot-grid)');
panel.after(secondPanel);
paneTools.after(secondTools);
const panes = {
  astra: createPane('astra', panel, paneTools),
  fable: createPane('fable', secondPanel, secondTools),
};
function activePanes(){
  return useCase==='video' ? [panes.astra] : Object.values(panes);
}
function selectResult(side){
  for(const button of document.querySelectorAll('[data-result]')){
    const selected=button.dataset.result===side;
    button.setAttribute('aria-pressed',String(selected));
    panes[button.dataset.result].tools.hidden=!selected;
  }
}
for(const button of document.querySelectorAll('[data-result]')){
  button.onclick=()=>selectResult(button.dataset.result);
}

async function execute(path,payload){
  if(running)return;notice('');controller=new AbortController();setRunning(true);toggleControls(false);started=Date.now();
  const pending=new Set(activePanes());
  function receive(event){
    const pane=panes[event.side||'astra'];
    if(!pending.has(pane))return;
    pane.handle(event);
    if(event.type==='finished'||event.type==='failure'){
      pane.end(event.type==='failure'?event.message:null);
      pending.delete(pane);
    }
  }
  try{
    const res=await fetch(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload),signal:controller.signal});
    if(!res.ok){const error=await res.json();notice(error.error||'Unable to start session.');return;}
    if(path==='/api/video/build')pendingProposal=null;
    for(const pane of pending)pane.begin(path);
    timer=setInterval(()=>pending.forEach(pane=>pane.updateTimers()),250);
    const reader=res.body.getReader(),decoder=new TextDecoder();let buffer='';
    while(true){const {value,done}=await reader.read();if(done)break;buffer+=decoder.decode(value,{stream:true});let end;while((end=buffer.indexOf('\n\n'))!==-1){const block=buffer.slice(0,end);buffer=buffer.slice(end+2);const data=block.split('\n').filter(l=>l.startsWith('data:')).map(l=>l.slice(5).trim()).join('\n');if(!data)continue;receive(JSON.parse(data));}}
    if(pending.size)throw new Error('Connection ended before the session completed.');
  }catch(error){
    for(const pane of pending)pane.end(error.message);
  }finally{
    clearInterval(timer);
    setRunning(false);
    updateCredentials();
  }
}
async function run(event){
  event.preventDefault();if(running)return;await refreshConfig();
  if(mode==='live'&&(!config?.credentials.openai || (useCase!=='video'&&!config.credentials.anthropic))){toggleControls(true);return;}
  const prompt=mode==='demo'?USE_CASES[useCase].brief:$('prompt').value.trim();if(!prompt){notice('Write a brief first.');return;}
  if(useCase==='video')invalidateProposal();await execute(useCase==='video'?'/api/video/plan':'/api/compare',{prompt,mode,useCase,concurrency:Number($('concurrency').value)});
}
async function approveVideo(input){
  if(running||!pendingProposal)return;await refreshConfig();if(mode==='live'&&!config?.credentials.openai){notice('Add OPENAI_API_KEY before approving a live build.');return;}
  await execute('/api/video/build',{proposalId:input.proposalId,revision:input.revision,plan:input.plan,approved:true});
}
function selectCase(next){
  if(running)return;
  video.stop();
  useCase=next;
  invalidateProposal();
  notice('');
  secondPanel.hidden=next==='video';
  document.querySelector('.result-selector').hidden=next==='video';
  $('video-new').hidden=next!=='video';
  selectResult('astra');
  for(const pane of activePanes())pane.reset(next);
  $('use-case-hint').classList.toggle('sr-only',next==='canvas'||next==='architecture');
  $('use-case-hint').textContent=({canvas:'Describe what the cursors should build together.',architecture:'An architectural drawing built together.',video:'Review scenes and voiceover text before any builders start.',research:'Organize evidence, assumptions, and open questions. No web browsing.',website:'Build and export a standalone HTML landing page.'})[next];
}
$('brief-form').addEventListener('submit',run);$('stop').onclick=()=>{controller?.abort();video.stop();};
function updateCursorCount(){
  const slider=$('concurrency');
  $('builder-count').value=slider.value;
  slider.style.setProperty('--progress',100*(slider.value-slider.min)/(slider.max-slider.min)+'%');
}
updateCursorCount();
$('concurrency').addEventListener('input',()=>{updateCursorCount();invalidateProposal();updateCredentials();});
$('prompt').addEventListener('focus',()=>toggleControls(false));
$('prompt').addEventListener('blur',()=>{$('prompt').scrollTop=0;});
$('prompt').addEventListener('keydown',event=>{
  if(event.key!=='Enter'||event.shiftKey||event.isComposing||event.keyCode===229)return;
  event.preventDefault();
  if(!$('start').disabled)$('brief-form').requestSubmit($('start'));
});
$('prompt').addEventListener('input',()=>{invalidateProposal();updateCredentials();});
$('use-case').onchange=e=>selectCase(e.target.value);document.querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>setMode(b.dataset.mode));
selectCase('canvas');refreshConfig();window.addEventListener('focus',refreshConfig);
