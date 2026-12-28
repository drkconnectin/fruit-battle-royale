// Original candy construction and town-building modes. Created by docbeatz.
import * as THREE from '../vendor/three.module.min.js';
import { getTerrainHeight, lagoonAt, PLAYABLE_RADIUS } from './world.js';

const SIZE = 4;
const PIECES = {
  wall: { name:'Wall', icon:'🧱', cost:10 },
  floor: { name:'Floor', icon:'🟫', cost:10 },
  ramp: { name:'Ramp', icon:'📐', cost:15 }
};
const CITY = {
  road: { name:'Road', icon:'🛣', cost:10 },
  home: { name:'Homes', icon:'🏠', cost:40 },
  shop: { name:'Shops', icon:'🏪', cost:50 },
  park: { name:'Park', icon:'🌳', cost:30 },
  power: { name:'Wind Power', icon:'🌀', cost:80 },
  remove: { name:'Remove', icon:'🧹', cost:0 }
};
const N = 12, TILE = 4;
const clamp = (v,a,b) => Math.max(a,Math.min(b,v));

const mats = new Map();
function mat(color, extra={}) {
  const k=color+JSON.stringify(extra);
  if(!mats.has(k)) mats.set(k,new THREE.MeshStandardMaterial({color,roughness:.72,...extra}));
  return mats.get(k);
}
function mesh(parent, geo, color, x,y,z, extra={}) {
  const m=new THREE.Mesh(geo,mat(color,extra));
  m.position.set(x,y,z); m.castShadow=true; m.receiveShadow=true;
  parent.add(m); return m;
}
const B=(p,c,x,y,z,w,h,d,extra)=>mesh(p,new THREE.BoxGeometry(w,h,d),c,x,y,z,extra);
const S=(p,c,x,y,z,r)=>mesh(p,new THREE.SphereGeometry(r,16,12),c,x,y,z);

function structureMesh(type) {
  const g=new THREE.Group();
  if(type==='wall') {
    B(g,0xf3c98b,0,2,0,SIZE,4,.38);
    for(let i=0;i<5;i++) B(g,i%2?0xfff1d6:0xe8a96b,-1.6+i*.8,2,-.21,.12,3.8,.06);
    for(const y of [.15,2,3.85]) B(g,0xf472b6,0,y,0,SIZE+.08,.25,.5);
    B(g,0xfff7ed,0,4.08,0,SIZE+.15,.22,.55);
  } else if(type==='floor') {
    B(g,0xe9bd83,0,-.16,0,SIZE,.32,SIZE);
    for(let i=0;i<4;i++) B(g,i%2?0xf6d7a7:0xf0ca94,-1.5+i, .015,0,.92,.04,SIZE-.08);
    for(const z of [-1.95,1.95]) B(g,0x38bdf8,0,-.12,z,SIZE,.38,.12);
  } else if(type==='ramp') {
    // Rises toward local -Z.
    const h=3, w=SIZE/2;
    const verts=[
      -w,0,w,  w,0,w,  w,h,-w,
      -w,0,w,  w,h,-w, -w,h,-w,
      -w,0,-w, -w,h,-w, w,h,-w,
      -w,0,-w, w,h,-w, w,0,-w,
      -w,0,w, -w,h,-w, -w,0,-w,
      w,0,w, w,0,-w, w,h,-w,
      -w,0,w, -w,0,-w, w,0,-w,
      -w,0,w, w,0,-w, w,0,w
    ];
    const geo=new THREE.BufferGeometry();
    geo.setAttribute('position',new THREE.Float32BufferAttribute(verts,3));
    geo.computeVertexNormals();
    const m=new THREE.Mesh(geo,new THREE.MeshStandardMaterial({color:0xc4a1ef,roughness:.7,side:THREE.DoubleSide}));
    m.castShadow=true;m.receiveShadow=true;g.add(m);
    for(let i=0;i<8;i++) {
      const t=(i+.5)/8;
      const strip=B(g,i%2?0xfff7ed:0xf9a8d4,0,t*h+.035,w-t*SIZE,SIZE-.15,.07,.18);
      strip.rotation.x=Math.atan2(h,SIZE);
    }
  }
  return g;
}

function localPoint(s,x,z) {
  const dx=x-s.x,dz=z-s.z;
  const c=Math.cos(s.rot), n=Math.sin(s.rot);
  // Inverse rotation around Y.
  return {x:c*dx-n*dz,z:n*dx+c*dz};
}

