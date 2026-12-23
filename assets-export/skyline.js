// Skyline — render-only city scene. No gameplay RNG, save or physics writes.
window.Skyline = (() => {
  'use strict';
  const T=window.THREE, W=1152,H=720, flight=145;
  let renderer,scene,camera,city,models,shadow,water,prototype={},pool={},used={},failed=false;
  let bank=0,lastX=576,lastTime=0,heroReady=false,enabled=true;
  try{enabled=localStorage.getItem('skyline45')!=='off'}catch{}
  const eligible=mode=>['normal','developer','rogue'].includes(mode);
  // Metal shell, independently lofted nacelles and an iridescent canopy.
  function jet(kind){
    const boss=kind==='boss',enemy=['light','heavy','boss'].includes(kind);
    const heavy=['heavy','destroyer','megatron','boss'].includes(kind);
    const paint=enemy?0xbc2546:({hornet:0xdf9323,megatron:0xc53f36,xblaster:0x1860a7,wing:0x248698}[kind]||0x166093);
    const shell=enemy?0x983040:0xaebdc9,edge=enemy?0xf89858:0xd9e7ee,steel=0x40516a,carbon=0x142238;
    const core=enemy?0xff5832:0x20deff,parts=[],colors=[],tags=[],normals=[];
    const sectors=kind==='wing'?8:16;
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
    const mat=new T.ShaderMaterial({side:T.DoubleSide,uniforms:{tick:tide,pulse:{value:0}},
      vertexShader:`attribute vec3 paint;attribute float tag;varying vec3 n,v,c,p;varying float t;
      void main(){vec4 q=modelViewMatrix*vec4(position,1.);v=-q.xyz;n=normalMatrix*normal;c=paint;t=tag;p=position;gl_Position=projectionMatrix*q;}`,
      fragmentShader:`varying vec3 n,v,c,p;varying float t;uniform float tick,pulse;
      void main(){
        vec3 N=normalize(n),V=normalize(v);if(dot(N,V)<0.)N=-N;
        vec3 R=reflect(-V,N);
        float edge=pow(1.-abs(dot(N,V)),2.4);
        float key=clamp(dot(N,normalize(vec3(-.4,.56,.8))),0.,1.);
        float stripe=pow(max(0.,1.-abs(R.x+.28*R.y+.31)),16.);
        float hot=pow(max(0.,dot(R,normalize(vec3(.35,.66,.63)))),18.);
        vec3 env=vec3(.38,.78,1.)*stripe+vec3(1.,.55,.29)*hot;
        vec3 metal=c*(.38+key*.80)+env*.54+edge*vec3(.22,.55,.81);
        if(t>.5)metal=vec3(.012,.054,.10)+env*.88+vec3(.05,.49,.74)*edge+vec3(.04,.29,.40)*key*key;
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
  const tide={value:0}, travel={value:0};
  const bend=z=>78*Math.sin(z*Math.PI/900+.25)+27*Math.sin(z*Math.PI/450-.8);
  const radius=z=>163+23*Math.cos(z*Math.PI/450+.9);
  // One draw per district. UVs carry real facade dimensions, so lit floors
  // stay the same size across the stepped, twisted and curved footprints.
  function district(){
    let seed=713;
    const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
    const xyz=[],uv=[],rgb=[],kind=[],lights=[],tints=[];
    const tau=Math.PI*2;
    function quad(a,b,c,d,col,mode=0,u=0,v=0,w=1,h=1){
      const q=new T.Color(col);
      xyz.push(...a,...b,...c,...a,...c,...d);
      uv.push(u,v,u+w,v,u+w,v+h,u,v,u+w,v+h,u,v+h);
      for(let n=0;n<6;n++){rgb.push(q.r,q.g,q.b);kind.push(mode)}
    }
    function lamp(p,color){
      const q=new T.Color(color);lights.push(...p);tints.push(q.r,q.g,q.b);
    }
    function bar(a,b,width,color){
      const dx=b[0]-a[0],dy=b[1]-a[1],len=Math.hypot(dx,dy)||1;
      const nx=-dy*width/len*.5,ny=dx*width/len*.5;
      const side=(p,k)=>[p[0]+nx*k,p[1]+ny*k,p[2]];
      quad(side(a,-1),side(b,-1),side(b,1),side(a,1),color);
    }
    function tower(x,z,r,h,n,twist,color,style,y0=5){
      const start=rand()*tau,skew=.62+rand()*.45,offset=rand()*70;
      function ring(y,f){
        const a=start+twist*(y-y0)/h;
        return Array.from({length:n},(_,i)=>{
          const ang=i*tau/n,xx=Math.cos(ang)*r*f,zz=Math.sin(ang)*r*f*skew;
          return [x+xx*Math.cos(a)-zz*Math.sin(a),y,z+xx*Math.sin(a)+zz*Math.cos(a)];
        });
      }
      let low=ring(y0,1),base=y0;
      const steps=twist?12:style===1?4:1;
      for(let j=1;j<=steps;j++){
        const y=y0+h*j/steps,k=1-(twist?.36:style===1?.46:.04)*j/steps;
        const top=ring(y,k),band=ring(y-1.2,k);
        for(let i=0;i<n;i++){
          const b=(i+1)%n;
          const len=Math.hypot(low[b][0]-low[i][0],low[b][2]-low[i][2]);
          quad(low[i],low[b],top[b],top[i],color,1,offset+i*5,base,len,y-base);
          if(j===steps||style===1||twist&&j%3===0)quad(top[i],top[b],band[b],band[i],color);
          if(j===steps){
            quad(top[i],top[b],[x,y,z],[x,y,z],0x0c192d);
            const rim=ring(y+.15,k*.94);
            quad(top[i],top[b],rim[b],rim[i],(style===1||twist)?color:0x305078);
          }
          if((style===2||twist)&&i%3===0)bar(low[i],top[i],.95,color);
        }
        low=top;base=y;
        if(style===1&&j<steps)low=ring(y,k-.085);
      }
      const roof=y0+h;
      if(h>82){
        const p=[x,roof+r*.55,z];bar([x,roof,z],p,1.4,0x56708b);lamp(p,0xff3459);
        lamp(low[0],color);
      }
      if(h>48){
        const small=ring(roof+.2,.37),upper=ring(roof+5,.37);
        for(let i=0;i<n;i++){let k=(i+1)%n;quad(small[i],small[k],upper[k],upper[i],0x071329);quad(upper[i],upper[k],[x,roof+5,z],[x,roof+5,z],0x263d54)}
      }
    }
    const palette=[0x46a1cf,0x527ab4,0x43749b,0xe68d51,0x5eb7b5,0xa96a99,0x6b8bce];
    for(const s of [-1,1]){
      const river=(z,d,y)=>[bend(z)+s*(radius(z)+d),y,z];
      for(let z=-900;z<900;z+=12){
        const strip=(a,b,y,col,mode=0)=>quad(river(z,a,y),river(z,b,y),river(z+12,b,y),river(z+12,a,y),col,mode,a,z,b-a,12);
        strip(0,1150,3,0x0b1729,2);
        strip(0,3,5,0xb67742);strip(4,6,5,0xffc572);
        strip(11,36,7,0x13223a);strip(12,13,8,0xff8d42);strip(34,35,8,0x68b8de);
        strip(16,19,8,0xf17340,3);strip(28,31,8,0xbfefff,3);
        if(z%36===0)lamp(river(z,5,7),0xff9846);
        if(z%24===0)strip(22,23,8,0xab8754);
        for(const off of [123,236,390]){
          const d=off+21*Math.sin(z*.012+off),end=off+21*Math.sin((z+12)*.012+off);
          quad(river(z,d,5),river(z,d+8,5),river(z+12,end+8,5),river(z+12,end,5),0x57352a);
          quad(river(z,d,6),river(z,d+1.5,6),river(z+12,end+1.5,6),river(z+12,end,6),0xd18042);
          quad(river(z,d+5,6),river(z,d+7,6),river(z+12,end+7,6),river(z+12,end+5,6),0xffb561,3,d,z,2,12);
        }
      }
      for(let row=0;row<23;row++)for(let col=0;col<6;col++){
        const z=-865+row*78+rand()*20,d=75+col*94+rand()*17,x=river(z,d,0)[0];
        if(Math.abs(z+200)<90&&col<2)continue;
        if(Math.abs(z-265)<46&&col<2)continue;
        const r=17+rand()*22,h=10+rand()**1.7*(col?154:78);
        const n=[4,5,6,8,12][Math.floor(rand()*5)];
        tower(x,z,r,h,n,h>105&&rand()<.36?.88:0,palette[Math.floor(rand()*palette.length)],Math.floor(rand()*4));
      }
    }
    // Riverside landmarks: illuminated observation spheres and a twisting crown.
    const px=bend(-205)-radius(-205)-60;
    for(const s of [-1,0,1])bar([px+s*45,3,-205],[px+s*6,137,-205],5,0xb16491);
    bar([px,4,-205],[px,248,-205],4,0xc58ab6);
    for(const [y,r] of [[67,29],[157,22],[204,9]]){
      for(let j=0;j<14;j++){
        const p=(i,k)=>[px+r*Math.cos(i*tau/24)*Math.sin(k*Math.PI/14),y-r*Math.cos(k*Math.PI/14),-205+r*Math.sin(i*tau/24)*Math.sin(k*Math.PI/14)];
        for(let i=0;i<24;i++)quad(p(i,j),p(i+1,j),p(i+1,j+1),p(i,j+1),j===7||j===5?0xffb4c1:j%2?0xe03778:0x58204c);
      }
      lamp([px,y,-205+r],0xff348a);
      for(let i=0;i<16;i++){
        const a=i*tau/16,xx=px+r*Math.cos(a),zz=-205+r*Math.sin(a);
        bar([px,y+r,-205],[xx,y,zz],.74,0x53183e);
        if(i%2===0)lamp([xx,y,zz],0xe51467);
      }
    }
    lamp([px,248,-205],0xff2555);
    tower(px-103,-243,45,155,8,0,0xffbb67,1);
    const tx=bend(-206)+radius(-206)+78;
    tower(tx,-210,49,211,18,1.18,0x43cee9,2);
    tower(tx+94,-238,43,160,5,0,0x8e83ff,1);
    for(const z0 of [-603,255]){
      const p=(x,y,d)=>[bend(z0)+x,y,z0+d+x*.22];
      quad(p(-305,27,-17),p(305,27,-17),p(305,27,17),p(-305,27,17),0x1e293f);
      for(const d of [-16,-7,7,16]){
        const col=d<0?0xff663b:0xffcb77;
        quad(p(-305,28,d),p(305,28,d),p(305,28,d+1.8),p(-305,28,d+1.8),col);
      }
      for(const d of [-16,16]){
        for(let x=-240;x<240;x+=8){
          const height=t=>x<-144||x>=144?112-Math.abs(Math.abs(t)-144)*.78:45+67*(t/144)**2;
          bar(p(x,height(x),d),p(x+8,height(x+8),d),2,0xffbb6c);
          if(x%16===0){bar(p(x,28,d),p(x,height(x),d),.7,0xbc603a);lamp(p(x,29,d),0xff8329)}
        }
        for(const s of [-1,1]){
          bar(p(s*144,0,d),p(s*144,122,d),9,0x642739);
          bar(p(s*144+4,0,d),p(s*144+4,122,d),2,0xff7743);
          lamp(p(s*144,122,d),0xff4833);
        }
      }
    }
    const geom=new T.BufferGeometry();
    for(const [name,arr,n] of [['position',xyz,3],['uv',uv,2],['tone',rgb,3],['kind',kind,1]])geom.setAttribute(name,new T.Float32BufferAttribute(arr,n));
    const mat=new T.ShaderMaterial({side:T.DoubleSide,uniforms:{tick:tide},
      vertexShader:`attribute vec3 tone;attribute float kind;varying vec3 tint;varying float mode;varying vec2 st;varying float depth;
      void main(){st=uv;tint=tone;mode=kind;vec4 v=modelViewMatrix*vec4(position,1.);depth=-v.z;gl_Position=projectionMatrix*v;}`,
      fragmentShader:`varying vec3 tint;varying float mode;varying vec2 st;varying float depth;uniform float tick;
      float hash(vec2 p){vec3 p3=fract(vec3(p.xyx)*.1031);p3+=dot(p3,p3.yzx+33.33);return fract((p3.x+p3.y)*p3.z);}
      void main(){
        vec3 c=tint;
        if(mode>.5&&mode<1.5){
          vec2 u=st*vec2(.36,.26);
          float id=hash(floor(u)),row=hash(vec2(floor(u.y),floor(st.x*.027)));
          vec2 q=fract(u);float win=smoothstep(.08,.22,q.x)*(1.-smoothstep(.78,.98,q.x))*smoothstep(.08,.25,q.y)*(1.-smoothstep(.58,.77,q.y));
          vec3 lamp=mix(tint,vec3(1.,.7,.36),step(.82,id));
          c=vec3(.018,.045,.095)+tint*(.035+.07*row)+lamp*win*(.12+.84*step(.65,id))*(.23+.72*row);
        }else if(mode>1.5&&mode<2.5){
          float g=hash(floor(st*.55));c+=vec3(.44,.21,.085)*pow(g,21.);
          c+=vec3(.09,.17,.32)*.18*hash(floor(st*.11));
        }else if(mode>2.5){c*=.14+.86*pow(.5+.5*sin(st.y*.14+sign(st.x-24.)*tick*4.),6.);}
        gl_FragColor=vec4(mix(c,vec3(.045,.088,.165),smoothstep(740.,1550.,depth)*.78),1.);
      }`});
    const group=new T.Group();group.add(new T.Mesh(geom,mat));
    const pts=new T.BufferGeometry();pts.setAttribute('position',new T.Float32BufferAttribute(lights,3));pts.setAttribute('color',new T.Float32BufferAttribute(tints,3));
    const glow=new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,vertexColors:true,
      vertexShader:`varying vec3 v;void main(){v=color;vec4 p=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*p;gl_PointSize=33500./max(250.,-p.z);}`,
      fragmentShader:`varying vec3 v;void main(){float d=length(gl_PointCoord-.5);gl_FragColor=vec4(v,exp(-d*10.)*.50+exp(-d*46.));}`});
    group.add(new T.Points(pts,glow));return group;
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

    city=new T.Group();const block=district();
    for(const z of [-1800,0,1800]){const part=block.clone();part.position.z=z;city.add(part)}
    scene.add(city);
    water=new T.Mesh(new T.PlaneGeometry(2400,5400),new T.ShaderMaterial({
      uniforms:{tick:tide,shift:travel},
      vertexShader:`varying vec2 st;void main(){st=vec2(position.x,-position.y);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader:`varying vec2 st;uniform float tick,shift;
      float hash(vec2 p){vec3 p3=fract(vec3(p.xyx)*.1031);p3+=dot(p3,p3.yzx+33.33);return fract((p3.x+p3.y)*p3.z);}
      void main(){
        float z=st.y-shift;
        float x=st.x-78.*sin(z*.00349066+.25)-27.*sin(z*.00698132-.8);
        float w=163.+23.*cos(z*.00698132+.9);
        float u=x/w;
        float wave=hash(floor(vec2(x*.25,(z+tick*1.1)*.94)));
        float rip=sin(2.6*z+.036*x+tick+sin(.08*x+tick)*1.6);
        float q=u+.047*rip+.19*(wave-.5);
        vec3 c=vec3(.009,.036,.083)+vec3(.014,.026,.046)*wave;
        vec3 bank=mix(vec3(.98,.18,.38),vec3(.04,.59,.95),smoothstep(-.42,.37,q));
        float side=pow(min(1.,abs(q)),3.);
        float beam=pow(.5+.5*cos(q*47.+sin(z*.033)),4.);
        float gold=exp(-abs(abs(q)-.93)*17.);
        float b1=abs(mod(z-255.-x*.22+900.,1800.)-900.);
        float b2=abs(mod(z+603.-x*.22+900.,1800.)-900.);
        float b=min(b1,b2);
        float bridge=exp(-b*.016)*(.45+.55*cos(32.*q));
        c+=(bank*(.075+.72*beam)*side+vec3(.94,.44,.11)*(gold+bridge))*(.15+.51*wave*wave+.095*rip);
        c+=vec3(.018,.06,.10)*max(0.,.65+.35*rip)*(.25+.30*wave);
        gl_FragColor=vec4(c,1.);}`
    }));
    water.rotation.x=-Math.PI/2;scene.add(water);
    models=new T.Scene();
    shadow=new T.MeshBasicMaterial({color:0x041428,side:T.DoubleSide,transparent:true,opacity:.24,depthWrite:false});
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
  function place(id,x,y,width,yaw,roll=0){
    const i=used[id]||0;used[id]=i+1;
    const {body,shade}=pool[id][i]||allocate(id);
    point.set(2*x/W-1,1-2*y/H,.5).unproject(camera).sub(camera.position);
    point.multiplyScalar((flight-camera.position.y)/point.y).add(camera.position);
    const depth=(camera.position.y-flight+camera.position.z-point.z)*Math.SQRT1_2;
    const scale=width*2*depth*Math.tan(19*Math.PI/180)/H/({boss:170,light:86,heavy:124}[id]||110);
    body.position.copy(point);body.scale.setScalar(scale);
    body.rotation.set(0,yaw,roll,'YXZ');body.visible=true;
    shade.position.set(point.x+25,6,point.z-15);shade.scale.set(scale,.001,scale);
    shade.rotation.y=yaw;shade.visible=true;
    return body;
  }
  // A separate depth pass keeps roof antennas below the flight layer.
  function paint(){
    renderer.autoClear=true;
    renderer.render(scene,camera);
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
    if(button.hidden)return;
    if(!heroReady&&!failed){
      try{
        init();reset();renderer.setSize(960,1200,false);
        camera.aspect=.8;camera.updateProjectionMatrix();
        const plane=place('pilot',576,316,383,-.59,-.32);
        plane.rotation.x=.14;
        place('wing',216,476,100,-.59,-.32);place('wing',920,382,82,-.59,-.32);
        paint();
        el.width=960;el.height=1200;el.getContext('2d').drawImage(renderer.domElement,0,0);
        camera.aspect=W/H;camera.updateProjectionMatrix();heroReady=true;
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
  function draw(g,dx,dy){
    if(!enabled||failed||!eligible(g.playMode)||g.mode!=='play'||g.pseudoSample||g.pseudoTrial||g.showcase3D){hide();return false}
    try{
      init();reset();
      const c=renderer.domElement,ratio=Math.min(1.5,cv.width/W),w=Math.round(W*ratio),h=Math.round(H*ratio);
      if(c.width!==w||c.height!==h)renderer.setSize(w,h,false);
      const rect=cv.getBoundingClientRect(),parent=cv.parentElement.getBoundingClientRect();
      const zoom=Number(cv.parentElement.style.zoom)||1;
      Object.assign(c.style,{display:'block',left:(rect.left-parent.left)/zoom+'px',top:(rect.top-parent.top)/zoom+'px',width:rect.width/zoom+'px',height:rect.height/zoom+'px',transform:'translate('+dx/W*100+'%,'+dy/H*100+'%)'});
      cv.parentElement.classList.add('sky-live');
      panels(rect,g);
      const now=performance.now(),dt=Math.min(.08,(now-lastTime)/1000);
      if(!g.paused)bank+=(Math.max(-.54,Math.min(.54,(lastX-g.x)/Math.max(1,dt*720)))-bank)*(1-Math.exp(-10*dt));
      lastTime=now;lastX=g.x;
      city.position.z=(g.bgScroll*2.6+900)%1800-900;
      tide.value=g.levelTime;travel.value=city.position.z;
      camera.position.x=(g.x-576)*.055;camera.updateMatrixWorld();
      {
        const pilot=place(prototype[g.wallet.aircraft]?g.wallet.aircraft:'pilot',g.x,g.y,101,bank*.16,bank);
        pilot.material.uniforms.pulse.value=g.invuln>0?.5+.5*Math.sin(g.invuln*19):0;
        pilot.rotation.x=.04*Math.sin(g.levelTime*3);
      }
      for(const q of wingPositions())place('wing',q.x,q.y,31,0,bank*.65);
      for(const q of laserWingPositions())place('wing',q.x,q.y,38,0,bank*.65);
      for(const e of g.enemies){
        if(e.dead||e.domain!=='air')continue;
        const heavy=e.r>=24||e.eliteMark||['gunship','elite','bomber'].includes(e.type);
        place(heavy?'heavy':'light',e.x,e.y,Math.max(45,e.r*2.65),-(e.renderAngle??Math.PI),.14*Math.sin(e.x*.01+g.levelTime*2));
      }
      if(g.boss)place('boss',g.boss.x,g.boss.y,Math.min(262,Math.max(183,g.boss.r*2.35)),Math.PI,.075*Math.sin(g.levelTime*2));
      paint();return true;
    }catch(err){failed=true;hide();console.warn('Skyline',err);return false}
  }
  return {draw,menu,hide,toggle,eligible,get available(){return !failed},get enabled(){return enabled&&!failed}};
})();
