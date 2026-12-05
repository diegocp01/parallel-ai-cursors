import { moveHtmlCursor } from './cursor-trails.mjs';
import { filmDuration, renderScene, renderFilm } from './video-runtime.mjs';
const $=id=>document.getElementById(id);
const node=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!=null)n.textContent=text;return n;};
const clock=t=>`${String(Math.floor(t/60)).padStart(2,'0')}:${String(Math.floor(t%60)).padStart(2,'0')}`;
export function download(data,type,name){const url=URL.createObjectURL(new Blob([data],{type})),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
export class VideoUI{
  constructor({onApprove,onRevise,onNotice,onBusy}){
    this.onApprove=onApprove;this.onRevise=onRevise;this.onNotice=onNotice;this.onBusy=onBusy;
    this.plan=null;this.byTask=new Map();this.cards=new Map();this.cursors=new Map();this.time=0;this.playing=false;this.exporting=false;this.built=false;
    $('video-play').onclick=()=>this.playing?this.pause():this.play();
    $('video-view').onclick=()=>this.setPreview($('video-preview').hidden);
    $('video-scrub').oninput=()=>{this.pause();this.time=Number($('video-scrub').value);this.frame();};
    $('video-export').onclick=()=>this.exportVideo().catch(e=>this.onNotice(e.message));
    $('video-project').onclick=()=>{if(this.plan)download(JSON.stringify({version:1,plan:this.plan,actions:this.actions(),audio:'Voiceover script only; no recorded narration.'},null,2),'application/json','parallel-video.json');};
    $('video-script').onclick=()=>{if(this.plan)download(this.plan.scenes.map((s,i)=>`${i+1}. ${s.title} (${s.duration}s)\n${s.voiceover}\n`).join('\n'),'text/plain','voiceover-script.txt');};
  }
  actions(){return [...this.byTask.values()].flat();}
  stop(){this.pause();if(this.exporting)this.cancelExport=true;}
  proposal(data){
    this.pause();this.proposalData=data;this.draft=structuredClone(data.plan);this.renderReview();$('video-review').hidden=false;$('video-stage').hidden=true;
  }
  readReview(){
    const p=structuredClone(this.draft);p.title=$('review-title').value;p.summary=$('review-summary').value;
    p.scenes.forEach(s=>{const card=$(`review-${s.id}`);for(const key of ['title','visual','voiceover','duration','transition']){const field=card.querySelector(`[data-field="${key}"]`);s[key]=key==='duration'?Number(field.value):field.value;}});return p;
  }
  renderReview(){
    const root=$('review-scenes');root.replaceChildren();$('review-title').value=this.draft.title;$('review-summary').value=this.draft.summary;
    let offset=0;
    for(const [i,s] of this.draft.scenes.entries()){
      const card=node('article','review-scene');card.id=`review-${s.id}`;
      const head=node('div','review-scene-heading');head.append(node('span','scene-number',String(i+1).padStart(2,'0')));
      const title=node('input','review-scene-title');title.value=s.title;title.dataset.field='title';title.maxLength=100;title.setAttribute('aria-label',`Scene ${i+1} title`);head.append(title);
      const up=node('button','reorder','↑');up.type='button';up.disabled=i===0;up.dataset.boundary=String(i===0);up.setAttribute('aria-label',`Move scene ${i+1} earlier`);up.onclick=()=>{this.draft=this.readReview();[this.draft.scenes[i-1],this.draft.scenes[i]]=[this.draft.scenes[i],this.draft.scenes[i-1]];this.renderReview();};head.append(up);
      const down=node('button','reorder','↓');down.type='button';down.disabled=i===this.draft.scenes.length-1;down.dataset.boundary=String(i===this.draft.scenes.length-1);down.setAttribute('aria-label',`Move scene ${i+1} later`);down.onclick=()=>{this.draft=this.readReview();[this.draft.scenes[i+1],this.draft.scenes[i]]=[this.draft.scenes[i],this.draft.scenes[i+1]];this.renderReview();};head.append(down);card.append(head);
      const timing=node('div','review-timing');timing.append(node('span','',`${clock(offset)} → ${clock(offset+s.duration)}`));offset+=s.duration;
      const duration=node('input');duration.type='number';duration.min=3;duration.max=20;duration.step=.5;duration.value=s.duration;duration.dataset.field='duration';duration.setAttribute('aria-label',`Scene ${i+1} duration`);duration.onchange=()=>{this.draft=this.readReview();this.renderReview();};timing.append(duration,node('span','','seconds'));
      const transition=node('select');transition.dataset.field='transition';transition.setAttribute('aria-label',`Scene ${i+1} transition`);for(const value of ['fade','cut']){const option=node('option','',value==='fade'?'Fade in':'Cut');option.value=value;transition.append(option);}transition.value=s.transition;timing.append(transition);card.append(timing);
      for(const [field,label] of [['visual','What we see'],['voiceover','What we hear · script']]){const wrap=node('label','review-field',label),area=node('textarea');area.value=s[field];area.dataset.field=field;area.rows=field==='visual'?3:2;area.maxLength=field==='visual'?2400:600;area.setAttribute('aria-label',`Scene ${i+1} ${field}`);wrap.append(area);card.append(wrap);}
      card.append(node('div','scene-dependency','Visuals → caption timing → final sequence'));root.append(card);
    }
    $('review-duration').textContent=`${this.draft.scenes.length} scenes · ${clock(offset)} · 16:9`;
    $('approve-plan').onclick=()=>this.onApprove({...this.proposalData,plan:this.readReview(),approved:true});
    $('revise-plan').onclick=()=>this.onRevise();
  }
  reviewBusy(busy){$('approve-plan').disabled=busy;$('revise-plan').disabled=busy;$('video-review').querySelectorAll('input,textarea,select,.reorder').forEach(n=>n.disabled=busy||n.dataset.boundary==='true');}
  reset(plan){
    this.pause();this.plan=plan;this.byTask.clear();this.cards.clear();this.cursors.clear();this.time=0;this.built=false;
    $('video-review').hidden=true;$('video-stage').hidden=false;$('scene-grid').replaceChildren();$('timeline-clips').replaceChildren();this.setPreview(false);
    for(const [i,s] of plan.scenes.entries()){
      const card=node('article','scene-card'),head=node('div','scene-card-head');head.append(node('span','',`${String(i+1).padStart(2,'0')} / ${s.title}`),node('span','scene-card-status','Waiting'));
      const frame=node('div','scene-frame'),canvas=node('canvas');canvas.width=1200;canvas.height=675;canvas.setAttribute('aria-label',`Scene ${i+1}: ${s.title}`);frame.append(canvas);card.append(head,frame);
      const script=node('p','scene-script',s.voiceover);card.append(script);$('scene-grid').append(card);this.cards.set(s.id,{card,frame,canvas,status:head.lastChild});renderScene(canvas.getContext('2d'),s,[],0);
      const clip=node('button','timeline-clip',`${i+1} · ${s.title}`);clip.style.flex=String(s.duration);clip.style.setProperty('--clip-color',s.accent);clip.onclick=()=>{this.pause();this.time=plan.scenes.slice(0,i).reduce((n,s)=>n+s.duration,0);this.setPreview(true);this.frame();};$('timeline-clips').append(clip);
    }
    $('video-scrub').max=filmDuration(plan);$('video-scrub').value=0;$('video-play').disabled=true;$('video-export').disabled=true;$('video-project').disabled=true;$('video-view').disabled=true;$('video-script').disabled=false;
    $('video-label').textContent=plan.title;this.frame();
  }
  status(task,status,color){
    if(task.kind==='assembly'){$('video-label').textContent=status==='running'?'Joining the scenes…':status==='done'?this.plan.title:status==='waiting'?'Scenes building in parallel':'Sequence incomplete';return;}
    const card=this.cards.get(task.sceneId);if(!card)return;
    card.status.textContent=({running:task.kind==='captions'?'Timing captions':'Building',done:task.kind==='captions'?'Ready':'Visuals ready',waiting:'Waiting',failed:'Failed',blocked:'Blocked',stopped:'Stopped'})[status];
    let cursor=this.cursors.get(task.id);
    if(status==='running'&&!cursor){cursor=node('div','html-cursor');cursor.style.setProperty('--cursor-color',color);cursor.append(node('span','cursor-arrow','➤'),node('span','cursor-label',task.kind==='captions'?'Caption timing':task.title));card.frame.append(cursor);this.cursors.set(task.id,cursor);cursor.style.left='15%';cursor.style.top='20%';}
    if(cursor)cursor.hidden=status!=='running';card.card.classList.toggle('building',status==='running');
  }
  draw(taskId,action){
    if(!this.byTask.has(taskId))this.byTask.set(taskId,[]);this.byTask.get(taskId).push(action);
    const card=this.cards.get(action.sceneId),scene=this.plan.scenes.find(s=>s.id===action.sceneId);if(!card)return;
    renderScene(card.canvas.getContext('2d'),scene,this.actions(),action.type==='caption'?action.start:scene.duration/2,{all:true});
    const cursor=this.cursors.get(taskId);if(cursor){let x=600,y=620;const s=action.shape;if(s){x=s.x??s.points?.at(-1)?.[0]??600;y=s.y??s.points?.at(-1)?.[1]??300;}
      moveHtmlCursor(cursor,card.frame.clientWidth*Math.min(.82,Math.max(.03,x/1200)),card.frame.clientHeight*Math.min(.90,Math.max(.05,y/675)));}
    this.frame();
  }
  rollback(taskId){this.byTask.delete(taskId);for(const s of this.plan.scenes){const card=this.cards.get(s.id);renderScene(card.canvas.getContext('2d'),s,this.actions(),s.duration/2,{all:true});}this.frame();}
  finish(complete){this.built=complete;$('video-play').disabled=!complete;$('video-export').disabled=!complete;$('video-project').disabled=false;$('video-view').disabled=false;$('video-label').textContent=complete?this.plan.title:'Partial build · review task details';this.frame();}
  setPreview(value){$('video-preview').hidden=!value;$('scene-grid').hidden=value;$('video-view').textContent=value?'Scene board':'Preview';this.frame();}
  frame(){if(!this.plan)return;const canvas=$('film-canvas');renderFilm(canvas.getContext('2d'),this.plan,this.actions(),this.time);$('video-time').textContent=`${clock(this.time)} / ${clock(filmDuration(this.plan))}`;$('video-scrub').value=this.time;}
  play(){if(!this.plan||this.exporting||!this.built)return;this.setPreview(true);if(this.time>=filmDuration(this.plan)-.05)this.time=0;this.playing=true;$('video-play').textContent='Ⅱ';$('video-play').setAttribute('aria-label','Pause video');this.playStart=performance.now()-this.time*1000;
    const tick=()=>{if(!this.playing)return;this.time=Math.min(filmDuration(this.plan), (performance.now()-this.playStart)/1000);this.frame();if(this.time>=filmDuration(this.plan))this.pause();else this.raf=requestAnimationFrame(tick);};this.raf=requestAnimationFrame(tick);
  }
  pause(){this.playing=false;cancelAnimationFrame(this.raf);$('video-play').textContent='▶';$('video-play').setAttribute('aria-label','Play video');}
  async exportVideo(){
    if(!this.plan||!this.built||this.exporting)return;
    if(typeof MediaRecorder==='undefined'||!HTMLCanvasElement.prototype.captureStream)throw new Error('This browser does not support video export. Export the editable project instead.');
    const mime=['video/webm;codecs=vp9','video/webm;codecs=vp8','video/webm'].find(t=>MediaRecorder.isTypeSupported(t));if(!mime)throw new Error('WebM export is unavailable in this browser.');
    this.pause();this.exporting=true;this.cancelExport=false;this.onBusy(true);this.setPreview(true);
    const canvas=document.createElement('canvas');canvas.width=1920;canvas.height=1080;const ctx=canvas.getContext('2d'),stream=canvas.captureStream(30),recorder=new MediaRecorder(stream,{mimeType:mime,videoBitsPerSecond:6000000}),chunks=[];
    const recorded=new Promise((resolve,reject)=>{recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data);};recorder.onstop=()=>resolve();recorder.onerror=()=>reject(new Error('Video recording failed.'));});
    try{
      renderFilm(ctx,this.plan,this.actions(),0);recorder.start(250);const start=performance.now(),duration=filmDuration(this.plan);
      await new Promise(resolve=>{const tick=()=>{if(this.cancelExport)return resolve();const t=Math.min(duration,(performance.now()-start)/1000);this.time=t;renderFilm(ctx,this.plan,this.actions(),t);this.frame();$('video-label').textContent=`Exporting ${Math.round(t/duration*100)}% · keep this tab visible`;if(t>=duration)return resolve();requestAnimationFrame(tick);};tick();});
      if(recorder.state!=='inactive')recorder.stop();await recorded;
      if(!this.cancelExport)download(new Blob(chunks,{type:mime}),'video/webm','parallel-film-silent.webm');
    }finally{if(recorder.state!=='inactive')recorder.stop();stream.getTracks().forEach(t=>t.stop());this.exporting=false;this.onBusy(false);$('video-label').textContent=this.plan.title;}
  }
}
