import * as T from "three";
import { createDrum } from "./drum";

export function createCabinet(machine:HTMLElement, signal:AbortSignal) {
  const renderer=new T.WebGLRenderer({alpha:true,antialias:true,powerPreference:"low-power"});
  const canvas=renderer.domElement;
  canvas.className="cabinet-view";
  canvas.setAttribute("aria-hidden","true");
  const scene=new T.Scene();
  const camera=new T.OrthographicCamera(-230,230,340,-340,1,2000);
  camera.position.z=1000;
  const root=new T.Group();
  scene.add(root);
  const sun=new T.DirectionalLight(0xfff8e9,2.15);
  sun.position.set(-4,7,6);
  scene.add(new T.HemisphereLight(0xffffff,0xc3dbe6,1.92),sun);
  const mint=0x78bba8, teal=0x51a593, navy=0x233955, gold=0xefbf71;
  const paint=(color:number)=>{
    if(color!==mint && color!==teal && color!==0x8ec7b7)
      return new T.MeshStandardMaterial({color,roughness:.51});
    const enamel=new T.MeshStandardMaterial({color,metalness:.24,roughness:.31});
    enamel.onBeforeCompile=shader=>{
      shader.fragmentShader=shader.fragmentShader.replace("#include <opaque_fragment>",`
        vec3 ray=reflect(-normalize(vViewPosition),normal);
        float strip=ray.x+vViewPosition.x*.0038+vViewPosition.y*.0012-.32;
        float rim=pow(1.-abs(normal.z),3.);
        outgoingLight+=diffuseColor.rgb*.12+vec3(.13,.16,.16)*exp(-strip*strip*32.)+.18*rim;
        #include <opaque_fragment>
      `);
    };
    return enamel;
  };
  function box(w:number,h:number,d:number,y:number,z:number,color:number,r=3,x=0){
    const a=w/2-r,b=h/2-r;
    const shape=new T.Shape();
    const c=Math.min(r,a*.45,b*.45);
    shape.moveTo(-a+c,-b);
    shape.lineTo(a-c,-b);shape.quadraticCurveTo(a,-b,a,-b+c);
    shape.lineTo(a,b-c);shape.quadraticCurveTo(a,b,a-c,b);
    shape.lineTo(-a+c,b);shape.quadraticCurveTo(-a,b,-a,b-c);
    shape.lineTo(-a,-b+c);shape.quadraticCurveTo(-a,-b,-a+c,-b);
    const mesh=new T.Mesh(new T.ExtrudeGeometry(shape,{depth:d-2*r,bevelSize:r,bevelThickness:r,bevelSegments:5}),paint(color));
    mesh.position.set(x,310-y,z-d/2+r);
    root.add(mesh);
    return mesh;
  }
  box(262,252,188,449,0,mint,9);
  box(254,14,182,574,0,0x397d73,3);
  box(294,25,208,589,0,teal,6);
  box(246,30,188,322,0,0x8ec7b7,6);
  box(244,42,186,35,0,teal,6);
  box(183,27,5,35,95,gold,2);
  const label=document.createElement("canvas");
  label.width=768;label.height=104;
  const pen=label.getContext("2d")!;
  pen.fillStyle="#ffe9b8";pen.fillRect(0,0,768,104);
  pen.fillStyle="#503725";pen.font="bold 86px Georgia";pen.textAlign="center";
  pen.fillText("S A K I T O",384,83);
  const map=new T.CanvasTexture(label);
  map.colorSpace=T.SRGBColorSpace;
  const logo=new T.Mesh(new T.PlaneGeometry(177,23),new T.MeshBasicMaterial({map}));
  logo.position.set(0,275,98);root.add(logo);

  box(218,262,5,180,-84,0xc7e6dd,2);
  box(211,16,162,302,0,0x457e76,3);
  box(206,8,158,294,0,0x9ecab7,2);
  for(const x of [-106,106]){
    for(const z of [-81,81])box(7,260,7,180,z,teal,2,x);
    for(let i=0;i<4;i++)box(3,4,76,497+i*10,0,0x376f66,1,x*1.24);
  }
  const glass=new T.Mesh(new T.BoxGeometry(212,252,164),new T.MeshPhongMaterial({
    color:0xaddbce,transparent:true,opacity:.17,depthWrite:false,shininess:70,
  }));
  glass.position.y=130;root.add(glass);
  const drum=createDrum(root);
  const reflection=new T.Mesh(new T.PlaneGeometry(7,244),new T.MeshBasicMaterial({
    transparent:true,opacity:.29,depthWrite:false,
  }));
  reflection.position.set(-92,130,83);
  root.add(reflection);
  const dial=new T.Group();
  dial.position.set(0,-123,95);root.add(dial);
  function disc(parent:T.Group,r:number,d:number,z:number,color:number){
    const m=new T.Mesh(new T.CylinderGeometry(r,r,d,64),paint(color));
    m.rotation.x=Math.PI/2;m.position.z=z;parent.add(m);return m;
  }
  disc(dial,57,10,4,0x426477);
  disc(dial,55,8,10,0x122439);
  disc(dial,51,5,15,0x304860);
  disc(dial,49,5,18,0x102138);
  disc(dial,46,5,21,0x1d334f);
  const grip=box(21,78,19,433,128,gold,6);
  dial.attach(grip);
  dial.attach(box(12,56,2,433,138,0xa7763a,.9));
  const inlay=box(10,54,2,433,139,gold,.9);
  dial.attach(inlay);
  disc(dial,6.4,3,46,0x865e32);
  const pin=disc(dial,5,3,48,0xd9a65e);
  for(const x of [-114,114]){
    const screw=disc(root,4,2,95,navy);
    screw.position.set(x,-43,95);
    box(5,1.2,1.4,353,97,0xc7dfdb,.4,x).rotation.z=.7;
  }
  box(65,20,12,363,100,0x142e32,2);
  box(55,18,8,360,108,navy,2);
  box(49,8,4,361,113,0x0d1b2a,1);
  for(const y of [357,366])box(43,1.8,3,y,115,gold,.7);
  box(55,3,4,372,110,0xd5ac63,1);
  box(168,62,12,533,98,navy,4);
  box(154,49,4,533,105,0x101e30,2);
  const flap=box(150,41,4,531,108,0x38536d,1.8);
  box(176,11,35,563,109,navy,3);
  box(170,3,3,559,127,gold,1);
  const dialElement=machine.querySelector<HTMLElement>(".handle-dial")!;
  const gripElement=machine.querySelector<HTMLElement>(".handle-grip")!;
  const glint=new T.Mesh(new T.PlaneGeometry(21,78),new T.ShaderMaterial({
    transparent:true,depthWrite:false,uniforms:{strength:{value:0}},
    vertexShader:`varying vec2 v; void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 v; uniform float strength;
      void main(){
        vec2 q=abs(v-.5)*vec2(21.,78.)-vec2(4.5,33.);
        if(length(max(q,0.))>6.) discard;
        float t=1.-strength;
        float x=v.y+.18*(v.x-.5)-mix(-.18,1.18,smoothstep(0.,.60,t));
        float sweep=exp(-x*x*205.)+.28*exp(-x*x*22.);
        float pulse=smoothstep(0.,.30,t)*(1.-smoothstep(.30,.92,t));
        gl_FragColor=vec4(1.,.98,.84,min(1.,sweep+.68*pulse));
      }`
  }));
  glint.position.z=51;
  dial.add(glint);
  const handle=machine.querySelector<HTMLElement>(".handle")!;
  const outlet=machine.querySelector(".outlet")!;
  let targetY=0,ry=0,last=0,frame=0,turn=0,door=0,settle=0;
  const reduced=window.matchMedia("(prefers-reduced-motion: reduce)");
  function request(){if(!frame && !signal.aborted) frame=requestAnimationFrame(draw);}
  canvas.addEventListener("webglcontextrestored",request,{signal});
  function draw(now:number){
    frame=0;
    const dt=Math.min(.05,(now-last)/1000);
    last=now;
    const next=(parseFloat(handle.style.getPropertyValue("--rotation"))||90)-90;
    const speed=Math.max(0,Math.min(8,(next-turn)*Math.PI/180/Math.max(.008,dt)));
    turn=next;
    dial.rotation.z=-turn*Math.PI/180;
    glint.visible=false;
    // Sample the original dial and brass-glint timelines, including the final 75ms.
    if(!reduced.matches && turn>=353 && now<settle){
      const m=new DOMMatrixReadOnly(getComputedStyle(dialElement).transform);
      dial.rotation.z=Math.PI/2-Math.atan2(m.b,m.a);
      const style=getComputedStyle(gripElement,"::after");
      glint.visible=style.animationName==="brass-glint" && Number(style.opacity)>0;
      glint.material.uniforms.strength.value=Number(style.opacity);
    }
    if(speed)settle=now+1400;
    drum(now<settle?dt:0,speed);
    const opened=outlet.classList.contains("is-open")?1:0;
    door+=Math.sign(opened-door)*Math.min(Math.abs(opened-door),dt*7);
    flap.scale.y=Math.max(.01,1-door);
    flap.position.y=-221+20.5*door;
    const k=1-Math.exp(-dt*(machine.classList.contains("inspecting")?32:12));
    ry+=(targetY-ry)*k;
    root.rotation.y=ry;
    renderer.render(scene,camera);
    if(now<settle || door!==opened || Math.abs(targetY-ry)>.0002)request();
  }
  const observer=new MutationObserver(request);
  observer.observe(handle,{attributes:true,attributeFilter:["style"]});
  observer.observe(outlet,{attributes:true,attributeFilter:["class"]});
  function sizeCanvas(){
    const scale=Math.min(2,devicePixelRatio)*machine.clientHeight/620;
    const width=Math.round(460*scale),height=Math.round(680*scale);
    if(canvas.width!==width || canvas.height!==height) renderer.setSize(width,height,false);
  }
  sizeCanvas();
  draw(performance.now());
  machine.append(canvas);
  machine.classList.add("live-machine");
  const resize=new ResizeObserver(()=>{sizeCanvas();request();});
  resize.observe(machine);
  signal.addEventListener("abort",()=>{
    cancelAnimationFrame(frame);observer.disconnect();resize.disconnect();
    scene.traverse(o=>{if(o instanceof T.Mesh){o.geometry.dispose();o.material.dispose();if(o instanceof T.InstancedMesh)o.dispose();}});
    map.dispose();renderer.dispose();canvas.remove();machine.classList.remove("live-machine");
  },{once:true});
  request();
  return (yaw:number)=>{targetY=yaw*Math.PI/180;request();};
}
