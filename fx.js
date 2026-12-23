// The VK Tools mouse effects, shared by the new pages
(function(){
if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;
var add=function(id,tag){var e=document.createElement(tag||'div');e.id=id;document.body.appendChild(e);return e};
add('spot');
var cv=add('bg','canvas'),cx=cv.getContext('2d'),P=[],mx=-999,my=-999,W,H;
function size(){W=cv.width=innerWidth;H=cv.height=innerHeight;var n=Math.round(Math.min(90,W*H/16000));while(P.length<n)P.push({x:Math.random()*W,y:Math.random()*H,vx:(Math.random()-.5)*.25,vy:(Math.random()-.5)*.25,r:Math.random()*1.4+.5});P.length=n}
size();addEventListener('resize',size);
(function draw(){cx.clearRect(0,0,W,H);
for(var i=0;i<P.length;i++){var a=P[i];a.x+=a.vx;a.y+=a.vy;if(a.x<0||a.x>W)a.vx*=-1;if(a.y<0||a.y>H)a.vy*=-1;
var dx=a.x-mx,dy=a.y-my,d=dx*dx+dy*dy;if(d<22500&&d>1){var f=(1-d/22500)*.6;a.x+=dx/Math.sqrt(d)*f;a.y+=dy/Math.sqrt(d)*f}
cx.fillStyle='rgba(220,191,138,.55)';cx.beginPath();cx.arc(a.x,a.y,a.r,0,6.3);cx.fill();
for(var j=i+1;j<P.length;j++){var b=P[j],q=(a.x-b.x)**2+(a.y-b.y)**2;if(q<12100)line(a,b.x,b.y,.16*(1-q/12100))}
if(d<32400)line(a,mx,my,.35*(1-d/32400))}
requestAnimationFrame(draw)})();
function line(a,x,y,o){cx.strokeStyle='rgba(220,191,138,'+o+')';cx.beginPath();cx.moveTo(a.x,a.y);cx.lineTo(x,y);cx.stroke()}
var h=document.querySelector('h1');
if(h){var t=h.textContent;h.setAttribute('aria-label',t);h.textContent='';var i=0;t.split(' ').forEach(function(w,n){if(n)h.append(' ');var word=document.createElement('span');word.style.whiteSpace='nowrap';[...w].forEach(function(c){var s=document.createElement('span');s.className='ch';s.style.setProperty('--i',i++);s.textContent=c;word.appendChild(s)});h.appendChild(word)})}
var c=matchMedia('(pointer:fine)').matches?add('cur'):null,px=0,py=0;
addEventListener('mousemove',function(e){mx=e.clientX;my=e.clientY;document.documentElement.style.setProperty('--sx',mx+'px');document.documentElement.style.setProperty('--sy',my+'px');if(c){c.style.opacity=1;c.classList.toggle('big',!!e.target.closest('a,button,canvas,label'))}});
if(!c)return;
(function f(){px+=(mx-px)*.2;py+=(my-py)*.2;c.style.transform='translate('+px+'px,'+py+'px)';requestAnimationFrame(f)})();
document.querySelectorAll('.btn').forEach(function(b){b.onmousemove=function(e){var r=b.getBoundingClientRect();b.style.transform='translate('+(e.clientX-r.left-r.width/2)*.22+'px,'+(e.clientY-r.top-r.height/2)*.32+'px)'};b.onmouseleave=function(){b.style.transform=''}});
document.querySelectorAll('.tilt').forEach(function(el){el.onmousemove=function(e){var r=el.getBoundingClientRect(),x=(e.clientX-r.left)/r.width-.5,y=(e.clientY-r.top)/r.height-.5;el.style.setProperty('--mx',(e.clientX-r.left)+'px');el.style.setProperty('--my',(e.clientY-r.top)+'px');el.style.transform='perspective(900px) rotateX('+(-y*7)+'deg) rotateY('+(x*9)+'deg)'};el.onmouseleave=function(){el.style.transform=''}});
})();
// Smooth scrolling, same as the VK Tools page
if(!matchMedia('(prefers-reduced-motion: reduce)').matches){var ls=document.createElement('script');ls.src='https://cdn.jsdelivr.net/npm/lenis@1.1.20/dist/lenis.min.js';
ls.onload=function(){var L=new Lenis({lerp:.07,wheelMultiplier:.85,anchors:true});(function raf(t){L.raf(t);requestAnimationFrame(raf)})(0)};document.body.appendChild(ls)}
// Scroll progress bar
var pr=document.createElement('div');pr.id='prog';document.body.appendChild(pr);
addEventListener('scroll',function(){var m=document.documentElement.scrollHeight-innerHeight;pr.style.transform='scaleX('+(m>0?scrollY/m:0)+')'},{passive:true});
