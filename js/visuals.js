// Visual upgrade pass: richer sky, terrain textures, foliage, water and props. Created by docbeatz.
import * as THREE from '../vendor/three.module.min.js';
import { getTerrainHeight, lagoonAt, ISLAND_RADIUS } from './world.js';

function rndGen(seed){return ()=>((seed=(seed*16807)%2147483647)/2147483647);}

function canvasTex(w,h,draw,repeat=1){
  const c=document.createElement('canvas');c.width=w;c.height=h;
  draw(c.getContext('2d'),w,h);
  const t=new THREE.CanvasTexture(c);
  t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(repeat,repeat);
  t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=8;
  return t;
}

function noise2d(seed){
  const r=rndGen(seed);const g=new Float32Array(256*256);
  for(let i=0;i<g.length;i++)g[i]=r();
  const at=(x,y)=>g[((y&255)<<8)+(x&255)];
  return (x,y)=>{
    const xi=Math.floor(x),yi=Math.floor(y),fx=x-xi,fy=y-yi;
    const sx=fx*fx*(3-2*fx),sy=fy*fy*(3-2*fy);
    const a=at(xi,yi),b=at(xi+1,yi),c=at(xi,yi+1),d=at(xi+1,yi+1);
    return (a+(b-a)*sx)*(1-sy)+(c+(d-c)*sx)*sy;
  };
}
function fbm(n,x,y,oct=4){let v=0,a=.5,f=1;for(let i=0;i<oct;i++){v+=a*n(x*f,y*f);a*=.5;f*=2;}return v;}

function grassTexture(){
  const n=noise2d(5);
  return canvasTex(1024,1024,(ctx,s)=>{
    const img=ctx.createImageData(s,s);
    for(let y=0;y<s;y++)for(let x=0;x<s;x++){
      const v=fbm(n,x/90,y/90,5);
      const i=(y*s+x)*4;
      const k=0.78+v*0.42;
      img.data[i]=255*k;img.data[i+1]=255*k;img.data[i+2]=255*k;img.data[i+3]=255;
    }
    ctx.putImageData(img,0,0);
    const r=rndGen(21);
    for(let i=0;i<26000;i++){
      const x=r()*s,y=r()*s,len=5+r()*14,lean=(r()-.5)*6;
      const light=r()>.5;
      ctx.strokeStyle=light?'rgba(255,255,255,'+(0.12+r()*0.25)+')':'rgba(40,70,20,'+(0.10+r()*0.22)+')';
      ctx.lineWidth=.8+r()*1.4;
      ctx.beginPath();ctx.moveTo(x,y);ctx.quadraticCurveTo(x+lean*.4,y-len*.6,x+lean,y-len);ctx.stroke();
    }
  },1);
}

function sandTexture(){
  const n=noise2d(9);
  return canvasTex(1024,1024,(ctx,s)=>{
    const img=ctx.createImageData(s,s);
    for(let y=0;y<s;y++)for(let x=0;x<s;x++){
      const ripple=Math.sin((y*0.09)+fbm(n,x/120,y/120,3)*6)*0.5+0.5;
      const v=fbm(n,x/60,y/60,4);
      const k=0.84+ripple*0.10+v*0.12;
      const i=(y*s+x)*4;
      img.data[i]=255*k;img.data[i+1]=250*k;img.data[i+2]=236*k;img.data[i+3]=255;
    }
    ctx.putImageData(img,0,0);
    const r=rndGen(3);
    for(let i=0;i<30000;i++){
      const g=150+r()*100;
      ctx.fillStyle='rgba('+(g|0)+','+((g*.9)|0)+','+((g*.7)|0)+',.35)';
      ctx.fillRect(r()*s,r()*s,1.5,1.5);
    }
  },1);
}

