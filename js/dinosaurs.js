// Cute animal-dinosaur characters and local photo customization. Created by docbeatz.
import * as THREE from '../vendor/three.module.min.js';

const KEY='docbeatz.fruitroyale.avatars';
let settings=[];
try { settings=JSON.parse(localStorage.getItem(KEY)||'[]'); if(!Array.isArray(settings))settings=[]; } catch { settings=[]; }

export const OUTFITS=[
  {id:'bow',name:'Bow Tie & Sneakers'},
  {id:'rain',name:'Yellow Raincoat'},
  {id:'party',name:'Party Hat & Glasses'},
  {id:'pajamas',name:'Striped Pajamas'},
  {id:'super',name:'Super Cape'}
];

export function avatarSettings(slot) {
  return settings[slot] || {enabled:true,photo:null,outfit:OUTFITS[slot%OUTFITS.length].id,animal:slot%4};
}
export function saveAvatar(slot,value) {
  settings[slot]={...avatarSettings(slot),...value};
  try {localStorage.setItem(KEY,JSON.stringify(settings));return true;}
  catch{return false;}
}

let furTexture=null;
function fur() {
  if(furTexture)return furTexture;
  const c=document.createElement('canvas');c.width=c.height=512;
  const x=c.getContext('2d');
  x.fillStyle='#eeeeee';x.fillRect(0,0,512,512);
  let seed=9;const rnd=()=>((seed=seed*16807%2147483647)/2147483647);
  for(let i=0;i<14000;i++) {
    const px=rnd()*512,py=rnd()*512,v=175+Math.floor(rnd()*80);
    x.strokeStyle='rgba('+v+','+v+','+v+',.65)';
    x.lineWidth=1+rnd()*1.5;
    x.beginPath();x.moveTo(px,py);x.lineTo(px+(rnd()-.5)*4,py+4+rnd()*6);x.stroke();
  }
  furTexture=new THREE.CanvasTexture(c);
  furTexture.colorSpace=THREE.SRGBColorSpace;
  furTexture.wrapS=furTexture.wrapT=THREE.RepeatWrapping;
  furTexture.repeat.set(2,2);
  return furTexture;
}

const sphere=new THREE.SphereGeometry(1,32,24);
const tuft=new THREE.ConeGeometry(1,1,6);
const photoTextures=new Map();

function photoTexture(data) {
  if(photoTextures.has(data))return photoTextures.get(data);
  const c=document.createElement('canvas');c.width=c.height=512;
  const ctx=c.getContext('2d');
  const tex=new THREE.CanvasTexture(c);tex.colorSpace=THREE.SRGBColorSpace;
  const img=new Image();
  img.onload=()=>{
    ctx.clearRect(0,0,512,512);
    ctx.save();ctx.beginPath();ctx.ellipse(256,256,248,248,0,0,Math.PI*2);ctx.clip();
    ctx.drawImage(img,0,0,512,512);ctx.restore();
    tex.needsUpdate=true;
  };
  img.src=data;
  if(photoTextures.size>12)photoTextures.clear();
  photoTextures.set(data,tex);
  return tex;
}