export function builtGround(world,e,x,z) {
  let ground=-Infinity;
  for(const s of world.structures||[]) {
    if(s.type==='wall') continue;
    const p=localPoint(s,x,z);
    if(Math.abs(p.x)>SIZE/2+.05 || Math.abs(p.z)>SIZE/2+.05) continue;
    const y=s.type==='floor' ? s.y : s.y+3*clamp((SIZE/2-p.z)/SIZE,0,1);
    if(y<=e.y+1.05 && y>ground) ground=y;
  }
  return ground;
}

export class Building {
  constructor(game) {
    this.g=game;
    this.structures=[];
    this.city=null;
    this.cityPlayer=null;
    this.cityTool='road';
    this.ray=new THREE.Raycaster();
    this.pickups=[];
    this.uiT=0;
  }

  clear() {
    const g=this.g;
    for(const s of this.structures) this.removeStructure(s,false);
    this.structures=[];
    g.world.structures=[];
    for(const p of this.pickups) g.scene.remove(p.mesh);
    this.pickups=[];
    this.closeCity(false);
    for(const f of g.fighters) { f.build=null; }
    document.querySelectorAll('.build-panel').forEach(e=>e.remove());
  }

  start() {
    const g=this.g;
    g.world.structures=this.structures;
    for(const f of [...g.humans,...g.remotes]) this.ensure(f);
    // Material bundles around the island.
    let seed=43;
    const rnd=()=>((seed=(seed*16807)%2147483647)/2147483647);
    const spots=[];
    for(const h of g.humans) {
      spots.push([h.x-Math.sin(h.yaw)*3-Math.cos(h.yaw)*2,h.z-Math.cos(h.yaw)*3+Math.sin(h.yaw)*2]);
    }
    for(let i=0;i<24;i++) {
      const a=rnd()*Math.PI*2,r=10+rnd()*90;
      spots.push([Math.cos(a)*r,Math.sin(a)*r]);
    }
    spots.forEach(([x,z],i)=>{
      const p=g.world.findSafeSpawn(x,z,.6);
      const m=new THREE.Group();
      for(let k=0;k<3;k++) {
        const log=mesh(m,new THREE.CylinderGeometry(.18,.18,1.3,12),k===1?0xf9a8d4:0xd9a066,0,.22+(k===2?.3:0),(k-1)*.3);
        log.rotation.z=Math.PI/2;
      }
      const gem=mesh(m,new THREE.OctahedronGeometry(.28,1),0x67e8f9,0,1.05,0,{emissive:0x0891b2,emissiveIntensity:.3});
      m.position.set(p.x,getTerrainHeight(p.x,p.z),p.z);
      g.scene.add(m);
      this.pickups.push({mesh:m,x:p.x,z:p.z,active:true,timer:0,gem});
    });
  }

  ensure(f) {
    if(!f.build) f.build={active:false,type:'wall',rot:0,materials:80,level:0,cooldown:0};
    return f.build;
  }

  sendGuest(action) {
    this.g.online?.send({type:'build',to:'host',action});
  }

  command(f,a) {
    const g=this.g;
    if(!f || !f.alive || g.state!=='playing') return false;
    if(g.onlineRole==='guest') {
      if(a.type==='city') { g.showBanner(f,'Town building is available to the host and local players.',2); return false; }
      this.sendGuest(a);
      // Mirror the guest's own build selection for its HUD.
      const b=this.ensure(f);
      if(a.type==='toggle') b.active=!b.active;
      if(a.type==='select' && PIECES[a.piece]) {b.active=true;b.type=a.piece;}
      if(a.type==='rotate') b.rot=(b.rot+1)%4;
      if(a.type==='level') b.level=(b.level+1)%3;
      this.refresh(true);
      return true;
    }
    if(f.duel) return false;
    const b=this.ensure(f);
    let ok=true;
    switch(a.type) {
      case 'toggle':
        if(f.dropping || f.car) {g.showBanner(f,'Build mode works when you are on foot.',1.8);return false;}
        b.active=!b.active;
        if(b.active) {b.rot=this.facing(f);b.level=0;}
        break;
      case 'select':
        if(PIECES[a.piece]) {b.type=a.piece;b.active=true;}
        break;
      case 'rotate': b.rot=(b.rot+1)%4; break;
      case 'level': b.level=(b.level+1)%3; break;
      case 'place': ok=this.place(f); break;
      case 'gather': ok=this.gather(f); break;
      case 'undo': {
        const s=[...this.structures].reverse().find(s=>s.owner===f.id);
        if(s) {this.removeStructure(s);b.materials=Math.min(300,b.materials+PIECES[s.type].cost);}
        else ok=false;
        break;
      }
      case 'city': ok=this.openCity(f); break;
      default: ok=false;
    }
    this.refresh(true);
    return ok;
  }

