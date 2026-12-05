// A layered woodblock print. Every mark uses the same drawing vocabulary as live workers.
const ink = '#183946';
const polygon = (points, fill) => ({type:'polyline', points:[...points, points[0]], fill, stroke:'none'});
const stroke = (points, color, width=2) => ({type:'polyline', points, fill:'none', stroke:color, strokeWidth:width});
const rect = (x,y,width,height,fill) => ({type:'rect',x,y,width,height,fill,stroke:'none'});
const dot = (x,y,radius,fill) => ({type:'circle',x,y,radius,fill,stroke:'none'});
function random(seed) {
  return () => { seed = (Math.imul(seed,1664525)+1013904223)>>>0; return seed/4294967296; };
}
function mountains() {
  const marks = [rect(0,0,1200,800,'#f7dcc1')];
  // Successive impressions of peach ink across the dawn sky.
  for (let i=0;i<14;i++) {
    const color = [235+i,174+i*3,155+i*3].map(n=>n.toString(16).padStart(2,'0')).join('');
    marks.push(rect(0,i*15,1200,15,'#'+color));
  }
  marks.push(dot(783,208,99,'#e77760'),
    polygon([[0,492],[120,476],[215,446],[294,420],[361,386],[435,347],[507,296],[555,257],[583,224],[605,220],[622,223],[638,216],[654,219],[681,251],[735,297],[803,345],[871,385],[959,426],[1094,466],[1200,479],[1200,520],[0,520]],'#56778d'),
    polygon([[0,492],[215,446],[361,386],[507,296],[583,224],[605,220],[622,223],[592,271],[565,297],[530,329],[496,355],[471,385],[398,420],[336,448],[203,484]],'#8f9caa'),
    polygon([[467,326],[507,296],[555,257],[583,224],[605,220],[622,223],[638,216],[654,219],[681,251],[724,288],[702,278],[681,264],[697,288],[664,260],[680,286],[645,253],[652,271],[636,256],[623,281],[627,256],[609,267],[583,298],[593,273],[564,294],[583,267],[553,285],[518,313],[545,282]],'#fff2d9'));
  const rng=random(51);
  for(let i=0;i<40;i++){
    const t=rng(), y=290+rng()*139, x=607+(t-.5)*(y-218)*2.1, direction=(x-613)/(y-218);
    const h=8+rng()*35;
    marks.push(stroke([[x,y],[x+direction*h*.5-2,y+h*.48],[x+direction*h-5,y+h]],i%3?'#71899a':'#a0a9ae',1+rng()*1.4));
  }
  const ridge=(level,amplitude,color,phase)=>{
    const points=Array.from({length:74},(_,i)=>{const x=i*1200/73;return [x,level+amplitude*Math.sin(x/130+phase)+amplitude*.55*Math.cos(x/64+phase)+3*Math.sin(x/18)];});
    return polygon([[0,530],...points,[1200,530]],color);
  };
  marks.push(ridge(445,20,'#9ba8a6',.4),ridge(469,14,'#708b8c',2.5),ridge(482,11,'#4b7078',1));
  marks.push(rect(0,500,1200,300,'#749ca1'));
  for(let i=0;i<14;i++){
    const rgb=[112-i*3,150-i*3,156-i*3].map(n=>n.toString(16).padStart(2,'0')).join('');
    marks.push(rect(0,530+i*19,1200,19,'#'+rgb));
  }
  for(let i=0;i<54;i++){
    const y=503+rng()*288,x=rng()*1130,w=10+rng()*(y-450)*.4;
    marks.push(stroke([[x,y],[Math.min(1200,x+w*.6),y-1],[Math.min(1200,x+w),y]],i%4?'#9eb4aa':'#e4d7b8',.8+rng()*1.3));
  }
  return marks;
}
function pagoda() {
  const marks=[
    polygon([[560,655],[610,639],[659,631],[701,600],[763,586],[809,559],[885,538],[963,520],[1084,512],[1200,493],[1200,800],[988,800],[927,761],[840,735],[782,704],[668,672]],'#35545b'),
    polygon([[585,650],[677,630],[738,593],[791,587],[857,556],[960,536],[1200,505],[1200,560],[1032,566],[906,597],[834,613],[729,637],[671,646]],'#637466'),
    polygon([[687,647],[739,621],[814,609],[878,583],[957,572],[1038,551],[1200,553],[1200,575],[1070,567],[947,593],[890,592],[810,623]],'#9a856d')
  ];
  const rng=random(93);
  // A procession of windswept pines along the headland.
  for(const [x,y,h] of [[720,623,64],[773,600,48],[806,590,68],[1076,552,89],[1128,548,115],[1154,534,83]]){
    marks.push(stroke([[x,y],[x-2,y-h*.35],[x+4,y-h*.69],[x+1,y-h]],ink,4));
    for(let i=0;i<5;i++){
      const side=i%2?1:-1, top=y-h+i*h*.12, spread=11+i*3+rng()*7;
      marks.push(polygon([[x+3,top+2],[x+side*spread*.55,top-5],[x+side*spread,top-1],[x+side*(spread+5),top+3],[x+side*spread*.55,top+5],[x+4,top+7]],ink));
    }
  }
  const cx=942;
  marks.push(rect(cx-60,515,120,45,'#ae5746'),rect(cx-49,541,98,23,'#5b4d46'));
  for(let tier=0;tier<5;tier++){
    const y=515-tier*48,w=102-tier*13,h=23;
    marks.push(rect(cx-w*.60,y-30,w*1.20,36,'#aa5141'),rect(cx-w*.49,y-25,w*.98,19,'#e7ad7f'));
    for(let k=-2;k<=2;k++)marks.push(rect(cx+k*w*.19-1.7,y-27,3.4,26,ink));
    marks.push(rect(cx-w*.67,y+2,w*1.34,4,'#542f32'),
      polygon([[cx-w,y-16],[cx-w*.81,y-13],[cx-w*.42,y-22],[cx,y-h-26],[cx+w*.41,y-24],[cx+w*.83,y-14],[cx+w,y-19],[cx+w*.92,y-9],[cx+w*.63,y-4],[cx,y-6],[cx-w*.68,y-4],[cx-w*.93,y-9]],ink),
      stroke([[cx-w*.91,y-13],[cx-w*.64,y-10],[cx,y-12],[cx+w*.66,y-10],[cx+w*.92,y-14]],'#719094',2));
  }
  marks.push(stroke([[cx,276],[cx,231]],ink,3),dot(cx,230,3.5,ink));
  for(let i=0;i<7;i++)marks.push(rect(cx-5+i*.4,244+i*4,10-i*.8,1.7,ink));
  marks.push(stroke([[856,570],[904,568],[963,568],[1008,559]],ink,4));
  for(let i=0;i<13;i++){
    const x=790+rng()*390,y=690+(x-790)*.14+rng()*40;
    marks.push(stroke([[x,y],[Math.min(1199,x+8),y-3],[Math.min(1200,x+18),y-2]],'#516a68',2));
  }
  return marks;
}
function blossoms() {
  const marks=[
    polygon([[0,10],[0,103],[35,98],[76,109],[112,123],[152,126],[181,116],[218,120],[253,110],[298,96],[337,75],[295,88],[248,94],[215,103],[180,98],[146,105],[119,100],[74,78],[38,75]],'#503a3c'),
    polygon([[0,53],[16,96],[40,128],[77,157],[111,177],[149,219],[167,252],[193,278],[212,313],[206,287],[183,254],[160,212],[121,164],[85,139],[61,111],[38,79]],'#543d3e'),
    polygon([[0,61],[42,78],[74,85],[116,106],[143,113],[116,108],[85,94],[48,86]],'#98705d')
  ];
  const twigs=[
    [[66,109],[78,74],[97,54],[115,28]],[[105,149],[140,151],[168,136],[200,130]],[[150,210],[179,208],[215,224],[249,222]],
    [[170,235],[164,267],[173,299]],[[194,271],[227,273],[262,260]],[[213,298],[241,306],[266,331]],
    [[157,110],[173,78],[195,66],[211,40]],[[202,108],[229,75],[260,64]],[[248,104],[271,111],[305,105],[337,112]],
    [[283,97],[318,73],[349,66],[385,48]],[[315,85],[355,88],[385,76],[423,82]],[[54,82],[74,48],[81,26]]
  ];
  for(const path of twigs)marks.push(stroke(path,'#674749',2.5));
  const rng=random(76);
  // Individual five-petal impressions have a notch at each petal tip.
  const flower=(x,y,r,turn,color)=>{
    const pts=[];
    for(let k=0;k<5;k++)for(const [a,s] of [[0,.34],[.09,.68],[.22,1],[.38,.98],[.5,.77],[.62,.98],[.78,1],[.91,.67]]){
      const angle=turn+(k+a)*2*Math.PI/5;
      pts.push([x+Math.cos(angle)*r*s,y+Math.sin(angle)*r*s]);
    }
    return polygon(pts,color);
  };
  const colors=['#df887f','#efa294','#fac5ae','#ffe0c2'];
  const tips=twigs.flatMap(p=>[p.at(-1),p.at(-2)]);
  tips.forEach(([cx,cy],i)=>{
    for(let j=0;j<5;j++){
      const x=cx+(rng()-.5)*32,y=cy+(rng()-.5)*30,r=4+rng()*8;
      marks.push(flower(x,y,r,rng()*6,colors[(i+j)%colors.length]));
      if(j===4)marks.push(dot(x,y,1.7,'#a45752'));
    }
  });
  return marks;
}
function boats() {
  const marks=[];
  for(const [x,y,s] of [[385,649,1],[217,567,.47]]){
    const at=(a,b)=>[x+a*s,y+b*s],shape=(pts,c)=>polygon(pts.map(p=>at(...p)),c);
    marks.push(shape([[-70,0],[-45,6],[40,7],[70,-1],[55,11],[28,15],[-39,13],[-59,7]],ink),
      stroke([at(-59,3),at(-30,8),at(34,9),at(60,3)],'#dfa57a',2),
      shape([[-27,3],[-17,-9],[15,-9],[30,4]],'#cab18a'),
      shape([[29,4],[27,-9],[33,-16],[38,-10],[39,3]],ink),
      dot(...at(33,-18),Math.max(1,3.5*s),ink),
      shape([[24,-17],[33,-23],[42,-17]],'#dcb790'),
      stroke([at(34,-8),at(49,0),at(70,24)],ink,1.8));
    for(let j=0;j<5;j++)marks.push(stroke([at(-42+j*5,20+j*3),at(30-j*7,20+j*3)],'#9cb1a5',1.3));
  }
  return marks;
}
const tasks=[
  ['fuji','Mount Fuji','Carve the mountain, sky and lake.',{x:0,y:0,width:1200,height:800},[],mountains],
  ['temple','Pagoda','Build the wooded headland and five pagoda roofs.',{x:540,y:218,width:660,height:582},[],pagoda],
  ['sakura','Cherry blossoms','Print the overhanging branch and petals.',{x:0,y:0,width:450,height:355},[],blossoms],
  ['boats','Fishing boats','Place two boats on the finished lake.',{x:160,y:465,width:330,height:245},['fuji','temple','sakura'],boats],
];
export const canvasPlan={
  title:'First light at Fuji',
  summary:'Three cursors print the landscape, pagoda and cherry blossoms together. The last adds fishing boats on the lake.',
  tasks:tasks.map(([id,title,instructions,region,dependsOn])=>({id,title,instructions,region,dependsOn})),
};
export function canvasActions(id){
  const task=tasks.find(([key])=>key===id);
  return task ? task[5]() : [];
}
