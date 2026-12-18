// Ford Focus RS Mk1 kolegi – dekoracja na trasie Barbórki, styl i rozdzielczość jak kropek() (focus_mesh.js)
// części siatki: 0 lakier, 1 szyby, 2 reflektory, 3 tylne lampy, 4 czarne; przód na -z, metry
function focusRS(){
  const FM=FOCUS_MESH,g=new THREE.Group(),kol=[0x1a3a9c,0x1b2230,0xe4e8ec,0xc8121a,0x1a1b1e],pos=[],col=[],c=new THREE.Color();
  for(let t=0;t<FM.p.length;t++){c.set(kol[FM.p[t]]);for(let k=0;k<3;k++){const i=FM.f[t*3+k]*3;pos.push(FM.v[i]/1000,FM.v[i+1]/1000,FM.v[i+2]/1000);col.push(c.r,c.g,c.b);}}
  const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  const n=pos.length/3,P=i=>[pos[i*3],pos[i*3+1],pos[i*3+2]],ok=p=>[p[0],p[1]-.55,p[2]*.3],nf=new Float32Array(pos.length),mapa=new Map(),key=i=>Math.round(pos[i*3]*250)+','+Math.round(pos[i*3+1]*250)+','+Math.round(pos[i*3+2]*250);
  const odw=[];   /* ściany zwrócone do środka bryły */
  for(let t=0;t<n;t+=3){const a=P(t),b=P(t+1),d=P(t+2),u=[b[0]-a[0],b[1]-a[1],b[2]-a[2]],v=[d[0]-a[0],d[1]-a[1],d[2]-a[2]];let x=u[1]*v[2]-u[2]*v[1],y=u[2]*v[0]-u[0]*v[2],z=u[0]*v[1]-u[1]*v[0];
    const s=ok([(a[0]+b[0]+d[0])/3,(a[1]+b[1]+d[1])/3,(a[2]+b[2]+d[2])/3]);const zn=x*s[0]+y*s[1]+z*s[2]<0?-1:1;odw.push(zn);
    for(let k=0;k<3;k++){nf[(t+k)*3]=x*zn;nf[(t+k)*3+1]=y*zn;nf[(t+k)*3+2]=z*zn;}}
  for(let i=0;i<n;i++){const k=key(i);if(!mapa.has(k))mapa.set(k,[]);mapa.get(k).push(i);}
  const norm=new Float32Array(pos.length),cosP=Math.cos(50*Math.PI/180);
  for(let i=0;i<n;i++){const ax=nf[i*3],ay=nf[i*3+1],az=nf[i*3+2],la=Math.hypot(ax,ay,az)||1;let x=0,y=0,z=0;
    for(const j of mapa.get(key(i))){const bx=nf[j*3],by=nf[j*3+1],bz=nf[j*3+2],lb=Math.hypot(bx,by,bz)||1;if((ax*bx+ay*by+az*bz)/la/lb>cosP){x+=bx;y+=by;z+=bz;}}
    const l=Math.hypot(x,y,z)||1;x/=l;y/=l;z/=l;
    const k=.66+.4*Math.pow(Math.max(0,Math.min(1,y*.5+.5)),1.3);col[i*3]*=Math.min(1.08,k*1.05);col[i*3+1]*=Math.min(1.06,k);col[i*3+2]*=Math.min(1.04,k*.95);   /* malarskie cieniowanie jak u Kropka */
    const s=odw[Math.floor(i/3)];norm[i*3]=x*s;norm[i*3+1]=y*s;norm[i*3+2]=z*s;}
  geo.setAttribute('color',new THREE.Float32BufferAttribute(col,3));geo.setAttribute('normal',new THREE.BufferAttribute(norm,3));
  const body=new THREE.Mesh(geo,new THREE.MeshPhongMaterial({vertexColors:true,side:THREE.DoubleSide,shininess:45,specular:0x3a4252,stencilWrite:true,stencilRef:1,stencilFunc:THREE.AlwaysStencilFunc,stencilZPass:THREE.ReplaceStencilOp}));body.castShadow=true;g.add(body);
  // koła jak u Kropka, felga RS: 5 grubych ramion
  const R0=.325,tg=new THREE.CylinderGeometry(R0,R0,.22,10);tg.rotateZ(Math.PI/2);
  const felga=(()=>{const S=256,cv=document.createElement('canvas');cv.width=cv.height=S;const k=cv.getContext('2d'),R=S/2,kolo=(r,f)=>{k.fillStyle=f;k.beginPath();k.arc(R,R,r*R,0,7);k.fill();};
    kolo(.99,'#2b2d31');kolo(.95,'#c9cdd3');kolo(.85,'#24262a');
    for(let i=0;i<5;i++){k.save();k.translate(R,R);k.rotate(i*Math.PI*2/5-Math.PI/2);k.beginPath();k.moveTo(R*.15,-R*.14);k.lineTo(R*.88,-R*.17);k.lineTo(R*.88,R*.17);k.lineTo(R*.15,R*.14);k.closePath();k.fillStyle='#e3e6ea';k.fill();k.strokeStyle='#5f646b';k.lineWidth=3;k.stroke();k.restore();}
    kolo(.24,'#d3d7dc');kolo(.1,'#1f4fa8');const t=new THREE.CanvasTexture(cv);t.anisotropy=8;return new THREE.MeshBasicMaterial({map:t,transparent:true,color:0xe6e6e6});})();
  for(const [x,y,z] of FM.kola){const s=Math.sign(x),w=new THREE.Group();w.position.set(x/1000,R0,z/1000);const o=new THREE.Mesh(tg,new THREE.MeshLambertMaterial({color:0x151515}));o.castShadow=true;w.add(o);
    const f=new THREE.Mesh(new THREE.CircleGeometry(.262,32),felga);f.rotation.y=s*Math.PI/2;f.position.x=s*.113;w.add(f);g.add(w);}
  const ol=new THREE.Mesh(geo,new THREE.MeshBasicMaterial({color:0x0c1428,side:THREE.DoubleSide,stencilWrite:true,stencilRef:1,stencilFunc:THREE.NotEqualStencilFunc,stencilZPass:THREE.KeepStencilOp}));ol.scale.set(1.07,1.05,1.033);ol.position.y=-.02;ol.renderOrder=2;g.add(ol);
  return g;
}