  facing(f) {
    return ((Math.round(f.yaw/(Math.PI/2))%4)+4)%4;
  }

  placement(f) {
    const b=this.ensure(f);
    const rot=b.rot*Math.PI/2;
    const fx=-Math.sin(rot),fz=-Math.cos(rot);
    let x,z;
    if(b.type==='wall') {
      x=f.x+fx*3.2; z=f.z+fz*3.2;
    } else {
      x=f.x+fx*2.5; z=f.z+fz*2.5;
    }
    let base=getTerrainHeight(x,z);
    // Stack onto an existing floor or continue from the player's current height.
    if(f.y>base+.6) base=f.y;
    if(b.type==='ramp') {
      // Start the low end near the player's feet.
      x=f.x+fx*2.0; z=f.z+fz*2.0;
      base=Math.max(getTerrainHeight(f.x,f.z),f.y);
    }
    if(b.type==='floor') {
      // A floor at ground level is a low platform; raised floors align with the player.
      base=f.y>getTerrainHeight(f.x,f.z)+.6 ? f.y : base+.35;
    }
    base+=b.level*3;
    return {type:b.type,x,y:base,z,rot};
  }

  place(f) {
    const g=this.g,b=this.ensure(f);
    if(f.car||f.dropping||!f.alive) return false;
    const p=this.placement(f), cost=PIECES[p.type].cost;
    if(b.materials<cost) {g.showBanner(f,'Not enough wafer materials. Collect bundles or press Gather.',2.2);return false;}
    if(Math.hypot(p.x,p.z)>PLAYABLE_RADIUS-2 || lagoonAt(p.x,p.z)) {g.showBanner(f,'Build on dry land on the island.',1.8);return false;}
    if(this.structures.length>=120) {g.showBanner(f,'Building limit reached. Undo a piece to build more.',2);return false;}
    const duplicate=this.structures.some(s=>s.type===p.type && Math.hypot(s.x-p.x,s.z-p.z)<1.1 && Math.abs(s.y-p.y)<1);
    if(duplicate) {g.showBanner(f,'There is already a piece here. Move forward or rotate.',1.8);return false;}
    const s={...p,id:this.seqSafe(),owner:f.id};
    this.addStructure(s);
    b.materials-=cost;
    g.sound.crateOpen();
    return true;
  }

  seqSafe(){this.seq=(this.seq||0)+1;return this.seq;}

  addStructure(s) {
    const g=this.g;
    s.mesh=structureMesh(s.type);
    s.mesh.position.set(s.x,s.y,s.z);
    s.mesh.rotation.y=s.rot;
    g.scene.add(s.mesh);
    if(s.type==='wall') {
      const sideways=Math.abs(Math.sin(s.rot))>.5;
      s.collider={type:'box',x:s.x,z:s.z,hx:sideways?.22:2,hz:sideways?2:.22,topY:s.y+4,bottomY:s.y,label:'candy-wall',built:true};
      g.world.colliders.push(s.collider);
    }
    this.structures.push(s);
    g.world.structures=this.structures;
    return s;
  }

  removeStructure(s,removeFromList=true) {
    const g=this.g;
    if(s.mesh) {
      g.scene.remove(s.mesh);
      s.mesh.traverse(o=>{if(o.geometry)o.geometry.dispose();});
    }
    if(s.collider) g.world.colliders=g.world.colliders.filter(c=>c!==s.collider);
    if(removeFromList) this.structures=this.structures.filter(x=>x!==s);
    g.world.structures=this.structures;
  }

  gather(f) {
    const g=this.g,b=this.ensure(f);
    if(b.cooldown>0) return false;
    b.cooldown=1.2;
    let amount=0;
    for(const p of this.pickups) {
      if(p.active && Math.hypot(p.x-f.x,p.z-f.z)<4) {
        p.active=false;p.timer=30;p.mesh.visible=false;amount+=30;
      }
    }
    if(!amount) {
      // Gather a small amount from nearby scenery, with a cooldown.
      const near=g.world.colliders.some(c=>!c.car && !c.built && Math.hypot(c.x-f.x,c.z-f.z)<5+(c.r||Math.max(c.hx||0,c.hz||0)));
      amount=near?15:5;
    }
    b.materials=Math.min(300,b.materials+amount);
    g.showBanner(f,'+'+amount+' wafer materials',1.3);
    g.spawnBurst(f.x,f.y+1,f.z,0xf6d7a7,5);
    return true;
  }

