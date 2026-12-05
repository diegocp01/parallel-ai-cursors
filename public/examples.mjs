export const USE_CASES = {
  canvas:{name:'Live canvas',brief:'Make a Japanese woodblock print of Mount Fuji at first light. Have three cursors work together: one cuts a snowcapped mountain and still blue lake, one builds a five-story vermilion pagoda on the far shore, and one prints a flowering cherry branch across the upper left. Once the lake is ready, add two small fishing boats.'},
  architecture:{name:'Architecture example',brief:'Draw a refined architectural floor plan of a single-story courtyard house. Include a living and kitchen wing, two bedrooms, an open garden, furniture, room labels, and dimensions.'},
  video:{name:'Video editing',brief:'Create a 24-second film about turning one idea into something real with a team of AI agents. Four scenes: the spark, a shared plan, parallel creation, and the finished result. Use warm cream, forest green, bold typography, and simple animated diagrams. Write a short voiceover for each scene.'},
  research:{name:'Research board',brief:'Create a research board exploring whether a four-day workweek could work for a small software team. Separate possible benefits, risks, unanswered questions, and a proposed pilot. Label assumptions clearly; do not invent studies or citations.'},
  website:{name:'Website building',brief:'Build a polished landing page for Common Ground, a neighborhood coworking studio. Include a welcoming hero, membership benefits, a simple three-step joining process, and a call to action. Use a warm editorial style with forest green and cream.'},
};

export const demoVideoPlan={title:'An idea, together',summary:'A spark becomes a shared plan. Independent hands bring it to life, then every piece joins into one coherent result.',scenes:[
  {id:'spark',title:'The spark',duration:6,visual:'A single terracotta dot grows into concentric rings. Large serif-like type: One small idea. Warm cream background, forest green text. Reveal the word idea last.',voiceover:'Every great project begins with one small idea.',background:'#f3f0e5',accent:'#b86a4e',transition:'fade'},
  {id:'plan',title:'A shared direction',duration:6,visual:'A central idea branches into three outlined task cards. Draw connecting lines first, then reveal PLAN, MAKE, REFINE. Dark forest background with warm cream lettering.',voiceover:'A shared plan gives every moving piece a direction.',background:'#273e32',accent:'#c4d1a5',transition:'fade'},
  {id:'parallel',title:'Built in parallel',duration:6,visual:'Three columns of small geometric components appear in staggered waves. Label them STORY, DESIGN, BUILD. Terracotta background with cream shapes and dark type.',voiceover:'Independent minds build in parallel, each with a clear purpose.',background:'#b86a4e',accent:'#f3f0e5',transition:'cut'},
  {id:'together',title:'One coherent result',duration:6,visual:'Separate blocks converge into one outlined frame. Large heading: Better, together. Small closing line: One idea. Many minds. Cream background with forest green text.',voiceover:'And the pieces come together into something greater.',background:'#f3f0e5',accent:'#657f55',transition:'fade'},
]};
const txt=(x,y,text,size,fill)=>({type:'text',x,y,text,size,fill,anchor:'start'});
const box=(x,y,width,height,fill,stroke='none',radius=0)=>({type:'rect',x,y,width,height,fill,stroke,radius,strokeWidth:2});
const line=(x,y,x2,y2,stroke)=>({type:'line',x,y,x2,y2,stroke,strokeWidth:2});
export function videoDemoActions(task,plan){
  if(task.kind==='assembly')return plan.scenes.map(s=>({type:'transition',sceneId:s.id,style:s.transition}));
  const s=plan.scenes.find(s=>s.id===task.sceneId),i=plan.scenes.indexOf(s);
  if(task.kind==='captions'){
    const words=s.voiceover.split(/\s+/),mid=Math.ceil(words.length/2);
    return [{type:'caption',sceneId:s.id,start:0,end:s.duration/2,text:words.slice(0,mid).join(' ')},{type:'caption',sceneId:s.id,start:s.duration/2,end:s.duration,text:words.slice(mid).join(' ')}];
  }
  const light=i===1||i===2,ink=light?'#f3f0e5':'#273e32',shape=[];
  shape.push(txt(74,80,`0${i+1}  /  ${s.title.toUpperCase()}`,14,light?'#d9dec9':'#88957d'));
  if(i===0){
    shape.push(txt(74,254,'One small',50,ink),txt(74,318,'idea.',50,ink));
    for(let r=160;r>=40;r-=30)shape.push({type:'circle',x:860,y:285,radius:r,fill:r===40?s.accent:'none',stroke:s.accent,strokeWidth:r===40?0:1.5});
    shape.push(line(74,404,420,404,s.accent),txt(74,443,'The beginning of something bigger.',19,ink));
  }else if(i===1){
    shape.push(txt(74,171,'A shared direction.',46,ink),box(484,225,232,64,'none','#b8c89c',12),txt(552,266,'THE IDEA',19,ink));
    for(let c=0;c<3;c++){const x=128+c*346;shape.push(line(600,289,600,330,s.accent),line(600,330,x+126,330,s.accent),line(x+126,330,x+126,375,s.accent),box(x,375,252,106,'#3b5140','#718668',12),txt(x+50,437,['PLAN','MAKE','REFINE'][c],22,ink));}
  }else if(i===2){
    shape.push(txt(74,161,'Made in parallel.',46,ink));
    for(let c=0;c<3;c++){const x=74+c*364;shape.push(txt(x,233,['STORY','DESIGN','BUILD'][c],14,'#f0d6c5'));for(let r=0;r<3;r++)shape.push(box(x,267+r*70,308-(r%2)*58,42,r===0?'#f3f0e5':'#d79c7d','none',6));}
  }else{
    shape.push(box(720,178,340,300,'none','#9ead8a',6));
    for(let r=0;r<3;r++)for(let c=0;c<3;c++)shape.push(box(742+c*102,200+r*86,88,72,(r+c)%2?'#d4dcc4':s.accent,'none',4));
    shape.push(txt(74,276,'Better,',50,ink),txt(74,338,'together.',50,ink),line(74,393,410,393,s.accent),txt(74,443,'One idea. Many minds.',20,ink));
  }
  return shape.map((shape,n)=>({type:'clip',sceneId:s.id,start:Math.min(n*.09,s.duration*.45),end:s.duration,animation:shape.type==='line'?'draw':shape.type==='circle'?'pop':'rise',shape}));
}

