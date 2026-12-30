import * as T from "three";
import { capsulePaint } from "./capsule-paint";
import { COLORS } from "./capsule-pile";

const radius = 26;
const step = 1 / 60;

export function createDrum(root: T.Group) {
  const gear = new T.Group();
  root.add(gear);
  gear.position.set(0, 22, -12);
  const steel = new T.MeshStandardMaterial({ color: 0x36586a });
  const brass = new T.MeshStandardMaterial({ color: 0xe2b961 });
  const hub = new T.Mesh(new T.CylinderGeometry(64,64,9,48), steel);
  gear.add(hub);
  const tooth = new T.BoxGeometry(13,12,16);
  for (let i=0;i<16;i++) {
    const a=i*Math.PI/8;
    const mesh=new T.Mesh(tooth,steel);
    mesh.position.set(66*Math.sin(a),0,66*Math.cos(a));
    mesh.rotation.y=a;
    gear.add(mesh);
  }
  gear.add(new T.Mesh(new T.CylinderGeometry(18,20,18,32),brass));
  const paddle = new T.BoxGeometry(10,25,42);
  for (let i=0;i<3;i++) {
    const a=i*2*Math.PI/3;
    const fin=new T.Mesh(paddle,brass);
    fin.position.set(41*Math.sin(a),13,41*Math.cos(a));
    fin.rotation.y=a;
    gear.add(fin);
  }

  const count = 36;
  const sphere = new T.SphereGeometry(radius,28,16);
  const shell = capsulePaint();
  const colors = new T.InstancedMesh(sphere,shell,count);
  const caps = new T.InstancedMesh(new T.SphereGeometry(radius+.08,28,8,0,Math.PI*2,0,Math.PI/2),
    capsulePaint(),count);
  const band = new T.InstancedMesh(new T.CylinderGeometry(radius+.2,radius+.2,1.05,28,1,true),
    new T.MeshBasicMaterial({color:0x948374}),count);
  root.add(colors,caps,band);
  const outline = new T.InstancedMesh(new T.SphereGeometry(radius+.58,28,16),
    new T.MeshBasicMaterial({color:0x686455,side:T.BackSide}),count);
  root.add(outline);
  const balls=Array.from({length:count},(_,i)=>{
    const obj=new T.Object3D();
    const layer = Math.floor(i / 4) % 3;
    if(i>=34) obj.position.set(i===34?-30:30,225,38);
    else obj.position.set((i%4-1.5)*50 + 4*Math.sin(i*17), 72 + Math.floor(i/12)*60 + 8*Math.cos(i), 54-layer*54);
    obj.rotation.z = i*2.39;
    const tint = new T.Color(COLORS[(i*7+3)%COLORS.length].value);
    colors.setColorAt(i,tint);
    caps.setColorAt(i,new T.Color("#fff4e3").lerp(tint,.12));
    return {obj,v:new T.Vector3(Math.sin(i)*10,0,Math.cos(i)*15)};
  });
  const delta=new T.Vector3();
  const relative=new T.Vector3();
  function simulate(speed:number){
    gear.rotation.y+=speed*step;
    for(const {obj,v} of balls){
      const p=obj.position;
      v.y-=610*step;
      if(p.y<114 && speed){
        const lift=(114-p.y)/80;
        v.x+=speed*p.z*lift*.18;
        v.z-=speed*p.x*lift*.18;
        v.y+=Math.abs(speed)*lift*(4+3*Math.cos(3*(Math.atan2(p.x,p.z)-gear.rotation.y)));
      }
      v.multiplyScalar(.983).clampLength(0,300);
      p.addScaledVector(v,step);
      obj.rotateX(v.z*step/radius);
      obj.rotateZ(-v.x*step/radius);
    }
    for(let pass=0;pass<4;pass++) {
      for(let i=0;i<count;i++){
        const a=balls[i];
        const p=a.obj.position;
        for(let j=0;j<i;j++){
          const b=balls[j];
          delta.subVectors(p,b.obj.position);
          const d2=delta.lengthSq();
          if(d2>=4*radius*radius || !d2) continue;
          const d=Math.sqrt(d2);
          delta.multiplyScalar(1/d);
          p.addScaledVector(delta,radius-d/2);
          b.obj.position.addScaledVector(delta,d/2-radius);
          const impulse=Math.min(0,relative.subVectors(a.v,b.v).dot(delta))*.57;
          a.v.addScaledVector(delta,-impulse);
          b.v.addScaledVector(delta,impulse);
        }
        const floor=radius+(Math.hypot(p.x,p.z)<64?48:30);
        if(p.y<floor){p.y=floor;a.v.y=Math.abs(a.v.y)*.12;a.v.x*=.86;a.v.z*=.86;}
        if(p.y>227){p.y=227;a.v.y=-Math.abs(a.v.y)*.3;}
        for(const axis of ["x","z"] as const){
          const limit=axis==="x"?104-radius:82-radius;
          if(Math.abs(p[axis])>limit){
            p[axis]=Math.sign(p[axis])*limit;
            a.v[axis]*=-.35;
          }
        }
      }
    }
  }
  // Let the initial pile settle against the same walls and rotor used during a draw.
  for(let i=0;i<135;i++) simulate(0);
  let accumulator=0;
  return (dt:number,speed:number)=>{
    accumulator+=dt;
    while(accumulator>=step){simulate(speed);accumulator-=step;}
    balls.forEach(({obj},i)=>{
      obj.updateMatrix();
      for(const mesh of [colors,caps,band,outline]) mesh.setMatrixAt(i,obj.matrix);
    });
    for(const mesh of [colors,caps,band,outline]) mesh.instanceMatrix.needsUpdate=true;
  };
}