  snapshot() {
    const r=v=>+v.toFixed(2);
    return {
      structures:this.structures.map(s=>({id:s.id,type:s.type,x:r(s.x),y:r(s.y),z:r(s.z),rot:r(s.rot),owner:s.owner})),
      materials:this.g.fighters.filter(f=>f.build).map(f=>[f.id,f.build.materials])
    };
  }

  apply(snap) {
    if(!snap) return;
    const ids=new Set(snap.structures.map(s=>s.id));
    for(const s of [...this.structures]) if(!ids.has(s.id)) this.removeStructure(s);
    const have=new Set(this.structures.map(s=>s.id));
    for(const s of snap.structures) if(!have.has(s.id)) this.addStructure({...s});
    for(const [id,n] of snap.materials||[]) {
      const f=this.g.fighters.find(f=>f.id===id);
      if(f)this.ensure(f).materials=n;
    }
  }

  update(dt) {
    const g=this.g;
    if(g.state!=='playing') {
      if(this.cityPlayer) this.closeCity(false);
      this.refresh(false);
      return;
    }
    if(g.onlineRole!=='guest') {
      for(const f of [...g.humans,...g.remotes]) {
        const b=this.ensure(f);
        b.cooldown=Math.max(0,b.cooldown-dt);
        // Reward gathering from crates and popped monsters.
        const crates=f.cratesOpened||0, pops=f.monstersPopped||0;
        if(b.crates===undefined){b.crates=crates;b.pops=pops;}
        if(crates>b.crates)b.materials=Math.min(300,b.materials+30*(crates-b.crates));
        if(pops>b.pops)b.materials=Math.min(300,b.materials+20*(pops-b.pops));
        b.crates=crates;b.pops=pops;
        if(f.alive&&!f.dropping&&!f.car) {
          for(const p of this.pickups) {
            if(p.active&&Math.hypot(p.x-f.x,p.z-f.z)<1.8&&Math.abs(f.y-p.mesh.position.y)<3) {
              p.active=false;p.timer=30;p.mesh.visible=false;
              b.materials=Math.min(300,b.materials+30);
              g.showBanner(f,'+30 wafer materials',1.3);
            }
          }
        }
        if((!f.alive||f.car||f.duel)&&b.active)b.active=false;
      }
      for(const p of this.pickups) {
        if(!p.active){p.timer-=dt;if(p.timer<=0){p.active=true;p.mesh.visible=true;}}
        else p.gem.rotation.y+=dt*2;
      }
    }
    if(this.cityPlayer) {
      if(!this.cityPlayer.alive)this.closeCity(false);
      else this.updateCity(dt);
    }
    this.uiT-=dt;
    if(this.uiT<=0){this.uiT=.15;this.refresh(false);}
  }

  players() {
    const g=this.g;
    if(g.onlineRole==='guest')return g.fighters.filter(f=>f.id===g.guestFighterId);
    return g.humans;
  }

  refresh(force) {
    const g=this.g;
    for(const f of this.players()) {
      const root=g.onlineRole==='guest'?document.getElementById('guest-adventure'):f.hud?.root;
      if(!root)continue;
      let panel=[...root.children].find(e=>e.classList.contains('build-panel'));
      const b=this.ensure(f);
      const visible=g.state==='playing'&&f.alive&&b.active&&!f.duel;
      if(!visible){if(panel)panel.hidden=true;continue;}
      if(!panel) {
        panel=document.createElement('div');panel.className='build-panel';root.appendChild(panel);
        panel.addEventListener('click',e=>{
          e.stopPropagation();
          const btn=e.target.closest('[data-build]');if(!btn)return;
          btn.blur();
          const v=btn.dataset.build;
          if(PIECES[v])this.command(f,{type:'select',piece:v});
          else this.command(f,{type:v});
        });
        panel.addEventListener('pointerdown',e=>e.stopPropagation());
      }
      panel.hidden=false;
      const key=[b.type,b.materials,b.rot,b.level].join('|');
      if(panel._key===key)continue;
      panel._key=key;
      panel.innerHTML='<div class="build-title"><b>🧱 Candy Build</b><span>Wafer materials: <b>'+b.materials+'</b></span><button type="button" data-build="toggle">✕ Done</button></div>'+
        '<div class="build-options">'+Object.entries(PIECES).map(([k,p])=>'<button type="button" data-build="'+k+'" class="'+(b.type===k?'active':'')+'">'+p.icon+' '+p.name+' <small>'+p.cost+'</small></button>').join('')+'</div>'+
        '<div class="build-options"><button type="button" class="primary" data-build="place">Place '+PIECES[b.type].name+'</button>'+
        '<button type="button" data-build="rotate">↻ Rotate</button><button type="button" data-build="level">Height: '+(b.level*3)+' m</button>'+
        '<button type="button" data-build="gather">＋ Gather</button><button type="button" data-build="undo">↶ Undo</button></div>'+
        '<div class="build-help">'+(f.slot===1?'P2: use these buttons':'B build mode · V chocolate · Enter/click Place · Z rotate · 7/8/9 choose piece')+'</div>';
    }
  }

