import test from 'node:test';
import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import { schedule, validatePlan, validateAction, readSSE, ActionParser } from '../lib/core.mjs';
import { planLive, drawLive } from '../lib/providers.mjs';
import { demoPlan, demoActions } from '../public/demo.mjs';
import { createServer } from '../server.mjs';

const shape = {type:'line',x:10,y:10,x2:50,y2:50};
const task = (id,dependsOn=[])=>({id,title:id,instructions:`Draw ${id}`,dependsOn,region:{x:0,y:0,width:100,height:100}});
const plan = tasks=>({title:'Test',summary:'Test scene',tasks});
const sse = events => new Response(events.map(e=>`data: ${JSON.stringify(e)}\n\n`).join(''),{headers:{'Content-Type':'text/event-stream'}});

test('scheduler overlaps independent calls, respects limit, and passes completed dependency geometry',async()=>{
  const p=plan([task('a'),task('b'),task('c',['a']),task('d',['b','c'])]);
  let active=0,peak=0;const done=new Set(),events=[];
  const result=await schedule(p,{concurrency:2,signal:new AbortController().signal,emit:e=>events.push(e),worker:async(t,deps,draw)=>{
    active++;peak=Math.max(peak,active);
    for(const id of t.dependsOn){assert.ok(done.has(id));assert.equal(deps.find(d=>d.id===id).shapes.length,1);}
    await delay(t.id==='a'?15:30);draw(shape);done.add(t.id);active--;
  }});
  assert.equal(peak,2);assert.equal(result.status,'complete');assert.equal(result.shapes,4);
  assert.ok(events.findIndex(e=>e.id==='b'&&e.status==='running')<events.findIndex(e=>e.id==='a'&&e.status==='done'));
});

test('failed layer is rolled back, dependents block, independent work completes',async()=>{
  const events=[];
  const result=await schedule(plan([task('a'),task('b'),task('c',['a']),task('d',['c'])]),{
    concurrency:3,signal:new AbortController().signal,emit:e=>events.push(e),worker:async(t,deps,draw)=>{draw(shape);if(t.id==='a')throw new Error('Disconnected');},
  });
  assert.equal(result.status,'partial');assert.equal(result.shapes,1);
  assert.ok(events.some(e=>e.type==='rollback'&&e.taskId==='a'));
  for(const id of ['c','d'])assert.ok(events.some(e=>e.id===id&&e.status==='blocked'));
  assert.ok(events.some(e=>e.id==='b'&&e.status==='done'));
});

test('cancellation aborts every running worker and does not launch dependents',async()=>{
  const c=new AbortController();const started=[],stopped=[];
  const pending=schedule(plan([task('a'),task('b'),task('c',['a'])]),{concurrency:2,signal:c.signal,emit:()=>{},worker:async(t,deps,draw,signal)=>{
    started.push(t.id);try{await delay(1000,undefined,{signal});}finally{stopped.push(t.id);}
  }});
  await delay(10);c.abort(new Error('Stop'));await assert.rejects(pending);assert.deepEqual(started,['a','b']);assert.equal(stopped.length,2);
});

test('invalid DAGs and out-of-canvas regions cannot dispatch work',()=>{
  assert.throws(()=>validatePlan(plan([task('a',['b']),task('b',['a'])])),/cycle/);
  assert.throws(()=>validatePlan(plan([task('a'),task('a')])),/duplicate/);
  assert.throws(()=>validatePlan(plan([task('a'),task('b',['missing'])])),/dependencies/);
  const p=plan([task('a'),task('b')]);p.tasks[0].region.width=1300;assert.throws(()=>validatePlan(p),/outside/);
});

test('drawing validation rejects executable colors, unsupported nodes and invalid geometry',()=>{
  assert.throws(()=>validateAction({...shape,stroke:'url(https://example.com)'}));
  assert.throws(()=>validateAction({type:'script',text:'alert(1)'}));
  assert.throws(()=>validateAction({type:'rect',x:1190,y:5,width:100,height:100}));
  assert.throws(()=>validateAction({type:'circle',x:5,y:5,radius:10}));
  assert.throws(()=>validateAction({...shape,x:NaN}));
  const clean=validateAction({...shape,onclick:'dangerous',id:'overwrite'});assert.equal(clean.onclick,undefined);assert.equal(clean.id,undefined);
});

test('every demo primitive passes production validation',()=>{
  validatePlan(demoPlan);let count=0;for(const t of demoPlan.tasks)for(const action of demoActions(t.id)){validateAction(action);count++;}assert.ok(count>150);
});

