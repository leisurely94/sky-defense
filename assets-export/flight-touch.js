// Keep the original physics bounds. The glass on both sides accepts movement.
window.FlightTouch=(()=>{
  const coarse=matchMedia('(pointer:coarse)');
  const supported=()=>coarse.matches||navigator.maxTouchPoints>0;
  const eligible=g=>supported()&&g.mode==='play'&&['normal','developer','rogue'].includes(g.playMode)&&!g.pseudoTrial&&!g.pseudoSample;
  let layout=null,drag=null,ui,stage,full,emp,dial,status,lastHit=0,refresh=0;
  function stop(){
    if(drag){G.pointer=null;drag=null;dial.hidden=true}
  }
  function size(g){
    const v=window.visualViewport;
    const w=Math.round(v?.width||innerWidth),h=Math.round(v?.height||innerHeight);
    const rotated=h>w&&!g.allowPortrait;
    const width=rotated?h:w,height=rotated?w:h;
    const playW=Math.min(width,height*1.6),playH=playW/1.6;
    return {width,height,playW,playH,rotated,left:(width-playW)/2,top:(height-playH)/2};
  }
  function pos(e){
    const r=ui.getBoundingClientRect();
    return layout.rotated?[e.clientY-r.top,r.right-e.clientX]:[e.clientX-r.left,e.clientY-r.top];
  }
  function down(e){
    if(!layout||G.paused||drag||e.target!==ui)return;
    e.preventDefault();ensureAudio();const [x,y]=pos(e);
    const start=onFlightPlane()||isJungleShowcase3D()?pseudoProjectPoint(G.x,G.y):G;
    drag={id:e.pointerId,x,y,tx:start.x,ty:start.y};
    ui.setPointerCapture(e.pointerId);
    dial.hidden=false;dial.style.left=x+'px';dial.style.top=y+'px';
  }
  function move(e){
    if(!drag||e.pointerId!==drag.id||!layout)return;
    const [x,y]=pos(e),k=1152/layout.playW*1.42;
    drag.tx=Math.max(0,Math.min(1152,drag.tx+(x-drag.x)*k));
    drag.ty=Math.max(0,Math.min(720,drag.ty+(y-drag.y)*k));
    drag.x=x;drag.y=y;
    dial.style.left=x+'px';dial.style.top=y+'px';
    G.pointer=playerPointerToWorld({x:drag.tx,y:drag.ty});
  }
  function up(e){
    if(drag?.id===e.pointerId)stop();
  }
  function init(){
    stage=document.querySelector('.stage');
    ui=document.createElement('div');ui.id='flightGlass';
    ui.innerHTML=`<div id="fgReadout">
      <div class="fgBars"><div><b id="fgHp"></b><span id="fgArmor"></span></div><i><u id="fgLife"></u></i><i><u id="fgShield"></u></i></div>
      <div class="fgMid"><b id="fgWave"></b><span id="fgScore"></span></div>
      <div class="fgBars fgEnemy"><div><b id="fgTarget"></b><span id="fgEnemyHp"></span></div><i><u id="fgEnemyLife"></u></i><i><u id="fgEnemyShield"></u></i></div>
      </div><button id="fgPause" aria-label="暂停">Ⅱ</button>
      <button id="fgFull" aria-label="全屏">全屏</button>
      <button id="fgView" aria-label="切换视角">45°</button>
      <button id="fgEmp" aria-label="释放 EMP">EMP</button>
      <div id="fgDial" hidden></div><div id="fgStatus"></div>`;
    document.body.append(ui);
    const by=id=>document.getElementById(id);
    full=by('fgFull');emp=by('fgEmp');dial=by('fgDial');status=by('fgStatus');
    function note(text){status.textContent=text;clearTimeout(note.id);note.id=setTimeout(()=>status.textContent='',2400)}
    ui.addEventListener('pointerdown',down);
    ui.addEventListener('pointermove',move);
    for(const name of ['pointerup','pointercancel','lostpointercapture'])ui.addEventListener(name,up);
    ui.addEventListener('contextmenu',e=>e.preventDefault());
    by('fgPause').onclick=()=>{stop();togglePause()};
    by('fgView').onclick=()=>{stop();toggleJungleShowcase3D()};
    emp.onpointerdown=e=>{e.preventDefault();ensureAudio();if(!G.paused)releaseUlt()};
    full.onclick=async()=>{
      try{
        if(document.fullscreenElement||document.webkitFullscreenElement){
          await (document.exitFullscreen||document.webkitExitFullscreen).call(document);
        }else{
          const root=document.documentElement,request=root.requestFullscreen||root.webkitRequestFullscreen;
          if(!request)throw Error();
          await request.call(root);
        }
      }catch{note('已铺满网页 · 浏览器未开放系统全屏')}
    };
    addEventListener('blur',stop);
    document.addEventListener('visibilitychange',stop);
    note('任意位置滑动控机 · 右下角释放 EMP');
  }
  // The browser can keep a stale landscape layout viewport after the stage
  // is rotated. Pin post-flight dialogs to the *visible* viewport instead.
  // Transformed overflow containers in mobile WebViews can ignore a swipe
  // along physical X. Map that gesture to the card's local scroll axis.
  let swipe=null;
  document.addEventListener('touchstart',e=>{
    swipe=null;
    if(!document.body.classList.contains('result-turned')||e.touches.length!==1)return;
    const card=e.target.closest('.ov>.card');
    if(!card||card.scrollHeight<=card.clientHeight)return;
    const {clientX:x,clientY:y}=e.touches[0];
    swipe={card,x,y,top:card.scrollTop};
  },{passive:true});
  document.addEventListener('touchmove',e=>{
    if(!swipe||e.touches.length!==1)return;
    const dx=e.touches[0].clientX-swipe.x,dy=e.touches[0].clientY-swipe.y;
    if(!swipe.active){
      if(Math.max(Math.abs(dx),Math.abs(dy))<6)return;
      if(Math.abs(dy)>Math.abs(dx)){swipe=null;return}
      swipe.active=true;
    }
    if(e.cancelable)e.preventDefault();
    swipe.card.scrollTop=swipe.top+dx;
  },{passive:false});
  let resultKey='';
  function syncResult(g){
    const active=supported()&&['normal','developer','rogue','story'].includes(g.playMode)
      && (['shop','over','cards'].includes(g.mode)||(g.mode==='play'&&g.paused));
    const m=active?size(g):null;
    const key=m?[g.mode,m.width,m.height,m.rotated].join('/'):'';
    if(resultKey===key)return;
    resultKey=key;
    const b=document.body;
    b.classList.toggle('result-phone',!!m);
    b.classList.toggle('result-turned',!!m?.rotated);
    if(!m)return;
    b.style.setProperty('--result-w',m.width+'px');
    b.style.setProperty('--result-h',m.height+'px');
    if(g.mode==='over'){
      const card=document.querySelector('#ovOver .card');
      if(m.height<=540)for(const d of card.querySelectorAll('details'))d.open=false;
      card.scrollTop=0;
    }
  }
  function sync(g){
    syncResult(g);
    if(!eligible(g)||g.paused){
      if(layout){
        stop();layout=null;document.body.classList.remove('flight-phone','flight-turned','flight-upright');fitStage();
      }
      return null;
    }
    if(!ui)init();
    const m=size(g);
    if(!layout||m.width!==layout.width||m.height!==layout.height||m.rotated!==layout.rotated){
      stop();layout=m;
      const b=document.body;
      b.classList.add('flight-phone');b.classList.toggle('flight-turned',m.rotated);b.classList.toggle('flight-upright',m.height>m.width);
      for(const [key,value] of Object.entries(m))if(typeof value==='number')b.style.setProperty('--fg-'+key,value+'px');
    }
    const now=performance.now();
    if(g.hitFlash>0&&lastHit<=0){
      ui.classList.add('fgDamage');setTimeout(()=>ui.classList.remove('fgDamage'),180);
    }
    lastHit=g.hitFlash;
    if(now>=refresh){
      refresh=now+70;
      const txt=(id,v)=>{const n=document.getElementById(id);if(n.textContent!==v)n.textContent=v};
      txt('fgHp','机体 '+$('hudHpValue').textContent);txt('fgArmor','盾 '+$('hudShieldValue').textContent.split('/')[0]);
      txt('fgTarget',$('enemyHealthLabel').textContent);txt('fgEnemyHp',$('enemyHpValue').textContent);
      txt('fgWave',$('hudWave').textContent);txt('fgScore','零件 '+$('hudScore').textContent);
      for(const [out,src] of [['fgLife','hpBar'],['fgShield','arBar'],['fgEnemyLife','enemyHpBar'],['fgEnemyShield','enemyShieldBar']])$(out).style.width=$(src).style.width;
      const energy=Math.round(100*g.ult/CFG.ult.maxEnergy);
      emp.style.setProperty('--energy',energy+'%');emp.classList.toggle('charged',energy>=100&&g.ultCd<=0);
      txt('fgEmp',g.ultCd>0?Math.ceil(g.ultCd)+'s':'EMP\n'+energy+'%');
      txt('fgView',Skyline.enabled&&!g.showcase3D?(Skyline.real?'3D':'原画'):g.showcase3D?'30°':'2D');
      txt('fgFull',document.fullscreenElement||document.webkitFullscreenElement?'退出':'全屏');
    }
    return layout;
  }
  return {sync,eligible,get layout(){return layout},get dragging(){return !!drag}};
})();