  // ------------------------------------------------------------ town
  openCity(f) {
    const g=this.g;
    if(f.dropping){g.showBanner(f,'Land first to visit your town.',1.8);return false;}
    if(this.cityPlayer && this.cityPlayer!==f){g.showBanner(f,'Another player is visiting the town.',1.8);return false;}
    if(!this.city)this.createCity();
    this.cityPlayer=f;
    this.ensure(f).active=false;
    g.keys.clear();g.mouseDown=false;
    if(document.pointerLockElement){try{document.exitPointerLock();}catch{}}
    this.cityUI.hidden=false;
    document.body.classList.add('city-open');
    this.cityTool='road';
    this.recalcCity();
    this.renderCityUI();
    return true;
  }

  closeCity(save=true) {
    if(save&&this.city)this.saveCity();
    this.cityPlayer=null;
    if(this.cityUI)this.cityUI.hidden=true;
    document.body.classList.remove('city-open');
    this.g.keys.clear();this.g.mouseDown=false;
  }

  createCity() {
    const scene=new THREE.Scene();
    scene.background=new THREE.Color(0xbae6fd);
    scene.fog=new THREE.Fog(0xbae6fd,90,180);
    scene.add(new THREE.HemisphereLight(0xffffff,0x86a96b,1.8));
    const sun=new THREE.DirectionalLight(0xfff4dc,2.2);
    sun.position.set(-25,50,30);sun.castShadow=true;
    sun.shadow.mapSize.set(2048,2048);
    Object.assign(sun.shadow.camera,{left:-40,right:40,top:40,bottom:-40,near:1,far:150});
    scene.add(sun);
    const camera=new THREE.PerspectiveCamera(45,1,.5,250);
    const base=B(scene,0x8bcf72,0,-.7,0,N*TILE+8,1.4,N*TILE+8);
    base.castShadow=false;
    const tiles=[];
    for(let z=0;z<N;z++)for(let x=0;x<N;x++) {
      const t=B(scene,(x+z)%2?0x9bd77e:0xa5df87,(x-(N-1)/2)*TILE,-.02,(z-(N-1)/2)*TILE,TILE-.08,.12,TILE-.08);
      t.castShadow=false;t.userData.tile=z*N+x;tiles.push(t);
    }
    // Decorative trees around the town boundary.
    for(let i=0;i<32;i++) {
      const side=i%4,along=(Math.floor(i/4)/7-.5)*N*TILE;
      const edge=N*TILE/2+2.2;
      const x=side<2?along:(side===2?-edge:edge);
      const z=side<2?(side===0?-edge:edge):along;
      this.tree(scene,x,z,.9);
    }
    this.city={scene,camera,tiles,grid:Array(N*N).fill(null),coins:600,tick:0,angle:Math.PI/4,zoom:1,population:0,income:0,happiness:70,day:1,objects:new Map()};
    // A starter road gives the town an entrance.
    for(let x=0;x<4;x++)this.setTile(6*N+x,'road',false);
    try {
      const saved=JSON.parse(localStorage.getItem('docbeatz.fruitroyale.town')||'null');
      if(saved&&Array.isArray(saved.grid)&&saved.grid.length===N*N) {
        for(let i=0;i<N*N;i++)this.setTile(i,null,false);
        saved.grid.forEach((t,i)=>{if(t&&CITY[t.type]&&t.type!=='remove')this.setTile(i,t.type,false,t.level||1);});
        if(Number.isFinite(saved.coins))this.city.coins=saved.coins;
      }
    } catch {}
    this.makeCityUI();
  }

