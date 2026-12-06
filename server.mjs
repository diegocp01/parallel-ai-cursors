import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { parseEnv } from 'node:util';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { FABLE, OPUS, MODELS, schedule, validatePlan } from './lib/core.mjs';
import { PLANNER_EFFORT, planLive, planFable, drawLive, drawOpus, plannerSystem } from './lib/providers.mjs';
import { VIDEO_SCHEMA, videoPlannerSystem, videoBuilderSystem, validateVideoPlan, videoValidator, verifyVideoTask, ProposalStore } from './lib/video.mjs';
import { websitePlannerSystem, websiteBuilderSystem, validateWebAction } from './lib/website.mjs';
import { demoPlan, demoActions } from './public/demo.mjs';
import { demoVideoPlan, videoDemoActions, researchPlan, researchActions, websitePlan, websiteActions } from './public/examples.mjs';

import { canvasPlan, canvasActions } from './public/live-canvas.mjs';

const root = dirname(fileURLToPath(import.meta.url));
async function env() {
  let file = {}; try { file = parseEnv(await readFile(join(root, '.env.local'), 'utf8')); } catch (e) { if (e.code !== 'ENOENT') throw e; }
  return { ...file, ...process.env };
}
const comparison = {
  astra: { ...MODELS, plannerEffort: PLANNER_EFFORT },
  fable: { ...MODELS, planner: FABLE, builder: OPUS, tier: 'fast', plannerEffort: PLANNER_EFFORT },
};
const assets = new Map([['/', ['index.html','text/html']],...['app.js','cursor-trails.mjs','live-canvas.mjs','style.css','demo.mjs','examples.mjs','video-runtime.mjs','video-ui.mjs','website-ui.mjs'].map(file=>['/'+file,[file,file.endsWith('.css')?'text/css':'text/javascript']])]);
function json(res, status, data) { res.writeHead(status, { 'Content-Type':'application/json' }); res.end(JSON.stringify(data)); }
export function createServer({ environment=env, planProvider=planLive, fableProvider=planFable, drawProvider=drawLive, opusProvider=drawOpus, demoDelay=95 }={}) {
  let activeRun = false;
  const proposals=new ProposalStore();
  return http.createServer(async (req, res) => {
    res.setHeader('Cache-Control', 'no-store'); res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; media-src 'self' blob:; connect-src 'self'; object-src 'none'; frame-ancestors 'none'");
    const host = req.headers.host;
    if (!host || !/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host)) return json(res,403,{ error:'Local access only.' });
    if (req.headers.origin && req.headers.origin !== `http://${host}`) return json(res,403,{error:'Cross-origin requests are not allowed.'});
    const pathname = new URL(req.url, `http://${host}`).pathname;
    try {
      if (req.method === 'GET' && pathname === '/api/config') {
        const config = await environment();
        return json(res,200,{models:MODELS, comparison, credentials:{openai:!!config.OPENAI_API_KEY?.trim(),anthropic:!!config.ANTHROPIC_API_KEY?.trim()}});
      }
      if (req.method === 'GET' && assets.has(pathname)) {
        const [file,mime] = assets.get(pathname); const data=await readFile(join(root,'public',file));res.writeHead(200,{'Content-Type':`${mime}; charset=utf-8`});return res.end(data);
      }
      if (req.method !== 'POST' || !['/api/run','/api/compare','/api/video/plan','/api/video/build'].includes(pathname)) return json(res,404,{error:'Not found.'});
      if (activeRun) return json(res,409,{error:'A session is already running. Stop it before starting another.'});
      if (!req.headers['content-type']?.startsWith('application/json')) return json(res,415,{error:'JSON required.'});
      let body='';for await(const chunk of req){body+=chunk;if(Buffer.byteLength(body)>64000)return json(res,413,{error:'Request is too large.'});}
      let input;try{input=JSON.parse(body);}catch{return json(res,400,{error:'Invalid JSON.'});}
      if(!input||typeof input!=='object'||Array.isArray(input))return json(res,400,{error:'An object is required.'});
      let {prompt,concurrency=3,mode='live',useCase='architecture'}=input;
      let approvedPlan;
      const config=await environment();
      if(pathname==='/api/video/build'){
        const context=proposals.items.get(input.proposalId)?.context;
        if(context?.mode==='live'&&!config.OPENAI_API_KEY?.trim())return json(res,400,{error:'Add OPENAI_API_KEY before approving a live build.'});
        if(activeRun)return json(res,409,{error:'A session is already running.'});
        try{const approved=proposals.approve(input);({prompt,concurrency,mode,useCase}=approved);approvedPlan=approved.plan;}
        catch(e){return json(res,400,{error:e.message});}
      }else{
        if(typeof prompt!=='string'||!prompt.trim()||prompt.length>4000||!['live','demo'].includes(mode)||!Number.isInteger(concurrency)||concurrency<2||concurrency>6||!['canvas','architecture','video','research','website'].includes(useCase))return json(res,400,{error:'Enter a brief, choose a use case and 2–6 builders.'});
        if(['/api/run','/api/compare'].includes(pathname)&&useCase==='video')return json(res,400,{error:'Video requires a reviewed scene plan. Generate a plan, then approve it.'});
        if(pathname==='/api/video/plan')useCase='video';
        if (mode === 'live' && !config.OPENAI_API_KEY?.trim()) {
          return json(res, 400, { error: 'Add OPENAI_API_KEY in .env.local to use live mode.' });
        }
      }
      if(activeRun)return json(res,409,{error:'A session is already running.'});
      if (pathname === '/api/compare' && mode === 'live' && !config.ANTHROPIC_API_KEY?.trim()) {
        return json(res, 400, { error: 'Add ANTHROPIC_API_KEY to .env.local to compare both teams.' });
      }
      activeRun=true;
      const controller=new AbortController();
      const comparing = pathname === '/api/compare';
      const deadline = (phase, minutes) => setTimeout(() =>
        controller.abort(new Error(`${phase} reached the ${minutes}-minute limit.`)), minutes * 60000);
      let timeout = comparing ? deadline('Planning', 12) : deadline('Session', 5);
      const send=event=>{if(!res.destroyed&&!res.writableEnded)res.write(`data: ${JSON.stringify({...event,time:Date.now()})}\n\n`);};
      res.on('close',()=>controller.abort(new Error('Session stopped.')));
      res.writeHead(200,{'Content-Type':'text/event-stream','Connection':'keep-alive','X-Accel-Buffering':'no'});res.flushHeaders();
      const heartbeat=setInterval(()=>{if(!res.destroyed)res.write(': heartbeat\n\n');},10000);
      async function prepare(side) {
        const signal = controller.signal;
        const models = side ? comparison[side] : MODELS;
        const emit = event => send({ ...event, side });
        emit({type:'session',mode,useCase,models});
        const key = side === 'fable' ? config.ANTHROPIC_API_KEY : config.OPENAI_API_KEY;
        const executor = side === 'fable' ? opusProvider : drawProvider;
        if(pathname==='/api/video/plan'){
          emit({type:'phase',phase:'planning'});
          const plan=mode==='demo'?(await delay(demoDelay*6,undefined,{signal}),validateVideoPlan(demoVideoPlan)):await planProvider(prompt,concurrency,{key:config.OPENAI_API_KEY,signal,emit,system:videoPlannerSystem,schema:VIDEO_SCHEMA,validate:validateVideoPlan});
          signal.throwIfAborted();
          emit({type:'proposal',...proposals.add(plan,{prompt,concurrency,mode,useCase})});
          // This route deliberately never invokes the builder or scheduler.
          emit({type:'finished',status:'awaiting-approval',shapes:0});
        }else{
          let plan=approvedPlan;
          if(!plan){
            emit({type:'phase',phase:'planning'});
            const fixture=useCase==='canvas'?canvasPlan:useCase==='research'?researchPlan:useCase==='website'?websitePlan:demoPlan;
            const system=useCase==='canvas'?plannerSystem+' Build the requested artifact on one continuous shared canvas. Assign separate visible components to independent builders, with common coordinates and connection points. Add a final task to join and label their actual outputs.':useCase==='website'?websitePlannerSystem:useCase==='research'?plannerSystem+' This is a research board. Clearly distinguish user-provided evidence, hypotheses, open questions and proposed experiments. No web access is available: never fabricate references, links, measurements or facts. Use legible cards, connections and a synthesis task.':plannerSystem;
            if (mode === 'demo') {
              await delay(demoDelay*6, undefined, {signal});
              plan = structuredClone(fixture);
            } else {
              const planner = side === 'fable' ? fableProvider : planProvider;
              plan = await planner(prompt, concurrency, {key, signal, emit, system, effort:models.plannerEffort});
            }
            signal.throwIfAborted();
          }
          if (side) validatePlan(plan);
          emit({type:'plan',plan,useCase});
          if (side) emit({type:'phase',phase:'waiting'});
          const worker=mode==='demo'?async(task,deps,draw,signal)=>{
            const actions=useCase==='canvas'?canvasActions(task.id):useCase==='video'?videoDemoActions(task,plan):useCase==='research'?researchActions(task.id):useCase==='website'?websiteActions(task.id):demoActions(task.id);
            for(const action of actions){await delay(useCase==='video'||useCase==='website'?demoDelay*2:demoDelay,undefined,{signal});draw(action);}
          }:(task,deps,draw,signal)=>executor(task,deps,draw,{key,signal,emit,plan,prompt,...(useCase==='video'?{system:videoBuilderSystem}:useCase==='website'?{system:websiteBuilderSystem}:{})});
          return async () => {
            signal.throwIfAborted();
            const result=await schedule(plan,{concurrency,worker,emit,signal,...(useCase==='video'?{validate:videoValidator(plan),verifyTask:verifyVideoTask(plan)}:useCase==='website'?{validate:validateWebAction}:{})});
            emit({type:'finished',...result});
          };
        }
      }
      const sides = pathname === '/api/compare' ? Object.keys(comparison) : [undefined];
      try {
        const builds = await Promise.all(sides.map(side => prepare(side).catch(error => {
          controller.abort(side ? new Error(`${side === 'astra' ? 'Astra' : 'Fable'} planning stopped. ${error.message}`) : error);
          throw controller.signal.reason;
        })));
        controller.signal.throwIfAborted();
        // Announce both starts before dispatching any tasks.
        if (comparing) {
          clearTimeout(timeout);
          timeout = deadline('Building', 5);
        }
        const buildStart = Date.now();
        builds.forEach((build, i) => {
          if (build) send({type:'phase', phase:'building', side:sides[i], buildStart});
        });
        await Promise.all(builds.map((build, i) => build?.().catch(error => {
          send({type:'failure', side:sides[i], message:controller.signal.reason?.message || error.message});
        })));
      } catch (error) {
        for (const side of sides) send({type:'failure', side, message:error.message});
      }
      finally{clearTimeout(timeout);clearInterval(heartbeat);activeRun=false;res.end();}
    }catch{if(!res.headersSent)json(res,500,{error:'Local server error.'});else res.end();}
  });
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
  const config=await env();const port=Number(config.PORT||4318);
  createServer().listen(port,'127.0.0.1',()=>console.log(`Parallel Canvas → http://localhost:${port}`));
}
