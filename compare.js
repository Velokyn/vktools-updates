const $=id=>document.getElementById(id),v=$('clip'),g=$('view').getContext('2d'),N=1080;
function paint(){
  const s=$('split').value/100*N;
  if(v.readyState>1){
    if(s>0)g.drawImage(v,0,0,s,N,0,0,s,N);
    if(s<N)g.drawImage(v,N+s,0,N-s,N,s,0,N-s,N);
    g.fillStyle='#dcbf8a';g.fillRect(s-2,0,4,N);
    $('time').textContent='0:'+String(Math.floor(v.currentTime)).padStart(2,'0');
  }
  requestAnimationFrame(paint);
}
$('view').onpointermove=$('view').onpointerdown=e=>{const r=e.target.getBoundingClientRect();$('split').value=(e.clientX-r.left)/r.width*100};
$('sound').onclick=()=>{v.muted=!v.muted;v.play();$('sound').textContent=v.muted?'Sound on':'Sound off'};
v.play().catch(()=>{});paint();
