import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

export const names = ['子鼠','丑牛','寅虎','卯兔','辰龙','巳蛇','午马','未羊','申猴','酉鸡','戌狗','亥猪']
const coats = [0x6779c1,0xa42c20,0x193c69,0xdc4556,0x991e20,0x2a7193,0x237e89,0x914593,0xe2471e,0x235180,0x2c7860,0xab3152]
const furs = [0x8da2c3,0xb06b3e,0xff9722,0xfff1e6,0x32cbb1,0x75c342,0xba6038,0xffcf91,0xa15129,0xffefdb,0xe29443,0xff9b87]
const cream=0xffe6bd, white=0xfff5e6, ink=0x341917, pink=0xff867b, red=0xe1281d, gold=0xffbc38, jade=0x087e78
const skin = new T.MeshPhongMaterial({vertexColors:true, specular:0x2c1a14, shininess:26})
const shiny = new T.MeshPhongMaterial({vertexColors:true, specular:0xffdf91, shininess:35})
const glass = new T.MeshPhongMaterial({vertexColors:true, specular:0x876555, shininess:60})
const sphere=new T.SphereGeometry(1,24,18)
const smallSphere=new T.SphereGeometry(1,14,10)
const vec=([x,y,z])=>new T.Vector3(x,y,z)

// Each moving part is a single mesh per material. Bake the soft contact shadows into its vertices.
function batch(group){
  const pieces=[...group.children]
  const occluders=pieces.filter(p=>p.scale.x<1.05 && p.scale.x>=.145 && p.geometry===sphere)
  for(const mat of new Set(pieces.map(p=>p.material))){
    const shapes=[]
    for(const p of pieces.filter(p=>p.material===mat)){
      p.updateMatrix()
      const geo=p.geometry.clone().applyMatrix4(p.matrix)
      const {position:pos,normal:nor}=geo.attributes
      const color=new T.Color(p.userData.dye), data=new Float32Array(pos.count*3)
      for(let k=0;k<pos.count;k++){
        let ao=1
        if(mat===skin){
          for(const o of occluders){
            if(o===p)continue
            const x=o.position.x-pos.getX(k), y=o.position.y-pos.getY(k), z=o.position.z-pos.getZ(k)
            const reach=x*nor.getX(k)+y*nor.getY(k)+z*nor.getZ(k)
            if(reach<=0)continue
            const d=x*x+y*y+z*z+.001, sz=o.scale
            const rr=d*d/(x*x/(sz.x*sz.x)+y*y/(sz.y*sz.y)+z*z/(sz.z*sz.z)+.001)
            ao*=1-Math.min(.53,.56*rr*reach/(d*Math.sqrt(d)))
          }
        }
        color.toArray(data,3*k)
        for(let j=0;j<3;j++)data[3*k+j]*=Math.max(.3,ao)
      }
      geo.setAttribute('color',new T.BufferAttribute(data,3))
      shapes.push(geo); group.remove(p)
    }
    group.add(new T.Mesh(mergeGeometries(shapes),mat))
  }
}