  tree(parent,x,z,scale=1) {
    const g=new THREE.Group();g.position.set(x,0,z);g.scale.setScalar(scale);
    mesh(g,new THREE.CylinderGeometry(.13,.2,1.1,10),0x9a6844,0,.55,0);
    S(g,0x4ade80,0,1.55,0,.75);
    S(g,0x65d98b,.35,1.9,.1,.5);
    parent.add(g);return g;
  }

  setTile(index,type,charge=true,level=1) {
    const c=this.city;
    if(!c||index<0||index>=N*N)return false;
    const old=c.grid[index];
    if(charge) {
      if(type==='remove') {
        if(!old)return false;
        c.coins+=Math.floor(CITY[old.type].cost*.5);
        type=null;
      } else {
        if(!CITY[type])return false;
        if(old) {this.cityMessage('This tile is occupied. Remove it or choose an empty tile.');return false;}
        if(c.coins<CITY[type].cost){this.cityMessage('Not enough town coins. Wait for income or remove a building.');return false;}
        c.coins-=CITY[type].cost;
      }
    }
    const obj=c.objects.get(index);
    if(obj){c.scene.remove(obj);c.objects.delete(index);}
    c.grid[index]=type?{type,level}:null;
    if(type) {
      const obj=this.cityObject(type,level,index);
      obj.position.set((index%N-(N-1)/2)*TILE,.06,(Math.floor(index/N)-(N-1)/2)*TILE);
      c.scene.add(obj);c.objects.set(index,obj);
    }
    // Refresh neighboring roads for connected markings.
    if(type==='road'||old?.type==='road') {
      for(const j of [index,...this.neighbors(index)]) {
        if(c.grid[j]?.type==='road') {
          const prev=c.objects.get(j);if(prev)c.scene.remove(prev);
          const road=this.cityObject('road',1,j);
          road.position.set((j%N-(N-1)/2)*TILE,.06,(Math.floor(j/N)-(N-1)/2)*TILE);
          c.scene.add(road);c.objects.set(j,road);
        }
      }
    }
    return true;
  }

  neighbors(i) {
    const x=i%N,z=Math.floor(i/N),out=[];
    if(x>0)out.push(i-1);if(x<N-1)out.push(i+1);
    if(z>0)out.push(i-N);if(z<N-1)out.push(i+N);
    return out;
  }

  cityObject(type,level,index) {
    const g=new THREE.Group();
    if(type==='road') {
      B(g,0x64748b,0,.05,0,TILE,.12,TILE);
      const dirs=[[1,0],[-1,0],[0,1],[0,-1]];
      for(const [dx,dz] of dirs) {
        const x=index%N+dx,z=Math.floor(index/N)+dz;
        if(x<0||z<0||x>=N||z>=N||this.city?.grid[z*N+x]?.type!=='road')continue;
        const line=B(g,0xfff7ed,dx*1.05,.125,dz*1.05,dx?1.1:.13,.025,dz?1.1:.13);
        line.castShadow=false;
      }
    } else if(type==='home'||type==='shop') {
      const home=type==='home';
      B(g,home?0xc7efac:0xfde7c7,0,.04,0,3.8,.1,3.8);
      const floors=home?1+level:1+level;
      const h=1.25*floors;
      const colors=home?[0xffe4b5,0xfbcfe8,0xbfdbfe,0xddd6fe]:[0xfef3c7,0xa7f3d0,0xfed7aa,0xbae6fd];
      const color=colors[index%colors.length];
      B(g,color,0,h/2+.1,0,2.65,h,2.55);
      if(home) {
        const roof=mesh(g,new THREE.ConeGeometry(2.15,1.35,4),index%2?0xf472b6:0xfb7185,0,h+.77,0);
        roof.rotation.y=Math.PI/4;
      } else {
        B(g,0x0ea5e9,0,h+.25,0,2.95,.35,2.85);
        B(g,0xfbbf24,0,1.65,1.55,2.9,.18,.65);
        B(g,0xffffff,0,h+.65,1.1,1.8,.65,.15);
      }
      B(g,0x9a6844,0,.65,1.29,.55,1.1,.06);
      for(let fl=0;fl<floors;fl++)for(const side of [-1,1]) {
        B(g,0x7dd3fc,side*.78,.85+fl*1.25,1.3,.55,.6,.06,{emissive:0x164e63,emissiveIntensity:.15});
        B(g,0x7dd3fc,side*1.34,.85+fl*1.25,0,.06,.6,.7);
      }
    } else if(type==='park') {
      B(g,0x65bd62,0,.04,0,3.8,.1,3.8);
      this.tree(g,-1,-.9,.85);this.tree(g,1,.8,.7);
      mesh(g,new THREE.CylinderGeometry(.75,.85,.3,20),0xe0f2fe,.7,-.0+ .2,-.8);
      mesh(g,new THREE.CylinderGeometry(.6,.6,.05,20),0x38bdf8,.7,.38,-.8);
      B(g,0xf5dfaa,-.6,.11,1.1,1.8,.05,.5);
      for(let k=0;k<5;k++)S(g,[0xf472b6,0xfde047,0xffffff][k%3],-1.5+k*.25,.2,1.5,.13);
    } else if(type==='power') {
      B(g,0xd9f99d,0,.04,0,3.8,.1,3.8);
      mesh(g,new THREE.CylinderGeometry(.18,.35,4.5,16),0xf8fafc,0,2.3,0);
      const rotor=new THREE.Group();rotor.position.set(0,4.5,.3);
      for(let k=0;k<3;k++) {
        const pivot=new THREE.Group();pivot.rotation.z=k*Math.PI*2/3;
        B(pivot,0xffffff,0,.9,0,.28,1.8,.08);rotor.add(pivot);
      }
      g.add(rotor);g.userData.rotor=rotor;
    }
    return g;
  }

