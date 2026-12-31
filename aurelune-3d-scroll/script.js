import * as THREE from "https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js";

const canvas = document.querySelector("#jewelCanvas");
const wrap = document.querySelector(".canvas-wrap");
let renderer, scene, camera, jewel, frame = 0, targetProgress = 0;
try {
  renderer = new THREE.WebGLRenderer({canvas, antialias:true, alpha:true});
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.8));
  renderer.setSize(wrap.clientWidth, wrap.clientHeight, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(32, wrap.clientWidth/wrap.clientHeight, .1, 100);
  camera.position.set(0,0,8.2);
  scene.add(new THREE.HemisphereLight(0xffe8c2,0x241b10,2.2));
  const key = new THREE.DirectionalLight(0xffd99a,4.2); key.position.set(3,4,5); scene.add(key);
  const rim = new THREE.PointLight(0x8da6c6,2.4,20); rim.position.set(-4,1,2); scene.add(rim);
  jewel = new THREE.Group(); scene.add(jewel);
  const gold = new THREE.MeshStandardMaterial({color:0xc6a05f,metalness:.92,roughness:.23});
  const paleGold = new THREE.MeshStandardMaterial({color:0xf0d49b,metalness:.88,roughness:.18});
  const gem = new THREE.MeshPhysicalMaterial({color:0x9bb8b1,metalness:.12,roughness:.08,transmission:.35,thickness:.7,clearcoat:1});
  // Original procedural hair-comb sculpture: curved spine + fine teeth + small stones.
  const arc = new THREE.Mesh(new THREE.TorusGeometry(1.65,.105,18,120,Math.PI*1.34),gold);
  arc.rotation.z = -.18; jewel.add(arc);
  for(let i=0;i<13;i++){
    const t=i/12, angle=-Math.PI*.67+t*Math.PI*1.34;
    const x=1.65*Math.cos(angle), y=1.65*Math.sin(angle);
    const tooth=new THREE.Mesh(new THREE.CylinderGeometry(.025,.045,1.0+Math.sin(t*Math.PI)*.15,12),paleGold);
    tooth.position.set(x*.99,y*.99,-.08); tooth.rotation.z=angle+Math.PI/2; jewel.add(tooth);
  }
  for(let i=0;i<5;i++){
    const t=.18+i*.16, angle=-Math.PI*.67+t*Math.PI*1.34;
    const stone=new THREE.Mesh(new THREE.IcosahedronGeometry(.12,2),gem);
    stone.position.set(1.65*Math.cos(angle),1.65*Math.sin(angle),.13); jewel.add(stone);
  }
  const orbit=new THREE.Mesh(new THREE.TorusGeometry(2.25,.008,6,140),new THREE.MeshBasicMaterial({color:0xc7a879,transparent:true,opacity:.35}));
  orbit.rotation.x=.8; orbit.rotation.y=.25; jewel.add(orbit);
  jewel.rotation.x=-.25; jewel.rotation.y=-.25;
  const resize=()=>{const w=wrap.clientWidth,h=wrap.clientHeight;renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix()};
  new ResizeObserver(resize).observe(wrap);
  const reduced=matchMedia("(prefers-reduced-motion: reduce)").matches;
  function animate(){
    frame=requestAnimationFrame(animate);
    const p=targetProgress;
    jewel.rotation.y += ((-.35 + p*2.0)-jewel.rotation.y)*.035;
    jewel.rotation.x += ((-.22 + Math.sin(p*Math.PI)*.3)-jewel.rotation.x)*.035;
    jewel.rotation.z += ((-.12 + p*.5)-jewel.rotation.z)*.025;
    const s=1 + Math.sin(p*Math.PI)*.12; jewel.scale.setScalar(s);
    if(!reduced) orbit.rotation.z+=.0015;
    renderer.render(scene,camera);
  }
  animate();
  window.addEventListener("scroll",()=>{
    const max=document.documentElement.scrollHeight-innerHeight;
    targetProgress=max>0?Math.min(1,Math.max(0,scrollY/max)):0;
  },{passive:true});
} catch(e) {
  wrap.classList.add("no-webgl");
  canvas.insertAdjacentHTML("afterend",'<div class="fallback">A sculptural form, seen from every angle.</div>');
}
const count=document.querySelector("#bagCount"), toast=document.querySelector("#toast");
let bag=0;
document.querySelectorAll(".add-button").forEach(btn=>btn.addEventListener("click",()=>{
  bag++;count.textContent=bag;toast.textContent=btn.dataset.product+" added to your concept bag.";toast.classList.add("show");setTimeout(()=>toast.classList.remove("show"),2200);
}));
document.querySelector("#bagButton").addEventListener("click",()=>{toast.textContent=bag?`Your concept bag contains ${bag} item(s). Checkout is a demo.`:"Your concept bag is empty.";toast.classList.add("show");setTimeout(()=>toast.classList.remove("show"),2200)});
document.querySelector("#menuToggle").addEventListener("click",()=>document.querySelector(".nav").classList.toggle("open"));
const revealTargets=document.querySelectorAll(".story-panel,.product-card,.craft-copy,.journal");
const io=new IntersectionObserver(entries=>entries.forEach(e=>{if(e.isIntersecting){e.target.classList.add("visible");io.unobserve(e.target)}}),{threshold:.12});
revealTargets.forEach(el=>{el.classList.add("reveal");io.observe(el)});
