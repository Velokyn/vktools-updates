// Pages assemble like layers in a timeline, and fold back when you leave
(function(){
if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;
var css=document.createElement('style');css.textContent=
'#build{position:fixed;inset:0;z-index:100;pointer-events:none;display:grid;grid-template-rows:repeat(7,1fr)}'+
'#build i{background:#0f0c09;border-bottom:1px solid #dcbf8a55;position:relative}'+
'#build i::after{content:"";position:absolute;top:18%;bottom:18%;left:var(--l);width:var(--w);background:#dcbf8a22;border:1px solid #dcbf8a88;border-radius:6px}'+
'#build b{position:absolute;left:50%;top:50%;translate:-50% -50%;font:700 clamp(20px,4vw,34px) Cinzel,serif;letter-spacing:.2em;color:#f0e7d6;white-space:nowrap}';
document.head.appendChild(css);
var o=document.createElement('div');o.id='build';
for(var n=0;n<7;n++){var s=document.createElement('i');s.style.setProperty('--l',(n*11+4)%60+'%');s.style.setProperty('--w',18+n*7%25+'%');o.appendChild(s)}
var t=document.createElement('b');t.textContent='VELOKYN';o.appendChild(t);document.body.appendChild(o);
function run(closing){
  o.style.display='grid';
  [].forEach.call(o.querySelectorAll('i'),function(s,i){var off='translateX('+(i%2?101:-101)+'%)';
    s.animate(closing?[{transform:off},{transform:'none'}]:[{transform:'none'},{transform:off}],{duration:420,delay:(closing?0:280)+i*45,easing:'cubic-bezier(.7,0,.2,1)',fill:'both'})});
  t.animate([{opacity:closing?0:1},{opacity:closing?1:0}],{duration:300,delay:closing?250:250,fill:'both'});
}
run(false);
var timer=setTimeout(hide,1100);function hide(){o.style.display='none'}
addEventListener('DOMContentLoaded',function(){
  document.querySelectorAll('main>*').forEach(function(el,i){el.animate([{clipPath:'inset(0 100% 0 0)',translate:'0 30px',filter:'brightness(2.2)'},{clipPath:'inset(-60px)',translate:'0 0',filter:'none'}],{duration:800,delay:550+i*110,easing:'cubic-bezier(.2,.8,.2,1)',fill:'backwards'})});
});
addEventListener('click',function(e){
  var a=e.target.closest('a[href]');
  if(!a||e.defaultPrevented||e.button||e.ctrlKey||e.metaKey||e.shiftKey||a.target||a.hasAttribute('download'))return;
  var u=new URL(a.href);
  if(u.origin!==location.origin||u.pathname===location.pathname||!/(\.html|\/)$/.test(u.pathname))return;
  e.preventDefault();clearTimeout(timer);run(true);setTimeout(function(){location.href=a.href},720);
});
addEventListener('pageshow',function(e){if(e.persisted)hide()});
})();
