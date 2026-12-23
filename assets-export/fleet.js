// Generate closed, UV-mapped fuselages from the original plan views.
// The texture pack contains the unmodified WebP files so file:// works too.
window.buildFleet=(T,tick,environment,ready)=>{
  const fleet={},canvas=document.createElement('canvas');
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  for(const [name,src] of Object.entries(window.fleetSources)){
    const image=new Image();
    image.onload=()=>{
      fleet[name]=hull(name,image);
      if(name==='player')ready();
    };
    image.src=src?'data:image/webp;base64,'+src:'assets-export/imgMecha_'+name+'.webp';
  }
  function hull(name,image){
    const own=/^(player|megatron|hornet|destroyer|xblaster|wing|laserWing)$/.test(name);
    const boss=name.startsWith('boss'),size=boss?88:own?68:42;
    const w=Math.ceil(size*image.width/Math.max(image.width,image.height))+4;
    const h=Math.ceil(size*image.height/Math.max(image.width,image.height))+4;
    canvas.width=w;canvas.height=h;
    ctx.drawImage(image,2,2,w-4,h-4);
    const data=ctx.getImageData(0,0,w,h).data;
    const dist=new Float32Array(w*h),vertices=[],uv=[],faces=[],ids=new Int32Array(w*h).fill(-1);
    // Chamfer distance gives separate thickness to the wings, pods and spine.
    for(let i=0;i<w*h;i++)if(data[4*i+3]>85)dist[i]=Math.min(dist[i-1]+1,dist[i-w]+1,dist[i-w-1]+1.414,dist[i-w+1]+1.414);
    for(let i=w*h-1;i>=0;i--)if(dist[i])dist[i]=Math.min(dist[i],dist[i+1]+1,dist[i+w]+1,dist[i+w-1]+1.414,dist[i+w+1]+1.414);
    function filled(i){return dist[i]>.5}
    function vertex(i){
      if(ids[i]>=0)return ids[i];
      const x=i%w,y=Math.floor(i/w),u=(x-2)/(w-4),v=(y-2)/(h-4);
      const d=(dist[i]+dist[i-1]+dist[i-w]+dist[i-w-1])*.25/size;
      const a=(x-w/2)/size,b=(y-h/2)/size*(name==='fighter'?-1:1);
      const spine=Math.exp(-a*a*108-b*b*5);
      const canopy=Math.exp(-a*a*330-(b+.13)*(b+.13)*98);
      const height=Math.min(.13,Math.sqrt(d)*.26)+spine*.041+canopy*.047;
      const id=vertices.length/3;
      vertices.push(a,height-.048,b*1.15,a,-.04-height*.36,b*1.15);
      uv.push(u,1-v,u,1-v);ids[i]=id;return id;
    }
    function wall(a,b){faces.push(a,b,b+1,a,b+1,a+1)}
    for(let i=0;i<w*h;i++)if(filled(i)){
      const a=vertex(i),b=vertex(i+1),c=vertex(i+w+1),d=vertex(i+w);
      faces.push(a,d,c,a,c,b,a+1,b+1,c+1,a+1,c+1,d+1);
      if(!filled(i-w))wall(a,b);
      if(!filled(i+1))wall(b,c);
      if(!filled(i+w))wall(c,d);
      if(!filled(i-1))wall(d,a);
    }
    if(name==='fighter')faces.reverse();
    // Engine bells are part of the mesh. Negative UVs select the emissive exhaust.
    const jets={player:[-.054,.054],destroyer:[0],megatron:[-.082,.082],hornet:[0],
      xblaster:[-.085,.085],wing:[0],laserWing:[0],bomber:[-.13,.13],titan:[-.19,.19],
      raider:[-.06,.06],interceptor:[-.145,.145],fighter:[-.18,.18]};
    for(const x of jets[name]||[]){
      const column=Math.round(w/2+x*size);
      let z=-1;
      for(let y=1;y<h-1;y++)if(filled(y*w+column))z=Math.max(z,(y-h/2)/size*(name==='fighter'?-1:1));
      if(z<.07)continue;
      const start=vertices.length/3;
      for(const [dz,r,t] of [[-.045,.041,0],[0,.034,.08],[.05,.026,.36],[own?.185:.1,.001,1]]){
        for(let i=0;i<10;i++){
          const a=i*Math.PI/5,k=vertices.length/3;
          vertices.push(x+Math.cos(a)*r,Math.sin(a)*r,z*1.15+dz);
          uv.push(-1,t);
          if(k>=start+10){const next=i===9?k-9:k+1;faces.push(k-10,next-10,k,next-10,next,k)}
        }
      }
    }
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
    geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    geo.setIndex(faces);geo.computeVertexNormals();
    const map=new T.Texture(image);map.needsUpdate=true;
    const material=new T.ShaderMaterial({
      side:T.DoubleSide,uniforms:{map:{value:map},tick,pulse:{value:0},city:environment,friendly:{value:own?1:0}},
      vertexShader:`varying vec2 st;varying vec3 n,v;
        void main(){st=uv;n=normalMatrix*normal;vec4 q=modelViewMatrix*vec4(position,1.);v=-q.xyz;gl_Position=projectionMatrix*q;}`,
      fragmentShader:`uniform sampler2D map,city;uniform float pulse,tick,friendly;varying vec2 st;varying vec3 n,v;
        void main(){
          if(st.x<0.){
            vec3 heat=mix(vec3(1.,.19,.04),vec3(.04,.64,1.),friendly);
            vec3 c=st.y<.075?vec3(.16,.21,.29):mix(vec3(1.),heat,smoothstep(.11,.52,st.y))*(.91+.09*sin(tick*41.));
            gl_FragColor=vec4(c,1.);return;
          }
          vec4 tex=texture2D(map,st);vec3 N=normalize(n),V=normalize(v);
          vec3 rim=mix(vec3(1.,.21,.075),vec3(.08,.76,1.),friendly);
          vec3 R=reflect(-V,N);
          vec3 refl=texture2D(city,vec2(.5+.39*R.x,.55+.36*R.y)).rgb;
          float edge=pow(1.-abs(dot(N,V)),2.);
          float spec=pow(max(0.,dot(R,normalize(vec3(-.38,.71,.6)))),17.);
          vec3 c=mix(vec3(.07,.11,.17),tex.rgb,smoothstep(.08,.72,tex.a));
          c*=.82+.27*max(0.,dot(N,normalize(vec3(-.4,.8,.45))));
          c+=rim*(.065+edge*.46)+spec*vec3(.62,.79,.98)+refl*(.27+.51*edge);
          c+=pulse*vec3(.09,.31,.44);
          gl_FragColor=vec4(c,1.);
        }`
    });
    return {geometry:geo,material};
  }
  return fleet;
};
