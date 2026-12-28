// Cute fuzzy animal-dinosaur characters and local photo-head customization. Created by docbeatz.
import * as THREE from '../vendor/three.module.min.js';

const KEY='docbeatz.fruitroyale.avatars';
let settings=[];
try { settings=JSON.parse(localStorage.getItem(KEY)||'[]'); if(!Array.isArray(settings))settings=[]; } catch { settings=[]; }

export const OUTFITS=[
  {id:'bow',name:'Bow Tie & Sneakers'},
  {id:'rain',name:'Yellow Raincoat'},
  {id:'party',name:'Party Hat & Glasses'},
  {id:'pajamas',name:'Striped Pajamas'},
  {id:'super',name:'Super Cape'},
  {id:'overalls',name:'Denim Overalls & Star'},
  {id:'scarf',name:'Cozy Knit Scarf & Beanie'}
];

export function avatarSettings(slot) {
  return settings[slot] || {enabled:true,photo:null,outfit:OUTFITS[slot%OUTFITS.length].id,animal:slot%4};
}
export function saveAvatar(slot,value) {
  settings[slot]={...avatarSettings(slot),...value};
  try {localStorage.setItem(KEY,JSON.stringify(settings));return true;}
  catch{return false;}
}

function rng(seed){return ()=>((seed=(seed*16807)%2147483647)/2147483647);}

// ---------------------------------------------------------------- fur
let furTex=null, furAlpha=null, furNormal=null;
function furTextures(){
  if(furTex)return;
  const S=1024;
  const c=document.createElement('canvas');c.width=c.height=S;
  const x=c.getContext('2d');
  x.fillStyle='#f1f1f1';x.fillRect(0,0,S,S);
  const r=rng(9);
  // soft clumps
  for(let i=0;i<900;i++){
    const px=r()*S,py=r()*S,rad=14+r()*40,v=190+r()*50;
    const g=x.createRadialGradient(px,py,0,px,py,rad);
    g.addColorStop(0,'rgba('+v+','+v+','+v+',.35)');g.addColorStop(1,'rgba('+v+','+v+','+v+',0)');
    x.fillStyle=g;x.fillRect(px-rad,py-rad,rad*2,rad*2);
  }
  // fine hair strokes, flowing downward with slight waves
  for(let i=0;i<90000;i++){
    const px=r()*S,py=r()*S,len=6+r()*16,lean=(r()-.5)*5;
    const v=r()<.5?195+r()*35:235+r()*20;
    x.strokeStyle='rgba('+(v|0)+','+(v|0)+','+(v|0)+','+(0.25+r()*0.4)+')';
    x.lineWidth=.6+r()*1.1;
    x.beginPath();x.moveTo(px,py);x.quadraticCurveTo(px+lean*.5,py+len*.5,px+lean,py+len);x.stroke();
  }
  furTex=new THREE.CanvasTexture(c);furTex.colorSpace=THREE.SRGBColorSpace;
  // normal map from the luminance (cheap height field)
  const img=x.getImageData(0,0,S,S).data;
  const nc=document.createElement('canvas');nc.width=nc.height=S;
  const nx=nc.getContext('2d');const out=nx.createImageData(S,S);
  const h=(px,py)=>img[(((py+S)%S)*S+((px+S)%S))*4]/255;
  for(let py=0;py<S;py++)for(let px=0;px<S;px++){
    const dx=(h(px+1,py)-h(px-1,py))*2.2, dy=(h(px,py+1)-h(px,py-1))*2.2;
    const l=Math.hypot(dx,dy,1);const i=(py*S+px)*4;
    out.data[i]=(-dx/l*.5+.5)*255;out.data[i+1]=(-dy/l*.5+.5)*255;out.data[i+2]=(1/l*.5+.5)*255;out.data[i+3]=255;
  }
  nx.putImageData(out,0,0);
  furNormal=new THREE.CanvasTexture(nc);
  // alpha mask for fur shells: strands that thin out
  const a=document.createElement('canvas');a.width=a.height=512;
  const ax=a.getContext('2d');
  ax.fillStyle='#000';ax.fillRect(0,0,512,512);
  const r2=rng(77);
  for(let i=0;i<26000;i++){
    const px=r2()*512,py=r2()*512,len=5+r2()*9,lean=(r2()-.5)*4;
    const v=150+r2()*105;
    ax.strokeStyle='rgb('+(v|0)+','+(v|0)+','+(v|0)+')';
    ax.lineWidth=.8+r2()*1.6;
    ax.beginPath();ax.moveTo(px,py);ax.lineTo(px+lean,py+len);ax.stroke();
  }
  furAlpha=new THREE.CanvasTexture(a);
  for(const t of [furTex,furNormal,furAlpha]){t.wrapS=t.wrapT=THREE.RepeatWrapping;t.anisotropy=8;}
  furTex.repeat.set(3,3);furNormal.repeat.set(3,3);
}