export function animal(id){
  const root=new T.Group(), body=new T.Group(), head=new T.Group(), eyes=new T.Group()
  const fur=furs[id], robe=coats[id], both=fn=>[-1,1].forEach(fn)
  let part=body
  function piece(geometry,c,mat=skin){
    const p=new T.Mesh(geometry,mat);p.userData.dye=c;part.add(p);return p
  }
  function ball(c,x,y,z,w,h=w,d=w,roll=0,mat=skin){
    const p=piece(Math.max(w,h,d)>.21?sphere:smallSphere,c,mat)
    p.position.set(x,y,z);p.scale.set(w,h,d);p.rotation.z=roll;return p
  }
  function stroke(c,rad,points,mat=skin){
    const path=new T.CatmullRomCurve3(points.map(vec))
    return piece(new T.TubeGeometry(path,18,rad,9,false),c,mat)
  }
  function point(c,from,to,r1,r2=.001,mat=skin){
    const start=vec(from), end=vec(to), dv=end.clone().sub(start)
    const p=piece(new T.CylinderGeometry(r2,r1,dv.length(),16),c,mat)
    p.position.copy(start.lerp(end,.5));p.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),dv.normalize());return p
  }
  function hoop(c,x,y,z,r,w){
    const p=piece(new T.TorusGeometry(r,w,10,32),c,shiny); p.position.set(x,y,z);return p
  }
  function diamond(c,x,y,z,w,h){
    const p=piece(new T.OctahedronGeometry(1,0),c,shiny)
    // All shapes in a batch have an index.
    if(!p.geometry.index)p.geometry.setIndex(Array.from({length:p.geometry.attributes.position.count},(_,i)=>i))
    p.position.set(x,y,z);p.scale.set(w,h,w*.57)
  }
  // Mandarin jacket, piped cuffs and pendant
  ball(robe,0,-.98,0,.79,.58,.56)
  both(s=>{
    ball(robe,.64*s,-1,.26,.29,.39,.32,s*.56)
    stroke(gold,.037,[[s*.74,-.99,.63],[s*.59,-.88,.62],[s*.49,-.95,.56]],shiny)
    ball(id===9?gold:fur,s*.69,-1.095,.69,.232,.186,.234,s*.23)
    stroke(gold,.035,[[s*.45,-.73,.43],[s*.26,-.87,.535],[0,-1,.59]],shiny)
  })
  ball(gold,0,-1,.604,.131,.131,.05,0,shiny);ball(id%2?red:jade,0,-1,.65,.073,.073,.04)
  part=head
  const H=id===6?.995:id===5?.74:.872, W=id===6?.825:1
  ball(fur,0,0,0,W,H,.845)
  if([0,2,3,4,8,10].includes(id)) ball(id===8?0xffc580:cream,0,-.375,.43,.795,.455,.415)
  const ear=(s,x,y,w,h,c=fur,lining=pink,rot=-s*.49)=>{
    ball(c,s*x,y,.005,w,h,.226,rot)
    ball(lining,s*x,y,.156,w*.641,h*.737,.101,rot)
  }
  const muzzle=(color,width=.325,y=-.317)=>{
    both(s=>ball(color,s*width*.55,y,.763,width*.731,.198,.187))
    ball(ink,0,y+.122,.96,.134,.088,.077,0,glass)
    both(s=>stroke(ink,.016,[[0,y+.097,.956],[0,y+.005,.954],[.078*s,y-.038,.953],[.154*s,y-.002,.95]]))
  }
  const smile=(y,z,width=.19)=>stroke(ink,.021,[[-width,y+.055,z-.015],[0,y,z],[width,y+.055,z-.015]])
  const brows=(c,angle=.18,y=.316)=>both(s=>ball(c,.42*s,y,.737,.147,.058,.058,s*angle))
  switch(id){
    case 0: // Rat
      both(s=>{
        ear(s,.754,.574,.48,.464,fur,0xff918b)
        for(const i of [-1,1])stroke(ink,.016,[[s*.56,-.36,.79],[s*.81,-.37+.06*i,.69],[s*1.09,-.36+.14*i,.55]])
        ball(white,s*.065,-.475,.926,.056,.104,.051)
      })
      muzzle(white,.308);brows(0x4a4858)
      ball(0x602934,0,-.205,1.006,.145,.107,.098,0,glass)
      break
    case 1: // Ox
      both(s=>{
        ear(s,.955,.236,.225,.39,fur,0x723724,-s*1.17)
        stroke(cream,.143,[[.555*s,.53,.01],[.881*s,.725,.01],[1.03*s,.946,.01]])
        point(cream,[1.03*s,.916,.01],[1.063*s,1.248,.01],.15)
        ball(cream,1.03*s,.92,.01,.14)
      })
      ball(0xffbd80,0,-.365,.736,.639,.398,.32);brows(ink,.23)
      both(s=>ball(0x702d25,.224*s,-.266,1.029,.083,.056,.034,-s*.3))
      hoop(gold,0,-.504,1.043,.152,.039)
      for(let i=-1;i<2;i++)ball(0x61301d,.153*i,.8,.35,.169,.208,.13,-.3)
      break
    case 2: // Tiger
      both(s=>{
        ear(s,.71,.57,.311,.33,ink,0xffc077)
        for(const i of [0,1])point(ink,[.956*s,.154-i*.262,.326],[.623*s,.055-i*.214,.692],.107)
        for(let i=0;i<3;i++)ball(0x6e3826,s*(.44+.088*(i%2)),-.36-.08*i,.79-i*.026,.023)
      })
      for(const [y,z,w] of [[.744,.43,.20],[.59,.626,.277],[.451,.732,.245]])ball(ink,0,y,z,w,.044,.044)
      stroke(ink,.039,[[0,.763,.438],[0,.636,.58],[0,.456,.729]])
      brows(ink,.352,.27);muzzle(white,.355)
      break
    case 3: // Rabbit
      both(s=>ear(s,.466,1.033,.251,.783,fur,0xff9da4,-s*.214))
      for(let j=0;j<5;j++)ball(0xef3c57,-.644+.164*Math.cos(j*1.257),.669+.164*Math.sin(j*1.257),.447,.129)
      ball(gold,-.644,.669,.563,.093,.093,.06,0,shiny)
      ball(0xec777b,0,-.211,.888,.104,.069,.044);smile(-.37,.855,.105)
      break
    case 4: // Azure dragon
      both(s=>{
        ear(s,.951,.382,.168,.433,jade,0x5ff6c8,-s*1.02)
        for(let i=0;i<3;i++){
          const y=.324-.29*i
          point(jade,[.792*s,y-.16,-.03],[1.303*s,y+.19,.06],.32)
        }
        stroke(gold,.107,[[s*.472,.607,0],[s*.684,.988,0],[s*.625,1.363,.015]],shiny)
        stroke(gold,.085,[[s*.671,.997,0],[s*.923,1.12,.031],[s*.988,1.28,.06]],shiny)
        ball(gold,s*.625,1.363,.015,.105,.112,.108,0,shiny);ball(gold,s*.988,1.28,.06,.085,.085,.085,0,shiny)
        ball(0x006c71,s*.44,.297,.738,.248,.091,.086,s*.36)
        point(jade,[s*.55,.33,.733],[s*.886,.603,.55],.097)
      })
      ball(0x88ebbb,0,-.31,.772,.559,.307,.328)
      both(s=>{
        ball(0x086060,s*.192,-.211,1.074,.064,.05,.03)
        stroke(0xffcd66,.03,[[s*.318,-.409,1.06],[s*.593,-.363,1.005],[s*.977,-.593,.925],[s*1.24,-.507,.756],[s*1.19,-.319,.71],[s*1.082,-.36,.731]],shiny)
      })
      smile(-.514,1.006,.2);diamond(gold,0,.519,.702,.13,.21)
      break
    case 5: // Snake
      ball(0xe1f08f,0,-.33,.515,.797,.38,.408);smile(-.317,.93,.284)
      both(s=>{
        ball(0x437938,s*.12,-.147,.894,.033,.051,.03,-s*.284)
        stroke(0xef3156,.027,[[0,-.323,.921],[0,-.49,1.042],[s*.115,-.606,1.096]])
        for(let i=0;i<3;i++)ball(0x469238,s*(.706+.069*i),.225-.079*i,.546-.06*i,.053)
      })
      diamond(0xffd45a,0,.374,.75,.113,.14);diamond(0xffd45a,0,.573,.547,.075,.091)
      break
    case 6: // Horse
      both(s=>ear(s,.557,.827,.198,.398,fur,0x57271e,-s*.28))
      ball(0xffe8c3,0,.138,.807,.134,.49,.063)
      for(let i=0;i<4;i++)ball(0x602813,(i-1.5)*.19,.79,.514,.18,.375-i*.028,.176,-.679)
      ball(0xffbd84,0,-.457,.767,.604,.431,.353)
      both(s=>ball(0x693922,s*.243,-.405,1.09,.073,.053,.047,-s*.484));smile(-.648,1.083,.19)
      break
    case 7: // Ram
      for(let j=0;j<16;j++){
        const a=j*Math.PI/8
        ball(white,.816*Math.cos(a),.784*Math.sin(a),.035,.292)
      }
      both(s=>{
        ear(s,.937,-.18,.18,.396,cream,pink,-s*1.72)
        const path=[]
        for(let i=0;i<25;i++){
          const a=i*.235+.61, r=.432-i*.014
          path.push([s*(.907-r*Math.cos(a)),.464+r*Math.sin(a),.26+i*.013])
        }
        stroke(0xaa602d,.149,path);ball(0xf7b765,...path.at(-1),.135)
      })
      for(let i=-2;i<=2;i++)ball(white,.305*i,.692-.031*i*i,.536-.04*Math.abs(i),.267)
      ball(0x924535,0,-.202,.848,.094,.064,.045);smile(-.332,.804,.13)
      break
    case 8: // Monkey
      both(s=>{
        ear(s,.968,-.031,.342,.363,fur,0xf59868)
        ball(0xffc580,s*.35,.056,.586,.459,.477,.261)
      })
      ball(0xffce91,0,-.384,.736,.573,.331,.202)
      hoop(gold,0,0,0,.946,.047).rotation.x=1.24
      stroke(gold,.043,[[-.89,.389,.266],[-.5,.45,.687],[0,.525,.71],[.5,.45,.687],[.89,.389,.266]],shiny)
      both(s=>hoop(gold,s*.108,.548,.758,.11,.038));smile(-.482,.929,.264)
      both(s=>ball(ink,s*.071,-.265,.945,.021))
      break
    case 9: // Rooster
      for(let i=-1;i<=1;i++)ball(red,i*.283,.861,.082,.201,.424-.112*Math.abs(i),.244,-i*.417)
      both(s=>ball(red,s*.099,-.484,.769,.144,.233,.124,-s*.36))
      ball(0xff9815,0,-.301,.87,.231,.137,.209)
      point(0xffb618,[0,-.174,.762],[0,-.221,1.261],.262);brows(ink,.232)
      break
    case 10: // Dog
      both(s=>{
        ear(s,.831,.524,.336,.548,0x7e3a20,0x4f2619,-s*.793)
        ball(white,.384*s,.277,.762,.107,.064,.051,-s*.26)
      })
      ball(white,0,-.011,.787,.17,.45,.091);ball(0x502020,0,-.518,.809,.218,.16,.093)
      ball(pink,0,-.609,.865,.136,.159,.082);muzzle(white,.399)
      break
    case 11: // Pig
      both(s=>ear(s,.739,.598,.343,.392,fur,0xdb5367,-s*.759))
      ball(0xff6f77,0,-.234,.838,.427,.282,.227)
      both(s=>ball(0x963642,s*.152,-.242,1.041,.062,.095,.032));smile(-.558,.66,.165)
      brows(0xb15142,-.258)
  }
  both(s=>{
    const x=id===6?.36:id===5?.482:.416, z=id===8?.845:id===5?.748:.779
    if(![1,2,4,6].includes(id))ball(0xff8375,s*.622,-.224,id===8?.766:.675,.135,.072,.046).rotation.y=s*.579
    part=eyes
    ball(0x25151b,s*x,0,z,.125,.16,.096,0,glass)
    ball(0xfff8ee,s*x-.032,.056,z+.081,.042,.045,.021,0,glass)
    ball(0xffcd9a,s*x+.048,-.064,z+.079,.018,.018,.016,0,glass)
    part=head
  })
  for(const group of [body,head,eyes])batch(group)
  head.add(eyes);root.add(body,head)
  return {root,head,eyes}
}
