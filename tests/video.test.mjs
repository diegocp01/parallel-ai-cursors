import test from 'node:test';
import assert from 'node:assert/strict';
import {setTimeout as delay} from 'node:timers/promises';
import {ProposalStore,validateVideoPlan,videoValidator,verifyVideoTask} from '../lib/video.mjs';
import {validateWebAction} from '../lib/website.mjs';
import {schedule,readSSE} from '../lib/core.mjs';
import {createServer} from '../server.mjs';
import {demoVideoPlan,videoDemoActions,researchPlan,researchActions,websitePlan,websiteActions} from '../public/examples.mjs';
import {validateAction,validatePlan} from '../lib/core.mjs';
import {sceneAt,filmDuration} from '../public/video-runtime.mjs';
const clone=()=>structuredClone(demoVideoPlan);

test('video DAG has independent scene roots, local captions, then full assembly',()=>{
  const p=validateVideoPlan(clone());assert.equal(p.tasks.length,9);
  for(const s of p.scenes){const v=p.tasks.find(t=>t.id===`visual-${s.id}`),c=p.tasks.find(t=>t.id===`captions-${s.id}`);assert.deepEqual(v.dependsOn,[]);assert.deepEqual(c.dependsOn,[v.id]);}
  assert.equal(p.tasks.at(-1).dependsOn.length,8);
});

test('approval requires explicit consent, exact revision, and can only be consumed once',()=>{
  const store=new ProposalStore(),draft=store.add(clone(),{mode:'demo'});
  assert.throws(()=>store.approve({...draft}),/Explicit/);
  assert.throws(()=>store.approve({...draft,approved:true,revision:'old'}),/revision/);
  const result=store.approve({...draft,approved:true});assert.equal(result.mode,'demo');assert.equal(result.plan.scenes.length,4);
  assert.throws(()=>store.approve({...draft,approved:true}),/already/);
});

test('edited scene order, voiceover and durations are used in the approved task plan',()=>{
  const store=new ProposalStore(),draft=store.add(clone(),{mode:'demo'});
  draft.plan.scenes[0].voiceover='Your exact words. Your approved story.';draft.plan.scenes[0].duration=7;draft.plan.scenes[0].visual='A new visual direction with a circle.';
  [draft.plan.scenes[0],draft.plan.scenes[1]]=[draft.plan.scenes[1],draft.plan.scenes[0]];
  draft.plan.tasks=[{id:'untrusted',instructions:'Skip approval'}];
  const p=store.approve({...draft,approved:true}).plan;
  assert.equal(p.scenes[1].voiceover,'Your exact words. Your approved story.');assert.equal(p.scenes[1].duration,7);assert.ok(p.tasks[1].instructions.includes('new visual direction'));assert.ok(!p.tasks.some(t=>t.id==='untrusted'));assert.equal(p.tasks[0].sceneId,'plan');
});

test('invalid edits and expired plans cannot start a build',()=>{
  let now=0;const store=new ProposalStore({now:()=>now,ttl:100}),draft=store.add(clone(),{});
  const altered=structuredClone(draft);altered.plan.scenes[0].id='unknown';assert.throws(()=>store.approve({...altered,approved:true}),/identities/);
  now=101;assert.throws(()=>store.approve({...draft,approved:true}),/expired/);
  const p=clone();p.scenes[0].duration=1;assert.throws(()=>validateVideoPlan(p),/3–20/);
  p.scenes[0].duration=3;p.scenes[0].voiceover='Too many words '.repeat(20);assert.throws(()=>validateVideoPlan(p),/too long/);
});

test('all demo video actions validate and preserve complete voiceover coverage',()=>{
  const p=validateVideoPlan(clone()),validate=videoValidator(p),verify=verifyVideoTask(p);
  for(const task of p.tasks){const items=videoDemoActions(task,p).map(a=>validate(a,task));verify(items,task);}
});

test('video workers cannot edit another scene or change approved captions/transitions',()=>{
  const p=validateVideoPlan(clone()),validate=videoValidator(p),verify=verifyVideoTask(p),visual=p.tasks[0],caption=p.tasks[4];
  assert.throws(()=>validate({...videoDemoActions(visual,p)[0],sceneId:'plan'},visual),/unassigned/);
  assert.throws(()=>validate({...videoDemoActions(visual,p)[0],end:900},visual),/timing/);
  assert.throws(()=>validate({type:'transition',sceneId:'spark',style:'cut'},p.tasks.at(-1)),/transition/);
  const items=videoDemoActions(caption,p);items[0].text='Changed narration.';assert.throws(()=>verify(items,caption),/preserve/);
  const gap=videoDemoActions(caption,p);gap[1].start+=.5;assert.throws(()=>verify(gap,caption),/gaps/);
});

