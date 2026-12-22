// Drifting keyframe diamonds
const c=document.getElementById('sky'),x=c.getContext('2d');
const d=Array.from({length:70},()=>({x:Math.random(),y:Math.random(),s:1+Math.random()*3,v:.2+Math.random()}));
const still=matchMedia('(prefers-reduced-motion: reduce)').matches;
function draw(t){
  if(c.width!==innerWidth||c.height!==innerHeight){c.width=innerWidth;c.height=innerHeight}
  x.clearRect(0,0,c.width,c.height);x.fillStyle='#e3bd75';
  for(const p of d){const y=((p.y-t*p.v/90000)%1+1)%1*c.height,X=p.x*c.width;
    x.globalAlpha=.15+p.s/8;x.beginPath();x.moveTo(X,y-p.s);x.lineTo(X+p.s,y);x.lineTo(X,y+p.s);x.lineTo(X-p.s,y);x.fill()}
  if(!still)requestAnimationFrame(draw)
}
requestAnimationFrame(draw);