test('stream parser handles byte-split UTF-8, CRLF, heartbeat, and no trailing separator',async()=>{
  const bytes=new TextEncoder().encode(': heartbeat\r\n\r\ndata: {"text":"café ↗"}\r\n\r\ndata: {"done":true}');
  const stream=new ReadableStream({start(c){for(const b of bytes)c.enqueue(Uint8Array.of(b));c.close();}});
  const events=[];for await(const e of readSSE(stream))events.push(e);assert.deepEqual(events,[{text:'café ↗'},{done:true}]);
});

test('action parser emits complete lines immediately and accepts the final unterminated line',()=>{
  const actions=[],parser=new ActionParser(a=>actions.push(a));const one=JSON.stringify(shape);
  parser.push(one.slice(0,12));assert.equal(actions.length,0);parser.push(one.slice(12)+'\n'+one);assert.equal(actions.length,1);parser.finish();assert.equal(actions.length,2);
  assert.throws(()=>new ActionParser(()=>{}).push('```json\n'));
});

test('OpenAI request preserves exact model/tier and streams actions before completion',async()=>{
  const events=[],actions=[];let request;
  await drawLive(task('a'),[],a=>actions.push(a),{key:'test-key',signal:new AbortController().signal,plan:demoPlan,prompt:'test',emit:e=>events.push(e),fetchImpl:async(url,options)=>{
    assert.equal(url,'https://api.openai.com/v1/responses');request=JSON.parse(options.body);
    return sse([{type:'response.output_text.delta',delta:JSON.stringify(shape)+'\n'},{type:'response.completed',response:{status:'completed',service_tier:'ultrafast',usage:{total_tokens:24}}}]);
  }});
  assert.equal(request.model,'gpt-6.2-sol');assert.equal(request.service_tier,'ultrafast');assert.equal(request.reasoning.effort,'low');assert.equal(request.stream,true);assert.equal(request.store,false);assert.equal(actions.length,1);assert.equal(events[0].total_tokens,24);
});

test('truncated OpenAI stream fails even after a complete drawing action',async()=>{
  await assert.rejects(drawLive(task('a'),[],()=>{},{key:'test',signal:new AbortController().signal,emit:()=>{},plan:demoPlan,prompt:'test',fetchImpl:async()=>sse([{type:'response.output_text.delta',delta:JSON.stringify(shape)+'\n'}])}),/disconnected/);
});

test('Astra uses OpenAI structured outputs with low effort', async () => {
  const expected = plan([task('a'), task('b')]);
  const result = await planLive('test', 2, {
    key: 'fixture', emit: () => {},
    fetchImpl: async (url, options) => {
      assert.equal(url, 'https://api.openai.com/v1/responses');
      assert.equal(options.headers.Authorization, 'Bearer fixture');
      const body = JSON.parse(options.body);
      assert.equal(body.model, 'gpt-6.2-astra');
      assert.equal(body.reasoning.effort, 'low');
      assert.equal(body.service_tier, undefined);
      assert.equal(body.text.format.type, 'json_schema');
      assert.equal(body.text.format.strict, true);
      return sse([
        { type: 'response.output_text.delta', delta: JSON.stringify(expected) },
        { type: 'response.completed', response: { status: 'completed' } },
      ]);
    },
  });
  assert.deepEqual(result, expected);
});

test('truncated planner output cannot launch builders', async () => {
  await assert.rejects(planLive('test', 2, {
    key: 'test', emit: () => {},
    fetchImpl: async () => sse([
      { type: 'response.output_text.delta', delta: JSON.stringify(demoPlan) },
      { type: 'response.incomplete' },
    ]),
  }), /truncated/);
});

test('provider errors do not echo request bodies or credentials',async()=>{
  await assert.rejects(drawLive(task('a'),[],()=>{},{key:'secret-test',signal:new AbortController().signal,emit:()=>{},plan:demoPlan,prompt:'test',fetchImpl:async()=>new Response('secret-test',{status:401})}),e=>e.message.includes('401')&&!e.message.includes('secret-test'));
});

test('HTTP server serves only allowlisted assets and blocks foreign origins',async t=>{
  const server=createServer();await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));t.after(()=>new Promise(resolve=>server.close(resolve)));const base=`http://127.0.0.1:${server.address().port}`;
  assert.equal((await fetch(base)).status,200);assert.equal((await fetch(base+'/.env.local')).status,404);
  const config=await (await fetch(base+'/api/config')).json();assert.deepEqual(Object.keys(config.credentials).sort(),['openai']);assert.equal(typeof config.credentials.openai,'boolean');
  assert.equal((await fetch(base+'/api/run',{method:'POST',headers:{origin:'https://evil.example','content-type':'application/json'},body:'{}'})).status,403);
  assert.equal((await fetch(base+'/api/run',{method:'POST',headers:{'content-type':'application/json'},body:'{"prompt":"test","concurrency":99}'})).status,400);
});
