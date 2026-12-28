// On-screen controls, adventure HUD and avatar customization. Created by docbeatz.
import * as THREE from '../vendor/three.module.min.js';
import { fireChocolate, callAdventureVehicle } from './adventure.js';
import { toggleCar } from './features.js';
import { avatarSettings, saveAvatar, readPhoto, OUTFITS } from './dinosaurs.js';
import { createSnackFighter, animateSnackFighter, SNACK_ROSTER } from './characters.js';
import { LAGOONS } from './world.js';

export class AdventureUI {
  constructor(game) {
    this.g=game;
    this.touch=[0,1,2,3,4,5].map(()=>({x:0,y:0,jump:false,jumpLatch:false,fire:false,sprint:false,up:false,down:false,lookX:0,lookY:0}));
    this.enabled=!!(window.matchMedia?.('(pointer: coarse)').matches || navigator.maxTouchPoints>0);
    this.menus=new Map();
    this.timer=0;
    this.guestRoot=document.createElement('div');
    this.guestRoot.id='guest-adventure';
    this.guestRoot.className='pane-hud';
    Object.assign(this.guestRoot.style,{left:'0',top:'0',width:'100%',height:'100%',border:'0',boxShadow:'none'});
    this.guestRoot.hidden=true;
    document.getElementById('hud-layer').appendChild(this.guestRoot);

    this.applyEnabled();

    window.addEventListener('pointerdown',e=>{
      if(e.pointerType==='touch'&&!this.enabled){this.enabled=true;this.applyEnabled();}
    },true);

    window.addEventListener('keydown',e=>this.onKey(e),true);
    window.addEventListener('keyup',e=>{
      if(this.g.duels?.key(e)){e.stopImmediatePropagation();}
    },true);
    window.addEventListener('blur',()=>this.resetTouch());

    // Dragging on the game view with a finger turns the camera.
    const canvas=game.canvas;
    const looks=new Map();
    canvas.addEventListener('pointerdown',e=>{
      if(e.pointerType!=='touch'||game.state!=='playing'||game.building?.cityPlayer)return;
      const f=this.playerAt(e.clientX,e.clientY);
      if(!f)return;
      looks.set(e.pointerId,{slot:game.onlineRole==='guest'?0:f.slot,x:e.clientX,y:e.clientY});
      canvas.setPointerCapture?.(e.pointerId);
    });
    canvas.addEventListener('pointermove',e=>{
      const l=looks.get(e.pointerId);if(!l)return;
      const t=this.touch[l.slot];
      t.lookX+=(e.clientX-l.x)*.006;
      t.lookY+=(e.clientY-l.y)*.006;
      l.x=e.clientX;l.y=e.clientY;
    });
    const end=e=>looks.delete(e.pointerId);
    canvas.addEventListener('pointerup',end);canvas.addEventListener('pointercancel',end);
    // Prevent a touch on the canvas from also acting as a mouse shot.
    canvas.addEventListener('touchstart',e=>e.preventDefault(),{passive:false});
  }

  addLobbyButtons() {
    const bar=document.querySelector('#social-bar .mode-row');
    if(bar) {
      const avatar=document.createElement('button');
      avatar.type='button';avatar.id='btn-dino-avatar';avatar.className='pill-btn accent';
      avatar.textContent='🦖 Dino & Photo Avatar';
      avatar.addEventListener('click',()=>this.openAvatar());
      bar.appendChild(avatar);
      const touch=document.createElement('button');
      touch.type='button';touch.id='btn-touch-toggle';touch.className='pill-btn';
      const update=()=>touch.textContent='📱 Touch Controls: '+(this.enabled?'On':'Off');
      touch.addEventListener('click',()=>{this.enabled=!this.enabled;this.applyEnabled();update();});
      update();bar.appendChild(touch);
    }
  }

  applyEnabled() {
    document.body.classList.toggle('touch-controls',this.enabled);
    if(!this.enabled)this.resetTouch();
  }

