const $=id=>document.getElementById(id),v=$('clip'),g=$('view').getContext('2d');
function paint(){
  const s=$('split').value/100*720;
  if(v.readyState>1){
    if(s>0)g.drawImage(v,0,0,s,720,0,0,s,720);
    if(s<720)g.drawImage(v,720+s,0,720-s,720,s,0,720-s,720);
    g.fillStyle='#e3bd75';g.fillRect(s-1.5,0,3,720);
  }
  requestAnimationFrame(paint);
}
$('view').onpointermove=$('view').onpointerdown=e=>{const r=e.target.getBoundingClientRect();$('split').value=(e.clientX-r.left)/r.width*100};
$('sound').onclick=()=>{v.muted=!v.muted;v.play();$('sound').textContent=v.muted?'Turn sound on':'Turn sound off'};
v.play().catch(()=>{});paint();