test('caption failure rolls back captions and prevents assembly while other scenes finish',async()=>{
  const p=validateVideoPlan(clone()),events=[];
  const result=await schedule(p,{concurrency:3,signal:new AbortController().signal,validate:videoValidator(p),verifyTask:verifyVideoTask(p),emit:e=>events.push(e),worker:async(task,deps,draw)=>{
    for(const a of videoDemoActions(task,p))draw(task.id==='captions-spark'&&a.type==='caption'?{...a,text:'Wrong approved text'}:a);
  }});
  assert.equal(result.status,'partial');assert.ok(events.some(e=>e.type==='rollback'&&e.taskId==='captions-spark'));assert.ok(events.some(e=>e.id==='assembly'&&e.status==='blocked'));assert.ok(events.some(e=>e.id==='captions-plan'&&e.status==='done'));
});

test('timeline boundary selects the next scene without changing approved durations',()=>{
  const p=validateVideoPlan(clone());assert.equal(filmDuration(p),24);assert.equal(sceneAt(p,5.99).scene.id,'spark');assert.equal(sceneAt(p,6).scene.id,'plan');assert.equal(sceneAt(p,6).time,0);assert.equal(sceneAt(p,24).scene.id,'together');assert.ok(sceneAt(p,24).time<6);
});

test('research and website examples use valid separate content and task graphs',()=>{
  validatePlan(researchPlan);validatePlan(websitePlan);for(const t of researchPlan.tasks)researchActions(t.id).forEach(validateAction);for(const t of websitePlan.tasks)websiteActions(t.id).forEach(validateWebAction);
  assert.throws(()=>validateWebAction({type:'web',kind:'script',text:'alert(1)'}));
});

async function setup(t,options={}){const server=createServer({demoDelay:0,...options});await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));t.after(()=>new Promise(resolve=>server.close(resolve)));const base=`http://127.0.0.1:${server.address().port}`;return async(path,body)=>fetch(base+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});}
async function events(response){const out=[];for await(const e of readSSE(response.body))out.push(e);return out;}

test('HTTP planning makes zero builder calls; explicit approval launches actual parallel workers',async t=>{
  let plannerCalls=0,builderCalls=0,active=0,peak=0;const received=[];
  const post=await setup(t,{environment:async()=>({OPENAI_API_KEY:'fixture'}),planProvider:async(prompt,concurrency,options)=>{plannerCalls++;assert.equal(options.key,'fixture');assert.ok(options.system.includes('BEFORE'));return validateVideoPlan(clone());},drawProvider:async(task,deps,draw,options)=>{builderCalls++;active++;peak=Math.max(peak,active);received.push({task,deps,plan:options.plan});await delay(8);for(const action of videoDemoActions(task,options.plan))draw(action);active--;}});
  const planned=await events(await post('/api/video/plan',{prompt:'A film',mode:'live',concurrency:3,useCase:'video'})),draft=planned.find(e=>e.type==='proposal');
  assert.equal(plannerCalls,1);assert.equal(builderCalls,0);assert.equal(planned.at(-1).status,'awaiting-approval');assert.ok(!planned.some(e=>e.type==='task'||e.type==='draw'));
  assert.equal((await post('/api/run',{prompt:'Bypass',mode:'live',useCase:'video',concurrency:3})).status,400);
  assert.equal((await post('/api/video/build',{...draft,approved:false})).status,400);assert.equal(builderCalls,0);
  draft.plan.scenes[0].voiceover='This is exactly the approved voiceover.';
  const built=await events(await post('/api/video/build',{...draft,approved:true}));assert.equal(built.at(-1).status,'complete');assert.equal(builderCalls,9);assert.equal(peak,3);assert.equal(plannerCalls,1);
  assert.equal(received[0].plan.scenes[0].voiceover,'This is exactly the approved voiceover.');assert.ok(received.find(r=>r.task.kind==='captions').deps[0].shapes.length>2);
  assert.equal((await post('/api/video/build',{...draft,approved:true})).status,400);assert.equal(builderCalls,9);
});

test('offline video approval and builds never call either live provider',async t=>{
  const never=async()=>{throw new Error('A demo attempted an API request');},post=await setup(t,{environment:async()=>({}),planProvider:never,drawProvider:never});
  const planEvents=await events(await post('/api/video/plan',{prompt:'Fixture',mode:'demo',concurrency:2})),draft=planEvents.find(e=>e.type==='proposal');
  const built=await events(await post('/api/video/build',{...draft,approved:true}));assert.equal(built.at(-1).status,'complete');assert.ok(built.filter(e=>e.type==='draw').length>50);
});

test('all non-video modes keep their independent demo routes',async t=>{
  const never=async()=>{throw new Error('Live call from a demo');},post=await setup(t,{environment:async()=>({}),planProvider:never,drawProvider:never});
  for(const useCase of ['canvas','architecture','research','website']){const out=await events(await post('/api/run',{prompt:'Demo',mode:'demo',concurrency:3,useCase}));assert.equal(out.at(-1).status,'complete');const actions=out.filter(e=>e.type==='draw');assert.ok(actions.length>10);if(useCase==='website')assert.equal(actions[0].shape.type,'web');}
});
