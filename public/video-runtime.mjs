// Pure time-based rendering, shared by the player, scene previews, and WebM export.
export function filmDuration(plan){return plan.scenes.reduce((n,s)=>n+s.duration,0);}
export function sceneAt(plan,time){let offset=0;for(let i=0;i<plan.scenes.length;i++){const scene=plan.scenes[i];if(time<offset+scene.duration||i===plan.scenes.length-1)return {scene,index:i,offset,time:Math.max(0,Math.min(scene.duration-.001,time-offset))};offset+=scene.duration;}}
export function paintShape(ctx,s,progress=1){
  ctx.fillStyle=s.fill&&s.fill!=='none'?s.fill:'transparent';ctx.strokeStyle=s.stroke&&s.stroke!=='none'?s.stroke:'#414c45';ctx.lineWidth=s.strokeWidth??1.5;ctx.lineCap='round';ctx.lineJoin='round';ctx.setLineDash(s.dash?[5,5]:[]);
  const fill=s.fill&&s.fill!=='none',stroke=s.stroke!=='none'&&(s.strokeWidth??1.5)>0;
  ctx.beginPath();
  if(s.type==='rect')ctx.roundRect(s.x,s.y,s.width,s.height,s.radius||0);
  if(s.type==='circle')ctx.arc(s.x,s.y,s.radius,0,Math.PI*2);
  if(s.type==='line'){ctx.moveTo(s.x,s.y);ctx.lineTo(s.x+(s.x2-s.x)*progress,s.y+(s.y2-s.y)*progress);}
  if(s.type==='polyline'){s.points.forEach((p,i)=>i?ctx.lineTo(...p):ctx.moveTo(...p));}
  if(s.type==='text'){ctx.font=`${s.size>=35?'500':'400'} ${s.size||13}px ${s.size>=35?'Georgia':'Arial'}, sans-serif`;ctx.textAlign=({middle:'center',end:'right'})[s.anchor]||'left';ctx.fillStyle=s.fill&&s.fill!=='none'?s.fill:'#414c45';ctx.fillText(s.text,s.x,s.y);return;}
  if(fill)ctx.fill();if(stroke)ctx.stroke();
}
export function renderScene(ctx,scene,actions,time,{all=false,captions=true}={}){
  const {width,height}=ctx.canvas;ctx.save();ctx.scale(width/1200,height/675);ctx.fillStyle=scene.background;ctx.fillRect(0,0,1200,675);
  for(const a of actions){if(a.type!=='clip'||a.sceneId!==scene.id||(!all&&(time<a.start||time>=a.end)))continue;
    const p=all?1:Math.min(1,Math.max(0,(time-a.start)/.65)),ease=1-Math.pow(1-p,3),shape=a.shape;
    ctx.save();if(a.animation!=='none')ctx.globalAlpha=p;
    if(a.animation==='rise')ctx.translate(0,(1-ease)*26);
    if(a.animation==='pop'){const x=shape.x??600,y=shape.y??330,scale=.7+.3*ease;ctx.translate(x,y);ctx.scale(scale,scale);ctx.translate(-x,-y);}
    paintShape(ctx,shape,a.animation==='draw'?ease:1);ctx.restore();
  }
  if(captions){const caption=actions.find(a=>a.type==='caption'&&a.sceneId===scene.id&&time>=a.start&&time<a.end);
    if(caption){ctx.font='22px Arial, sans-serif';ctx.textAlign='center';const words=caption.text.split(/\s+/),lines=[];let line='';for(const word of words){const candidate=line?line+' '+word:word;if(ctx.measureText(candidate).width>1000&&line){lines.push(line);line=word;}else line=candidate;}if(line)lines.push(line);
      const h=lines.length*29+20;ctx.fillStyle='#17241bdc';ctx.beginPath();ctx.roundRect(70,652-h,1060,h,8);ctx.fill();ctx.fillStyle='#fffdf2';lines.forEach((line,i)=>ctx.fillText(line,600,652-h+31+i*29));
    }
  }
  ctx.restore();
}
export function renderFilm(ctx,plan,actions,time){
  const current=sceneAt(plan,time);renderScene(ctx,current.scene,actions,current.time);
  if(current.scene.transition==='fade'&&current.time<.35){ctx.save();ctx.globalAlpha=1-current.time/.35;ctx.fillStyle=current.scene.background;ctx.fillRect(0,0,ctx.canvas.width,ctx.canvas.height);ctx.restore();}
  return current;
}