  recalcCity() {
    const c=this.city;if(!c)return;
    // Roads connected to the western entrance carry residents and goods.
    const connected=new Set();
    const starts=c.grid.map((t,i)=>t?.type==='road'?i:-1).filter(i=>i>=0);
    let queue=[];
    if(c.grid[6*N]?.type==='road')queue=[6*N];
    else if(starts.length)queue=[starts[0]];
    while(queue.length) {
      const i=queue.shift();if(connected.has(i))continue;
      connected.add(i);queue.push(...this.neighbors(i).filter(j=>!connected.has(j)&&c.grid[j]?.type==='road'));
    }
    let population=0,jobs=0,parks=0,power=0,unconnected=0;
    c.grid.forEach((t,i)=>{
      if(!t)return;
      t.connected=this.neighbors(i).some(j=>connected.has(j));
      if(t.type==='home'||t.type==='shop') {
        if(!t.connected){unconnected++;return;}
        if(t.type==='home')population+=4*t.level;
        else jobs+=5*t.level;
      }
      if(t.type==='park')parks++;
      if(t.type==='power')power+=30;
    });
    c.population=population;c.jobs=jobs;c.power=power;c.unconnected=unconnected;
    c.happiness=clamp(55+parks*8+(power>=population?10:-10)+(jobs>=population*.5?10:0),0,100);
    c.income=Math.round(population*1.5+Math.min(jobs,population+4)*1.2);
  }

  updateCity(dt) {
    const c=this.city;
    for(const o of c.objects.values())if(o.userData.rotor)o.userData.rotor.rotation.z+=dt*1.8;
    c.tick+=dt;
    if(c.tick>=4) {
      c.tick=0;c.day++;
      this.recalcCity();
      c.coins+=c.income;
      c.grid.forEach((t,i)=>{
        if(!t||!['home','shop'].includes(t.type)||!t.connected||t.level>=3)return;
        const nearPark=this.neighbors(i).some(j=>c.grid[j]?.type==='park');
        const chance=.18+(nearPark?.2:0)+(c.power>0?.12:0);
        if(Math.random()<chance)this.setTile(i,t.type,false,t.level+1);
      });
      this.recalcCity();this.saveCity();this.renderCityUI();
    }
  }

  saveCity() {
    if(!this.city)return;
    try{localStorage.setItem('docbeatz.fruitroyale.town',JSON.stringify({grid:this.city.grid.map(t=>t?{type:t.type,level:t.level}:null),coins:this.city.coins}));}catch{}
  }

