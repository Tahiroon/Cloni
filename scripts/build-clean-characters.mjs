// THERASON Rocketbox cleanup v2
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTTextureWebP } from '@gltf-transform/extensions';
import { meshopt, prune, dedup, dequantize } from '@gltf-transform/functions';
import { MeshoptDecoder } from 'meshoptimizer';
import { MeshoptEncoder } from 'meshoptimizer';
import sharp from 'sharp';
import fs from 'node:fs';
await MeshoptDecoder.ready; await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder});
const KEEP = ['AK_09_EyeBlinkLeft','AK_10_EyeBlinkRight','AK_44_MouthSmileLeft','AK_45_MouthSmileRight',
  'AK_25_JawOpen','AK_03_BrowInnerUp','AK_30_MouthFrownLeft','AK_31_MouthFrownRight'];
const CHARS = [['Sports_Male_04','CHR_YoungMan'],['Female_Adult_10','CHR_WomanAbaya'],
  ['Male_Adult_14','CHR_OlderMan'],['Male_Adult_08','CHR_BlueShirtMan'],
  ['Male_Child_01','CHR_Boy'],['Medical_Male_03','CHR_Doctor']];
const SRC=process.argv[2]||'candidates'; const OUT=process.argv[3]||'public/models/chars/clean'; fs.mkdirSync(OUT,{recursive:true});
async function grade(buf,{grey=false}={}){
  let img=sharp(buf);
  if(grey) img=img.grayscale().linear(1.45,35);
  else img=img.modulate({saturation:1.28,brightness:1.03}).linear(1.06,-6).sharpen({sigma:0.6});
  return img.webp({quality:86}).toBuffer();
}
for(const [src,outName] of CHARS){
  const doc=await io.read(`${SRC}/${src}.mid.glb`);
  await doc.transform(dequantize());
  const root=doc.getRoot(); const buffer=root.listBuffers()[0];
  // collect prims
  const prims=[];
  for(const m of root.listMeshes()){
    m.setName('MSH_'+outName.slice(4));
    const names=m.getExtras().targetNames||[];
    const keepIdx=names.map((n,i)=>KEEP.includes(n)?i:-1).filter(i=>i>=0);
    if(names.length) m.setExtras({targetNames:keepIdx.map(i=>names[i])});
    for(const p of m.listPrimitives()){
      const tg=p.listTargets();
      tg.forEach((t,i)=>{if(names.length&&!keepIdx.includes(i))p.removeTarget(t);});
      prims.push({mesh:m,prim:p,mat:p.getMaterial()});
    }
  }
  for(const n of root.listNodes()) if(n.getMesh()) n.setName(outName);
  // grade textures once per texture
  const graded=new Map();
  for(const {mat} of prims){
    const bc=mat.getBaseColorTexture();
    if(bc&&!graded.has(bc)){graded.set(bc,Buffer.from(bc.getImage()));bc.setImage(await grade(graded.get(bc)));}
    const nm=mat.getNormalTexture();
    if(nm&&!graded.has(nm)){graded.set(nm,1);nm.setImage(await sharp(Buffer.from(nm.getImage())).resize(512,512).webp({quality:82}).toBuffer());}
    mat.setMetallicRoughnessTexture(null);mat.setRoughnessFactor(0.82);mat.setMetallicFactor(0);
    if(mat.getName().includes('head'))mat.setName('MAT_Head');
    else if(mat.getName().includes('opacity'))mat.setName('MAT_Opacity');
    else mat.setName('MAT_Body');
  }
  // clothing split on body prim(s)
  for(const {mesh,prim,mat} of prims){
    if(mat.getName()!=='MAT_Body') continue;
    const rawBody=graded.get(mat.getBaseColorTexture());
    const {data:px,info}=await sharp(rawBody).raw().toBuffer({resolveWithObject:true});
    const pos=prim.getAttribute('POSITION'),uv=prim.getAttribute('TEXCOORD_0');
    const idx=prim.getIndices().getArray(),P=pos.getArray(),UV=uv.getArray();
    let ymin=1e9,ymax=-1e9;
    for(let i=1;i<P.length;i+=3){ymin=Math.min(ymin,P[i]);ymax=Math.max(ymax,P[i]);}
    const Hgt=ymax-ymin;
    const sample=(u,v)=>{const x=Math.min(info.width-1,Math.max(0,Math.floor((((u%1)+1)%1)*info.width)));
      const y=Math.min(info.height-1,Math.max(0,Math.floor((((v%1)+1)%1)*info.height)));
      const o=(y*info.width+x)*info.channels;return[px[o],px[o+1],px[o+2]];};
    const isSkin=([r,g,b])=>r>90&&r>g*1.12&&g>b*1.05&&r-b>48&&r-b<130;
    const nTri=idx.length/3;let cls=new Uint8Array(nTri);
    for(let t=0;t<nTri;t++){let y=0,u=0,v=0;
      for(let k=0;k<3;k++){const vi=idx[t*3+k];y+=P[vi*3+1]/3;u+=UV[vi*2]/3;v+=UV[vi*2+1]/3;}
      const yn=(y-ymin)/Hgt; // 0 feet .. 1 top of body prim
      let cr=0,cg=0,cb=0;
      for(let k=0;k<3;k++){const vi=idx[t*3+k];const cc=sample(UV[vi*2],UV[vi*2+1]);cr+=cc[0]/3;cg+=cc[1]/3;cb+=cc[2]/3;}
      if(isSkin([cr,cg,cb]))cls[t]=0;
      else if(yn<0.07)cls[t]=3;
      else if(yn>0.58)cls[t]=1;
      else if(yn>0.38)cls[t]=2;
      else cls[t]=0;
    }
    const vertTris=new Map();
    for(let t=0;t<nTri;t++)for(let k=0;k<3;k++){const vi=idx[t*3+k];
      if(!vertTris.has(vi))vertTris.set(vi,[]);vertTris.get(vi).push(t);}
    for(let iter=0;iter<3;iter++){const next=Uint8Array.from(cls);
      for(let t=0;t<nTri;t++){const votes=[0,0,0,0];
        for(let k=0;k<3;k++)for(const nb of vertTris.get(idx[t*3+k]))votes[cls[nb]]++;
        let best=cls[t];for(let c=0;c<4;c++)if(votes[c]>votes[best])best=c;next[t]=best;}
      cls=next;}
    const counts=[0,0,0,0];cls.forEach(c=>counts[c]++);
    console.log(outName,'bodyPrim tris body/top/bottom/shoes',counts,'ymin',ymin.toFixed(2),'ymax',ymax.toFixed(2));
    const greyTex=doc.createTexture('TEX_ClothGrey').setImage(await grade(rawBody,{grey:true})).setMimeType('image/webp');
    const clothMats={};
    for(const [c,label] of [[1,'Top'],[2,'Bottom'],[3,'Shoes']]){
      if(!counts[c])continue;
      let r=0,g=0,b=0,n=0;
      for(let t=0;t<nTri;t++)if(cls[t]===c){
        for(let k=0;k<3;k++){const vi=idx[t*3+k];const col=sample(UV[vi*2],UV[vi*2+1]);r+=col[0]/3;g+=col[1]/3;b+=col[2]/3;}n++;}
      const lum=(0.299*r+0.587*g+0.114*b)/n;
      const f=Math.min(3.0,255/Math.max(55,lum*1.45+35));
      clothMats[c]=doc.createMaterial('MAT_'+label).setBaseColorTexture(greyTex)
        .setBaseColorFactor([Math.min(1,r/n/255*f),Math.min(1,g/n/255*f),Math.min(1,b/n/255*f),1])
        .setRoughnessFactor(0.85).setMetallicFactor(0);
    }
    const attrs={};for(const sem of prim.listSemantics())attrs[sem]=prim.getAttribute(sem);
    const targets=prim.listTargets();
    mesh.removePrimitive(prim);
    for(const c of [0,1,2,3]){
      if(!counts[c])continue;
      const sub=[];for(let t=0;t<nTri;t++)if(cls[t]===c)sub.push(idx[t*3],idx[t*3+1],idx[t*3+2]);
      const np=doc.createPrimitive().setMaterial(c===0?mat:clothMats[c]);
      for(const [sem,acc] of Object.entries(attrs))np.setAttribute(sem,acc);
      for(const tg of targets)np.addTarget(tg);
      np.setIndices(doc.createAccessor().setType('SCALAR').setArray(new Uint32Array(sub)).setBuffer(buffer));
      mesh.addPrimitive(np);
    }
  }
  doc.createExtension(EXTTextureWebP);
  await doc.transform(dedup(),prune(),meshopt({encoder:MeshoptEncoder,level:'medium'}));
  const out=`${OUT}/${outName}.glb`;
  await io.write(out,doc);
  console.log(' wrote',out,Math.round(fs.statSync(out).size/1024)+'KB','from',Math.round(fs.statSync(`${SRC}/${src}.mid.glb`).size/1024)+'KB');
}
console.log('ALL DONE');