  resetTouch() {
    for(const t of this.touch)Object.assign(t,{x:0,y:0,jump:false,jumpLatch:false,fire:false,sprint:false,up:false,down:false,lookX:0,lookY:0});
    document.querySelectorAll('.tc-knob').forEach(k=>k.style.transform='translate(-50%,-50%)');
    document.querySelectorAll('.tc-btn.on').forEach(b=>b.classList.remove('on'));
  }

  playerAt(x,y) {
    const g=this.g;
    if(g.onlineRole==='guest')return g.fighters.find(f=>f.id===g.guestFighterId);
    return g.humans.find(h=>{
      const r=h.hud?.root.getBoundingClientRect();
      return r&&x>=r.left&&x<=r.right&&y>=r.top&&y<=r.bottom;
    });
  }

  onKey(e) {
    const g=this.g;
    if(g.state!=='playing')return;
    if(e.target?.matches?.('input,textarea,select'))return;
    const consume=()=>{e.preventDefault();e.stopImmediatePropagation();};
    if(g.building?.cityPlayer) {
      if(e.code==='Escape')g.building.closeCity();
      consume();return;
    }
    if(g.duels?.key(e)){consume();return;}
    const p1=g.onlineRole==='guest'?g.fighters.find(f=>f.id===g.guestFighterId):g.humans[0];
    const p2=g.onlineRole==='guest'?null:g.humans[1];
    if(e.code==='KeyV'&&p1){fireChocolate(g,p1);consume();return;}
    if(e.code==='KeyL'&&p2){fireChocolate(g,p2);consume();return;}
    if(e.repeat)return;
    if(e.code==='KeyB'&&p1){g.building.command(p1,{type:'toggle'});consume();return;}
    if(e.code==='KeyU'&&p2){g.building.command(p2,{type:'toggle'});consume();return;}
    if(e.code==='KeyY'&&p1){g.building.command(p1,{type:'city'});consume();return;}
    if(p1?.build?.active) {
      const map={Digit7:{type:'select',piece:'wall'},Digit8:{type:'select',piece:'floor'},Digit9:{type:'select',piece:'ramp'},KeyZ:{type:'rotate'},KeyJ:{type:'place'},KeyP:{type:'gather'}};
      if(map[e.code]){g.building.command(p1,map[e.code]);consume();}
    }
  }