function leafTexture(){
  return canvasTex(512,512,(ctx,s)=>{
    ctx.fillStyle='#d8d8d8';ctx.fillRect(0,0,s,s);
    const r=rndGen(44);
    for(let i=0;i<2600;i++){
      const x=r()*s,y=r()*s,rad=6+r()*16;
      const v=r();
      ctx.fillStyle=v<.5?'rgba(90,110,80,'+(0.25+r()*.3)+')':'rgba(255,255,255,'+(0.2+r()*.35)+')';
      ctx.beginPath();ctx.ellipse(x,y,rad,rad*(.6+r()*.5),r()*3.14,0,6.29);ctx.fill();
    }
  },2);
}

function barkTexture(){
  return canvasTex(512,512,(ctx,s)=>{
    ctx.fillStyle='#c9b39a';ctx.fillRect(0,0,s,s);
    const r=rndGen(8);
    for(let i=0;i<900;i++){
      const x=r()*s,w=2+r()*8;
      ctx.strokeStyle=r()<.5?'rgba(70,40,20,'+(0.2+r()*.4)+')':'rgba(255,240,215,'+(0.15+r()*.3)+')';
      ctx.lineWidth=w;
      ctx.beginPath();ctx.moveTo(x,0);
      for(let y=0;y<=s;y+=32)ctx.lineTo(x+Math.sin(y*.02+i)*6,y);
      ctx.stroke();
    }
  },1);
}

function roofTexture(){
  return canvasTex(512,512,(ctx,s)=>{
    ctx.fillStyle='#e6e6e6';ctx.fillRect(0,0,s,s);
    const rows=8,rh=s/rows;
    for(let y=0;y<rows;y++){
      for(let x=-1;x<9;x++){
        const px=x*(s/8)+(y%2)*(s/16);
        ctx.fillStyle=y%2?'#d2d2d2':'#f2f2f2';
        ctx.beginPath();ctx.roundRect(px+2,y*rh+2,s/8-4,rh-4,10);ctx.fill();
        ctx.fillStyle='rgba(0,0,0,.18)';ctx.fillRect(px+2,y*rh+rh-6,s/8-4,4);
      }
    }
  },2);
}

function plasterTexture(){
  const n=noise2d(12);
  return canvasTex(512,512,(ctx,s)=>{
    const img=ctx.createImageData(s,s);
    for(let y=0;y<s;y++)for(let x=0;x<s;x++){
      const v=fbm(n,x/40,y/40,4);
      const k=.86+v*.2;const i=(y*s+x)*4;
      img.data[i]=255*k;img.data[i+1]=255*k;img.data[i+2]=255*k;img.data[i+3]=255;
    }
    ctx.putImageData(img,0,0);
  },2);
}

function waterNormal(){
  const n=noise2d(17);
  const S=512;
  const c=document.createElement('canvas');c.width=c.height=S;
  const ctx=c.getContext('2d');const img=ctx.createImageData(S,S);
  const h=(x,y)=>fbm(n,x/40,y/40,4)+0.5*Math.sin(x*0.05+y*0.02);
  for(let y=0;y<S;y++)for(let x=0;x<S;x++){
    const dx=h(x+1,y)-h(x-1,y),dy=h(x,y+1)-h(x,y-1);
    const l=Math.hypot(dx*2,dy*2,1);const i=(y*S+x)*4;
    img.data[i]=(-dx*2/l*.5+.5)*255;img.data[i+1]=(-dy*2/l*.5+.5)*255;img.data[i+2]=(1/l*.5+.5)*255;img.data[i+3]=255;
  }
  ctx.putImageData(img,0,0);
  const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(18,18);
  return t;
}

function bladeTexture(){
  const c=document.createElement('canvas');c.width=128;c.height=128;
  const ctx=c.getContext('2d');
  const r=rndGen(6);
  for(let i=0;i<9;i++){
    const x=12+i*13, lean=(r()-.5)*26, h=60+r()*60;
    const g=ctx.createLinearGradient(0,128,0,128-h);
    g.addColorStop(0,'#3f7d2a');g.addColorStop(1,'#9fdc5a');
    ctx.fillStyle=g;
    ctx.beginPath();ctx.moveTo(x-4,128);ctx.quadraticCurveTo(x+lean*.3,128-h*.6,x+lean,128-h);ctx.quadraticCurveTo(x+lean*.3+3,128-h*.5,x+4,128);ctx.fill();
  }
  const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;
  return t;
}