// Shell fur: stacked slightly larger copies with thinning strand alpha.
function addShells(parent,geo,x,y,z,sx,sy,sz,color,layers=7,thickness=.075,rot=null){
  furTextures();
  for(let i=1;i<=layers;i++){
    const t=i/layers;
    const m=new THREE.MeshStandardMaterial({color,map:furTex,alphaMap:furAlpha,transparent:true,
      alphaTest:.18+t*.62,roughness:1,depthWrite:true,side:THREE.FrontSide});
    m.onBeforeCompile=sh=>{
      sh.uniforms.shellT={value:t};
      sh.fragmentShader=sh.fragmentShader.replace('#include <color_fragment>',
        '#include <color_fragment>\n diffuseColor.rgb *= mix(.72,1.06,shellT);').replace('void main() {','uniform float shellT;\nvoid main() {');
    };
    m.customProgramCacheKey=()=>'fur'+t.toFixed(3);
    const mesh=new THREE.Mesh(geo,m);
    const k=1+thickness*t/Math.max(.2,Math.min(sx,sy,sz));
    mesh.position.set(x,y,z);mesh.scale.set(sx*k,sy*k,sz*k);
    if(rot)mesh.rotation.set(rot[0]||0,rot[1]||0,rot[2]||0);
    mesh.castShadow=i===layers;
    parent.add(mesh);
  }
}

const sphere=new THREE.SphereGeometry(1,48,36);
const sphereLo=new THREE.SphereGeometry(1,32,24);

// ---------------------------------------------------------------- photo head
const photoTextures=new Map();