  attach(f,root=f.hud?.root) {
    if(!root||root.querySelector('.adventure-actions'))return;
    const g=this.g;
    const slot=g.onlineRole==='guest'?0:f.slot;
    const actions=document.createElement('div');
    actions.className='adventure-actions';
    actions.innerHTML=
      '<button type="button" data-a="challenge">🎯 Challenge'+(slot===0?' <kbd>T</kbd>':slot===1?' <kbd>\\</kbd>':'')+'</button>'+
      '<button type="button" data-a="chocolate">🍫 Chocolate'+(slot===0?' <kbd>V</kbd>':'')+'</button>'+
      '<button type="button" data-a="vehicles">✈ Vehicles</button>'+
      '<button type="button" data-a="build">🧱 Build'+(slot===0?' <kbd>B</kbd>':'')+'</button>'+
      '<button type="button" data-a="city">🏘 Town</button>';
    root.appendChild(actions);
    const status=document.createElement('div');status.className='adventure-status';root.appendChild(status);
    const menu=document.createElement('div');menu.className='vehicle-menu';menu.hidden=true;
    menu.innerHTML='<b>Choose a ride</b><button type="button" data-a="fly">✈ Call a flying car</button><button type="button" data-a="sub">🫧 Go to a submarine lagoon</button><button type="button" data-a="close">Close</button>';
    root.appendChild(menu);

    const handle=e=>{
      const b=e.target.closest('[data-a]');if(!b)return;
      e.preventDefault();e.stopPropagation();b.blur();
      const a=b.dataset.a;
      if(g.state!=='playing'||!f.alive)return;
      if(a==='challenge'){menu.hidden=true;g.duels.open(f);}
      else if(a==='chocolate')fireChocolate(g,f);
      else if(a==='vehicles')menu.hidden=!menu.hidden;
      else if(a==='close')menu.hidden=true;
      else if(a==='build'){menu.hidden=true;g.building.command(f,{type:'toggle'});}
      else if(a==='city'){menu.hidden=true;g.building.command(f,{type:'city'});}
      else if(a==='fly'||a==='sub') {
        menu.hidden=true;
        if(g.onlineRole==='guest')g.online.send({type:'adventure',to:'host',action:a});
        else callAdventureVehicle(g,f,a);
      }
    };
    actions.addEventListener('click',handle);menu.addEventListener('click',handle);

    const tc=document.createElement('div');tc.className='mobile-controls';
    tc.innerHTML='<div class="tc-stick" aria-label="Movement stick"><div class="tc-knob"></div></div>'+
      '<button type="button" class="tc-btn tc-run" data-t="run" aria-pressed="false">🏃<span>RUN</span></button>'+
      '<button type="button" class="tc-btn tc-jump" data-t="jump">⤒<span>JUMP</span></button>'+
      '<button type="button" class="tc-btn tc-fire" data-t="fire">🎯<span>FIRE</span></button>'+
      '<button type="button" class="tc-btn tc-switch" data-t="switch">🔄<span>SWITCH</span></button>'+
      '<button type="button" class="tc-btn tc-down" data-t="down">⬇<span>DOWN</span></button>';
    root.appendChild(tc);
    const t=this.touch[slot];
    const stick=tc.querySelector('.tc-stick'),knob=tc.querySelector('.tc-knob');
    let stickId=null;
    const move=e=>{
      if(e.pointerId!==stickId)return;
      e.preventDefault();
      const r=stick.getBoundingClientRect();
      let x=(e.clientX-(r.left+r.width/2))/(r.width*.42);
      let y=(e.clientY-(r.top+r.height/2))/(r.height*.42);
      const len=Math.hypot(x,y);if(len>1){x/=len;y/=len;}
      t.x=x;t.y=-y;
      knob.style.transform='translate(calc(-50% + '+(x*r.width*.32)+'px), calc(-50% + '+(y*r.height*.32)+'px))';
    };
    stick.addEventListener('pointerdown',e=>{
      e.preventDefault();e.stopPropagation();
      if(stickId!==null)return;
      stickId=e.pointerId;stick.setPointerCapture?.(e.pointerId);move(e);
    });
    stick.addEventListener('pointermove',move);
    const release=e=>{
      if(e.pointerId!==stickId)return;
      stickId=null;t.x=0;t.y=0;knob.style.transform='translate(-50%,-50%)';
    };
    for(const ev of ['pointerup','pointercancel','lostpointercapture'])stick.addEventListener(ev,release);

    tc.querySelectorAll('[data-t]').forEach(b=>{
      const kind=b.dataset.t;
      b.addEventListener('pointerdown',e=>{
        e.preventDefault();e.stopPropagation();
        if(g.state!=='playing'||!f.alive||g.duels.blocked(f))return;
        b.setPointerCapture?.(e.pointerId);
        g.sound.unlock();
        if(kind==='run') {
          t.sprint=!t.sprint;b.classList.toggle('on',t.sprint);b.setAttribute('aria-pressed',String(t.sprint));
        } else if(kind==='jump'){t.jump=true;t.jumpLatch=true;b.classList.add('on');}
        else if(kind==='down'){t.down=true;b.classList.add('on');}
        else if(kind==='fire'){t.fire=true;t.fireLatch=true;b.classList.add('on');}
        else if(kind==='switch') {
          if(g.onlineRole==='guest')g.online.send({type:'adventure',to:'host',action:'switch'});
          else g.cycleWeapon(f);
        }
      });
      const up=()=>{
        if(kind==='jump')t.jump=false;
        if(kind==='down')t.down=false;
        if(kind==='fire')t.fire=false;
        if(kind!=='run')b.classList.remove('on');
      };
      for(const ev of ['pointerup','pointercancel','lostpointercapture'])b.addEventListener(ev,up);
      b.addEventListener('contextmenu',e=>e.preventDefault());
    });

    if(g.onlineRole==='guest') {
      const extra=document.createElement('div');extra.className='pane-touch';
      extra.innerHTML='<button type="button" class="pt-btn">🔍 ZOOM</button><button type="button" class="pt-btn">🚗 CAR</button>';
      root.appendChild(extra);
      const [z,c]=extra.children;
      z.addEventListener('pointerdown',e=>{e.preventDefault();g.touchZoom.add(0);});
      for(const ev of ['pointerup','pointercancel','lostpointercapture'])z.addEventListener(ev,()=>g.touchZoom.delete(0));
      c.addEventListener('pointerdown',e=>{e.preventDefault();g.online.send({type:'adventure',to:'host',action:'car'});});
    }
    f.adventureUI={root,actions,status,menu,tc};
  }