const SKY_VERT='varying vec3 vWorld; void main(){ vWorld=(modelMatrix*vec4(position,1.0)).xyz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}';
const SKY_FRAG=[
'varying vec3 vWorld;',
'uniform vec3 uCam;',
'uniform float uTime;',
'float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}',
'float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);',
'  return mix(mix(hash(i),hash(i+1.0),f.x),mix(hash(i+vec2(0.0,1.0)),hash(i+vec2(1.0,1.0)),f.x),f.y);}',
'float fbm(vec2 p){float v=0.0,a=0.5;for(int i=0;i<5;i++){v+=a*noise(p);p*=2.03;a*=0.5;}return v;}',
'void main(){',
'  vec3 d=normalize(vWorld-uCam);',
'  float h=clamp(d.y,0.0,1.0);',
'  vec3 zenith=vec3(0.10,0.36,0.86);',
'  vec3 mid=vec3(0.30,0.62,0.96);',
'  vec3 horizon=vec3(0.78,0.90,0.99);',
'  vec3 col=mix(horizon,mid,smoothstep(0.0,0.28,h));',
'  col=mix(col,zenith,smoothstep(0.2,0.9,h));',
'  vec3 sunDir=normalize(vec3(75.0,115.0,55.0));',
'  float sd=max(dot(d,sunDir),0.0);',
'  col+=vec3(1.0,0.86,0.6)*pow(sd,6.0)*0.22;',
'  col+=vec3(1.0,0.95,0.8)*pow(sd,900.0)*3.0;',
'  col+=vec3(1.0,0.9,0.7)*smoothstep(0.9992,0.9997,sd)*2.0;',
'  if(d.y>0.015){',
'    vec2 uv=d.xz/d.y*0.55+vec2(uTime*0.004,uTime*0.002);',
'    float c=fbm(uv*1.4);',
'    float clouds=smoothstep(0.50,0.70,c);',
'    float shade=fbm(uv*1.4+vec2(0.15,0.1));',
'    vec3 cc=mix(vec3(0.72,0.78,0.88),vec3(1.0),smoothstep(0.45,0.75,shade));',
'    float fade=smoothstep(0.02,0.18,d.y);',
'    col=mix(col,cc,clouds*0.92*fade);',
'  }',
'  if(d.y<0.0){ col=mix(horizon,vec3(0.55,0.8,0.9),clamp(-d.y*3.0,0.0,1.0)); }',
'  gl_FragColor=vec4(col,1.0);',
'}'].join('\n');

