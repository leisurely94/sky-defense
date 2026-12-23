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
          float emission=step(.56,lamp)*(.09+.52*row);
          float mullion=band(uv.x-.5,.435);
          c+=city*vec3(.28,.33,.39)*mullion;
          c+=col*.09*floorline*step(.83,fract(cell.y/6.));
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
          float row=floor(across/8.);
          float travel=along+sign(across)*tick*(28.+4.*mod(abs(row),3.));
          float dash=band(lane-.48,.007)*step(.55,fract(along*.085));
          float glint=pow(.5+.5*cos(along*.131),4.);
          float spec=texture2D(envMapCity,vec2(.5+across*.011,.53+.31*sin(along*.016))).r;
          c=vec3(.043,.065,.087)+vec3(.16,.18,.21)*dash;
          c+=vec3(.22,.31,.43)*(spec*.8+glint*.43)*(.55+.45*hash(floor(st*vec2(4.,.4))));
          c+=vec3(.46,.33,.16)*band(across,.24);
          float spacing=42.+mod(abs(row),3.)*6.;
          float z=mod(travel+row*17.,spacing)-spacing*.5;
          float x=lane*8.;
          float front=z*sign(across);
          vec3 lamps=across>0.?vec3(.78,.91,1.):vec3(1.,.089,.028);
          c+=lamps*exp(-abs(x-1.27)*1.52-abs(front+5.)*.115)*.68;
          if(x<1.83&&abs(z)<3.7){
            c=vec3(.082,.12,.16)+vec3(.14,.17,.19)*step(.82,hash(vec2(row,floor((travel+row*17.)/spacing))));
            if(abs(front+.9)<1.05)c=vec3(.022,.052,.088);
            if(abs(front)>2.9&&x>.68)c=front<0.?lamps:vec3(.33,.12,.09);
          }
          c+=lamps*exp(-abs(x-1.22)*1.5-abs(front+3.48)*.95);
          c+=hash(floor(st*2.))*.017;
        }else if(mat<3.5){
          // Holographic advertisement follows the cylindrical facade.
          float a=st.x*.048+sin(st.y*.064+tick*.42)*1.8;
          vec3 hue=mix(vec3(.04,.78,1.),vec3(.93,.08,.62),.5+.5*cos(st.y*.076+a*.4));
          float signal=pow(abs(sin(a+.045*st.y)),12.)+.44*pow(abs(cos(a*2.-st.y*.11)),20.);
          c=hue*(.18+.36*signal)*(.77+.23*sin(st.y*3.))+.42*texture2D(envMapCity,fract(st*.004)).rgb;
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
          c+=vec3(.084,.123,.16)*(step(.83,fract(st.y*.4))+band(abs(st.x)-3.,.32));
          if(d<114.){
            float car=mod(d,19.);
            c=vec3(.23,.33,.4)*step(.74,car);
            if(abs(st.x)<2.8)c*=.53;
            if(abs(st.x)>3.4&&car>1.)c+=vec3(.75,.55,.32)*step(.27,fract(d*.34));
          }
        }
        float fog=smoothstep(420.,1080.,depth);
        float mist=.12*exp(-max(0.,world.y)*.022);
        c=mix(c,vec3(.086,.161,.225),mist+fog*.69);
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
    function block(x,y,z,w,h,d,col){
      const corners=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([a,b])=>[x+a*w,y,z+b*d]);
      const top=corners.map(([a,b,c])=>[a,b+h,c]);
      for(let i=0;i<4;i++){
        const j=(i+1)%4;
        quad(corners[i],corners[j],top[j],top[i],col,1,0,0,i%2?d*2:w*2,h);
      }
      quad(...top,0x435469,1,0,0,w*2,d*2);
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
      if(sign||twist){
        // Recessed lantern crown with a narrow service gallery and fins.
        const lower=ring(1,sign?.79:.56),upper=ring(1+16/h,sign?.74:.51);
        for(let i=0;i<n;i++){
          const j=(i+1)%n;
          quad(lower[i],lower[j],upper[j],upper[i],teal,0,i*11,0,11,16);
          beam(lower[i],upper[i],1.4,0x607991);
          quad(upper[i],upper[j],[x,roof+16,z],[x,roof+16,z],0x203448,1);
          if(i%3===0)lamp(upper[i],neon,21);
        }
        block(x,roof+16,z,8,7,9,0x36485c);
        beam([x,roof+22,z],[x,roof+58,z],1.8,0x7891ad);
        lamp([x,roof+58,z],0xff4458,32);
      }else if(h>66){
        const pad=w*(twist?.34:.42);
        block(x,roof,z,pad,4,pad*.82,0x223044);
        block(x,roof+4,z,pad*.84,3,pad*.7,0x38435b);
        for(let j=-1;j<=1;j++){
          const l=x+j*pad*.49;
          block(l,roof+7,z,pad*.18,3+2*(j===0),pad*.48,0x20314b);
        }
        const mast=h>133?34:12;
        beam([x,roof+10,z],[x,roof+mast+10,z],1.45,0x7185a1);
        lamp([x,roof+mast+10,z],0xff364d,23);
        lamp(bottom[0],neon,28);
      }
    }
    function strip(fn,t,next,y,w,col,mat=2){
      const a=fn(t),b=fn(next);
      const point=(p,s,h)=>[p[0]+s*p[2],(p[4]??y)+h,p[1]+s*p[3]];
      const lane=(l,r,h,c,m)=>quad(point(a,l,h),point(a,r,h),point(b,r,h),point(b,l,h),c,m,l,t,r-l,next-t);
      lane(-w,w,0,col,mat);
      for(const s of [-1,1]){
        const k=s*w;
        quad(point(a,k,0),point(b,k,0),point(b,k,-6),point(a,k,-6),0x132237);
        lane(k-.54,k+.54,1.2,col,4);
        quad(point(a,k,-4),point(b,k,-4),point(b,k,-3.45),point(a,k,-3.45),0x39526a);
        if(mat===2)lane(k-s*1.6-.18,k-s*1.6+.18,.12,0x9da8ad,4);
      }
    }
    for(let z=start;z<end;z+=12){
      for(const s of [-1,1]){
        const at=(t,x,y)=>[curve(t)+s*(bank(t)+x),y,t];
        quad(at(z,0,2),at(z,1200,2),at(z+12,1200,2),at(z+12,0,2),0x0c1931,6,0,z,1200,12);
        strip(t=>[curve(t)+s*(bank(t)+15),t,1,0],z,z+12,9,12,s>0?blue:amber);
        if(z%48===0)lamp(at(z,1,10),s>0?teal:amber,26);
      }
      strip(t=>[road(t),t,1,0],z,z+12,45,32,0x72a4be);
      strip(t=>[curve(t)-105+16*Math.cos(t*tau/period*3),t,1,0],z,z+12,67,6,0x667d94,5);
      if(z%48===0){
        for(const s of [-1,1]){
          const x=road(z)+s*31;
          beam([x,45,z],[x,53,z],1,0x445870);lamp([x,54,z],s>0?white:amber,32);
          block(x-s*12,0,z,3.8,42,4,0x223c51);
          block(x-s*12,38,z,8,5,5,0x334b5d);
          lamp([x-s*12,4,z+5],teal,38);
          const rail=curve(z)-105+16*Math.cos(z*tau/period*3);
          if(s===1)block(rail,0,z,2.8,66,3,0x31485f);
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

      for(let x=-720;x<720;x+=16){
        strip(t=>[t,z0+t*.22,0,1],x,x+16,80,18,0x738fae);
        if(x%48===0){block(x,0,z0+x*.22,4,78,5,0x263952);lamp([x,82,z0+x*.22+17],white,34)}
      }
      for(const s of [-1,1]){
        // Merge a two-lane slip road into the upper crossing with a cubic grade.
        const path=t=>{
          const u=t/240,v=1-u;
          const z1=z0+s*198,x1=road(z1)+s*23,x2=road(z0)+s*190,z2=z0+x2*.22+s*9;
          const x=v*v*v*x1+3*v*v*u*(x1+s*24)+3*v*u*u*(x2-s*111)+u*u*u*x2;
          const z=v*v*v*z1+3*v*v*u*(z1-s*150)+3*v*u*u*(z2-s*24)+u*u*u*z2;
          const a=u*Math.PI/2;
          return [x,z,Math.cos(a),Math.sin(a),45.12+35*u*u*(3-2*u)];
        };
        for(let j=0;j<40;j++){
          const t=j*6;
          strip(path,t,t+6,0,8,0x7597af);
          if(j%6===3){
            const [x,z,dx,dz,y]=path(t);
            lamp([x+dx*8,y+2,z+dz*8],amber,24);
            block(x,0,z,3,y-1,3,0x233b50);
          }
        }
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
  // Reflect actual viaducts and skyline into a reduced-resolution water pass.
  const target=new T.WebGLRenderTarget(512,288,{depthBuffer:true});
  const mirror=new T.PerspectiveCamera(),vp=new T.Matrix4();
  const river=new T.Mesh(new T.PlaneGeometry(3000,4400),new T.ShaderMaterial({
    uniforms:{...common,dist:progress,reflectionMap:{value:target.texture},mirrorVP:{value:vp}},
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
      vec3 c=vec3(.014,.036,.056)+r*vec3(.43,.49,.54);
      c+=vec3(.024,.056,.071)*(.5+ripple*58.);
      gl_FragColor=vec4(c,1.);
    }`
  }));river.rotation.x=-Math.PI/2;scene.add(river);
  return {scene,reflect(renderer,camera){
    mirror.position.copy(camera.position);mirror.position.y*=-1;
    mirror.rotation.set(Math.PI/4,0,-camera.rotation.z);
    mirror.projectionMatrix.copy(camera.projectionMatrix);
    mirror.updateMatrixWorld();vp.multiplyMatrices(mirror.projectionMatrix,mirror.matrixWorldInverse);
    river.visible=false;
    renderer.setRenderTarget(target);renderer.render(scene,mirror);
    renderer.setRenderTarget(null);river.visible=true;
  },update(distance,time){
    clock.value=time;progress.value=distance;
    for(const [tile,center] of sections){
      const z=((distance+center+1440)%period+period)%period-1440;
      tile.position.z=z-center;
      tile.visible=z>-1300&&z<670;
    }
  }};
};