  input(f,inp) {
    const g=this.g;
    const slot=f.slot;
    if(f.isRemote) {
      const ri=f.remoteInput||{};
      inp.down=!!ri.down;inp.sprint=!!ri.sprint;
      return inp;
    }
    const t=this.touch[slot];
    if(t) {
      inp.moveX+=t.x;inp.moveZ+=t.y;
      inp.jump=inp.jump||t.jump||t.jumpLatch;
      inp.shoot=inp.shoot||t.fire||!!t.fireLatch;
      inp.down=t.down;inp.sprint=t.sprint;
      // Convert accumulated look angles into the existing per-frame look input.
      const dt=Math.max(.001,g.lastDt||.016);
      inp.lookX+=t.lookX/(2.45*dt);
      inp.lookY+=t.lookY/(2.45*dt);
      t.lookX=0;t.lookY=0;t.jumpLatch=false;t.fireLatch=false;
    }
    if(slot===0&&g.keys.has('KeyX'))inp.down=true;
    if(slot===1&&g.keys.has('KeyO'))inp.down=true;
    return inp;
  }

  update(dt) {
    const g=this.g;
    const guest=g.onlineRole==='guest';
    if(guest) {
      if(!this.guestRoot.isConnected)g.hudLayer.appendChild(this.guestRoot);
      const me=g.fighters.find(f=>f.id===g.guestFighterId);
      this.guestRoot.hidden=!(me&&g.state==='playing');
      if(me&&!this.guestRoot.querySelector('.adventure-actions'))this.attach(me,this.guestRoot);
    }
    this.timer-=dt;
    if(this.timer>0)return;
    this.timer=.2;
    const players=guest?g.fighters.filter(f=>f.id===g.guestFighterId):g.humans;
    for(const f of players) {
      const ui=f.adventureUI;if(!ui)continue;
      ui.root.classList.toggle('in-special',!!f.car?.kind);
      ui.actions.hidden=!f.alive;
      if(!f.alive)ui.menu.hidden=true;
      let text='';
      if(f.alive&&f.car?.kind==='fly') {
        text='✈ Altitude '+Math.max(0,Math.round(f.car.y))+' m · '+(f.slot===1?'R-Shift / O':'Space / X')+' up / down · Fire: 🍫';
      } else if(f.alive&&f.car?.kind==='sub') {
        text='🫧 '+f.car.lake.name+' · Depth '+Math.max(0,f.car.lake.water-f.car.y).toFixed(1)+' m · Fire: 🍫';
      } else if(f.alive&&!f.dropping) {
        const near=kind=>g.cars.filter(c=>c.kind===kind&&!c.driver).sort((a,b)=>Math.hypot(a.x-f.x,a.z-f.z)-Math.hypot(b.x-f.x,b.z-f.z))[0];
        const fl=near('fly'),su=near('sub');
        text=(fl?'✈ '+Math.round(Math.hypot(fl.x-f.x,fl.z-f.z))+' m':'')+(su?' · 🫧 Sub '+Math.round(Math.hypot(su.x-f.x,su.z-f.z))+' m':'');
      }
      if(ui.status.textContent!==text)ui.status.textContent=text;
    }
  }

  clear() {
    this.resetTouch();
    this.guestRoot.innerHTML='';
    this.guestRoot.hidden=true;
  }

