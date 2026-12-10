// قياس سرعة المحرك داخل المتصفح نفسه (WASM خيط واحد) + أثر إبطاء المعالج
const {launch,prep}=require('./common');const fs=require('fs');
(async()=>{const dir=process.argv[2],model=process.argv[3];const {ctx,p}=await launch({dir,offline:true});
await p.goto('http://localhost:8080/Masrofi/');await prep(p);
const wavs=[1,2,3,4,5].map(i=>Array.from(fs.readFileSync(`${__dirname}/audio/t${i}.wav`).subarray(44)));
for(const rate of [1,4]){
 const cdp=await ctx.newCDPSession(p);await cdp.send('Emulation.setCPUThrottlingRate',{rate});
 const r=await p.evaluate(async({wavs,model})=>{
  const w=new Worker('asr-worker.js',{type:'module'});let id=0;const call=m=>new Promise((res,rej)=>{const i=++id;const h=e=>{if(e.data.id!==i)return;w.removeEventListener('message',h);e.data.type==='error'?rej(e.data.message):res(e.data)};w.addEventListener('message',h);w.postMessage({...m,id:i})});
  const t0=performance.now();await call({type:'load',model});const load=Math.round(performance.now()-t0);
  const out=[];for(const b of wavs){const u=new Uint8Array(b);const dv=new DataView(u.buffer);const a=new Float32Array(u.length/2);for(let i=0;i<a.length;i++)a[i]=dv.getInt16(i*2,true)/32768;const r=await call({type:'run',model,audio:a});out.push((a.length/16000).toFixed(1)+'s→'+r.ms+'ms '+r.text)}
  w.terminate();return {load,out}},{wavs,model});
 console.log(`model=${model} cpuThrottle=${rate}x load=${r.load}ms`);r.out.forEach(x=>console.log('  ',x));
}
await ctx.close()})().catch(e=>{console.error('FAIL',e);process.exit(1)});
