// Fog Harbour | coordinates below are traced in the 1586 x 992 title illustration.
// Intersect each survey ray with the elevation of the actual deck or roof.
// All geometry is built once. Adjacent spans share the same ends and tangents.
window.buildNightWorld=function(T,environment){
  'use strict';
  const scene=new T.Scene(),tick={value:0},scroll={value:0},period=740;
  const tan=Math.tan(43*Math.PI/360),V=T.Vector3;
  function survey(x,y,h){
    const slope=tan*(1-y/496),k=(530-h)/(1-slope);
    return new V((x-793)*tan*k*Math.SQRT2/496,h,385-k*(1+slope));
  }
  const common={art:environment,tick,scroll};
  const surface=new T.ShaderMaterial({side:T.DoubleSide,uniforms:common,
    vertexShader:`
      attribute vec3 tint;attribute float kind;
      varying vec3 p,n,ink;varying vec2 st;varying float id;
      void main(){
        p=(modelMatrix*vec4(position,1.)).xyz;ink=tint;n=normal;st=uv;id=kind;
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
      }`,
    fragmentShader:`
      uniform sampler2D art;uniform float tick;
      varying vec3 p,n,ink;varying vec2 st;varying float id;
      vec3 plate(vec2 q){return texture2D(art,vec2(q.x/1586.,1.-q.y/992.)).rgb;}
      float line(float a,float w){return 1.-smoothstep(w,w+.13,abs(a));}
      void main(){
        vec3 v=normalize(cameraPosition-p),N=normalize(n);
        vec3 c=ink;
        if(id<.5){
          // Projected photographic finish on glass, rail carriages and LED screens.
          c=plate(st)*ink;
          vec3 r=reflect(-v,N);
          c+=plate(vec2(800.+r.x*425.,310.+r.y*240.))*.105;
        }else if(id<1.5){
          // Wet asphalt. Paint and shoulder strips are in physical lane units.
          float x=st.x,z=st.y,lane=floor(x),d=fract(x)-.5;
          float rain=sin(z*4.3+x*23.)*sin(x*61.+z*.63);
          vec2 q=vec2(714.+d*142.+16.*sin(z*.057+lane*3.),838.+78.*sin(z*.021)+rain*2.);
          c=plate(q)*vec3(.85,.93,.99)+rain*.005;
          c+=vec3(.095,.104,.117)*line((abs(d)-.5)*8.,.055)*step(.65,fract(z/14.));
          c+=vec3(.11,.16,.2)*pow(.5+.5*cos(z*.112),4.)*(.55+.38*rain);
          // Opposing streams, painted roof, glazing, headlamps and reflected beams.
          float s=sign(x),speed=19.+mod(abs(lane)*5.,13.);
          float lengthZ=68.+mod(abs(lane)*7.,25.);
          float car=mod(z-tick*speed*s+17.*lane,lengthZ)-lengthZ*.5;
          float f=car*s,ax=abs(d);
          vec3 light=s>0.?vec3(1.,.048,.038):vec3(1.,.91,.76);
          float streak=exp(-abs(ax-.112)*21.-abs(f+6.)*.09);
          c+=light*streak*(.50+rain*.09);
          if(abs(car)<3.55&&ax<.166){
            c=mix(vec3(.021,.036,.058),vec3(.20,.25,.31),step(.5,fract(lane*.38+floor((z-tick*speed*s+17.*lane)/lengthZ)*.33)));
            if(abs(f+1.35)<.78||abs(f-1.87)<.41)c=vec3(.013,.025,.041);
            if(ax>.136)c+=.095;
            if(f< -2.84&&ax>.066)c=light;
          }
          c+=light*exp(-abs(ax-.11)*8.-abs(f+3.25)*.91)*1.3;
        }else if(id<2.5){
          // Blue-black brushed metal and recessed expansion joints.
          c*=.69+.31*abs(N.y)+.045*sin(st.x*.9);
          c+=vec3(.034,.056,.075)*pow(1.-abs(dot(v,N)),3.);
          c+=.007*sin(st.x*14.)*sin(st.y*21.);
        }else if(id<3.5){
          c=ink*(.68+.32*sin(tick*2.6+p.x*.04));
        }else if(id<4.5){
          c=plate(st)*(1.+.095*sin(st.y*.06+tick*1.4));
          c+=vec3(.014,.061,.082)*sin(st.y*2.1);
        }else{
          c=vec3(.037,.052,.077)+vec3(.105,.14,.17)*step(.81,fract(st.y*.4));
          c+=vec3(.24,.29,.32)*line(abs(st.x)-.63,.062);
        }
        float haze=.36*exp(-max(p.y,0.)*.029)+.46*smoothstep(210.,590.,-p.z);
        haze+=.09*exp(-abs(p.y-24.)*.022)*(.5+.5*sin(p.x*.04+p.z*.033));
        gl_FragColor=vec4(mix(c,vec3(.18,.285,.38),haze),1.);
      }`});
  const bulbs=new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,vertexColors:true,
    vertexShader:`attribute float radius;varying vec3 tint;void main(){vec4 v=modelViewMatrix*vec4(position,1.);tint=color;gl_Position=projectionMatrix*v;gl_PointSize=clamp(radius*900./max(200.,-v.z),2.,115.);}`,
    fragmentShader:`varying vec3 tint;void main(){float r=length(gl_PointCoord-.5);gl_FragColor=vec4(tint,exp(-r*10.)*.65+exp(-r*42.));}`});
  function buildDistrict(kind){
  const root=new T.Group(),pos=[],rgb=[],uv=[],ids=[],lit=[],colors=[],radii=[];
  const deckSamples=[],supports=[];
  const steel=0x192939,black=0x101a2b,edge=0x445465,ice=0x80daff,rose=0xff408e,amber=0xffd5a0;
  const color=new T.Color();
  function lamp(p,c,r=24){
    color.set(c);lit.push(p.x,p.y,p.z);colors.push(color.r,color.g,color.b);radii.push(r);
  }
  function quad(a,b,c,d,col=steel,m=2,u=0,v=0,du=1,dv=1){
    color.set(col);
    for(const p of [a,b,c,a,c,d]){
      pos.push(p.x,p.y,p.z);ids.push(m);
      rgb.push(color.r,color.g,color.b);
    }
    if(Array.isArray(u)){
      for(const j of [0,1,2,0,2,3])uv.push(...u[j]);
    }else uv.push(u,v,u+du,v,u+du,v+dv,u,v,u+du,v+dv,u,v+dv);
  }
  function block(x,y,z,w,h,d,col=steel){
    const a=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([i,j])=>new V(x+w*i,y,z+d*j));
    const b=a.map(p=>new V(p.x,y+h,p.z));
    for(let i=0;i<4;i++){let j=(i+1)%4;quad(a[i],a[j],b[j],b[i],col,2,0,0,w*2,h)}
    quad(...b,w>60?black:col,2,0,0,w*2,d*2);
  }
  const shift=(p,x,y,z)=>new V(p.x+x,p.y+y,p.z+z);
  function pier(p,width){
    const {x,y,z}=p,w=Math.min(7,width*.24);
    block(x,0,z,w+3,4,w+3);block(x,2,z,w,y-7,w,0x2e4052);
    block(x,y-10,z,w*1.6,6,w*1.38,steel);
    for(let side of [-1,1]){
      const xx=x+side*w*.79;
      block(xx,3,z+w+.1,.36,Math.min(y-8,18),.16,0x45687e);
      lamp(new V(xx,5,z+w+1),ice,17);
    }
  }
  // Rail, beams and crash barriers use the same frames as the road deck.
  let railPath;
  function bridge(points,width,lanes,rail=false){
    const path=new T.CatmullRomCurve3(points),len=path.getLength(),count=Math.ceil(len/(kind?9:5));
    if(rail)railPath=path;
    let prev;
    for(let i=0;i<=count;i++){
      const t=i/count,p=path.getPointAt(t),v=path.getTangentAt(t);
      const side=new V(-v.z,0,v.x).normalize();
      if(lanes===3&&(i===0||i===count))side.set(1,0,.055).normalize();
      // The painted six-lane approach flares toward the foreground.
      const approach=lanes===3?Math.min(Math.abs(p.z-main[0].z),Math.abs(p.z-(main[0].z-period))):1e4;
      const spread=1+1.06*Math.exp(-Math.pow(approach/(i<count*.53?134:41),2));
      const at=(x,y)=>shift(p,side.x*x*spread,y,side.z*x*spread);
      if(prev){
        const strip=(l,r,h,k,col,m=2,u=0,du=r-l)=>quad(prev(l,h),prev(r,k),at(r,k),at(l,h),col,m,u,(i-1)*len/count,du,len/count);
        strip(-width,width,0,0,0xffffff,rail?5:1,-lanes,lanes*2);
        strip(-width,width,-5,-5,black);
        for(let s of [-1,1]){
          let x=s*width;
          strip(x,x,-5,1,steel);strip(x,x-s*1.2,1,1,edge);
          strip(x,x,-3.8,-3.36,0x536678);
          strip(x-s*1.56,x-s*1.88,.08,.08,rail?steel:0x9b9b95);
          if(rail)strip(s*2.3,s*2.63,.24,.24,0x8295a6);
          if(i%6===1){
            const q=at(x,1.6);
            lamp(q,rail?ice:amber,rail?12:17);
            block(q.x,q.y-.6,q.z,.34,.64,.44,0xfbd6a9);
          }
        }
      }
      if(i%15===7)supports.push([p,width]);
      deckSamples.push([p,width]);
      prev=at;
    }
  }
  const trace=(h,rows)=>rows.map(([x,y,e=h])=>survey(x,y,e));
  // South approach, sweeping east towards the illuminated gate. Carry the
  // flyover back into the next district with tangent-matched control points.
  const main=trace(111,[[711,992],[724,820],[762,625],[827,474],[924,333],[1065,224],[1199,152]]);
  const first=main[0],last=main[main.length-1];
  const join=shift(first,0,0,-period);
  if(kind===0){
  bridge([...main,shift(last,6,0,-47),new V(195,111,-496),new V(49,111,-451),shift(join,-2,0,34),join],34,3);
  bridge(trace(69,[[-100,210],[330,301],[580,367],[806,429],[1100,475],[1420,539],[1800,620]]),16,2);
  bridge(trace(47,[[328,1015],[465,815],[627,630],[702,495],[657,417],[526,362],[290,300]]),12,1);
  bridge(trace(32,[[1537,612],[1280,569],[1091,601],[939,696],[941,810],[1140,1040]]),11,1);
  bridge(trace(48,[[910,656],[1011,566],[1030,492],[917,402],[703,411],[515,474],[471,548],[546,630],[689,677],[910,656]]),15,1);
  bridge(trace(26,[[1540,545],[1281,499],[1057,410],[978,330],[1096,241],[1327,96]]),12,1);
  bridge(trace(88,[[-460,694],[154,465],[415,356],[648,254],[845,151],[1011,22],[1115,-76]]),10,1,true);
  bridge(trace(56,[[1190,1040],[1072,756],[1081,519],[1159,328],[1253,140]]),19,2);
  }else{
    // Join every district at the surveyed elevation, width and heading.
    const at=(dx,d,h=111)=>shift(first,dx,h-111,-d);
    const bends=[[0,0,0],[118,-80,-95],[-96,-149,-40],[55,126,92],
      [-135,40,130],[25,-22,32],[132,148,30],[-50,-130,-82]][kind-1];
    bridge([first,at(3,55),...bends.map((x,j)=>at(x,184+j*174)),at(-3,686),join],34,3);
    const across=(h,a,b,c,rail=false)=>bridge([at(-740,a,h),at(-280,a,h),at(0,b,h),
      at(280,c,h),at(740,c,h)],rail?9:17,rail?1:2,rail);
    if(kind===1){
      // Cable-stayed crossing over open water.
      for(const d of [211,498]){
        for(const side of [-1,1]){
          const p=at(side*43,d,0);
          block(p.x,0,p.z,4,231,6);lamp(at(side*43,d,232),rose,50);
          for(const dir of [-1,1])for(let j=1;j<=7;j++){
            const a=at(side*43,d,172+7*j),b=at(side*32,d+dir*18*j,112);
            quad(a,b,shift(b,0,1,0),shift(a,0,1,0),j%3?edge:ice,j%3?2:3);
          }
        }
        block(first.x,196,first.z-d,46,6,5);
      }
    }else if(kind===2){
      for(let i=0;i<4;i++)across(55,110+45*i,325+42*i,480+47*i,i===2);
    }else if(kind===3||kind===7){
      // Container port and rail terminal on opposite banks.
      const side=kind===3?1:-1;
      across(62,135,112,150,side<0);
      block(side*258,0,-212,149,9,192);
      for(let j=0;j<6;j++)for(let i=0;i<10;i++){
        const x=side*(141+j*42),z=-51-i*35,h=8+(i*7+j*11)%21;
        block(x,9,z,17,h,12,[steel,0x234459,0x914534,edge][(i+j*j)%4]);
        if(i%3===0)lamp(new V(x,10+h,z),amber,21);
      }
      for(let z of [-84,-230,-362]){
        for(let x of [129,221])block(side*x,9,z,5,104,6,edge);
        block(side*146,113,z,119,7,6,edge);lamp(new V(side*27,119,z),rose,44);
      }
      if(kind===7)across(72,681,590,452);
    }else if(kind===4||kind===8){
      const side=kind===4?-1:1;
      const ring=(x,d,r,h)=>bridge(Array.from({length:17},(_,j)=>
        at(x+r*Math.cos(j*Math.PI/8),d+r*Math.sin(j*Math.PI/8),h)),12,1);
      ring(side*170,371,kind===4?175:129,59);
      if(kind===8)ring(-159,369,126,42);
      across(24,560,384,171,true);
    }else if(kind===5){
      across(42,525,228,139);across(75,216,482,622,true);
    }else{
      across(58,346,364,339,true);
      for(const d of [147,281,415,549])gate(first.x,first.z-d,0,111,73);
    }
  }
  // Leave the clearance envelope of every lower carriageway free of supports.
  for(const [p,width] of supports){
    if(!deckSamples.some(([q,r])=>q.y<p.y && Math.hypot(q.x-p.x,q.z-p.z)<r+7))pier(p,width);
  }
  function gate(x,z,angle,base,span){
    const point=(a,b,d)=>new V(x+Math.cos(angle)*a+Math.sin(angle)*d,base+b,z-Math.sin(angle)*a+Math.cos(angle)*d);
    const arc=[[-1,0],[-1,.84],[-.95,1.06],[-.72,1.34],[-.53,1.44],[.53,1.44],[.72,1.34],[.95,1.06],[1,.84],[1,0]];
    for(let i=1;i<arc.length;i++){
      const at=(j,k,d)=>point(arc[j][0]*(span+k),arc[j][1]*(span+k),d);
      const face=(l,r,a,b,c,m)=>quad(at(i-1,l,a),at(i,l,a),at(i,r,b),at(i-1,r,b),c,m);
      face(-7,7,4,4,steel,2);face(-7,-7,-5,4,black,2);face(7,7,-5,4,edge,2);
      face(-6.8,-6,4.1,4.1,edge,2);face(5,6,4.1,4.1,edge,2);
      face(-5,-4,4.3,4.3,ice,3);face(1.2,3,4.3,4.3,i<3||i>7?ice:rose,3);
      if(i%2===0)lamp(at(i,2,5),i===4||i===6?rose:ice,42);
    }
  }
  if(!kind)gate(last.x,last.z,-.43,104,62);
  const near=survey(1151,400,0);if(!kind)gate(near.x,near.z,-.25,1,76);
  // Steel parapets, services and the original high-rise facade swatches.
  const skins=[
    [[1512,85],[1584,78],[1584,323],[1459,365]],
    [[8,262],[134,215],[175,414],[12,474]],
    [[1416,454],[1507,499],[1435,721],[1341,759]],
    [[12,645],[170,558],[219,811],[12,955]]
  ];
  function tower(x,z,w,d,h,angle,skin,screen=false){
    const at=(a,b,y)=>new V(x+Math.cos(angle)*a+Math.sin(angle)*b,y,z-Math.sin(angle)*a+Math.cos(angle)*b);
    const corners=[[-w,d],[w,d],[w,-d],[-w,-d]];
    const ring=(y,k=1)=>corners.map(([a,b])=>at(a*k,b*k,y));
    const pad=ring(0,1.07),lo=ring(10),hi=ring(h),cap=ring(h+3,1.024);
    for(let i=0;i<4;i++){
      const j=(i+1)%4;
      quad(pad[i],pad[j],lo[j],lo[i],steel);
      const floors=Math.max(1,Math.round(h/146));
      for(let k=0;k<floors;k++){
        const a=ring(10+(h-10)*k/floors),b=ring(10+(h-10)*(k+1)/floors);
        quad(b[i],b[j],a[j],a[i],i%2?0x9ab3c8:0xf7fbff,0,skins[(i+skin)%skins.length]);
      }
      quad(hi[i],hi[j],cap[j],cap[i],edge);
      if(i%2===0)lamp(cap[i],0xff242e,29);
      for(let l=1;l<6;l++){
        const f=l/6,p=lo[i].clone().lerp(lo[j],f),q=hi[i].clone().lerp(hi[j],f);
        quad(p,shift(p,.7,0,.28),shift(q,.7,0,.28),q,steel);
      }
    }
    quad(...cap,0xb7c7d0,0,skin%2?[[2,177],[80,168],[120,209],[6,244]]:[[1408,793],[1521,771],[1581,824],[1474,882]]);
    const service=at(-.17*w,.12*d,h+3);
    block(service.x,h+3,service.z,w*.31,7,d*.28);
    for(let j=-1;j<=(skin%2?0:1);j++){
      const vent=at(.42*w,j*d*.4,h+3);
      block(vent.x,h+3,vent.z,w*.125,4,d*.148,0x293846);
      for(let k=-1;k<=1;k++)block(vent.x+k*w*.07,h+7,vent.z,.56,.45,d*.128,black);
    }
    const beacon=at(-w*.7,d*.7,h+4);
    lamp(beacon,0xff2130,16);
    const mast=at(-w*.58,d*.42,h+3);
    block(mast.x,h+3,mast.z,.67,27,.67);lamp(shift(mast,0,28,0),0xff1437,33);
    if(!screen)return;
    // Curved LED drum. Match the four photographed edges of the cyan ribbon.
    const led=(f,y)=>at(w*(2*f-1),d+1+Math.sin(Math.PI*f)*w*.22,y);
    for(let j=0;j<30;j++){
      const f=j/30,g=(j+1)/30,top=h-14,base=h-146;
      const tex=(t,b)=>[191+176*t+(b?43:0),b?277-48*t*t:61-46*t*t];
      quad(led(f,top),led(g,top),led(g,base),led(f,base),0xffffff,4,[tex(f,0),tex(g,0),tex(g,1),tex(f,1)]);
      for(const y of [top,base])quad(led(f,y),led(g,y),led(g,y+1.5),led(f,y+1.5),edge);
    }
    lamp(led(.5,108),ice,88);
  }
  if(!kind){
  tower(-277,-272,65,46,229,.18,1,true);
  // Narrow office spires and quays on the inside of the approach bend.
  block(-134,0,-395,102,5,83);
  for(let j=0;j<12;j++){
    const x=-227+16*j;
    block(x,5,-319,6,6+(j%3)*4,6,0x1c3244);
    lamp(new V(x,11,-311),j%4===0?ice:amber,20);
  }
  tower(-155,-404,24,28,138,.28,0);
  tower(-81,-391,18,20,94,-.25,2);
  tower(-120,-345,25,20,71,.35,1);
  tower(-209,-425,21,28,107,.24,3);
  tower(-313,-488,32,32,152,-.32,1);
  tower(-259,-512,18,25,88,.2,2);
  tower(385,-459,36,36,139,-.36,1);
  tower(323,-391,21,26,91,-.26,0);
  tower(-339,-104,57,63,172,.32,1);
  tower(-267,122,62,72,184,.49,3);
  tower(-184,183,38,42,118,.42,2);
  tower(299,-59,63,64,233,-.39,0);
  tower(265,104,53,48,202,-.5,2);
  tower(208,176,41,39,134,-.48,0);
  tower(359,-275,43,50,176,-.25,2);
  for(let s of [-1,1])for(let i=0;i<8;i++){
    const z=-506+i*91;
    tower(s*(447+Math.sin(i*72)*18),z,41,39,150+84*Math.cos(i*7+s),s*.29,i%4);
    tower(s*554,z,51,43,192+71*Math.sin(i*33+s),s*.19,(i+1)%4);
  }
  }else{
    const inset=[0,358,399,431,382,333,136,432,355][kind];
    for(const side of [-1,1])for(let j=0;j<7;j++){
      const phase=kind*13+j*37+side*3;
      const z=first.z-55-j*104,x=side*(inset+42+39*Math.cos(phase));
      tower(x,z,34+8*Math.sin(phase),35,133+85*Math.sin(phase*2),.25*Math.cos(phase),j%4);
      if(kind===6||kind===5)tower(x+side*119,z,48,41,180+54*Math.cos(phase),-.18,(j+1)%4);
    }
    if(kind===4)tower(first.x-170,first.z-371,46,48,245,.3,1,true);
    if(kind===8)for(let x of [-159,170])tower(first.x+x,first.z-370,37,34,177,-.2,2);
  }
  const geo=new T.BufferGeometry();
  for(const [key,a,n] of [['position',pos,3],['kind',ids,1],['tint',rgb,3],['uv',uv,2]])geo.setAttribute(key,new T.Float32BufferAttribute(a,n));
  geo.computeVertexNormals();root.add(new T.Mesh(geo,surface));
  const dots=new T.BufferGeometry();
  for(const [key,a,n] of [['position',lit,3],['color',colors,3],['radius',radii,1]])dots.setAttribute(key,new T.Float32BufferAttribute(a,n));
  root.add(new T.Points(dots,bulbs));
  return {root,railPath};
  }
  const districts=Array.from({length:9},(_,i)=>buildDistrict(i));
  const sections=districts.map(d=>d.root);scene.add(...sections);
  // Rotate the order within each trio on subsequent laps. Even across
  // lap boundaries a mesh cannot be needed at two visible positions.
  function districtAt(n){
    const set=Math.floor(((n%9+9)%9)/3);
    return set*3+((n+Math.floor(n/9)*(set+1))%3+3)%3;
  }
  // Separate articulated carriages: roof, windscreen and a photographic window strip.
  const trainGeo=new T.BoxGeometry(7,6,22);
  const carriage=new T.ShaderMaterial({uniforms:common,
    vertexShader:`varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`uniform sampler2D art;varying vec3 p;void main(){
      float u=.5-p.z/22.;
      vec3 c=vec3(.054,.075,.105);
      if(p.y>2.96)c+=vec3(.11,.145,.21)+.06*cos(p.x*2.);
      else if(abs(p.z)>10.96){
        if(p.y>.1)c=vec3(.06,.18,.24);
        if(abs(p.x)>2.05&&p.y<-.95)c=vec3(1.,.83,.57);
      }else{
        vec2 q=vec2(320.+u*49.,397.-u*19.-p.y*2.2);
        c=texture2D(art,vec2(q.x/1586.,1.-q.y/992.)).rgb;
        if(abs(p.y-.3)<1.05&&fract(u*7.)<.65)c=vec3(.99,.76,.44);
      }
      gl_FragColor=vec4(c,1.);
    }`});
  const train=sections.map((tile,i)=>!districts[i].railPath?[]:Array.from({length:7},()=>{
    const car=new T.Mesh(trainGeo,carriage);tile.add(car);return car;
  }));
  const axis=new V(0,0,1);

  // Only the skyline beyond the playable district is a distant matte.
  const skyline=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
    transparent:true,depthTest:true,depthWrite:false,uniforms:{art:environment,pan:{value:0}},
    vertexShader:`varying vec2 st;void main(){st=uv;gl_Position=vec4(position.xy,.994,1.);}`,
    fragmentShader:`uniform sampler2D art;uniform float pan;varying vec2 st;
      void main(){vec2 q=vec2(.477+(st.x-.5)*.405+pan,1.-(1.-st.y)*.55);
        gl_FragColor=vec4(texture2D(art,q).rgb,smoothstep(.78,.954,st.y));}`
  }));
  skyline.frustumCulled=false;skyline.renderOrder=8;scene.add(skyline);
  // Reflect actual viaducts and skyline into a reduced-resolution water pass.
  const target=new T.WebGLRenderTarget(512,288,{depthBuffer:true});
  const mirror=new T.PerspectiveCamera(),vp=new T.Matrix4();
  const river=new T.Mesh(new T.PlaneGeometry(3000,4400),new T.ShaderMaterial({
    uniforms:{...common,dist:scroll,reflectionMap:{value:target.texture},mirrorVP:{value:vp}},
    vertexShader:`uniform mat4 mirrorVP;varying vec4 projected;varying vec2 st;
    void main(){vec4 p=modelMatrix*vec4(position,1.);st=p.xz;projected=mirrorVP*p;gl_Position=projectionMatrix*viewMatrix*p;}`,
    fragmentShader:`varying vec4 projected;varying vec2 st;uniform sampler2D reflectionMap;uniform float tick,dist;
    void main(){
      float z=st.y-dist;
      float ripple=.003*sin(z*1.54+sin(st.x*.21+tick)*2.1+tick*2.)+.002*sin(z*.82+st.x*.35);
      ripple+=.004*sin(st.x*.09+z*.57+3.*sin(st.x*.067+z*.28+tick));
      vec2 uv=projected.xy/projected.w*.5+.5+vec2(ripple*.39,ripple);
      vec3 r=texture2D(reflectionMap,uv).rgb;
      r+=texture2D(reflectionMap,uv+vec2(.001,.009)).rgb*.45;
      vec3 c=vec3(.017,.031,.044)+r*vec3(.29,.35,.39);
      c+=vec3(.017,.031,.043)*(.5+ripple*52.);
      float mist=.5+.28*sin(.028*z+.02*st.x+sin(.044*st.x+tick*.14))+.22*sin(.051*z-.009*st.x-tick*.1);
      c+=vec3(.074,.118,.153)*mist*mist;
      c=mix(c,vec3(.13,.22,.31),smoothstep(180.,620.,-st.y)*.52);
      gl_FragColor=vec4(c,1.);
    }`
  }));river.rotation.x=-Math.PI/2;scene.add(river);
  return {scene,reflect(renderer,camera){
    mirror.position.copy(camera.position);mirror.position.y*=-1;
    mirror.rotation.set(Math.PI/4,0,-camera.rotation.z);
    mirror.projectionMatrix.copy(camera.projectionMatrix);
    mirror.updateMatrixWorld();vp.multiplyMatrices(mirror.projectionMatrix,mirror.matrixWorldInverse);
    skyline.material.uniforms.pan.value=camera.position.x*.00034;
    skyline.visible=river.visible=false;
    renderer.setRenderTarget(target);renderer.render(scene,mirror);
    renderer.setRenderTarget(null);skyline.visible=river.visible=true;
  },update(distance,time){
    tick.value=time;scroll.value=distance;
    const index=Math.floor((distance+period*.5)/period);
    for(const tile of sections)tile.visible=false;
    for(let n=index-1;n<=index+2;n++){
      const i=districtAt(n),tile=sections[i],railPath=districts[i].railPath;
      tile.position.z=distance-n*period;
      tile.visible=tile.position.z<960&&tile.position.z> -1110;
      if(!tile.visible||!railPath)continue;
      const railLength=railPath.getLength();
      for(let j=0;j<train[i].length;j++){
        const car=train[i][j],d=(time*31+railLength*.69)%(railLength+190)-j*23;
        car.visible=d>=0&&d<=railLength;
        if(!car.visible)continue;
        const t=1-d/railLength;
        car.position.copy(railPath.getPointAt(t));car.position.y+=3.45;
        car.quaternion.setFromUnitVectors(axis,railPath.getTangentAt(t).negate());
      }
    }
  }};
};
