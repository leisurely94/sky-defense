// Fog Harbour. All ground geometry is in world units. The camera and district
// roots use a floating origin so long boss fights do not lose precision.
window.buildNightWorld=function(T,environment){
  'use strict';
  const scene=new T.Scene(),period=2400,tau=2*Math.PI,clock={value:0},progress={value:0};
  scene.background=new T.Color(0x0a1b32);
  let seed=4312;
  const rnd=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
  const curve=z=>68*Math.sin(z*tau/period*2+.6)+42*Math.cos(z*tau/period);
  const bank=z=>151+23*Math.sin(z*tau*3/period);
  const road=z=>curve(z)+56*Math.sin(tau*3*z/period-.95);
  const common={tick:clock,envMapCity:environment};
  // Draw the visible sections only. Building windows and panels use physical
  // dimensions, independent of footprint or tower height.
  const surface=new T.ShaderMaterial({side:T.DoubleSide,uniforms:common,
    vertexShader:`
      attribute float materialId;attribute vec3 tint;
      varying vec3 col,world,N;varying vec2 st;varying float mat,depth;
      void main(){col=tint;mat=materialId;st=uv;N=normal;
        world=(modelMatrix*vec4(position,1.)).xyz;
        vec4 v=viewMatrix*vec4(world,1.);depth=-v.z;gl_Position=projectionMatrix*v;}`,
    fragmentShader:`
      uniform sampler2D envMapCity;uniform float tick;
      varying vec3 col,world,N;varying vec2 st;varying float mat,depth;
      float hash(vec2 p){vec3 t=fract(vec3(p.xyx)*.1031);t+=dot(t,t.yzx+33.33);return fract((t.x+t.y)*t.z);}
      float band(float x,float w){return 1.-smoothstep(w,w+.07,abs(x));}
      void main(){
        vec3 v=normalize(cameraPosition-world);
        vec3 n=normalize(N);
        vec3 refl=reflect(-v,n);
        vec3 c=col;
        if(mat<.5){
          vec2 cells=st*vec2(.31,.23),cell=floor(cells),uv=fract(cells);
          float row=hash(vec2(floor(cell.x*.18),cell.y));
          float lamp=hash(cell);
          float mask=band(uv.x-.5,.36)*band(uv.y-.52,.245);
          float floorline=band(uv.y-.1,.025);
          vec2 glass=vec2(.5+.37*refl.x+.13*refl.z,.58+.33*refl.y);
          vec3 city=texture2D(envMapCity,glass+vec2(.006*hash(vec2(cell.x,0.)),0.)).rgb;
          float facet=.5+.5*abs(n.x);
          c=(vec3(.008,.028,.051)+city*vec3(.25,.36,.49))*facet;
          c+=floorline*col*.07;
          vec3 light=mix(col,vec3(1.,.63,.35),step(.87,lamp));
          float emission=step(.61,lamp)*(.14+.76*row);
          c+=light*(emission+.04)*mask+col*.034*row;
          c+=vec3(.015,.041,.064)*pow(1.-abs(dot(n,v)),2.);
        }else if(mat<1.5){
          // Roof decks with drainage seams, ribs and equipment pads.
          vec2 u=st*.15;
          float seam=step(.91,fract(u.x))+step(.96,fract(u.y));
          c=col*(.62+.25*hash(floor(u))-.16*seam);
          c+=vec3(.014,.025,.04)*hash(floor(st*1.8));
        }else if(mat<2.5){
          // Rain-dark viaduct, lanes, pooled light and animated headlights.
          float across=st.x;
          float along=st.y;
          float lane=abs(fract(across/8.)-.5);
          float travel=along+sign(across)*tick*47.;
          float dash=band(lane-.48,.007)*step(.55,fract(along*.085));
          float glint=pow(.5+.5*cos(along*.14),5.);
          float stripe=pow(max(0.,1.-lane*2.),3.);
          float headlights=pow(.5+.5*cos(travel*.12+floor(across/8.)*11.),16.);
          vec3 color=across<0.?vec3(.51,.85,1.):vec3(1.,.135,.054);
          c=vec3(.045,.074,.108)+.17*texture2D(envMapCity,vec2(.5+across*.005,.6+.23*sin(along*.03))).rgb;
          c+=vec3(.22,.28,.36)*dash+vec3(.13,.21,.26)*glint;
          c+=color*stripe*headlights*.74;
          c+=hash(floor(st*2.))*.025;
        }else if(mat<3.5){
          // Holographic advertisement follows the cylindrical facade.
          float a=st.x*.048+sin(st.y*.064+tick*.42)*1.8;
          vec3 hue=mix(vec3(.04,.78,1.),vec3(.93,.08,.62),.5+.5*cos(st.y*.076+a*.4));
          float signal=pow(abs(sin(a+.045*st.y)),12.)+.44*pow(abs(cos(a*2.-st.y*.11)),20.);
          c=hue*(.23+.61*signal)*(.77+.23*sin(st.y*3.));
        }else if(mat<4.5){
          c=col;
        }else if(mat>5.5){
          // Lit street grid between the tower podiums, with rain reflections.
          vec2 grid=abs(fract((st-vec2(26.,0.))/vec2(105.,96.)+.5)-.5)*vec2(105.,96.);
          float d=min(grid.x,grid.y);
          vec2 block=floor(st/vec2(105.,96.));
          vec3 hue=mix(vec3(.04,.55,.9),vec3(.99,.33,.09),hash(block));
          float street=exp(-.13*d);
          float bulbs=pow(.5+.5*cos((st.x+st.y)*.47),8.);
          c=vec3(.012,.029,.057)+texture2D(envMapCity,fract(st*.0015)).rgb*.32;
          c+=hue*(street*.23+exp(-abs(d-4.)*1.2)*(.19+.66*bulbs));
        }else{
          // Animated lane markings along the metro, including a moving train.
          float d=mod(st.y+tick*66.,480.);
          c=vec3(.026,.06,.088);
          if(d<100.)c=mix(vec3(.34,.46,.54),vec3(1.,.79,.49),step(.32,fract(d*.19)));
        }
        float fog=smoothstep(620.,1450.,depth);
        float mist=.14*exp(-max(0.,world.y)*.022);
        c=mix(c,vec3(.065,.16,.245),mist+fog*.64);
        gl_FragColor=vec4(c,1.);
      }`});
  const bulbs=new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,vertexColors:true,
    vertexShader:`attribute float radius;varying vec3 tint;void main(){vec4 v=modelViewMatrix*vec4(position,1.);tint=color;gl_Position=projectionMatrix*v;gl_PointSize=clamp(radius*790./max(200.,-v.z),2.,90.);}`,
    fragmentShader:`varying vec3 tint;void main(){float r=length(gl_PointCoord-.5);gl_FragColor=vec4(tint,exp(-r*10.)*.65+exp(-r*42.));}`});
  const blue=0x60c4ef,white=0xc4eaff,pink=0xf05bab,teal=0x3ec8db,amber=0xffb273;
  const palette=[0x729ccd,0x6a9dbc,0x68bfde,0x97a5cc,0x87cbd2,0xa2a4b0];
  function segment(start,end){
    const root=new T.Group(),pos=[],rgb=[],uv=[],ids=[],lit=[],colors=[],radii=[];
    function lamp(p,col,r=21){
      const q=new T.Color(col);lit.push(...p);colors.push(q.r,q.g,q.b);radii.push(r);
    }
    function quad(a,b,c,d,col,m=4,u=0,v=0,du=1,dv=1){
      const q=new T.Color(col);pos.push(...a,...b,...c,...a,...c,...d);
      uv.push(u,v,u+du,v,u+du,v+dv,u,v,u+du,v+dv,u,v+dv);
      for(let j=0;j<6;j++){ids.push(m);rgb.push(q.r,q.g,q.b)}
    }
    function beam(a,b,w,col){
      const dx=b[0]-a[0],dy=b[1]-a[1],len=Math.hypot(dx,dy)||1;
      const at=(p,t)=>[p[0]-dy*w*t/len,p[1]+dx*w*t/len,p[2]];
      quad(at(a,-.5),at(a,.5),at(b,.5),at(b,-.5),col);
    }
    function tower(x,z,w,h,n,twist,neon,sign){
      const rot=n===4?Math.PI*.25+(rnd()-.5)*.45:rnd()*tau;
      const phase=rnd()*90,ratio=.68+.42*rnd(),glass=palette[Math.floor(rnd()*palette.length)];
      const ring=(t,r=1)=>Array.from({length:n},(_,i)=>{
        const a=rot+tau*i/n+t*twist;
        return [x+w*r*Math.cos(a),3+h*t,z+w*r*ratio*Math.sin(a)]});
      const count=twist?9:sign?5:1;
      let bottom=ring(0);
      for(let j=1;j<=count;j++){
        const k=1-(twist?.29:.04)*j/count;
        const top=ring(j/count,k),inner=ring(j/count,k*.94);
        let offset=phase;
        for(let i=0;i<n;i++){
          const b=(i+1)%n,a=bottom[i],d=top[i],c=top[b];
          const width=Math.hypot(bottom[b][0]-a[0],bottom[b][2]-a[2]);
          quad(a,bottom[b],c,d,glass,sign&&j>=3&&j<=4?3:0,offset,a[1],width,d[1]-a[1]);
          offset+=width;
          if(j===count){
            quad(d,c,[x,d[1],z],[x,d[1],z],0x152941,1,0,0,width,w);
            quad(d,c,inner[b],inner[i],h>120?neon:0x304763);
          }
          if(h>106&&i%3===0)beam(a,d,.82,neon);
        }
        bottom=top;
      }
      const roof=h+3;
      if(h>86){
        const ledge=ring(.72,twist?.81:1),rim=ring(.72,twist?.76:.96);
        for(let i=0;i<n;i++){
          const k=(i+1)%n;
          quad(ledge[i],ledge[k],rim[k],rim[i],neon);
        }
      }
      if(h>66){
        for(let j=-1;j<=1;j++){
          const l=x+j*w*.29;
          quad([l-3,roof+.3,z-9],[l+3,roof+.3,z-9],[l+3,roof+.3,z+9],[l-3,roof+.3,z+9],0x36516a,1,0,0,6,18);
        }
        beam([x,roof,z],[x,roof+16,z],1.5,0x567189);
        lamp([x,roof+17,z],0xff364d,17);
        lamp(bottom[0],neon,28);
      }
    }
    function strip(fn,t,next,y,w,col,mat=2){
      const a=fn(t),b=fn(next);
      const point=(p,s,h)=>[p[0]+s*p[2],y+h,p[1]+s*p[3]];
      const lane=(l,r,h,c,m)=>quad(point(a,l,h),point(a,r,h),point(b,r,h),point(b,l,h),c,m,l,t,r-l,next-t);
      lane(-w,w,0,col,mat);
      for(const s of [-1,1]){
        const k=s*w;
        quad(point(a,k,0),point(b,k,0),point(b,k,-6),point(a,k,-6),0x132237);
        lane(k-.55,k+.55,.65,col,4);
      }
    }
    for(let z=start;z<end;z+=12){
      for(const s of [-1,1]){
        const at=(t,x,y)=>[curve(t)+s*(bank(t)+x),y,t];
        quad(at(z,0,2),at(z,1200,2),at(z+12,1200,2),at(z+12,0,2),0x0c1931,6,0,z,1200,12);
        strip(t=>[curve(t)+s*(bank(t)+15),t,1,0],z,z+12,9,12,s>0?blue:amber);
        if(z%48===0)lamp(at(z,1,10),s>0?teal:amber,26);
      }
      strip(t=>[road(t),t,1,0],z,z+12,45,25,0x72a4be);
      strip(t=>[curve(t)-105+16*Math.cos(t*tau/period*3),t,1,0],z,z+12,67,6,0x667d94,5);
      if(z%48===0){
        for(const s of [-1,1]){
          const x=road(z)+s*24;
          beam([x,45,z],[x,53,z],1,0x445870);lamp([x,54,z],s>0?white:amber,19);
          beam([x-s*9,0,z],[x-s*9,44,z],5,0x142940);
        }
      }
    }
    for(let z=start+48;z<end;z+=96)for(const s of [-1,1])for(let j=0;j<6;j++){
      const x=curve(z)+s*(bank(z)+78+j*105);
      const hero=j===0&&((z===-192&&s<0)||(z===288&&s>0)||(z===-864&&s>0));
      const underBridge=[-960,-240,480,960].some(t=>Math.abs(z-t-x*.22)<67);
      const h=underBridge?15+24*rnd():hero?206:22+rnd()**1.5*(j?196:115);
      tower(x,z+(rnd()-.5)*17,hero?47:31+rnd()*14,h,hero?20:[4,4,6,8,12][Math.floor(rnd()*5)],!hero&&h>142?.85:0,[blue,teal,pink,amber][Math.floor(rnd()*4)],hero);
    }
    // Elevated interchanges, transverse decks and real illuminated gate frames.
    for(const z0 of [-960,-240,480,960]){
      if(z0<start||z0>=end)continue;
      const x0=road(z0);
      for(let x=-720;x<720;x+=16){
        strip(t=>[t,z0+t*.22,0,1],x,x+16,80,14,0x738fae);
        if(x%64===0){beam([x,0,z0+x*.22],[x,79,z0+x*.22],7,0x20314b);lamp([x,82,z0+x*.22+14],white,23)}
      }
      for(const s of [-1,1]){
        const path=t=>{
          const a=t/79;return [x0+s*82+79*Math.cos(a),z0+80*s+92*Math.sin(a),Math.cos(a),Math.sin(a)]};
        for(let j=0;j<52;j++){
          const a=j*tau/52*79;
          strip(path,a,(j+1)*tau/52*79,55,9,0x789ab6);
          if(j%6===0){const [x,z]=path(a);lamp([x,56,z],amber,19);beam([x,0,z],[x,55,z],4,0x182b41)}
        }
      }
      const z=z0+143,c=road(z);
      const arch=[[-46,43],[-46,94],[-28,117],[28,117],[46,94],[46,43]];
      for(let i=1;i<arch.length;i++){
        const pt=(k,d)=>[c+arch[k][0],arch[k][1],z+d];
        beam(pt(i-1,0),pt(i,0),12,0x12243e);
        beam(pt(i-1,1),pt(i,1),2,pink);beam(pt(i-1,8),pt(i,8),1,teal);
        lamp(pt(i,2),pink,36);
      }
    }
    const geo=new T.BufferGeometry();
    for(const [key,a,n] of [['position',pos,3],['materialId',ids,1],['tint',rgb,3],['uv',uv,2]])geo.setAttribute(key,new T.Float32BufferAttribute(a,n));
    geo.computeVertexNormals();root.add(new T.Mesh(geo,surface));
    const dots=new T.BufferGeometry();
    for(const [key,a,n] of [['position',lit,3],['color',colors,3],['radius',radii,1]])dots.setAttribute(key,new T.Float32BufferAttribute(a,n));
    root.add(new T.Points(dots,bulbs));return root;
  }
  const sections=[];
  for(let z=-1200;z<1200;z+=480){
    const tile=segment(z,z+480);sections.push([tile,z+240]);scene.add(tile);
  }
  const river=new T.Mesh(new T.PlaneGeometry(3000,4400),new T.ShaderMaterial({
    uniforms:{...common,dist:progress},
    vertexShader:`varying vec2 st;void main(){st=vec2(position.x,-position.y);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 st;uniform sampler2D envMapCity;uniform float tick,dist;
    void main(){
      float z=st.y-dist;
      float ripple=sin(z*.98+sin(st.x*.23+tick)*1.8+tick*2.)*.005+sin(z*.61+st.x*.08)*.004;
      ripple+=.009*sin(st.x*.09+z*.37+3.*sin(st.x*.067+z*.28+tick));
      vec2 uv=vec2(.5+st.x*.002+ripple,.64+.16*sin(z*.012)+ripple*2.);
      vec3 c=texture2D(envMapCity,uv).rgb*vec3(.28,.48,.61);
      float glint=pow(.5+.5*cos(st.x*.1+z*.004+ripple*49.),6.);
      c+=vec3(.09,.19,.31)*glint*(.6+18.*ripple);
      float bend=68.*sin(z*.005236+.6)+42.*cos(z*.002618);
      float x=st.x-bend+ripple*490.;
      c+=vec3(.56,.052,.255)*exp(-abs(x+102.)*.061)*(.48+21.*ripple);
      c+=vec3(.024,.32,.55)*exp(-abs(x-100.)*.052)*(.6+20.*ripple);
      gl_FragColor=vec4(c+vec3(.006,.02,.05),1.);
    }`
  }));river.rotation.x=-Math.PI/2;scene.add(river);
  return {scene,update(distance,time){
    clock.value=time;progress.value=distance;
    for(const [tile,center] of sections){
      const z=((distance+center+1440)%period+period)%period-1440;
      tile.position.z=z-center;
      tile.visible=z>-1300&&z<670;
    }
  }};
};
