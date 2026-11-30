import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

export function mount(el, isPlaying) {
  const hero=el.closest('.hero'), player=hero.querySelector('.player'), picker=player.querySelector('select');
  hero.classList.add('vinyl-clean'); picker.hidden=false;
  const style=document.createElement('style'); style.textContent=`
  .hero.vinyl-clean{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,2.2fr) minmax(0,1fr);grid-template-rows:auto;align-items:center;gap:clamp(12px,2vw,32px);position:relative;min-height:620px;overflow:hidden;padding:clamp(20px,3vw,48px)}
  .hero.vinyl-clean>*{min-width:0}.hero.vinyl-clean>.model{grid-column:2;grid-row:1;position:relative;width:100%;height:clamp(440px,38vw,650px);min-height:0;overflow:visible;transform:none}
  .hero.vinyl-clean>.player{grid-column:3;grid-row:1;width:100%;max-width:100%;align-self:center;transform:none}.vinyl-clean .player select{display:block;width:100%;max-width:100%}.vinyl-clean .player #replay{width:100%}
  @media(max-width:1000px){.hero.vinyl-clean{grid-template-columns:minmax(0,1fr);min-height:0}.hero.vinyl-clean>.model,.hero.vinyl-clean>.player{grid-column:1;grid-row:auto}.hero.vinyl-clean>.model{height:clamp(300px,85vw,580px)}}`;
  document.head.append(style);
  const slot=document.createElement('div');slot.style.cssText='width:min(150px,100%);aspect-ratio:1;margin:0 0 20px;';player.prepend(slot);
  const art=document.createElement('canvas');art.width=art.height=512;art.style.cssText='position:absolute;pointer-events:none;z-index:4;border-radius:3px;display:none;';hero.append(art);
  const ctx=art.getContext('2d');
  const scene=new THREE.Scene(), camera=new THREE.OrthographicCamera(-1,1,1,-1,.01,20);
  const renderer=new THREE.WebGLRenderer({alpha:true,antialias:true});renderer.setPixelRatio(Math.min(devicePixelRatio,1.75));renderer.domElement.style.cssText='position:absolute;inset:0;width:100%;height:100%;display:block;';el.append(renderer.domElement);
  scene.add(new THREE.HemisphereLight(0xffffff,0x555555,1.65));const light=new THREE.DirectionalLight(0xffefd9,2.2);light.position.set(-2,3,1);scene.add(light);const rim=new THREE.DirectionalLight(0xcbdcff,1.1);rim.position.set(2,1,-2);scene.add(rim);
  let root,record,arm,home,armHome,fit,center,coverPos,exitPos,diameter,frame,dead=false,phase='loading',t=0,spin=0,current=null,pending=null,stock=null,aspect=1,last=performance.now();
  const clamp=x=>Math.max(0,Math.min(1,x)), ease=x=>{x=clamp(x);return x*x*x*(10+x*(-15+6*x));};
  function resize(){const w=Math.max(1,el.clientWidth),h=Math.max(1,el.clientHeight);aspect=w/h;renderer.setSize(w,h,false);}
  const ro=new ResizeObserver(resize);ro.observe(el);resize();
  // Fixed framing includes the upper extraction zone and the complete deck.
  function shot(k){
    const bounds=fit.clone(), d=diameter*root.scale.x;
    for(const pos of [coverPos,exitPos]){
      const v=root.localToWorld(pos.clone());
      bounds.expandByPoint(v.clone().add(new THREE.Vector3(-d*.56,0,-d*.56)));
      bounds.expandByPoint(v.clone().add(new THREE.Vector3(d*.56,0,d*.56)));
    }
    // Frame the full extraction zone first, then return to the deck center.
    const wide=bounds.getCenter(new THREE.Vector3()); wide.x=center.x;
    const focus=wide.clone().lerp(center,clamp(k));
    const full=bounds.getSize(new THREE.Vector3()), deck=fit.getSize(new THREE.Vector3());
    const wideHalf=Math.max(full.z*.56,Math.max(wide.x-bounds.min.x,bounds.max.x-wide.x)*1.12/aspect);
    const deckHalf=Math.max(deck.z*.60,deck.x*.60/aspect);
    const half=THREE.MathUtils.lerp(wideHalf,deckHalf,clamp(k));
    camera.position.copy(focus).add(new THREE.Vector3(0,3,0));camera.up.set(0,0,-1);camera.lookAt(focus);
    camera.left=-half*aspect;camera.right=half*aspect;camera.top=half;camera.bottom=-half;camera.updateProjectionMatrix();camera.updateMatrixWorld();
  }
  function draw(p){ctx.fillStyle='#292725';ctx.fillRect(0,0,512,512);ctx.fillStyle='#f4e7ce';ctx.font='bold 32px Georgia';ctx.fillText((p.artist||'VINYL STORE').slice(0,24),24,55);ctx.font='25px Georgia';ctx.fillText((p.title||'').slice(0,32),24,460);const img=new Image();if(p.cover){img.onload=()=>{if(current!==p)return;ctx.fillStyle='#292725';ctx.fillRect(0,0,512,512);const q=Math.min(512/img.width,512/img.height);ctx.drawImage(img,(512-img.width*q)/2,(512-img.height*q)/2,img.width*q,img.height*q);};img.src=p.cover;}}
  function screen(pos){const v=root.localToWorld(pos.clone()).project(camera),r=el.getBoundingClientRect();return {x:r.left+(v.x+1)*r.width/2,y:r.top+(1-v.y)*r.height/2};}
  function cover(k,opacity=1){const a=screen(coverPos),b=slot.getBoundingClientRect(),h=hero.getBoundingClientRect(),r=el.getBoundingClientRect();const size0=diameter*root.scale.x*r.width/(camera.right-camera.left)*1.05;const size=THREE.MathUtils.lerp(size0,b.width,k);const x=THREE.MathUtils.lerp(a.x,b.left+b.width/2,k)-h.left;const y=THREE.MathUtils.lerp(a.y,b.top+b.height/2,k)-h.top;art.style.display='block';art.style.opacity=opacity;art.style.width=art.style.height=size+'px';art.style.left=Math.max(8,Math.min(h.width-size-8,x-size/2))+'px';art.style.top=Math.max(8,Math.min(h.height-size-8,y-size/2))+'px';}
  function pose(a,b,k,arc=0){record.position.copy(a).lerp(b,k);record.position.y+=arc*Math.sin(Math.PI*k);}
  function next(p){phase=p;t=0;}
  function begin(p){current=p;draw(p);record.visible=false;next('appear');}
  function select(e){const p=e.detail;if(!p||Number(p.stock)<=0)return;pending=p;if(phase==='ready')next('lift');if(phase==='idle'&&record){begin(p);pending=null;}}
  function replay(){if(current){pending=current;if(phase==='ready')next('lift');}}
  el.addEventListener('vinyl-select',select);el.addEventListener('vinyl-replay',replay);
  fetch('/api/products').then(r=>r.json()).then(ps=>{if(dead||!Array.isArray(ps))return;stock=ps.filter(p=>Number(p.stock)>0);const old=picker.value;picker.replaceChildren(...stock.map(p=>new Option(`${p.artist} — ${p.title}`,p.id)));if(stock.some(p=>String(p.id)===old))picker.value=old;picker.disabled=!stock.length;if(!stock.length){picker.add(new Option('Нет пластинок в наличии',''));pending=null;}else if(!current)select({detail:stock.find(p=>String(p.id)===picker.value)||stock[0]});}).catch(()=>{});
  new GLTFLoader().load('/models/turntable.glb',g=>{if(dead)return;scene.add(g.scene);root=g.scene.getObjectByName('turntable');record=root?.getObjectByName('original_vinyl');arm=root?.getObjectByName('turntable_tonearm');if(!root||!record||!arm){console.error('Нужна модель с original_vinyl и turntable_tonearm');return;}root.quaternion.identity();home=record.position.clone();armHome=arm.position.clone();root.updateWorldMatrix(true,true);fit=new THREE.Box3().setFromObject(root);center=fit.getCenter(new THREE.Vector3());const rb=new THREE.Box3().setFromObject(record).getSize(new THREE.Vector3());diameter=Math.max(rb.x,rb.z)/root.scale.x;// A small printed label rotates with the original vinyl, making rotation visible.
    const localBox=record.geometry?.boundingBox || (record.geometry?.computeBoundingBox(),record.geometry?.boundingBox);
    if(localBox){const c=document.createElement('canvas');c.width=c.height=256;const g=c.getContext('2d');g.clearRect(0,0,256,256);g.fillStyle='#fff3df';g.textAlign='center';g.font='bold 26px sans-serif';g.fillText('SIDE A',128,63);g.font='18px sans-serif';g.fillText('33⅓ RPM',128,207);g.fillRect(120,26,16,4);const tex=new THREE.CanvasTexture(c);tex.colorSpace=THREE.SRGBColorSpace;const mark=new THREE.Mesh(new THREE.PlaneGeometry(diameter*.25,diameter*.25),new THREE.MeshBasicMaterial({map:tex,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2}));mark.rotation.x=-Math.PI/2;mark.position.set(0,localBox.max.y+.0005,0);record.add(mark);}
    const upperEdge=root.worldToLocal(new THREE.Vector3(center.x,center.y,fit.min.z)).z;
    coverPos=home.clone();coverPos.x=root.worldToLocal(center.clone()).x+diameter*.57;coverPos.y+=.10;coverPos.z=upperEdge-diameter*.64;
    exitPos=coverPos.clone().add(new THREE.Vector3(-diameter*1.14,0,0));el.querySelector('.fallback')?.remove();if(pending){begin(pending);pending=null;}else{record.visible=false;next('idle');}});
  function tick(now){if(dead)return;const dt=Math.min(.05,(now-last)/1000);last=now;if(record){t+=dt;let k=0,armK=0,tilt=0;switch(phase){
  case 'idle':shot(1);break;
  case 'appear':shot(0);cover(0,ease(t/.65));record.visible=false;if(t>=.65)next('extract');break;
  case 'extract':k=ease(t/1.25);shot(0);cover(0);record.visible=true;pose(coverPos,exitPos,k);if(t>=1.25)next('land');break;
  case 'land':k=ease(t/1.45);shot(0);cover(ease(Math.min(1,k*2)));pose(exitPos,home,ease(Math.max(0,(k-.20)/.80)),.10);tilt=.24*Math.sin(Math.PI*k);if(t>=1.45)next('lower');break;
  case 'lower':shot(ease(t/.8));cover(1);record.position.copy(home);armK=ease(t/.8);if(t>=.8){next('ready');el.dispatchEvent(new CustomEvent('vinyl-ready',{detail:current}));}break;
  case 'ready':shot(1);cover(1);record.position.copy(home);armK=1;spin+=dt*2*Math.PI*33.333/60;if(pending)next('lift');break;
  case 'lift':shot(1-ease(t/.8));cover(1);record.position.copy(home);armK=1-ease(t/.8);if(t>=.8)next('return');break;
  case 'return':k=ease(t/1.45);shot(0);cover(ease(Math.min(1,(1-k)*2)));pose(exitPos,home,ease(Math.max(0,((1-k)-.20)/.80)),.10);tilt=.24*Math.sin(Math.PI*k);if(t>=1.45)next('insert');break;
  case 'insert':k=ease(t/1.25);shot(0);cover(0);pose(exitPos,coverPos,k);if(t>=1.25){record.visible=false;next('fade');}break;
  case 'fade':shot(0);cover(0,1-ease(t/.55));if(t>=.55){const p=pending||current;pending=null;begin(p);}break;
  }arm.rotation.y=-.85*armK;arm.position.copy(armHome);arm.position.y+=.012*(1-armK)-.006;record.rotation.set(tilt,spin,0,'XYZ');}renderer.render(scene,camera);frame=requestAnimationFrame(tick);}
  frame=requestAnimationFrame(tick);
  return ()=>{dead=true;cancelAnimationFrame(frame);ro.disconnect();el.removeEventListener('vinyl-select',select);el.removeEventListener('vinyl-replay',replay);renderer.dispose();renderer.domElement.remove();style.remove();slot.remove();art.remove();hero.classList.remove('vinyl-clean');};
}