export function upgradeWorld(world, renderer){
  const scene=world.scene;
  const grass=grassTexture(), sand=sandTexture(), leaf=leafTexture(), bark=barkTexture(), roof=roofTexture(), plaster=plasterTexture();
  const wNormal=waterNormal();

  let skyMesh=null;
  const toRemove=[];
  scene.traverse(o=>{
    if(!o.isMesh) return;
    const g=o.geometry;
    if(g && g.type==='SphereGeometry' && g.parameters.radius===320) skyMesh=o;
    if(g && g.type==='SphereGeometry' && g.parameters.radius===16 && o.material && o.material.type==='MeshBasicMaterial') toRemove.push(o);
  });
  const skyUniforms={uTime:{value:0},uCam:{value:new THREE.Vector3()}};
  if(skyMesh){
    skyMesh.geometry=new THREE.SphereGeometry(320,96,64);
    skyMesh.material=new THREE.ShaderMaterial({vertexShader:SKY_VERT,fragmentShader:SKY_FRAG,uniforms:skyUniforms,side:THREE.BackSide,depthWrite:false,fog:false});
  }
  for(const o of toRemove) o.parent.remove(o);
  scene.fog=new THREE.Fog(0xcfe8f7,140,420);
  scene.background=new THREE.Color(0x9fd0f5);

  scene.traverse(o=>{
    if(o.isDirectionalLight){
      o.shadow.mapSize.set(4096,4096);
      o.shadow.radius=3;
      o.shadow.bias=-0.0004;
      o.shadow.normalBias=0.02;
      o.intensity=2.4;
      o.color.set(0xfff4e0);
    }
    if(o.isHemisphereLight){ o.intensity=1.0; o.color.set(0xd6ecff); o.groundColor.set(0x8fbf6a); }
  });
  if(renderer){
    renderer.toneMappingExposure=1.0;
    renderer.shadowMap.type=THREE.PCFSoftShadowMap;
  }

  const meshes=[];
  scene.traverse(o=>{ if(o.isMesh && !o.isInstancedMesh) meshes.push(o); });
  const colHex=m=>m.material && m.material.color?m.material.color.getHex():-1;
  const foliage=[];
  const R0=ISLAND_RADIUS;
  for(const m of meshes){
    const g=m.geometry, mat=m.material;
    if(!g||!mat) continue;
    const t=g.type, p=g.parameters||{};
    if(t==='PlaneGeometry' && mat.vertexColors){
      const size=p.width;
      grass.repeat.set(size/3.2,size/3.2);
      sand.repeat.set(size/4,size/4);
      mat.map=grass;
      mat.bumpMap=grass; mat.bumpScale=0.35;
      mat.roughness=0.96;
      mat.onBeforeCompile=sh=>{
        sh.uniforms.sandMap={value:sand};
        sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vWPos;').replace('#include <worldpos_vertex>','#include <worldpos_vertex>\nvWPos=(modelMatrix*vec4(transformed,1.0)).xyz;');
        sh.fragmentShader=sh.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 vWPos; uniform sampler2D sandMap;')
          .replace('#include <map_fragment>',
            'vec4 grassTex=texture2D(map, vMapUv);\n'+
            'vec4 sandTex=texture2D(sandMap, vMapUv);\n'+
            'float rr=length(vWPos.xz);\n'+
            'float beach=smoothstep('+(R0-18).toFixed(1)+', '+(R0-8).toFixed(1)+', rr);\n'+
            'beach=max(beach, (step(40.0, vWPos.z)*step(abs(vWPos.x),75.0))*0.9);\n'+
            'vec4 sampledDiffuseColor=mix(grassTex,sandTex,beach);\n'+
            'diffuseColor*=sampledDiffuseColor;\n');
      };
      mat.needsUpdate=true;
      m.receiveShadow=true;
      continue;
    }
    if(t==='CircleGeometry' && (p.radius>200 || (mat.transparent && p.radius<30))){
      mat.normalMap=wNormal; mat.normalScale=new THREE.Vector2(.35,.35);
      mat.roughness=0.12; mat.metalness=0.05;
      if(p.radius>200){ mat.color.set(0x2fb6d8); }
      else { mat.opacity=0.62; mat.color.set(0x35c4e0); }
      mat.needsUpdate=true;
      continue;
    }
    if(t==='ConeGeometry' && p.radius>15){
      m.geometry=new THREE.SphereGeometry(p.radius,32,20,0,Math.PI*2,0,Math.PI/2);
      m.scale.set(1.2,0.55,1.2);
      m.position.y=-1;
      m.material=new THREE.MeshStandardMaterial({color:colHex(m),map:grass,roughness:1});
      continue;
    }
    if(t==='ConeGeometry' && (p.radius===4.0 || p.radius===2.8) && p.radialSegments===8){
      foliage.push({m,kind:'pine'}); continue;
    }
    if(t==='ConeGeometry' && p.radialSegments===5 && Math.abs(p.radius-1.4)<.01){ foliage.push({m,kind:'frond'}); continue; }
    if(t==='CylinderGeometry' && (Math.abs(p.radiusTop-0.45)<.01 || Math.abs(p.radiusTop-0.6)<.01)){
      m.material=new THREE.MeshStandardMaterial({color:colHex(m),map:bark,bumpMap:bark,bumpScale:.4,roughness:.95});
      m.castShadow=true; continue;
    }
    if(t==='DodecahedronGeometry'){
      m.geometry=new THREE.IcosahedronGeometry(p.radius, p.detail>0?3:2);
      const isRock=colHex(m)===0x94a3b8;
      if(isRock){
        m.material=new THREE.MeshStandardMaterial({color:0x9aa3ad,map:plaster,bumpMap:plaster,bumpScale:.6,roughness:.9});
      } else {
        m.material=new THREE.MeshStandardMaterial({color:colHex(m),map:leaf,roughness:.85});
        const pos=m.geometry.attributes.position;
        for(let i=0;i<pos.count;i++){
          const v=new THREE.Vector3().fromBufferAttribute(pos,i);
          const k=1+0.08*Math.sin(v.x*7.3+v.y*5.1)*Math.cos(v.z*6.7);
          v.multiplyScalar(k); pos.setXYZ(i,v.x,v.y,v.z);
        }
        m.geometry.computeVertexNormals();
      }
      m.castShadow=true; m.receiveShadow=true;
      continue;
    }
    if(t==='ConeGeometry' && p.radialSegments===4){
      m.material=new THREE.MeshStandardMaterial({color:colHex(m),map:roof,bumpMap:roof,bumpScale:.3,roughness:.7});
      m.castShadow=true; continue;
    }
    if(t==='ConeGeometry' && p.radialSegments===10){
      m.geometry=new THREE.ConeGeometry(p.radius,p.height,40);
      m.material=new THREE.MeshStandardMaterial({color:colHex(m),roughness:.6,side:THREE.DoubleSide});
      const pos=m.geometry.attributes.position;
      for(let i=0;i<pos.count;i++){
        const x=pos.getX(i),z=pos.getZ(i),y=pos.getY(i);
        if(y<0){const a=Math.atan2(z,x);const k=1+0.05*Math.cos(a*10);pos.setXYZ(i,x*k,y-0.15*Math.abs(Math.cos(a*5)),z*k);}
      }
      m.geometry.computeVertexNormals();
      continue;
    }
    if(t==='BoxGeometry' && mat.type==='MeshToonMaterial'){
      m.material=new THREE.MeshStandardMaterial({color:mat.map?0xffffff:colHex(m),map:mat.map||plaster,roughness:.85});
      m.castShadow=true; m.receiveShadow=true;
      continue;
    }
    if(mat.type==='MeshToonMaterial'){
      const nm=new THREE.MeshStandardMaterial({color:colHex(m),map:mat.map||null,roughness:.55});
      if(mat.emissive){nm.emissive=mat.emissive.clone();nm.emissiveIntensity=mat.emissiveIntensity;}
      m.material=nm;
    }
  }

  const leafMatCache=new Map();
  const leafMat=hex=>{ if(!leafMatCache.has(hex)) leafMatCache.set(hex,new THREE.MeshStandardMaterial({color:hex,map:leaf,roughness:.85})); return leafMatCache.get(hex); };
  const puffGeo=new THREE.IcosahedronGeometry(1,3);
  for(const item of foliage){
    const m=item.m, kind=item.kind;
    const hex=colHex(m);
    const p=m.geometry.parameters;
    m.visible=false;
    const grp=new THREE.Group();
    grp.position.copy(m.position); grp.rotation.copy(m.rotation);
    m.parent.add(grp);
    const r=rndGen(Math.floor(Math.abs(m.position.x*13+m.position.z*7))+1);
    if(kind==='pine'){
      const RR=p.radius, H=p.height;
      const count=14;
      for(let i=0;i<count;i++){
        const yy=-H/2+(i/count)*H*0.95;
        const rr=RR*(1-(yy+H/2)/H)*1.05+0.4;
        const a=i*2.4+r()*0.5;
        const puff=new THREE.Mesh(puffGeo,leafMat(hex));
        const s=RR*0.42+rr*0.35;
        puff.position.set(Math.cos(a)*rr*0.55, yy+H*0.05, Math.sin(a)*rr*0.55);
        puff.scale.set(s,s*0.8,s);
        puff.castShadow=true; puff.receiveShadow=true;
        grp.add(puff);
      }
      const top=new THREE.Mesh(puffGeo,leafMat(hex));
      top.position.set(0,H/2*0.85,0); top.scale.set(RR*0.35,RR*0.5,RR*0.35); top.castShadow=true;
      grp.add(top);
    } else {
      const L=p.height, W=p.radius*1.1;
      const geo=new THREE.PlaneGeometry(W, L, 6, 12);
      const pos=geo.attributes.position;
      for(let i=0;i<pos.count;i++){
        const x=pos.getX(i), y=pos.getY(i);
        const tt=(y+L/2)/L;
        const taper=Math.sin(Math.PI*Math.min(1,tt*0.9+0.08));
        const jag=0.75+0.25*Math.abs(Math.sin(tt*28));
        pos.setX(i, x*taper*jag*1.3);
        pos.setZ(i, -Math.pow(tt,2)*L*0.35 - Math.abs(x)*0.25);
      }
      geo.computeVertexNormals();
      const frond=new THREE.Mesh(geo,new THREE.MeshStandardMaterial({color:hex,map:leaf,side:THREE.DoubleSide,roughness:.7}));
      frond.castShadow=true;
      grp.add(frond);
    }
  }

  const blade=bladeTexture();
  const bladeGeo=new THREE.PlaneGeometry(0.9,0.9,1,3);
  bladeGeo.translate(0,0.45,0);
  const bladeMat=new THREE.MeshLambertMaterial({map:blade,alphaTest:.45,side:THREE.DoubleSide,emissive:0x2f5a1c,emissiveIntensity:.35});
  { const nn=bladeGeo.attributes.normal; for(let i=0;i<nn.count;i++) nn.setXYZ(i,0,1,0); }
  const N=16000;
  const blades=new THREE.InstancedMesh(bladeGeo,bladeMat,N*2);
  const d=new THREE.Object3D();
  const r=rndGen(303);
  let n=0;
  const tint=new THREE.Color();
  for(let i=0;i<N*3 && n<N;i++){
    const a=r()*Math.PI*2, rr=Math.sqrt(r())*(ISLAND_RADIUS-6);
    const x=Math.cos(a)*rr, z=Math.sin(a)*rr;
    if(lagoonAt(x,z,2)) continue;
    if(Math.hypot(x,z)<29) continue;
    if(z>40 && Math.abs(x)<75) continue;
    if(Math.min(Math.abs(x),Math.abs(z))<4.5 && Math.hypot(x,z)<105) continue;
    const y=getTerrainHeight(x,z);
    const sc=0.32+r()*0.38;
    for(let k=0;k<2;k++){
      d.position.set(x,y-0.02,z);
      d.rotation.set(0,r()*3.14+k*1.57,(r()-.5)*0.25);
      d.scale.set(sc,sc*(0.8+r()*0.5),sc);
      d.updateMatrix();
      blades.setMatrixAt(n*2+k,d.matrix);
      tint.setHSL(0.26+r()*0.05,0.55,0.45+r()*0.15);
      blades.setColorAt(n*2+k,tint);
    }
    n++;
  }
  blades.count=n*2;
  blades.instanceMatrix.needsUpdate=true;
  blades.receiveShadow=true;
  scene.add(blades);

  scene.traverse(o=>{
    if(o.isInstancedMesh && o.geometry && o.geometry.type==='ConeGeometry' && o.material && o.material.color && o.material.color.getHex()===0x65a843) o.visible=false;
  });

  world.__visuals={skyUniforms,wNormal};
}

export function updateVisuals(world,time){
  const v=world.__visuals; if(!v) return;
  v.skyUniforms.uTime.value=time;
  if(world.__cam) v.skyUniforms.uCam.value.copy(world.__cam);
  v.wNormal.offset.x=(time*0.015)%1;
  v.wNormal.offset.y=(time*0.01)%1;
}
