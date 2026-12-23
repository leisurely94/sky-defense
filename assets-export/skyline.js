// Skyline — render-only city scene. No gameplay RNG, save or physics writes.
window.Skyline = (() => {
  'use strict';
  const T=window.THREE, W=1152,H=720, flight=145;
  let renderer,scene,camera,city,models,shadow,prototype={},pool={},used={},failed=false;
  let bank=0,lastX=576,lastTime=0,heroReady=false,enabled=true;
  try{enabled=localStorage.getItem('skyline45')!=='off'}catch{}
  const eligible=mode=>['normal','developer','rogue'].includes(mode);
  // Metal shell, independently lofted nacelles and an iridescent canopy.
  function jet(kind){
    const boss=kind==='boss',enemy=['light','heavy','boss'].includes(kind);
    const heavy=['heavy','destroyer','megatron','boss'].includes(kind);
    const paint=enemy?0xbc2546:({hornet:0xdf9323,megatron:0xc53f36,xblaster:0x1860a7,wing:0x248698}[kind]||0x166093);
    const shell=enemy?0xd74549:0xaebdc9,edge=enemy?0xf89858:0xd9e7ee,steel=0x40516a,carbon=0x142238;
    const core=enemy?0xff5832:0x20deff,parts=[],colors=[],tags=[],normals=[];
    const sectors=kind==='wing'?8:20;
    function tri(a,b,c,tone,tag=0,ns){
      const q=new T.Color(tone);
      if(!ns){
        const n=new T.Vector3().crossVectors(new T.Vector3().fromArray(b).sub(new T.Vector3().fromArray(a)),new T.Vector3().fromArray(c).sub(new T.Vector3().fromArray(a))).normalize().toArray();
        ns=[n,n,n];
      }
      parts.push(...a,...b,...c);normals.push(...ns[0],...ns[1],...ns[2]);
      for(let i=0;i<3;i++){colors.push(q.r,q.g,q.b);tags.push(tag)}
    }
    function quad(a,b,c,d,col,tag=0){tri(a,b,c,col,tag);tri(a,c,d,col,tag)}
    function loft(x,rows,col,tag=0,n=sectors){
      const ring=(j,i)=>{
        const [z,y,w,h,ox=0]=rows[j],a=i*2*Math.PI/n;
        return [x+ox+w*Math.cos(a),y+h*Math.sin(a),z];
      };
      function normal(j,i){
        const v=a=>new T.Vector3().fromArray(a);
        const du=v(ring(j,i+1)).sub(v(ring(j,i-1)));
        const dv=v(ring(Math.min(rows.length-1,j+1),i)).sub(v(ring(Math.max(0,j-1),i)));
        return du.cross(dv).normalize().toArray();
      }
      for(let j=1;j<rows.length;j++)for(let i=0;i<n;i++){
        const a=ring(j-1,i),b=ring(j-1,i+1),c=ring(j,i+1),d=ring(j,i);
        const na=normal(j-1,i),nb=normal(j-1,i+1),nc=normal(j,i+1),nd=normal(j,i);
        tri(a,b,c,col,tag,[na,nb,nc]);tri(a,c,d,col,tag,[na,nc,nd]);
      }
    }
    const span=boss?83:heavy?61:kind==='light'?43:53;
    for(const s of [-1,1]){
      const P=(x,y,z)=>[s*x,y,z];
      const plate=(points,c,tag=0)=>{
        const v=points.map(([x,y,z])=>P(x,y,z));
        for(let i=2;i<v.length;i++)tri(v[0],v[i-1],v[i],c,tag);
      };
      const tip=heavy?5:21;
      // Cranked leading edge and separate trailing control surfaces.
      const a=P(5,1,-37),b=P(22,1,-9),c=P(span,-2,tip),d=P(span-1,-2,tip+9),e=P(23,2,22),f=P(7,3,30),k=P(18,5,6);
      tri(a,b,k,shell);tri(b,c,k,edge);tri(c,d,k,shell);tri(d,e,k,steel);tri(e,f,k,paint);tri(f,a,k,shell);
      quad(a,b,c,P(7,-3,24),steel);quad(c,d,e,P(7,-3,24),carbon);
      plate([[20,2.1,-8],[span-3,-1.35,tip-2],[span-9,-.2,tip+1],[22,4.5,3]],paint);
      plate([[span,-1.8,tip],[span-1,-1.8,tip+9],[span-5,-.95,tip+7],[span-4,-1,tip-2]],carbon);
      plate([[span,-1.4,tip+1],[span-1,-1.4,tip+7],[span-2,-1.1,tip+5]],core,2);
      plate([[22,3.7,13],[span-6,-.5,tip+5],[span-8,-.35,tip+8],[24,2.5,21]],shell);
      plate([[23,3.8,14],[span-7,-.4,tip+5],[span-8,-.35,tip+5]],carbon);
      plate([[13,1,16],[36,0,39],[35,0,44],[11,2,36]],shell);
      plate([[14,2.1,23],[33,.6,41],[15,2.1,36]],paint);
      plate([[14,4,9],[23,20,31],[23,19,39],[13,4,34]],carbon);
      plate([[14,5,11],[22.5,19,31],[22.5,18,36],[14,5,27]],paint);
      plate([[22,18,29],[23,20,31],[23,19,39],[22,17,37]],edge);
      plate([[16,9,26],[21,16,33],[21,15,34],[16,8,27]],core,2);
      const x=s*13;
      loft(x,[[-26,1,.2,.2,-s*5],[-14,1,5,3,-s*2],[-5,2,7,5],[12,2,7.4,6],[24,2,6,5.6],[32,2,5.5,5]],steel);
      loft(x,[[-20,3,.2,.2,-s*3],[-7,4,5.6,3],[9,5,5.7,4],[24,5,4.8,2],[27,4,4,.2]],shell);
      for(let j=0;j<5;j++){
        const z=5+j*2.8,y=9.25-j*.19;
        plate([[10,y,z],[16,y,z+1],[16,y,z+2.2],[10,y,z+1.4]],carbon);
      }
      for(let j=0;j<4;j++){
        const z=25+j*2.8,r=6.3-j*.32;
        loft(x,[[z,2,r,r],[z+2.7,2,r-.5,r-.5]],j%2?carbon:steel,0,12);
      }
      loft(x,[[36,2,4.9,4.9],[37,2,4.8,4.8],[37.2,2,.05,.05]],core,2);
      loft(x,[[37,2,3.6,3.6],[42,2,2.9,2.9],[54,2,.05,.05]],core,3);
      loft(x,[[37,2,1.8,1.8],[45,2,.1,.1]],0xe4fcff,2);
      if(heavy||kind==='hornet'||kind==='xblaster'){
        const w=span*.69;
        loft(w*s,[[-30,0,.1,.1],[-11,1,4.6,4],[9,1,6,5],[25,1,3,3],[26,1,.1,.1]],steel);
        loft(w*s,[[-24,2,.1,.1],[-8,3,3,3],[12,4,4,2],[19,4,.1,.1]],paint);
        loft(w*s,[[23,1,3,3],[27,1,2,2],[34,1,.1,.1]],core,3);
        if(heavy)loft(w*s,[[-45,0,1.4,1.4],[-19,0,2,2]],edge,0,8);
      }
      if(boss){
        loft(s*25,[[-55,0,.1,.1],[-30,1,9,8],[16,1,11,9],[36,2,6,6],[40,2,.1,.1]],steel);
        for(let j=0;j<8;j++)plate([[21,11,j*4-20],[29,10,j*4-18],[29,10,j*4-16],[21,11,j*4-18]],core,2);
        plate([[19,1,15],[72,0,10],[69,1,19],[43,5,43]],paint);
      }
    }
    loft(0,[[-65,0,.12,.12],[-46,1,3.8,3.1],[-29,2,6.4,5],[-12,2.3,9,7.5],[0,2,11,8],[15,2,9,6],[30,1,5,4],[40,1,.2,.2]],shell);
    loft(0,[[-66,0,.1,.1],[-51,.7,3.1,2.6]],carbon);
    loft(0,[[-40,5,.1,.1],[-30,6,4,3],[-15,8,6.2,5],[-5,9,5.8,5],[8,9,.3,.2]],carbon);
    loft(0,[[-36,6,.1,.1],[-27,7,3.8,3.7],[-16,8,5.1,6.6],[-8,9,4.8,5.7],[2,10,.3,.1]],0x12567d,1);
    loft(0,[[-14,8.5,5.27,6.4],[-12.8,8.6,5.25,6.4]],steel);
    loft(0,[[1,9,.2,.1],[7,9,3.1,1.6],[22,6,3,1.8],[36,2,.1,.1]],paint);
    for(const s of [-1,1])quad([s*6,8,-12],[s*7,8,-10],[s*7,8,14],[s*5,9,7],steel);
    const geom=new T.BufferGeometry();
    for(const [key,arr,n] of [['position',parts,3],['normal',normals,3],['paint',colors,3],['tag',tags,1]])geom.setAttribute(key,new T.Float32BufferAttribute(arr,n));
    const mat=new T.ShaderMaterial({side:T.DoubleSide,uniforms:{tick:tide,pulse:{value:0},cityMap:reflection},
      vertexShader:`attribute vec3 paint;attribute float tag;varying vec3 n,v,c,p;varying float t;
      void main(){vec4 q=modelViewMatrix*vec4(position,1.);v=-q.xyz;n=normalMatrix*normal;c=paint;t=tag;p=position;gl_Position=projectionMatrix*q;}`,
      fragmentShader:`varying vec3 n,v,c,p;varying float t;uniform float tick,pulse;uniform sampler2D cityMap;
      void main(){
        vec3 N=normalize(n),V=normalize(v);if(dot(N,V)<0.)N=-N;
        vec3 R=reflect(-V,N);
        float edge=pow(1.-abs(dot(N,V)),2.4);
        float key=clamp(dot(N,normalize(vec3(-.4,.56,.8))),0.,1.);
        float stripe=pow(max(0.,1.-abs(R.x+.28*R.y+.31)),16.);
        float hot=pow(max(0.,dot(R,normalize(vec3(.35,.66,.63)))),18.);
        vec3 env=vec3(.38,.78,1.)*stripe+vec3(1.,.55,.29)*hot;
        vec3 lights=texture2D(cityMap,clamp(R.xy*.475+.5,.01,.99)).rgb;
        vec2 tile=vec2(abs(p.x)*.143,p.z*.115+abs(p.x)*.068);
        vec2 gap=abs(fract(tile)-.5);
        float seam=smoothstep(.465,.49,max(gap.x,gap.y));
        float plateNoise=fract(sin(dot(floor(tile),vec2(11.19,17.13)))*428.73);
        float panels=(.86+.14*plateNoise-.29*seam);
        vec3 metal=c*(.24+key*.72)*panels+env*.33+edge*vec3(.20,.50,.79)+lights*.34;
        if(t>.5)metal=vec3(.012,.054,.10)+lights*.72+env*.58+vec3(.05,.49,.74)*edge+vec3(.04,.29,.40)*key*key;
        if(t>1.5)metal=c*1.32;
        if(t>2.5){
          float f=clamp((p.z-37.)/17.,0.,1.);
          metal=mix(vec3(.78,.98,1.),c*1.28,smoothstep(0.,.4,f))*(1.-.85*f)*(.92+.08*sin(tick*39.+p.z));
        }
        gl_FragColor=vec4(metal+pulse*vec3(.04,.53,.76)*(.23+edge),1.);}`});
    const body=new T.Mesh(geom,mat);
    if(!enemy&&kind!=='wing'){
      const glow=new T.BufferGeometry();
      glow.setAttribute('position',new T.Float32BufferAttribute([-13,2,40,13,2,40],3));
      const flare=new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,
        vertexShader:`void main(){vec4 p=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*p;gl_PointSize=42000.*length(modelMatrix[0].xyz)/max(100.,-p.z);}`,
        fragmentShader:`void main(){vec2 q=gl_PointCoord-.5;float d=length(q);gl_FragColor=vec4(.05,.64,1.,exp(-d*8.)*.85+exp(-abs(q.y)*90.-abs(q.x)*6.)*.64);}`});
      body.add(new T.Points(glow,flare));
    }
    return body;
  }
  const tide={value:0}, reflection={value:null};
  const plate=window.skylinePlate;
  function syncPoster(){
    if(typeof r153Sync==='function'&&document.getElementById('r153Menu'))r153Sync();
  }
  plate.addEventListener('load',syncPoster,{once:true});
  plate.addEventListener('error',()=>{failed=true;syncPoster()},{once:true});

  // Project the art from the reference camera onto the interchange, river and
  // near facades. Geometry stays fixed as the actual flight camera travels.
  function interchange(){
    const tex=new T.Texture(plate);
    tex.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());
    tex.generateMipmaps=renderer.capabilities.isWebGL2;
    tex.minFilter=tex.generateMipmaps?T.LinearMipmapLinearFilter:T.LinearFilter;
    tex.needsUpdate=true;reflection.value=tex;
    const reference=camera.clone();reference.fov=42;reference.updateProjectionMatrix();reference.updateMatrixWorld();
    const vp=new T.Matrix4().multiplyMatrices(reference.projectionMatrix,reference.matrixWorldInverse);
    const smooth=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t)};
    function surface(u,v){
      const ray=new T.Vector3(u*2-1,1-2*v,.5).unproject(reference).sub(reference.position);
      const deck=1-smooth(.025,.09,Math.abs(v-.28-.20*u));
      const flyover=1-smooth(.055,.18,Math.abs(u-.49-.18*Math.cos(v*5.7)));
      const river=1-smooth(.033,.15,Math.abs(u-.72));
      const near=Math.max(1-smooth(.09,.25,u),smooth(.77,.97,u))*smooth(.32,.9,v);
      const height=-106+32*deck+20*flyover-23*river+136*near;
      return ray.multiplyScalar((height-reference.position.y)/ray.y).add(reference.position);
    }
    const geom=new T.PlaneGeometry(1,1,120,86),pos=geom.attributes.position;
    for(let i=0;i<pos.count;i++){
      const p=surface(geom.attributes.uv.getX(i),1-geom.attributes.uv.getY(i));
      pos.setXYZ(i,p.x,p.y,p.z);
    }
    const mat=new T.ShaderMaterial({side:T.DoubleSide,uniforms:{projector:{value:vp},cityMap:reflection,tick:tide},
      vertexShader:`uniform mat4 projector;varying vec4 projected;
        void main(){projected=projector*vec4(position,1.);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader:`uniform sampler2D cityMap;uniform float tick;varying vec4 projected;
        void main(){
          vec2 uv=projected.xy/projected.w*.5+.5;
          vec3 c=texture2D(cityMap,uv).rgb;
          vec2 screen=(uv-.5)*2.;
          float shade=1.-.17*dot(screen,screen);
          float glass=smoothstep(.12,.33,c.b-c.r);
          c+=glass*.042*sin(uv.y*72.+tick*2.)*vec3(.14,.67,1.);
          gl_FragColor=vec4(c*shade*.92,1.);
        }`});
    scene.add(new T.Mesh(geom,mat));
    // World-space running lights follow individual lanes of the raised road.
    const rows=[
      [[.419,.99],[.422,.787],[.46,.618],[.511,.46],[.545,.354],[.622,.261],[.727,.176]],
      [[.521,.99],[.517,.764],[.525,.631],[.553,.436],[.579,.35],[.656,.254],[.745,.177]],
      [[.236,.832],[.34,.661],[.417,.547],[.451,.423],[.418,.344],[.33,.287]]
    ];
    const paths=rows.map(row=>new T.CatmullRomCurve3(row.map(([u,v])=>surface(u,v).add(new T.Vector3(0,3,0)))));
    const dots=new T.BufferGeometry(),lightPos=new T.BufferAttribute(new Float32Array(24*3),3);
    dots.setAttribute('position',lightPos);
    const colors=[];
    for(let i=0;i<24;i++)colors.push(...(i%3===1?[1,.15,.08]:[.68,.9,1]));
    dots.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    const glow=new T.ShaderMaterial({transparent:true,vertexColors:true,depthWrite:false,blending:T.AdditiveBlending,
      vertexShader:`varying vec3 tint;void main(){tint=color;vec4 p=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*p;gl_PointSize=15800./max(280.,-p.z);}`,
      fragmentShader:`varying vec3 tint;void main(){vec2 d=gl_PointCoord-.5;gl_FragColor=vec4(tint,exp(-length(d)*11.)*.8+exp(-length(d)*35.));}`});
    const cars=new T.Points(dots,glow);cars.frustumCulled=false;scene.add(cars);
    const loc=new T.Vector3();
    return time=>{
      for(let i=0;i<24;i++){
        const lane=i%3,u=(i*.382+time*(.025+.007*(i%4)))%1;
        paths[lane].getPointAt(lane===1?u:1-u,loc);lightPos.setXYZ(i,loc.x,loc.y,loc.z);
      }
      lightPos.needsUpdate=true;
    };
  }
  let real=true,fleet,world,aspectX=1,aspectY=1,flightTime=0,distance=0,camX=0,camZ=0;
  function advance(g,step){
    if(!enabled||g.showcase3D||!real)return;
    flightTime+=step;
    distance+=step*(46+25*(1-g.y/H));
  }
  function init(){
    if(renderer)return;
    renderer=new T.WebGLRenderer({antialias:true,alpha:false,powerPreference:'high-performance'});
    const c=renderer.domElement;c.id='skylineCanvas';c.style.display='none';
    c.addEventListener('webglcontextlost',()=>{failed=true;hide()});
    cv.before(c);
    scene=new T.Scene();scene.background=new T.Color(0x071429);
    camera=new T.PerspectiveCamera(38,W/H,5,2700);
    camera.position.set(0,flight+460,460);camera.rotation.x=-Math.PI/4;
    camera.updateMatrixWorld();

    city=interchange();fleet=buildFleet(T,tide,reflection,()=>{
      heroReady=false;
      if(G.mode==='menu')menu(G.playMode);
    });world=buildNightWorld(T,reflection);world.update(0,0);
    models=new T.Scene();
    shadow=new T.MeshBasicMaterial({color:0x041428,side:T.DoubleSide,transparent:true,opacity:.14,depthWrite:false});
    // Three.js assigns random UUIDs on creation. Warm the pool before a run.
    for(const [id,count] of Object.entries({pilot:1,light:48,heavy:32,boss:1,wing:4,destroyer:1,hornet:1,megatron:1,xblaster:1})){
      prototype[id]=jet(id);pool[id]=[];
      for(let i=0;i<count;i++)allocate(id);
    }
  }
  function allocate(id){
    const body=prototype[id].clone(),shade=new T.Mesh(body.geometry,shadow);
    models.add(body);scene.add(shade);
    const pair={body,shade};pool[id].push(pair);return pair;
  }
  // Intersect each logical screen anchor with the shared horizontal flight plane.
  const point=T?new T.Vector3():null;
  const aim=T?new T.Vector3():null;
  function groundRay(out,x,y){
    out.set((2*x/W-1)*aspectX,(1-2*y/H)*aspectY,.5).unproject(camera).sub(camera.position);
    return out.multiplyScalar((flight-camera.position.y)/out.y).add(camera.position);
  }
  function place(id,x,y,width,yaw,roll=0,skin,target){
    const i=used[id]||0;used[id]=i+1;
    const {body,shade}=pool[id][i]||allocate(id);
    groundRay(point,x,y);
    const mesh=fleet[skin]||prototype[id];
    body.geometry=mesh.geometry;body.material=mesh.material;
    if(target){
      // Unproject a short segment: screen-space heading survives camera roll and foreshortening.
      const dx=target.x-x,dy=target.y-y,d=Math.hypot(dx,dy);
      if(d>.01){
        groundRay(aim,x+dx/d*8,y+dy/d*8);
        yaw=Math.atan2(point.x-aim.x,point.z-aim.z);
      }
    }
    const depth=(camera.position.y-flight+camera.position.z-point.z)*Math.SQRT1_2;
    const scale=width*2*depth*aspectY*Math.tan(camera.fov*Math.PI/360)/H/(fleet[skin]?1:({boss:170,light:86,heavy:124}[id]||110));
    body.position.copy(point);body.scale.setScalar(scale);
    body.rotation.set(0,yaw,roll,'YXZ');body.visible=true;
    shade.geometry=body.geometry;
    shade.position.set(point.x+25,6,point.z-15);shade.scale.set(scale,.001,scale);
    shade.rotation.y=yaw;shade.visible=true;
    return body;
  }
  // A separate depth pass keeps roof antennas below the flight layer.
  function paint(){
    renderer.autoClear=true;
    if(real)world.reflect(renderer,camera);
    renderer.render(real?world.scene:scene,camera);
    renderer.autoClear=false; renderer.clearDepth();
    renderer.render(models,camera);
  }
  function reset(){
    used={};for(const list of Object.values(pool))for(const p of list)p.body.visible=p.shade.visible=false;
  }
  function menu(mode){
    const el=document.getElementById('skyHero'),button=document.getElementById('skySwitch');
    if(!el||!button)return;
    button.hidden=!eligible(mode);el.hidden=true;
    if(button.hidden||(!failed&&!plate.naturalWidth))return;
    if(!heroReady&&!failed){
      try{
        init();reset();renderer.setSize(960,1200,false);
        aspectX=1;camera.fov=38;camera.rotation.z=0;
        camera.position.set(-95,flight+385,385);camera.updateMatrixWorld();city(0);camera.aspect=.8;camera.updateProjectionMatrix();
        const plane=place('pilot',576,316,352,-.59,-.32,'player');
        plane.rotation.x=.14;
        place('wing',216,476,100,-.59,-.32);place('wing',920,382,82,-.59,-.32);
        paint();
        el.width=960;el.height=1200;el.getContext('2d').drawImage(renderer.domElement,0,0);
        camera.position.x=0;camera.updateMatrixWorld();camera.aspect=W/H;camera.updateProjectionMatrix();heroReady=true;
      }catch(err){failed=true;console.warn('Skyline',err)}
    }
    el.hidden=!enabled||failed;
    button.disabled=failed;
    button.textContent=failed?'WebGL 不可用 · 原版':enabled?'✓  45° 夜航 3D   /   切换原版':'原版视角   /   开启夜航 3D';
    if(!el.hidden){
      document.getElementById('r153HeroKicker').textContent='SKYLINE   /   01     +     45°';
      document.getElementById('r153HeroMeta').textContent='雾港夜航   ·   V 切换视角   /   P 暂停';
    }
  }
  let instruments, nextRefresh=0;
  function panels(rect,g){
    if(!instruments){
      instruments=document.createElement('div');
      instruments.id='skyInstruments';
      instruments.innerHTML=`<aside><small>SKYLINE / 45°</small><strong>雾港夜航</strong><hr><small>FIGHTER</small><b></b><small>LOADOUT</small><span></span></aside>
        <aside><small>CONTROLS</small><strong>飞行控制</strong><hr><div>WASD　移动</div><div><kbd>E</kbd> EMP</div><div><kbd>B</kbd> 基地</div><div><kbd>P</kbd> 暂停</div><div><kbd>V</kbd> 视角</div></aside>`;
      document.body.append(instruments);
    }
    const gutter=Math.min(rect.left,innerWidth-rect.right);
    instruments.hidden=gutter<135||rect.height<420||g.paused;
    if(instruments.hidden)return;
    instruments.style.setProperty('--gap',Math.round(gutter/2)+'px');
    if(performance.now()<nextRefresh)return;
    nextRefresh=performance.now()+240;
    instruments.querySelector('b').textContent=aircraftName();
    instruments.querySelector('span').textContent=equippedWeapons().map(k=>CFG.weapons[k].name+'  '+(weaponEffectiveLevel(k)+1)).join('\n');
  }
  function hide(){
    if(instruments)instruments.hidden=true;
    if(renderer&&renderer.domElement.style.display!=='none'){
      renderer.domElement.style.display='none';cv.parentElement.classList.remove('sky-live');
    }
  }
  function toggle(){
    enabled=!enabled;
    try{localStorage.setItem('skyline45',enabled?'on':'off')}catch{}
    if(!enabled)hide();
  }
  let renderedBoss=null;
  function draw(g,dx,dy){
    renderedBoss=null;
    if(!plate.naturalWidth||!enabled||failed||!eligible(g.playMode)||g.mode!=='play'||g.pseudoSample||g.pseudoTrial||g.showcase3D){hide();return false}
    try{
      init();reset();
      const c=renderer.domElement,m=FlightTouch.layout;
      const rect=cv.getBoundingClientRect(),parent=cv.parentElement.getBoundingClientRect();
      const zoom=Number(cv.parentElement.style.zoom)||1;
      const wide=m&&m.width>=m.height;
      const width=wide?m.width:m?m.playW:rect.width/zoom,height=m?m.playH:rect.height/zoom;
      const ratio=m?Math.min(devicePixelRatio,2,1500/width):Math.min(1.5,cv.width/W)*W/width;
      const w=Math.max(1,Math.round(width*ratio)),h=Math.max(1,Math.round(height*ratio));
      if(c.width!==w||c.height!==h)renderer.setSize(w,h,false);
      aspectX=m?m.playW/width:1;
      camera.aspect=width/height;
      camera.fov=real?40:2*Math.atan(Math.tan(19*Math.PI/180)*aspectX)*180/Math.PI;
      camera.updateProjectionMatrix();
      Object.assign(c.style,{display:'block',left:(m?0:(rect.left-parent.left)/zoom)+'px',top:(m?m.top:(rect.top-parent.top)/zoom)+'px',width:width+'px',height:height+'px',transform:'translate('+dx/W*aspectX*100+'%,'+dy/H*100+'%)'});
      cv.parentElement.classList.add('sky-live');
      panels(rect,g);
      const now=performance.now(),dt=Math.min(.08,(now-lastTime)/1000);
      if(!g.paused)bank+=(Math.max(-.54,Math.min(.54,(lastX-g.x)/Math.max(1,dt*720)))-bank)*(1-Math.exp(-10*dt));
      lastTime=now;lastX=g.x;
      if(real){
        const follow=g.paused?0:1-Math.exp(-6*dt);
        camX+=((g.x-576)*.12-bank*16-camX)*follow;
        camZ+=((g.y-590)*.12-camZ)*follow;
        camera.position.set(camX,flight+385,385+camZ);
        camera.rotation.z=bank*.054;
        tide.value=flightTime;world.update(distance,flightTime);
      }else{
        tide.value=g.levelTime;city(g.levelTime);
        camera.rotation.z=0;
        camera.position.z=480-76*Math.min(1,g.bgScroll/560);
        camera.position.x=(g.x-576)*.04;
      }
      camera.updateMatrixWorld();
      const project=real?pseudoProjectPoint:(x,y)=>({x,y,k:1});
      const player=project(g.x,g.y);
      const horizon=real?{x:W/2+pseudoCamX(),y:-1.5*H}:null;
      const id=prototype[g.wallet.aircraft]?g.wallet.aircraft:'pilot';
      const pilot=place(id,player.x,player.y,108*player.k,0,bank*.68,real?(id==='pilot'?'player':id):null,horizon);
      pilot.material.uniforms.pulse.value=g.invuln>0?.5+.5*Math.sin(g.invuln*19):0;
      function escort(q,skin,width){
        const p=project(q.x,q.y);
        place('wing',p.x,p.y,width*p.k,0,bank*.5,real?skin:null,horizon);
      }
      for(const q of wingPositions())escort(q,'wing',36);
      for(const q of laserWingPositions())escort(q,'laserWing',42);
      for(const e of g.enemies){
        if(e.dead||e.domain!=='air')continue;
        const heavy=e.r>=24||e.eliteMark||['gunship','elite','bomber'].includes(e.type);
        const p=project(e.x,e.y);
        const key=(e.skin||e.type).replace(/\d+$/,'');
        const skin=fleet[key]?key:({drone:'scout',elite:'titan'}[key]||e.type);
        let target=player;
        if(e.motion==='cross'||e.motion==='dive'||e.motion==='chase'){
          const angle=e.warning&&e.attackAngle!=null?e.attackAngle:(e.renderAngle??Math.PI)-Math.PI/2;
          target=project(e.x+Math.cos(angle)*8,e.y+Math.sin(angle)*8);
        }
        const width=heavy?Math.max(86,e.r*2.8):Math.max(67,e.r*2.8);
        place(heavy?'heavy':'light',p.x,p.y,width*p.k,-(e.renderAngle??Math.PI),.1*Math.sin(e.x*.01+flightTime*2),real?skin:null,real?target:null);
      }
      if(g.boss&&(!real||bossDomain(g.boss.skin)==="air")){
        const b=g.boss,p=project(b.x,b.y),skin=b.skin||'';
        const key=fleet[skin]?skin:fleet[skin+'C']?skin+'C':'bossWedgeC';
        renderedBoss=b;
        place('boss',p.x,p.y,Math.min(262,Math.max(183,b.r*2.35))*p.k,Math.PI,.05*Math.sin(flightTime*2),real?key:null,real?player:null);
      }
      paint();return true;
    }catch(err){failed=true;hide();console.warn('Skyline',err);return false}
  }
  return {hasBossModel:b=>renderedBoss===b,advance,setReal(value){real=value},get real(){return real},draw,menu,hide,toggle,eligible,get available(){return !failed},get enabled(){return enabled&&!failed}};
})();
