import {useEffect,useRef} from 'react'
import * as T from 'three'
import {readStorage} from './core'
export default function Pollen(){
 const ref=useRef<HTMLCanvasElement>(null)
 useEffect(()=>{
  const canvas=ref.current
  if(!canvas)return
  let renderer:T.WebGLRenderer|undefined
  let geo:T.BufferGeometry|undefined
  let mat:T.ShaderMaterial|undefined
  let lost=false
  try{
   if(!canvas.getContext('webgl2'))return
   renderer=new T.WebGLRenderer({canvas,alpha:true})
   const scene=new T.Scene(),camera=new T.PerspectiveCamera(55,1,.1,30)
   camera.position.z=6
   geo=new T.BufferGeometry()
   const data:number[]=[]
   const count=readStorage('quality','Balanced')==='Immersive'?190:70
   for(let i=0;i<count;i++)data.push((Math.random()-.5)*18,(Math.random()-.5)*8,Math.random()*3-2)
   geo.setAttribute('position',new T.Float32BufferAttribute(data,3))
   mat=new T.ShaderMaterial({transparent:true,vertexShader:'void main(){vec4 p=modelViewMatrix*vec4(position,1.);gl_PointSize=22./-p.z;gl_Position=projectionMatrix*p;}',fragmentShader:'void main(){float a=1.-smoothstep(.1,.5,distance(gl_PointCoord,vec2(.5)));gl_FragColor=vec4(.88,.73,.22,a*.63);}'})
   const particles=new T.Points(geo,mat);scene.add(particles)
   let x=0,visible=false
   const move=(e:PointerEvent)=>{if(e.pointerType==='touch')return;x=innerWidth>0?e.clientX/innerWidth-.5:0}
   const activeRenderer=renderer
   const updateSize=()=>{
    const w=canvas.clientWidth,h=canvas.clientHeight
    if(w<=0||h<=0)return
    camera.aspect=w/h;camera.updateProjectionMatrix()
    activeRenderer.setPixelRatio(Math.min(devicePixelRatio||1,1.5))
    activeRenderer.setSize(w,h,false)
   }
   const resize=new ResizeObserver(updateSize)
   resize.observe(canvas)
   const tick=()=>activeRenderer.setAnimationLoop(!lost&&visible&&!document.hidden?t=>{particles.rotation.z=t*.000018;particles.rotation.y+=(x*.35-particles.rotation.y)*.035;activeRenderer.render(scene,camera)}:null)
   const onLost=(e:Event)=>{e.preventDefault();lost=true;tick()}
   const onRestored=()=>{lost=false;updateSize();tick()}
   const ob=new IntersectionObserver(([r])=>{visible=!!r?.isIntersecting;tick()})
   ob.observe(canvas)
   canvas.addEventListener('webglcontextlost',onLost)
   canvas.addEventListener('webglcontextrestored',onRestored)
   document.addEventListener('visibilitychange',tick)
   window.addEventListener('pointermove',move,{passive:true})
   return()=>{
    ob.disconnect();resize.disconnect()
    canvas.removeEventListener('webglcontextlost',onLost)
    canvas.removeEventListener('webglcontextrestored',onRestored)
    window.removeEventListener('pointermove',move)
    document.removeEventListener('visibilitychange',tick)
    activeRenderer.setAnimationLoop(null)
    geo?.dispose();mat?.dispose();activeRenderer.dispose()
   }
  }catch{
   geo?.dispose();mat?.dispose();renderer?.dispose()
   return
  }
 },[])
 return <canvas aria-hidden ref={ref}/>
}