  makeCityUI() {
    const ui=document.createElement('div');ui.id='city-ui';ui.hidden=true;
    ui.innerHTML='<div class="city-top"><div><b>🏘 Sunny Snack Town</b><div id="city-stats"></div></div><div class="city-camera"><button type="button" data-city="left">↶ Rotate</button><button type="button" data-city="right">↷</button><button type="button" data-city="in">＋</button><button type="button" data-city="out">−</button><button type="button" data-city="close" class="primary">Back to island</button></div></div>'+
      '<div class="city-bottom"><div id="city-message"></div><div class="city-tools">'+Object.entries(CITY).map(([k,t])=>'<button type="button" data-city="'+k+'"><span>'+t.icon+'</span><b>'+t.name+'</b><small>'+(k==='remove'?'Refund 50%':t.cost+' coins')+'</small></button>').join('')+'</div><small>Tap or drag to place. Connect homes and shops to roads. Parks and wind power help your town grow. Town coins are only for this game.</small></div>';
    document.body.appendChild(ui);this.cityUI=ui;
    ui.addEventListener('click',e=>{
      const b=e.target.closest('[data-city]');if(!b)return;
      const k=b.dataset.city,c=this.city;
      if(k==='close')this.closeCity();
      else if(k==='left')c.angle-=Math.PI/4;
      else if(k==='right')c.angle+=Math.PI/4;
      else if(k==='in')c.zoom=clamp(c.zoom-.15,.55,1.5);
      else if(k==='out')c.zoom=clamp(c.zoom+.15,.55,1.5);
      else this.cityTool=k;
      b.blur();this.renderCityUI();
    });
    const canvas=this.g.canvas;
    let painting=false,last=-1;
    const paint=e=>{
      if(!this.cityPlayer)return;
      const rect=canvas.getBoundingClientRect();
      const nd=new THREE.Vector2((e.clientX-rect.left)/rect.width*2-1,-(e.clientY-rect.top)/rect.height*2+1);
      this.ray.setFromCamera(nd,this.city.camera);
      const hit=this.ray.intersectObjects(this.city.tiles,false)[0];
      if(!hit)return;
      const i=hit.object.userData.tile;
      if(i===last)return;
      last=i;
      if(this.city.grid[i]&&this.cityTool!=='remove')return;
      if(this.setTile(i,this.cityTool,true)) {
        this.recalcCity();this.saveCity();
        const t=this.city.grid[i];
        this.cityMessage(t&&['home','shop'].includes(t.type)&&!t.connected?'This zone needs a road next to it before residents can move in.':'');
        this.renderCityUI();
      }
    };
    canvas.addEventListener('pointerdown',e=>{
      if(!this.cityPlayer)return;
      e.preventDefault();e.stopImmediatePropagation();
      painting=true;last=-1;canvas.setPointerCapture?.(e.pointerId);paint(e);
    },true);
    canvas.addEventListener('pointermove',e=>{if(this.cityPlayer&&painting){e.stopImmediatePropagation();paint(e);}},true);
    const stop=()=>{painting=false;last=-1;};
    window.addEventListener('pointerup',stop);window.addEventListener('pointercancel',stop);
    canvas.addEventListener('mousedown',e=>{if(this.cityPlayer)e.stopImmediatePropagation();},true);
  }

  cityMessage(text) {
    this.cityMsg=text;
    const el=document.getElementById('city-message');
    if(el)el.textContent=text||'Choose a tool and build your town.';
  }

  renderCityUI() {
    const c=this.city;if(!c||!this.cityUI)return;
    document.getElementById('city-stats').textContent='Day '+c.day+' · 🪙 '+c.coins+' coins · 👥 '+c.population+' residents · Jobs '+c.jobs+' · Income +'+c.income+' · Happy '+c.happiness+'%'+(c.unconnected?' · '+c.unconnected+' need a road':'');
    this.cityUI.querySelectorAll('[data-city]').forEach(b=>b.classList.toggle('active',b.dataset.city===this.cityTool));
    this.cityMessage(this.cityMsg||'');
  }

  renderCity() {
    if(!this.cityPlayer||!this.city)return false;
    const g=this.g,c=this.city;
    const w=g.canvas.clientWidth||innerWidth,h=g.canvas.clientHeight||innerHeight;
    c.camera.aspect=w/h;
    const dist=(c.camera.aspect<1?100:68)*c.zoom;
    c.camera.position.set(Math.sin(c.angle)*dist*.72,dist*.72,Math.cos(c.angle)*dist*.72);
    c.camera.lookAt(0,0,0);c.camera.updateProjectionMatrix();
    g.renderer.setScissorTest(false);g.renderer.setViewport(0,0,w,h);
    g.renderer.render(c.scene,c.camera);
    return true;
  }
}