  openAvatar() {
    const g=this.g;
    let modal=document.getElementById('avatar-modal');
    if(modal)modal.remove();
    modal=document.createElement('div');modal.id='avatar-modal';
    modal.innerHTML='<div class="avatar-card"><div class="duel-head"><h2>🦖 Customize Your Dino</h2><button type="button" class="pill-btn" id="avatar-close">✕ Close</button></div>'+
      '<div class="avatar-content"><canvas id="avatar-preview" width="360" height="420"></canvas><div class="avatar-options">'+
      '<label>Player <select id="avatar-player">'+[0,1,2,3,4,5].map(i=>'<option value="'+i+'">Player '+(i+1)+'</option>').join('')+'</select></label>'+
      '<label>Character <select id="avatar-enabled"><option value="1">Cute animal dinosaur</option><option value="0">Classic fruit character</option></select></label>'+
      '<label>Animal ears <select id="avatar-animal"><option value="0">Bunny</option><option value="1">Cat</option><option value="2">Bear</option><option value="3">Puppy</option></select></label>'+
      '<label>Outfit <select id="avatar-outfit">'+OUTFITS.map(o=>'<option value="'+o.id+'">'+o.name+'</option>').join('')+'</select></label>'+
      '<label class="avatar-upload">📷 Upload a photo of your head<input type="file" id="avatar-photo" accept="image/*"></label>'+
      '<button type="button" class="pill-btn" id="avatar-remove">Remove photo</button>'+
      '<p id="avatar-message">Your photo stays in this browser on this device. Use a centered, face-forward picture.</p>'+
      '</div></div></div>';
    document.body.appendChild(modal);
    const $=id=>modal.querySelector('#'+id);
    let slot=0,closed=false;
    const canvas=$('avatar-preview');
    let renderer=null;
    try{renderer=new THREE.WebGLRenderer({canvas,alpha:true,antialias:true});}catch{}
    const scene=new THREE.Scene();
    scene.add(new THREE.HemisphereLight(0xffffff,0xb7a4d8,2));
    const light=new THREE.DirectionalLight(0xffffff,2.2);light.position.set(2,5,-4);scene.add(light);
    const camera=new THREE.PerspectiveCamera(36,360/420,.1,30);
    camera.position.set(0,1.8,-5.8);camera.lookAt(0,1.5,0);
    let rig=null;
    const load=()=>{
      const s=avatarSettings(slot);
      $('avatar-enabled').value=s.enabled?'1':'0';
      $('avatar-animal').value=String(s.animal);
      $('avatar-outfit').value=s.outfit;
      if(rig)scene.remove(rig.root);
      rig=createSnackFighter(SNACK_ROSTER[slot%SNACK_ROSTER.length],'classic','citrus',slot);
      scene.add(rig.root);
    };
    const save=change=>{
      const ok=saveAvatar(slot,change);
      if(!ok)$('avatar-message').textContent='Saved for this visit only; browser storage is full.';
      load();
    };
    $('avatar-player').onchange=e=>{slot=Number(e.target.value);load();};
    $('avatar-enabled').onchange=e=>save({enabled:e.target.value==='1'});
    $('avatar-animal').onchange=e=>save({animal:Number(e.target.value),enabled:true});
    $('avatar-outfit').onchange=e=>save({outfit:e.target.value,enabled:true});
    $('avatar-remove').onclick=()=>save({photo:null});
    $('avatar-photo').onchange=async e=>{
      try {
        const photo=await readPhoto(e.target.files[0]);
        save({photo,enabled:true});
      }catch(err){$('avatar-message').textContent=err.message||'Could not read that image.';}
    };
    const close=()=>{
      closed=true;
      if(renderer){renderer.dispose();renderer.forceContextLoss();}
      modal.remove();
    };
    $('avatar-close').onclick=close;
    load();
    const start=performance.now();
    const draw=()=>{
      if(closed)return;
      if(rig) {
        animateSnackFighter(rig,.016,0,false,0);
        rig.root.rotation.y=Math.sin((performance.now()-start)*.0008)*.45;
      }
      renderer?.render(scene,camera);
      requestAnimationFrame(draw);
    };
    draw();
  }
}
