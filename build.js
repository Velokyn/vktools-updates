// Pages fade and rise into place, and fade out when you leave
(function(){
// Always open at the top unless the link points to a section
if(!location.hash){history.scrollRestoration='manual';scrollTo(0,0);addEventListener('load',function(){scrollTo(0,0)})}
if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;
var css=document.createElement('style'),s='header{animation:appear .9s ease both}'+
'main>*,body>section{animation:appear 1s cubic-bezier(.22,1,.36,1) backwards}';
for(var i=1;i<=9;i++)s+='main>:nth-child('+i+'){animation-delay:'+(i*90)+'ms}';
css.textContent=s+'@keyframes appear{from{opacity:0;translate:0 22px;filter:blur(8px)}}';
document.head.appendChild(css);
var leaving;
addEventListener('click',function(e){
  var a=e.target.closest('a[href]');
  if(!a||e.defaultPrevented||e.button||e.ctrlKey||e.metaKey||e.shiftKey||a.target||a.hasAttribute('download'))return;
  var u=new URL(a.href);
  if(u.origin!==location.origin||u.pathname===location.pathname||!/(\.html|\/)$/.test(u.pathname))return;
  e.preventDefault();
  leaving=document.body.animate([{opacity:1},{opacity:0}],{duration:280,easing:'ease',fill:'forwards'});
  setTimeout(function(){location.href=a.href},290);
});
addEventListener('pageshow',function(e){if(e.persisted&&leaving)leaving.cancel()});
})();