function cartoonifyPhoto(img){
  // Super-photorealistic cartoonified: keep real detail, smooth skin, boost color, ink edges.
  const S=1024;
  const c=document.createElement('canvas');c.width=c.height=S;
  const ctx=c.getContext('2d');
  const size=Math.min(img.naturalWidth,img.naturalHeight);
  const sx=(img.naturalWidth-size)/2;
  const sy=Math.max(0,Math.min(img.naturalHeight-size,(img.naturalHeight-size)/2-size*.06));
  ctx.drawImage(img,sx,sy,size,size,0,0,S,S);
  const base=ctx.getImageData(0,0,S,S);
  // edge-preserving-ish smoothing: blend with blurred copy where local contrast is low
  const bc=document.createElement('canvas');bc.width=bc.height=S;
  const bx=bc.getContext('2d');bx.filter='blur(5px) saturate(1.35) contrast(1.06) brightness(1.03)';
  bx.drawImage(c,0,0);
  const blur=bx.getImageData(0,0,S,S);
  const d=base.data,b=blur.data;
  const lum=i=>0.299*d[i]+0.587*d[i+1]+0.114*d[i+2];
  const out=ctx.createImageData(S,S);const o=out.data;
  for(let y=0;y<S;y++)for(let x=0;x<S;x++){
    const i=(y*S+x)*4;
    const gx=x<S-1?Math.abs(lum(i+4)-lum(i)):0, gy=y<S-1?Math.abs(lum(i+S*4)-lum(i)):0;
    const edge=Math.min(1,(gx+gy)/40);
    const w=.78*(1-edge); // smooth flat areas (skin), keep edges (eyes, hair strands)
    for(let k=0;k<3;k++)o[i+k]=d[i+k]*(1-w)+b[i+k]*w;
    o[i+3]=255;
  }
  // ink outlines from smoothed luminance
  const L=i=>0.299*o[i]+0.587*o[i+1]+0.114*o[i+2];
  const ink=new Float32Array(S*S);
  for(let y=1;y<S-1;y++)for(let x=1;x<S-1;x++){
    const i=(y*S+x)*4;
    const gx=L(i+4)-L(i-4), gy=L(i+S*4)-L(i-S*4);
    const g=Math.hypot(gx,gy);
    ink[y*S+x]=Math.max(0,Math.min(1,(g-22)/40));
  }
  for(let p=0;p<S*S;p++){const a=ink[p]*.55;const i=p*4;for(let k=0;k<3;k++)o[i+k]=o[i+k]*(1-a)+30*a;}
  // gentle warm cartoon grade + soft saturation
  for(let p=0;p<S*S;p++){
    const i=p*4;const l=0.299*o[i]+0.587*o[i+1]+0.114*o[i+2];
    for(let k=0;k<3;k++){let v=l+(o[i+k]-l)*1.12;v=(v-128)*1.05+128;o[i+k]=Math.max(0,Math.min(255,v));}
    o[i]+=4;
  }
  ctx.putImageData(out,0,0);
  // Cut out plain backgrounds: flood from the border through pixels close to the border colour.
  const fin=ctx.getImageData(0,0,S,S);const f=fin.data;
  const samples=[];
  for(let t=0;t<S;t+=16){samples.push((t)*4, ((S-1)*S+t)*4, (t*S)*4, (t*S+S-1)*4);}
  let br=0,bg=0,bb=0;for(const s of samples){br+=f[s];bg+=f[s+1];bb+=f[s+2];}
  br/=samples.length;bg/=samples.length;bb/=samples.length;
  let variance=0;for(const s of samples){variance+=(f[s]-br)**2+(f[s+1]-bg)**2+(f[s+2]-bb)**2;}
  variance/=samples.length;
  const mask=new Uint8Array(S*S); // 1 = background
  if(variance<2600){
    const tol=58;
    const stack=[];
    const push=(x,y)=>{const p=y*S+x;if(mask[p])return;const i=p*4;
      const dd=Math.hypot(f[i]-br,f[i+1]-bg,f[i+2]-bb);
      if(dd<tol){mask[p]=1;stack.push(p);}};
    for(let t=0;t<S;t++){push(t,0);push(t,S-1);push(0,t);push(S-1,t);}
    while(stack.length){const p=stack.pop();const x=p%S,y=(p-x)/S;
      if(x>0)push(x-1,y);if(x<S-1)push(x+1,y);if(y>0)push(x,y-1);if(y<S-1)push(x,y+1);}
  }
  // soften mask edge
  const alpha=new Float32Array(S*S);
  for(let p=0;p<S*S;p++)alpha[p]=mask[p]?0:1;
  if(variance<2600){
    for(let y=2;y<S-2;y++)for(let x=2;x<S-2;x++){
      let s=0;for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++)s+=mask[(y+dy)*S+x+dx];
      alpha[y*S+x]=1-s/25;
    }
    for(let p=0;p<S*S;p++)f[p*4+3]=Math.round(alpha[p]*255);
  } else {
    // busy background: soft oval head crop
    for(let y=0;y<S;y++)for(let x=0;x<S;x++){
      const ex=(x-S/2)/(S*.47), ey=(y-S*.5)/(S*.5);
      const q=Math.hypot(ex,ey);
      f[(y*S+x)*4+3]=Math.round(255*Math.max(0,Math.min(1,(1.0-q)/.06)));
    }
  }
  ctx.putImageData(fin,0,0);
  // Find the head: scan rows for the opaque span; the neck is the narrowest row in the lower part.
  let top=-1,bottom=-1;
  const span=[];
  for(let y=0;y<S;y++){
    let l=-1,r=-1,cnt=0;
    for(let x=0;x<S;x++){ if(f[(y*S+x)*4+3]>110){ if(l<0)l=x; r=x; cnt++; } }
    span.push([l,r,cnt]);
    if(cnt>S*0.04){ if(top<0)top=y; bottom=y; }
  }
  if(top<0){top=0;bottom=S-1;}
  // Neck = narrowest row after the widest part of the hair and before the shoulders widen again.
  let yWide=top, wMax=0;
  for(let y=top;y<=bottom;y++){ if(span[y][2]>wMax){wMax=span[y][2]; yWide=y;} }
  let neck=bottom, best=1e9;
  for(let y=yWide; y<=bottom; y++){
    const w=span[y][2];
    if(w<best){best=w;neck=y;}
    else if(w>best*1.25 && w>wMax*0.55) break; // shoulders starting to widen
  }
  if(neck>=bottom-14 || best>wMax*0.8) neck=Math.round(top+(bottom-top)*0.80);
  let widest=0, wl=0, wr=S-1;
  for(let y=top;y<=neck;y++){ if(span[y][2]>widest){widest=span[y][2]; wl=span[y][0]; wr=span[y][1];} }
  const cx=(wl+wr)/2;
  const headBottom=Math.min(S-1, neck + (neck-top)*0.10);
  const half=Math.max((wr-wl)/2, (headBottom-top)/2)*1.06;
  const cy=(top+headBottom)/2;
  
  const out2=document.createElement("canvas"); out2.width=out2.height=S;
  const o2=out2.getContext('2d');
  o2.drawImage(c, cx-half, cy-half, half*2, half*2, 0, 0, S, S);
  // fade the neck cut softly
  const neckY=((headBottom-top)*0.96)/(half*2)*S;
  {
    const fd=o2.getImageData(0,0,S,S);
    const y0=neckY-S*0.05, y1=neckY+S*0.03;
    for(let y=0;y<S;y++){
      const k=y<=y0?1:(y>=y1?0:1-(y-y0)/(y1-y0));
      if(k>=1) continue;
      for(let x=0;x<S;x++){ const i=(y*S+x)*4+3; fd.data[i]=Math.round(fd.data[i]*k); }
    }
    o2.putImageData(fd,0,0);
  }
  o2.globalCompositeOperation='source-over';
  // hair colour for the back of the head: average of darker pixels in the upper head
  const hd=o2.getImageData(0,0,S,S).data;
  let hr=0,hg=0,hb=0,hn=0;
  for(let y=Math.round(S*0.08); y<S*0.35; y+=3) for(let x=Math.round(S*0.25); x<S*0.75; x+=3){
    const i=(y*S+x)*4; if(hd[i+3]<200) continue;
    const l=0.299*hd[i]+0.587*hd[i+1]+0.114*hd[i+2];
    if(l<140){hr+=hd[i];hg+=hd[i+1];hb+=hd[i+2];hn++;}
  }
  out2.hair = hn>20 ? [hr/hn/255,hg/hn/255,hb/hn/255] : [0.35,0.24,0.17];
  return out2;
}

