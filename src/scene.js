import * as T from 'three'
import { animal } from './zodiac.js'
const tau=2*Math.PI
const textureLoader=new T.TextureLoader()
function texture(url){
  const map=textureLoader.load(url)
  map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;return map
}
function canvasMap(size,paint){
  const tile=document.createElement('canvas');tile.width=tile.height=size
  paint(tile.getContext('2d'),size)
  const map=new T.CanvasTexture(tile);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;return map
}
function disc(parent,r,z,material){
  const mesh=new T.Mesh(new T.CircleGeometry(r,192),material)
  mesh.position.z=z;parent.add(mesh);return mesh
}
function cylinder(parent,rt,rb,h,z,material){
  const mesh=new T.Mesh(new T.CylinderGeometry(rt,rb,h,rt>100?192:48,1,true),material)
  mesh.rotation.x=Math.PI/2;mesh.position.z=z;parent.add(mesh);return mesh
}
function table(){
  const board=new T.Group()
  const edge=canvasMap(512,(ctx,s)=>{
    const grad=ctx.createLinearGradient(0,0,0,s)
    for(const [offset,color] of [[0,'#411418'],[.1,'#943622'],[.27,'#451313'],[.52,'#682316'],[.97,'#36100f'],[1,'#190d13']])grad.addColorStop(offset,color)
    ctx.fillStyle=grad;ctx.fillRect(0,0,s,s)
    ctx.strokeStyle='#c67b3863';ctx.lineWidth=9
    for(let i=0;i<4;i++){
      ctx.save();ctx.translate(64+128*i,262);ctx.scale(.72,1.6);ctx.rotate(Math.PI/4);ctx.strokeRect(-56,-56,112,112);ctx.strokeRect(-25,-25,50,50);ctx.restore()
    }
  });edge.wrapS=T.RepeatWrapping;edge.repeat.x=28
  const brass=new T.MeshPhongMaterial({color:0xf5a94e,specular:0xffdc89,shininess:12})
  const wood=new T.MeshPhongMaterial({map:edge,specular:0x381811})
  cylinder(board,655,648,29,-16,wood);cylinder(board,655.1,655,2,-3,brass)
  cylinder(board,651,649,4,-28,brass);cylinder(board,650,635,9,-34,wood)
  cylinder(board,636,634,2,-39,brass);cylinder(board,634,611,12,-46,wood)
  disc(board,655,0,new T.MeshBasicMaterial({map:texture('./table.webp')}))
  return board
}
const chipColors=['#cc3432','#147772','#284d8d','#d99b32']
function chipMaterials(color){
  const top=canvasMap(256,(ctx)=>{
    ctx.translate(128,128)
    ctx.fillStyle=color;ctx.fillRect(-128,-128,256,256)
    ctx.fillStyle='#fff2cc'
    for(let i=0;i<8;i++){ctx.rotate(tau/8);ctx.fillRect(-14,90,28,38)}
    function ring(rad,w,style){ctx.beginPath();ctx.arc(0,0,rad,0,tau);ctx.strokeStyle=style;ctx.lineWidth=w;ctx.stroke()}
    ring(125,4,'#ffc875');ring(91,6,'#fff2be');ring(74,3,'#e8b858')
    ctx.rotate(Math.PI/4);ctx.fillStyle='#ffda79';ctx.fillRect(-38,-38,76,76);ctx.fillStyle=color;ctx.fillRect(-16,-16,32,32)
  })
  const edge=canvasMap(256,(ctx,s)=>{
    ctx.fillStyle=color;ctx.fillRect(0,0,s,s)
    ctx.fillStyle='#ffeac3';for(let i=0;i<8;i++)ctx.fillRect(i*32-4,0,9,s)
    ctx.fillStyle='#330c0980';ctx.fillRect(0,176,s,80);ctx.fillStyle='#ffde9d';ctx.fillRect(0,0,s,24)
  })
  return [new T.MeshPhongMaterial({map:top}),new T.MeshLambertMaterial({map:edge})]
}
function stack(x,y,h,i,material,shadow){
  const group=new T.Group();group.position.set(x,y,700)
  const blur=new T.Mesh(new T.PlaneGeometry(122,73),shadow);blur.position.set(1,-9,-3);group.add(blur)
  const pile=new T.Group();pile.rotation.x=-1.10;group.add(pile)
  const side=material[i][1].clone();side.map=side.map.clone();side.map.wrapT=T.RepeatWrapping
  const rim=cylinder(pile,25,25,1,0,side),cap=disc(pile,25,0,material[i][0]);pile.rotation.z=.66*i
  group.userData.update=n=>{
    const chips=Math.max(1,h+n)
    rim.scale.y=chips*5;rim.position.z=chips*2.5;cap.position.z=chips*5+.01;side.map.repeat.y=chips
  }
  return group
}
function lights(scene){
  scene.add(new T.HemisphereLight(0xfff5ed,0xffb89b,1.54))
  for(const [c,intensity,x,y,z] of [[0xffedd6,2.22,-4,7,4.2],[0xffc070,3.1,2,3,-3],[0x96dfff,1.18,-5,1,-5],[0xc8e9ff,.59,4,1,3]]){
    const light=new T.DirectionalLight(c,intensity);light.position.set(x,y,z);scene.add(light)
  }
}
export function seats(n){
  return Array.from({length:n},(_,i)=>{
    const a=tau*i/n, x=-Math.sin(a), y=Math.cos(a)
    return {x:800+634*x,y:i===0?668:421+310*y,angle:a,
      cardX:800+464*x,cardY:i===0?785:463+(y<0?218:210)*y,
      scale:i===0?57:49+3*y}
  })
}
export function createScene(canvas){
  const gl=canvas.getContext('webgl2',{alpha:true,antialias:true,premultipliedAlpha:true})
  if(!gl)return null
  const renderer=new T.WebGLRenderer({canvas,context:gl,alpha:true,antialias:true})
  renderer.setClearColor(0,0)
  const scene=new T.Scene(),cam=new T.OrthographicCamera(-800,800,470,-470,1,5000)
  cam.position.z=2500
  lights(scene)
  const board=table();board.position.set(0,16,-850);scene.add(board)
  const shadow=new T.MeshBasicMaterial({map:canvasMap(128,(c,s)=>{
    const grad=c.createRadialGradient(64,64,0,64,64,64)
    grad.addColorStop(0,'#010107ee');grad.addColorStop(.53,'#0101078a');grad.addColorStop(1,'#01010700')
    c.fillStyle=grad;c.fillRect(0,0,s,s)
  }),transparent:true,depthWrite:false})
  const actors=Array.from({length:12},(_,id)=>{
    const actor=animal(id)
    const blur=new T.Mesh(new T.PlaneGeometry(213,81),shadow)
    scene.add(blur,actor.root)
    return {...actor,blur,id,active:0,focus:0,dim:0}
  })
  const mats=chipColors.map(chipMaterials)
  const chips=[[-53,394,3,1],[-19,389,6,0],[21,396,4,2],[51,410,2,0],[-14,412,3,3],[17,425,1,1],[-63,417,1,0]].map(([x,y,h,i])=>{
    const pile=stack(x,0,h,i,mats,shadow);pile.userData.y=y;scene.add(pile);return pile
  })
  let sy=1,game,layout,last=0,hover=-1,pointerX=0,pointerY=0,reduced=false
  function fit(){
    const w=canvas.clientWidth,h=canvas.clientHeight
    if(!w||!h)return
    sy=1600*h/(940*w)
    cam.top=470*sy;cam.bottom=-470*sy;cam.updateProjectionMatrix()
    renderer.setPixelRatio(Math.min(2,window.devicePixelRatio||1,2400/w));renderer.setSize(w,h,false)
    board.position.y=16*sy;board.rotation.x=-Math.acos(318*sy/655)
    for(const pile of chips)pile.position.y=(470-pile.userData.y)*sy
  }
  new ResizeObserver(fit).observe(canvas);fit()
  window.addEventListener('pointermove',e=>{
    const box=canvas.getBoundingClientRect()
    pointerX=(e.clientX-box.left)/box.width*1600;pointerY=(e.clientY-box.top)/box.height*940
    hover=layout?.findIndex(p=>Math.hypot(p.x-pointerX,(p.y-pointerY)*sy)<72)??-1
  })
  function frame(now){
    requestAnimationFrame(frame)
    if(!game || document.hidden || now-last<(reduced?95:30))return
    const t=reduced?0:now/1000;last=now
    for(const [i,player] of game.players.entries()){
      const actor=actors[player.id],{root,head,eyes,blur,id}=actor,p=layout[i]
      const active=game.turn===i || game.winners.includes(i),focused=hover===i && !reduced
      actor.active+=((active?1:0)-actor.active)*.18
      actor.focus+=((focused?1:0)-actor.focus)*.16
      actor.dim+=((player.out?1:0)-actor.dim)*.18
      const f=actor.focus,a=actor.active,d=actor.dim,s=p.scale*Math.min(1,sy*1.07)*(1+.06*f+.018*a-.068*d)
      root.scale.setScalar(s);root.position.set(p.x-800,(470-p.y)*sy+2*a+f*7-d*8,300)
      root.rotation.y=Math.sin(p.angle)*.296
      head.rotation.y=(i===0?.12:0)+Math.sin(t*.96+id*11)*.066+(pointerX-p.x)*.004*f
      head.rotation.x=-.055+Math.sin(t*1.54+id)*.029+.274*d+(pointerY-p.y)*.004*f
      head.rotation.z=Math.cos(t*1.16+id)*.042+.072*f
      head.position.y=.025*Math.sin(t*2.5+id*7)
      const blink=(t+id*11.31)%(3.6+id*.127)
      eyes.scale.y=reduced?1:Math.min(1,.054+Math.abs(blink-.12)*11)
      blur.position.set(p.x-800,(470-p.y)*sy-1.075*s,100)
    }
    renderer.render(scene,cam)
  }
  requestAnimationFrame(frame)
  function show(g,positions,motion){
    game=g;layout=positions;reduced=!motion
    actors.forEach(actor=>{actor.root.visible=actor.blur.visible=g.players.some(p=>p.id===actor.id)})
    chips.forEach((pile,i)=>pile.userData.update(Math.min(6,Math.floor(g.pot/(160+80*i)))))
  }
  return {show}
}