export function makeDinosaur(rig,roster,index=0,custom=null) {
  const body=rig.bodyGroup;
  // Keep the original animated limbs, replacing the visible snack body.
  const keep=new Set([rig.leftArm,rig.rightArm,rig.leftLeg,rig.rightLeg]);
  for(const child of [...body.children]) if(!keep.has(child))body.remove(child);

  const palette=[
    {main:0xffb36b,belly:0xfff0cf,accent:0xff8fab},
    {main:0xb9a0f5,belly:0xf5edff,accent:0x8de0d2},
    {main:0x8edbb0,belly:0xfff7d6,accent:0xffc978},
    {main:0xffe083,belly:0xfff9e8,accent:0x93c5fd},
    {main:0xff9f9f,belly:0xfff1e6,accent:0xc4b5fd},
    {main:0x7dd3e8,belly:0xf0fdff,accent:0xf9a8d4}
  ];
  const p=palette[index%palette.length];
  const texture=fur();
  const main=new THREE.MeshStandardMaterial({color:p.main,map:texture,bumpMap:texture,bumpScale:.035,roughness:.92});
  const belly=new THREE.MeshStandardMaterial({color:p.belly,map:texture,roughness:.95});
  const accent=new THREE.MeshStandardMaterial({color:p.accent,roughness:.65});
  const white=new THREE.MeshStandardMaterial({color:0xffffff,roughness:.25});
  const dark=new THREE.MeshStandardMaterial({color:0x30243b,roughness:.2});
  const pink=new THREE.MeshStandardMaterial({color:0xffa6b8,roughness:.8});

  function add(parent,material,x,y,z,sx,sy,sz,geo=sphere) {
    const m=new THREE.Mesh(geo,material);m.position.set(x,y,z);m.scale.set(sx,sy,sz);
    m.castShadow=true;m.receiveShadow=true;parent.add(m);return m;
  }
  function fuzzy(parent,x,y,z,sx,sy,sz,count=100) {
    const core=add(parent,main,x,y,z,sx,sy,sz);
    const inst=new THREE.InstancedMesh(tuft,main,count);
    const d=new THREE.Object3D(),up=new THREE.Vector3(0,1,0);
    for(let i=0;i<count;i++) {
      const yy=1-(i+.5)/count*2;
      const r=Math.sqrt(1-yy*yy),a=i*2.399963;
      const n=new THREE.Vector3(Math.cos(a)*r,yy,Math.sin(a)*r);
      d.position.set(x+n.x*sx,y+n.y*sy,z+n.z*sz);
      d.quaternion.setFromUnitVectors(up,n);
      d.scale.set(.035,.065,.035);
      d.updateMatrix();inst.setMatrixAt(i,d.matrix);
    }
    inst.instanceMatrix.needsUpdate=true;
    parent.add(inst);
    return core;
  }

  fuzzy(body,0,1.02,0,.62,.76,.50,150);
  add(body,belly,0,.98,-.405,.40,.52,.15);

  const head=new THREE.Group();head.position.set(0,2.02,-.02);body.add(head);
  fuzzy(head,0,0,0,.69,.61,.57,150);
  add(head,belly,0,-.19,-.43,.43,.27,.29);
  for(const side of [-1,1]) {
    add(head,white,side*.27,.12,-.47,.245,.28,.15);
    add(head,dark,side*.27,.12,-.595,.135,.175,.065);
    add(head,white,side*.27-.045,.19,-.655,.052,.06,.025);
    add(head,white,side*.27+.045,.065,-.657,.025,.025,.015);
    add(head,pink,side*.46,-.16,-.43,.13,.085,.06);
    add(head,dark,side*.12,-.13,-.705,.025,.018,.018);
  }
  const smile=new THREE.Mesh(new THREE.TorusGeometry(.13,.022,8,20,Math.PI),dark);
  smile.position.set(0,-.23,-.715);smile.rotation.z=Math.PI;head.add(smile);

  const animal=custom?.animal ?? index%4;
  for(const side of [-1,1]) {
    if(animal===0) { // bunny ears
      const ear=add(head,main,side*.34,.72,.02,.18,.53,.13);ear.rotation.z=-side*.18;
      const inner=add(head,pink,side*.34,.73,-.105,.09,.36,.04);inner.rotation.z=-side*.18;
    } else if(animal===1) { // cat ears
      const ear=add(head,main,side*.43,.52,0,.27,.48,.18,new THREE.ConeGeometry(1,1,20));
      ear.rotation.z=-side*.25;
      const inner=add(head,pink,side*.44,.51,-.13,.14,.27,.06,new THREE.ConeGeometry(1,1,16));
      inner.rotation.z=-side*.25;
    } else if(animal===2) { // bear ears
      add(head,main,side*.48,.48,.02,.25,.25,.16);
      add(head,pink,side*.48,.48,-.12,.14,.14,.06);
    } else { // puppy ears
      const ear=add(head,accent,side*.66,.12,.02,.22,.46,.17);ear.rotation.z=side*.25;
    }
  }

  // Curved tail and soft back plates.
  for(let i=0;i<7;i++) {
    const t=i/6;
    const r=.32*(1-t)+.07;
    add(body,main,Math.sin(t*1.8)*.22,.65+t*.45,.38+t*1.15,r,r,r*1.35);
  }
  for(let i=0;i<5;i++) {
    const plate=add(body,accent,0,1.65-i*.25,.43+Math.sin(i*.7)*.13,.13,.22,.12);
    plate.rotation.x=.5;
  }

  for(const [limb,side] of [[rig.leftArm,-1],[rig.rightArm,1]]) {
    limb.material=main;
    limb.geometry=new THREE.CapsuleGeometry(.16,.35,8,16);
    limb.position.set(side*.65,1.15,-.02);
  }
  for(const [leg,side] of [[rig.leftLeg,-1],[rig.rightLeg,1]]) {
    leg.material=main;
    leg.geometry=new THREE.CapsuleGeometry(.21,.25,8,16);
    leg.position.set(side*.31,.36,0);
    const shoe=add(leg,accent,0,-.22,-.12,.25,.15,.36);
    add(leg,white,0,-.29,-.12,.25,.06,.36);
    shoe.castShadow=true;
  }

  const outfit=custom?.outfit || OUTFITS[index%OUTFITS.length].id;
  const cloth=(color)=>new THREE.MeshStandardMaterial({color,roughness:.7});
  if(outfit==='bow') {
    const red=cloth(0xef4444);
    for(const side of [-1,1]) {
      const wing=add(body,red,side*.17,1.48,-.43,.20,.12,.07);
      wing.rotation.z=side*.2;
    }
    add(body,red,0,1.48,-.49,.08,.08,.07);
  } else if(outfit==='rain') {
    const yellow=cloth(0xffd43b);
    add(body,yellow,0,1.08,-.015,.66,.67,.575);
    // Keep the lower belly slightly covered by the coat.
    for(let i=0;i<3;i++)add(body,cloth(0xffffff),0,1.35-i*.27,-.59,.055,.055,.035);
    const hood=add(head,yellow,0,.12,.16,.72,.64,.53);
    hood.scale.z=.48;
  } else if(outfit==='party') {
    const hat=add(head,cloth(0xec4899),0,.83,0,.32,.7,.32,new THREE.ConeGeometry(1,1,24));
    hat.rotation.z=-.08;
    add(head,cloth(0xfde047),.03,1.2,0,.11,.11,.11);
    for(const side of [-1,1]) {
      const ring=new THREE.Mesh(new THREE.TorusGeometry(.25,.035,10,32),cloth(0x7c3aed));
      ring.position.set(side*.27,.12,-.65);head.add(ring);
    }
    add(body,cloth(0x7c3aed),0,1.43,-.43,.38,.09,.10);
  } else if(outfit==='pajamas') {
    const blue=cloth(0x60a5fa);
    add(body,blue,0,1.02,.01,.65,.70,.535);
    for(let i=0;i<4;i++) {
      const y=.57+i*.28;
      const ring=new THREE.Mesh(new THREE.TorusGeometry(1,.045,8,40),white);
      const k=Math.sqrt(Math.max(.2,1-Math.pow((y-1.02)/.72,2)));
      ring.scale.set(.65*k,.54*k,1);
      ring.rotation.x=Math.PI/2;ring.position.y=y;body.add(ring);
    }
    const cap=add(head,blue,0,.66,.03,.43,.55,.4,new THREE.ConeGeometry(1,1,24));
    cap.rotation.z=-.3;
    add(head,white,.18,.94,.03,.13,.13,.13);
  } else if(outfit==='super') {
    const cape=new THREE.Mesh(new THREE.PlaneGeometry(1.25,1.35,8,8),new THREE.MeshStandardMaterial({color:0xf43f5e,side:THREE.DoubleSide,roughness:.8}));
    cape.position.set(0,1.02,.57);cape.rotation.x=-.18;body.add(cape);
    add(body,cloth(0xfbbf24),0,1.15,-.51,.22,.22,.06);
  }

  if(custom?.photo) {
    const tex=photoTexture(custom.photo);
    // A rounded photo face replaces the dinosaur face; ears and dinosaur body remain.
    for(const child of head.children) {
      if(child.position.z<-.35)child.visible=false;
    }
    const backing=add(head,main,0,0,-.40,.62,.65,.25);
    backing.castShadow=false;
    const face=new THREE.Mesh(
      new THREE.CircleGeometry(1,48),
      new THREE.MeshBasicMaterial({map:tex,transparent:true,side:THREE.DoubleSide})
    );
    face.scale.set(.59,.62,1);
    face.position.set(0,0,-.665);
    face.rotation.y=Math.PI;
    head.add(face);
    rig.photoFace=face;
  }
  rig.dinoHead=head;
  return rig;
}

export async function readPhoto(file) {
  if(!file || !file.type.startsWith('image/'))throw new Error('Please choose an image file.');
  if(file.size>15*1024*1024)throw new Error('Please choose an image smaller than 15 MB.');
  const url=URL.createObjectURL(file);
  try {
    const img=new Image();
    img.src=url;
    await img.decode();
    const c=document.createElement('canvas');c.width=c.height=256;
    const ctx=c.getContext('2d');
    const size=Math.min(img.naturalWidth,img.naturalHeight);
    const sx=(img.naturalWidth-size)/2;
    const sy=Math.max(0,(img.naturalHeight-size)/2-size*.05);
    ctx.filter='saturate(1.25) contrast(1.08) brightness(1.04)';
    ctx.drawImage(img,sx,Math.min(sy,img.naturalHeight-size),size,size,0,0,256,256);
    return c.toDataURL('image/jpeg',.88);
  } finally {URL.revokeObjectURL(url);}
}