function photoTexture(data){
  if(photoTextures.has(data))return photoTextures.get(data);
  const c=document.createElement('canvas');c.width=c.height=1024;
  const tex=new THREE.CanvasTexture(c);tex.colorSpace=THREE.SRGBColorSpace;tex.anisotropy=8;
  const img=new Image();
  img.onload=()=>{
    try{tex.image=cartoonifyPhoto(img);tex.userData.hair=tex.image.hair;}catch(e){tex.image=img;}
    tex.needsUpdate=true;
  };
  img.src=data;
  if(photoTextures.size>12)photoTextures.clear();
  photoTextures.set(data,tex);
  return tex;
}

function curvedHeadGeometry(){
  // Front-facing curved card: photo stays readable, but bends like a rounded head.
  const g=new THREE.PlaneGeometry(1,1,40,40);
  const p=g.attributes.position;
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i);
    p.setZ(i, -0.22*(x*x*1.6+y*y*1.2));
  }
  g.computeVertexNormals();
  return g;
}

// ---------------------------------------------------------------- character
export function makeDinosaur(rig,roster,index=0,custom=null) {
  furTextures();
  const body=rig.bodyGroup;
  const keep=new Set([rig.leftArm,rig.rightArm,rig.leftLeg,rig.rightLeg]);
  for(const child of [...body.children]) if(!keep.has(child))body.remove(child);

  const palette=[
    {main:0xf6a35c,belly:0xfff1d2,accent:0xff7fa3,plate:0xff5f8f},
    {main:0xa98cf0,belly:0xf3ecff,accent:0x6fdccb,plate:0x5cc8ff},
    {main:0x6fd39c,belly:0xfff6d2,accent:0xffc35c,plate:0xffb13b},
    {main:0xf7cf55,belly:0xfff9e3,accent:0x7fb4ff,plate:0xff8a5c},
    {main:0xff8f9c,belly:0xfff0e6,accent:0xb39cff,plate:0x9b7bff},
    {main:0x62c8e0,belly:0xeefcff,accent:0xf59acb,plate:0xff7fbf}
  ];
  const p=palette[index%palette.length];
  const species=index%3; // 0 stegosaurus-like plates, 1 triceratops-like frill, 2 t-rex-like big tail
  const furMat=(color)=>new THREE.MeshStandardMaterial({color,map:furTex,normalMap:furNormal,normalScale:new THREE.Vector2(.55,.55),roughness:.95});
  const main=furMat(p.main);
  const belly=furMat(p.belly);
  const accent=new THREE.MeshStandardMaterial({color:p.accent,roughness:.6});
  const plateMat=new THREE.MeshPhysicalMaterial({color:p.plate,roughness:.35,clearcoat:.6,clearcoatRoughness:.3});
  const white=new THREE.MeshPhysicalMaterial({color:0xffffff,roughness:.12,clearcoat:1});
  const dark=new THREE.MeshPhysicalMaterial({color:0x1d1530,roughness:.08,clearcoat:1});
  const iris=new THREE.MeshPhysicalMaterial({color:[0x3b82f6,0x8b5cf6,0x10b981,0xb45309,0x0ea5e9,0xdb2777][index%6],roughness:.15,clearcoat:1});
  const pink=new THREE.MeshStandardMaterial({color:0xff9fb3,roughness:.7});

  function add(parent,material,x,y,z,sx,sy,sz,geo=sphere){
    const m=new THREE.Mesh(geo,material);m.position.set(x,y,z);m.scale.set(sx,sy,sz);
    m.castShadow=true;m.receiveShadow=true;parent.add(m);return m;
  }

  // Body: chubby pear-shaped dinosaur torso, leaning slightly forward
  const torso=add(body,main,0,1.0,.04,.66,.74,.56);
  addShells(body,sphere,0,1.0,.04,.66,.74,.56,p.main,8,.085);
  add(body,belly,0,.9,-.44,.42,.52,.16);
  // hips
  add(body,main,0,.62,.08,.62,.42,.52);

  // Neck
  const neck=add(body,main,0,1.62,-.06,.36,.34,.34);

  const head=new THREE.Group();head.position.set(0,2.06,-.08);body.add(head);
  const skull=add(head,main,0,.02,.06,.70,.62,.60);
  addShells(head,sphere,0,.02,.06,.70,.62,.60,p.main,8,.08);
  // Dinosaur snout: long rounded muzzle projecting forward (-Z)
  const snoutLen=species===2?.62:.56;
  const snout=add(head,main,0,-.17,-.52,.40,.30,snoutLen);
  addShells(head,sphere,0,-.17,-.52,.40,.30,snoutLen,p.main,6,.06);
  add(head,belly,0,-.30,-.62,.30,.16,.40);
  for(const side of [-1,1]){
    add(head,dark,side*.15,-.05,-.52-snoutLen*.82,.045,.035,.03);
  }
  // cheeks
  for(const side of [-1,1]) add(head,pink,side*.47,-.12,-.36,.15,.10,.08);

  // Big glossy eyes on the sides/front of the skull, above the snout
  for(const side of [-1,1]){
    const ex=side*.30, ey=.16, ez=-.50;
    add(head,white,ex,ey,ez,.27,.31,.17);
    add(head,iris,ex,ey-.01,ez-.12,.17,.21,.08);
    add(head,dark,ex,ey-.01,ez-.17,.10,.135,.045);
    add(head,white,ex-side*.05,ey+.08,ez-.205,.06,.07,.025);
    add(head,white,ex+side*.045,ey-.07,ez-.205,.028,.03,.015);
    // upper eyelid line for a soft friendly look
    const lid=new THREE.Mesh(new THREE.TorusGeometry(.28,.025,8,24,Math.PI),main);
    lid.position.set(ex,ey+.02,ez-.02);lid.scale.set(1,1.1,.6);head.add(lid);
    // lashes
    for(let k=0;k<3;k++){
      const lash=add(head,dark,ex+side*(.22+k*.025),ey+.2+k*.035,ez-.08,.012,.06,.012);
      lash.rotation.z=-side*(.6+k*.2);
    }
  }
  // Smile on the snout
  const smile=new THREE.Mesh(new THREE.TorusGeometry(.17,.024,10,28,Math.PI),dark);
  smile.position.set(0,-.27,-.52-snoutLen*.86);smile.rotation.z=Math.PI;head.add(smile);
  const tongue=add(head,pink,0,-.36,-.52-snoutLen*.8,.07,.035,.03);

  // Species features
  if(species===1){
    // triceratops-like frill behind the head, rounded and pastel, plus two blunt brow horns
    const frill=add(head,plateMat,0,.18,.42,.86,.78,.10);
    add(head,belly,0,.18,.47,.66,.58,.08);
    for(const side of [-1,1]){
      const horn=add(head,belly,side*.26,.42,-.42,.08,.26,.08,new THREE.ConeGeometry(1,1,20));
      horn.rotation.x=-.7;
    }
    const nose=add(head,belly,0,.02,-.52-snoutLen*.55,.07,.18,.07,new THREE.ConeGeometry(1,1,20));
    nose.rotation.x=-.5;
  }

  const animal=custom?.animal ?? index%4;
  for(const side of [-1,1]){
    if(animal===0){ // bunny ears
      const ear=add(head,main,side*.30,.86,.10,.15,.50,.11);ear.rotation.z=-side*.2;
      addShells(head,sphere,side*.30,.86,.10,.15,.50,.11,p.main,5,.05,[0,0,-side*.2]);
      const inner=add(head,pink,side*.30,.87,-.005,.075,.34,.035);inner.rotation.z=-side*.2;
    } else if(animal===1){ // cat ears
      const ear=add(head,main,side*.40,.62,.06,.25,.42,.16,new THREE.ConeGeometry(1,1,28));ear.rotation.z=-side*.28;
      const inner=add(head,pink,side*.41,.60,-.07,.13,.24,.05,new THREE.ConeGeometry(1,1,20));inner.rotation.z=-side*.28;
    } else if(animal===2){ // bear ears
      add(head,main,side*.46,.56,.08,.24,.24,.15);
      addShells(head,sphere,side*.46,.56,.08,.24,.24,.15,p.main,5,.05);
      add(head,pink,side*.46,.56,-.05,.13,.13,.05);
    } else { // puppy ears
      const ear=add(head,accent,side*.66,.10,.10,.20,.44,.15);ear.rotation.z=side*.28;
      addShells(head,sphere,side*.66,.10,.10,.20,.44,.15,p.accent,5,.05,[0,0,side*.28]);
    }
  }

  // Tail: thick at the base, tapering, curving up and to the side so it reads from the front
  const tailPts=[];
  const N=14;
  for(let i=0;i<N;i++){
    const t=i/(N-1);
    const r=(species===2?.40:.34)*(1-t)+.05;
    const x=Math.sin(t*2.2)*.55*t+.12*t;
    const y=.62+t*t*.95;
    const z=.45+t*1.35;
    tailPts.push([x,y,z,r]);
    add(body,main,x,y,z,r,r,r*1.25);
  }
  addShells(body,sphere,tailPts[1][0],tailPts[1][1],tailPts[1][2],tailPts[1][3],tailPts[1][3],tailPts[1][3]*1.3,p.main,5,.05);

  // Back plates / spikes along spine and tail
  if(species===0){
    for(let i=0;i<7;i++){
      const t=i/6;
      const s=.40*Math.sin(Math.PI*(.2+.7*t))+.12;
      const z=.30+t*1.35;
      const y=1.62-t*.55+ (t>.6? (t-.6)*1.2:0);
      const plate=add(body,plateMat,Math.sin(t*2.2)*.55*Math.max(0,t-.35),y,z,s*.55,s*1.25,.07);
      plate.rotation.x=-.25;
      plate.rotation.y=Math.PI/2*.0;
    }
  } else {
    for(let i=0;i<9;i++){
      const t=i/8;
      const s=.16*(1-t*.6);
      const z=.34+t*1.5;
      const y=(i<3?1.66-i*.06:.62+Math.pow(Math.max(0,(z-.45)/1.35),2)*.95+ .28*(1-t));
      const spike=add(body,plateMat,Math.sin(Math.min(1,(z-.45)/1.35)*2.2)*.55*Math.min(1,(z-.45)/1.35)+.0,y,z,s*.7,s*1.3,s*.7,new THREE.ConeGeometry(1,1,18));
      spike.rotation.x=.35;
    }
  }

  // Plates peeking out beside the shoulders and a tail curling to the side, so the dinosaur reads from the front.
  for(const side of [-1,1]){
    for(let i=0;i<3;i++){
      const pl=add(body,plateMat,side*(.50+i*.05),1.62-i*.30,.30+i*.06,.07,.30-i*.04,.20-i*.03);
      pl.rotation.z=-side*(.55-i*.1);
    }
  }
  {
    const side = index%2 ? -1 : 1;
    for(let i=0;i<8;i++){
      const t=i/7;
      const rr=(.30*(1-t))+.06;
      add(body,main,side*(.45+t*1.05),.55+t*.55,.30+Math.sin(t*1.6)*.55,rr,rr,rr*1.2);
    }
    const tip=add(body,plateMat,side*1.55,1.12,.78,.12,.20,.12);
    tip.rotation.z=-side*.6;
  }

  // Arms: short dinosaur arms with three little rounded fingers
  for(const [limb,side] of [[rig.leftArm,-1],[rig.rightArm,1]]){
    limb.material=main;
    limb.geometry=new THREE.CapsuleGeometry(.17,.34,10,24);
    limb.position.set(side*.66,1.12,-.10);
    limb.rotation.x=-.35;
    for(const c of [...limb.children])limb.remove(c);
    for(let k=-1;k<=1;k++){
      const f=new THREE.Mesh(sphereLo,main);f.scale.set(.07,.09,.08);
      f.position.set(k*.09,-.36,-.06);limb.add(f);
    }
  }
  // Legs: sturdy dinosaur legs with big three-toed feet
  for(const [leg,side] of [[rig.leftLeg,-1],[rig.rightLeg,1]]){
    leg.material=main;
    leg.geometry=new THREE.CapsuleGeometry(.25,.22,10,24);
    leg.position.set(side*.33,.36,.02);
    for(const c of [...leg.children])leg.remove(c);
    const foot=new THREE.Mesh(sphere,main);foot.scale.set(.30,.15,.40);foot.position.set(0,-.26,-.12);foot.castShadow=true;leg.add(foot);
    for(let k=-1;k<=1;k++){
      const toe=new THREE.Mesh(sphereLo,belly);toe.scale.set(.09,.08,.13);
      toe.position.set(k*.15,-.28,-.46+Math.abs(k)*.04);leg.add(toe);
      const claw=new THREE.Mesh(sphereLo,white);claw.scale.set(.045,.04,.06);
      claw.position.set(k*.15,-.29,-.57+Math.abs(k)*.04);leg.add(claw);
    }
  }

  const outfit=custom?.outfit || OUTFITS[index%OUTFITS.length].id;
  const cloth=(color,extra={})=>new THREE.MeshStandardMaterial({color,roughness:.78,...extra});
  if(outfit==='bow'){
    const red=cloth(0xef4444);
    for(const side of [-1,1]){const wing=add(body,red,side*.18,1.46,-.50,.21,.13,.07);wing.rotation.z=side*.2;}
    add(body,red,0,1.46,-.56,.085,.085,.07);
    // sneakers
    for(const leg of [rig.leftLeg,rig.rightLeg]){
      const s=new THREE.Mesh(sphere,cloth(0x2563eb));s.scale.set(.32,.13,.42);s.position.set(0,-.27,-.14);leg.add(s);
      const sole=new THREE.Mesh(sphere,white);sole.scale.set(.33,.05,.43);sole.position.set(0,-.35,-.14);leg.add(sole);
    }
  } else if(outfit==='rain'){
    const yellow=cloth(0xffd43b,{roughness:.35});
    add(body,yellow,0,1.02,.02,.70,.66,.60);
    for(let i=0;i<3;i++)add(body,cloth(0xffffff),0,1.30-i*.26,-.60,.055,.055,.035);
    const hood=add(head,yellow,0,.10,.30,.76,.66,.46);
    const brim=new THREE.Mesh(new THREE.TorusGeometry(.62,.07,10,36,Math.PI),yellow);
    brim.position.set(0,.08,-.12);brim.rotation.x=Math.PI;head.add(brim);
  } else if(outfit==='party'){
    const hat=add(head,cloth(0xec4899),side0(),1.02,.08,.26,.62,.26,new THREE.ConeGeometry(1,1,32));
    hat.rotation.z=-.18;
    for(let i=0;i<3;i++){const stripe=new THREE.Mesh(new THREE.TorusGeometry(.2-i*.055,.025,8,28),cloth(0xfde047));stripe.rotation.x=Math.PI/2;stripe.position.set(.0+ (i-1)*-.03,.86+i*.17,.08);head.add(stripe);}
    add(head,cloth(0x38bdf8),-.08,1.34,.08,.10,.10,.10);
    for(const side of [-1,1]){
      const ring=new THREE.Mesh(new THREE.TorusGeometry(.29,.04,12,36),cloth(0x7c3aed));
      ring.position.set(side*.30,.16,-.66);head.add(ring);
    }
    add(body,cloth(0x7c3aed),side0(),1.46,-.5,.0,.0,.0);
    const bt=new THREE.Mesh(new THREE.TorusGeometry(.3,.05,8,30),cloth(0x22c55e));
    bt.position.set(0,1.45,-.2);bt.rotation.x=Math.PI/2;bt.scale.set(1.6,1.3,1);body.add(bt);
  } else if(outfit==='pajamas'){
    const blue=cloth(0x60a5fa);
    add(body,blue,0,1.0,.03,.70,.68,.58);
    for(let i=0;i<4;i++){
      const y=.56+i*.27;
      const ring=new THREE.Mesh(new THREE.TorusGeometry(1,.05,8,48),white);
      const k=Math.sqrt(Math.max(.2,1-Math.pow((y-1.0)/.70,2)));
      ring.scale.set(.70*k,.58*k,1);ring.rotation.x=Math.PI/2;ring.position.y=y;body.add(ring);
    }
    for(const leg of [rig.leftLeg,rig.rightLeg]){
      const pj=new THREE.Mesh(new THREE.CapsuleGeometry(.27,.18,8,20),blue);pj.position.y=-.02;leg.add(pj);
    }
    const cap=add(head,blue,0,.74,.18,.40,.52,.38,new THREE.ConeGeometry(1,1,28));cap.rotation.z=-.35;cap.rotation.x=.35;
    add(head,white,.20,1.02,.30,.12,.12,.12);
  } else if(outfit==='super'){
    const cape=new THREE.Mesh(new THREE.PlaneGeometry(1.35,1.45,12,12),new THREE.MeshStandardMaterial({color:0xf43f5e,side:THREE.DoubleSide,roughness:.7}));
    const cp=cape.geometry.attributes.position;
    for(let i=0;i<cp.count;i++)cp.setZ(i,Math.sin(cp.getX(i)*6)*.06);
    cape.position.set(0,1.0,.66);cape.rotation.x=-.2;body.add(cape);
    const collar=new THREE.Mesh(new THREE.TorusGeometry(.36,.07,10,32),cloth(0xf43f5e));
    collar.position.set(0,1.55,-.04);collar.rotation.x=Math.PI/2;collar.scale.set(1.2,1,1);body.add(collar);
    // star emblem
    const star=new THREE.Shape();
    for(let i=0;i<10;i++){const a=i*Math.PI/5+Math.PI/2,r=i%2?.09:.22;const x=Math.cos(a)*r,y=Math.sin(a)*r;i?star.lineTo(x,y):star.moveTo(x,y);}
    const emblem=new THREE.Mesh(new THREE.ShapeGeometry(star),cloth(0xfbbf24));
    emblem.position.set(0,1.12,-.61);emblem.rotation.y=Math.PI;body.add(emblem);
    const mask=new THREE.Mesh(new THREE.TorusGeometry(.62,.0,4,4),cloth(0));
    void mask;
    for(const side of [-1,1]) add(head,cloth(0x1e3a8a),side*.30,.16,-.70,.31,.10,.03);
    add(head,cloth(0x1e3a8a),0,.17,-.70,.12,.05,.03);
  } else if(outfit==='overalls'){
    const denim=cloth(0x3b6fd8);
    add(body,denim,0,.86,.03,.69,.52,.58);
    add(body,cloth(0xfff7d6),0,1.36,-.02,.66,.30,.55);
    for(const side of [-1,1]){
      const strap=add(body,denim,side*.26,1.42,-.40,.08,.34,.05);strap.rotation.z=side*.15;
      add(body,cloth(0xfbbf24),side*.24,1.26,-.52,.05,.05,.03);
    }
    add(body,denim,0,1.02,-.56,.22,.16,.03);
  } else if(outfit==='scarf'){
    const knit=cloth(0xf97316);
    const scarf=new THREE.Mesh(new THREE.TorusGeometry(.40,.14,14,40),knit);
    scarf.position.set(0,1.58,-.05);scarf.rotation.x=Math.PI/2;scarf.scale.set(1.05,1,1);body.add(scarf);
    const tail=add(body,knit,.22,1.22,-.46,.12,.36,.08);tail.rotation.z=.1;
    for(let i=0;i<4;i++)add(body,cloth(0xfff7d6),.22,1.36-i*.1,-.53,.12,.025,.02);
    const beanie=add(head,cloth(0x14b8a6),0,.50,.08,.66,.40,.58,new THREE.SphereGeometry(1,40,20,0,Math.PI*2,0,Math.PI*.5));
    const band=new THREE.Mesh(new THREE.TorusGeometry(.66,.07,10,40),cloth(0xfff7d6));
    band.position.set(0,.50,.08);band.rotation.x=Math.PI/2;band.scale.set(1,1,.9);head.add(band);
    add(head,cloth(0xfff7d6),0,.92,.08,.16,.16,.16);
  }

  if(custom?.photo){
    const tex=photoTexture(custom.photo);
    // Replace the dinosaur head with the player's photo head; ears, body, tail and clothes stay.
    for(const child of [...head.children]){
      if(child===skull) continue;
      // keep ears and hats: ears sit high or to the sides; hide face parts
      const isEar = child.position.y>.45 || Math.abs(child.position.x)>.55;
      if(!isEar) child.visible=false;
    }
    skull.visible=false;
    for(const child of head.children){
      // hide fur shells around the skull
      if(child.isMesh && child.material && child.material.alphaMap && child.position.z>-.1 && child.position.y>-.1 && Math.abs(child.position.x)<.1) child.visible=false;
    }
    const headGroup=new THREE.Group();headGroup.position.set(0,.12,-.10);head.add(headGroup);
    // rounded back of the head in soft hair-like tone, gives the photo head volume
    const backMat=new THREE.MeshStandardMaterial({color:0x6b4a35,roughness:.8});
    const back=add(headGroup,backMat,0,.04,.50,.60,.66,.40);
    const applyHair=()=>{ if(tex.userData.hair){ backMat.color.setRGB(...tex.userData.hair); } };
    applyHair(); setTimeout(applyHair,400); setTimeout(applyHair,1500);
    back.castShadow=true;
    const geo=curvedHeadGeometry();
    const layers=10;
    for(let i=layers;i>=0;i--){
      const front=i===0;
      const mat=front
        ? new THREE.MeshStandardMaterial({map:tex,transparent:true,alphaTest:.35,roughness:.55,side:THREE.DoubleSide})
        : new THREE.MeshStandardMaterial({map:tex,transparent:true,alphaTest:.35,roughness:.8,color:new THREE.Color().setScalar(0.55-0.02*i),side:THREE.DoubleSide});
      const m=new THREE.Mesh(geo,mat);
      m.scale.set(1.95,2.05,1);
      m.position.z=-.50+i*.035;
      m.rotation.y=Math.PI;
      headGroup.add(m);
      if(front) rig.photoFace=m;
    }
    rig.photoHead=headGroup;
  }
  rig.dinoHead=head;
  return rig;
}
function side0(){return 0;}

export async function readPhoto(file){
  if(!file || !file.type.startsWith('image/'))throw new Error('Please choose an image file.');
  if(file.size>15*1024*1024)throw new Error('Please choose an image smaller than 15 MB.');
  const url=URL.createObjectURL(file);
  try{
    const img=new Image();
    img.src=url;
    await img.decode();
    const c=document.createElement('canvas');c.width=c.height=768;
    const ctx=c.getContext('2d');
    const size=Math.min(img.naturalWidth,img.naturalHeight);
    const sx=(img.naturalWidth-size)/2;
    const sy=Math.max(0,(img.naturalHeight-size)/2-size*.05);
    ctx.drawImage(img,sx,Math.min(sy,img.naturalHeight-size),size,size,0,0,768,768);
    return c.toDataURL('image/jpeg',.92);
  } finally {URL.revokeObjectURL(url);}
}