const region=(x,y,width,height)=>({x,y,width,height});
const task=(id,title,dependsOn,region)=>({id,title,dependsOn,region,instructions:title});
export const researchPlan={title:'A shorter working week',summary:'Separate assumptions, risks and open questions before designing a measurable pilot. This example contains hypotheses, not external research.',tasks:[
  task('benefits','Possible benefits',[],region(60,160,340,440)),task('risks','Risks & constraints',[],region(430,160,340,440)),task('questions','Open questions',[],region(800,160,340,440)),task('pilot','Pilot & synthesis',['benefits','risks','questions'],region(60,620,1080,140)),
]};
export function researchActions(id){
  const i=['benefits','risks','questions'].indexOf(id),ink='#374c3b';
  if(i>=0){const x=60+i*370,head=['Possible benefits','Risks & constraints','Open questions'][i],lines=[['More focused work','Hypothesis: fewer meetings','could protect deep work.','Recruiting appeal','Hypothesis: flexibility could','help attract strong candidates.'],['Coverage gaps','Support still needs reliable','coverage across the week.','Compressed workload','The pilot must reduce waste,','not squeeze 40 hours into 32.'],['What counts as success?','Track delivery, quality and','team energy before the pilot.','Who needs coverage?','Map customer demand and','handoffs before changing hours.']][i];
    return [box(x,170,340,420,['#e5ebda','#f0e2d7','#e3e9ed'][i],'#c8d0c0',10),txt(x+24,211,head,21,ink),txt(x+24,239,'ASSUMPTIONS · NOT VERIFIED',9,'#8c9a7f'),...lines.map((text,n)=>txt(x+24,293+n*42,text,n%3===0?15:12,ink))];
  }
  return [txt(60,95,'A shorter working week?',35,ink),txt(60,125,'A board for deciding what to test — not a claim that the evidence is settled.',14,'#8a987d'),box(60,630,1080,115,'#dbe4cc','#9aab88',8),txt(87,670,'PROPOSED PILOT',12,ink),txt(87,704,'Baseline → 6-week trial → Review delivery, customer coverage, and team energy.',20,ink)];
}
export const websitePlan={title:'Common Ground',summary:'A warm coworking landing page. Hero, benefits and joining steps are built independently; the closing invitation follows their finished copy.',tasks:[
  task('hero','Welcome',[],region(0,0,1200,300)),task('benefits','Membership benefits',[],region(0,300,600,300)),task('steps','How it works',[],region(600,300,600,300)),task('invitation','Closing invitation',['hero','benefits','steps'],region(0,600,1200,200)),
]};
export function websiteActions(id){
  const action=(kind,text,detail='')=>({type:'web',kind,text,detail});
  if(id==='hero')return [action('eyebrow','COMMON GROUND / A NEIGHBORHOOD WORKSPACE'),action('title','Good work starts with good company.'),action('body','A light-filled studio for independent minds. Find your focus, meet your neighbors, and make room for what matters.'),action('button','Find your place')];
  if(id==='benefits')return [action('eyebrow','ROOM TO DO YOUR BEST WORK'),action('heading','Everything you need. Space to think.'),action('feature','A desk that feels like yours','Comfortable spaces, natural light, and dependable Wi-Fi.'),action('feature','People worth knowing','A community of makers, builders, and curious neighbors.'),action('feature','A little more flexibility','Choose a rhythm that fits the way you work.')];
  if(id==='steps')return [action('eyebrow','MAKE YOURSELF AT HOME'),action('heading','A fresh start, in three steps.'),action('feature','01 — Come say hello','Explore the studio and see how the space feels.'),action('feature','02 — Find your rhythm','Pick the membership that fits your week.'),action('feature','03 — Bring your next idea','We’ll take care of the coffee and the company.')];
  return [action('heading','Your next chapter has a place.'),action('body','Come for a visit. Stay for the possibilities.'),action('button','Plan a visit'),action('footer','Common Ground · A place to work, together.')];
}
