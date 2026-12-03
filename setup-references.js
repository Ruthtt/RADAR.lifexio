'use strict';
// Download official, versioned artifacts. No input sequences leave this computer.
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const zlib = require('node:zlib');
const { Readable, Transform } = require('node:stream');
const { pipeline } = require('node:stream/promises');
const { spawn } = require('node:child_process');
const { DATA, BLAST_VERSION, TOOL_NAME, TOOL_URL, BLAST_BIN, BLAST_EXE, REFERENCES } = require('./references');
const state = { started: new Date().toISOString(), phase: 'preparing', downloads: {}, references: {} };
function save() {
  fs.mkdirSync(DATA, {recursive:true});
  fs.writeFileSync(path.join(DATA, 'setup-status.json'), JSON.stringify(state,null,2));
}
function run(exe,args) {
  return new Promise((resolve,reject) => {
    const child = spawn(exe,args,{windowsHide:true,stdio:['ignore','pipe','pipe']});
    let tail='';
    for (const stream of [child.stdout,child.stderr]) stream.on('data',chunk => {tail=(tail+chunk).slice(-12000);});
    child.once('error',reject);
    child.once('close',code => code===0 ? resolve(tail) : reject(new Error(path.basename(exe)+' failed ('+code+'): '+tail)));
  });
}
async function digest(file,algorithm) {
  const hash = crypto.createHash(algorithm);
  for await (const chunk of fs.createReadStream(file)) hash.update(chunk);
  return hash.digest('hex');
}
async function download(url,file,key) {
  if (fs.existsSync(file)) { state.downloads[key]={status:'downloaded',bytes:fs.statSync(file).size};save();return; }
  await fsp.mkdir(path.dirname(file),{recursive:true});
  const head=await fetch(url,{method:'HEAD',signal:AbortSignal.timeout(30000)});
  const remoteLength=Number(head.headers.get('content-length'));
  if(!head.ok)throw new Error('Download metadata failed: '+head.status);
  if(remoteLength>20*1024*1024) {
    const chunkSize=2*1024*1024, count=Math.ceil(remoteLength/chunkSize), workers=key==='blast'?2:24;
    const parts=file+'.parts';await fsp.mkdir(parts,{recursive:true});
    let cursor=0,completeBytes=0;
    const activeBytes=new Map();
    for(let i=0;i<count;i++) {
      const p=path.join(parts,String(i).padStart(5,'0'));
      const size=Math.min(chunkSize,remoteLength-i*chunkSize);
      if(fs.existsSync(p)&&fs.statSync(p).size===size)completeBytes+=size;
    }
    const ticker=setInterval(()=>{state.downloads[key]={status:'downloading',bytes:completeBytes+[...activeBytes.values()].reduce((a,b)=>a+b,0),total:remoteLength,parallel:workers};save();},2000);
    try {
      await Promise.all(Array.from({length:workers},async()=>{
        while(cursor<count) {
          const i=cursor++,start=i*chunkSize,end=Math.min(remoteLength-1,start+chunkSize-1),size=end-start+1;
          const part=path.join(parts,String(i).padStart(5,'0'));
          if(fs.existsSync(part)&&fs.statSync(part).size===size)continue;
          for(let attempt=1;attempt<=20;attempt++) {
            activeBytes.set(i,0);
            try {
              const response=await fetch(url,{headers:{Range:`bytes=${start}-${end}`},signal:AbortSignal.timeout(180000)});
              if(response.status!==206 || response.headers.get('content-range')!==`bytes ${start}-${end}/${remoteLength}`)throw new Error(`Unexpected download response ${response.status}, range ${response.headers.get('content-range')}, expected bytes ${start}-${end}/${remoteLength}`);
              let bytes=0;
              const meter=new Transform({transform(chunk,encoding,callback){bytes+=chunk.length;activeBytes.set(i,bytes);callback(null,chunk);}});
              await pipeline(Readable.fromWeb(response.body),meter,fs.createWriteStream(part+'.partial'));
              if(bytes!==size)throw new Error('Partial range download');
              await fsp.rename(part+'.partial',part);completeBytes+=size;activeBytes.delete(i);break;
            } catch(error) { if(attempt===20)throw error; await new Promise(resolve=>setTimeout(resolve,Math.min(30000,attempt*3000))); }
          }
        }
      }));
      await pipeline(Readable.from((async function*(){for(let i=0;i<count;i++)for await(const chunk of fs.createReadStream(path.join(parts,String(i).padStart(5,'0'))))yield chunk;})()),fs.createWriteStream(file+'.assembled'));
      if(fs.statSync(file+'.assembled').size!==remoteLength)throw new Error('Assembled size mismatch');
      await fsp.rename(file+'.assembled',file);
      state.downloads[key]={status:'downloaded',bytes:remoteLength,total:remoteLength};save();return;
    } finally {clearInterval(ticker);}
  }
  const temp=file+'.partial';
  for(let attempt=1;attempt<=4;attempt++) {
    const controller = new AbortController();
    let lastProgress=Date.now();
    const watchdog=setInterval(()=>{if(Date.now()-lastProgress>45000)controller.abort();},5000);
    try {
      let offset=fs.existsSync(temp)?fs.statSync(temp).size:0;
      const response=await fetch(url,{headers:offset?{Range:'bytes='+offset+'-'}:{},signal:controller.signal});
      if(!response.ok) throw new Error('HTTP '+response.status+' for '+url);
      if(offset && response.status!==206) offset=0;
      const total=Number(response.headers.get('content-length'))+offset;
      let bytes=offset,lastSave=0;
      const meter=new Transform({transform(chunk,encoding,callback){
        bytes+=chunk.length;lastProgress=Date.now();
        if(Date.now()-lastSave>2000){state.downloads[key]={status:'downloading',bytes,total,attempt};save();lastSave=Date.now();}
        callback(null,chunk);
      }});
      await pipeline(Readable.fromWeb(response.body),meter,fs.createWriteStream(temp,{flags:offset?'a':'w'}));
      if(total && bytes!==total) throw new Error('Incomplete download: '+key);
      await fsp.rename(temp,file);
      state.downloads[key]={status:'downloaded',bytes,total};save();return;
    } catch(error) {
      state.downloads[key]={...(state.downloads[key]||{}),status:'retrying',attempt,error:error.message};save();
      if(attempt===4)throw error;
    } finally {clearInterval(watchdog);}
  }
}
async function main() {
  save();
  const toolsDir=path.join(__dirname,'tools');
  const toolFile=path.join(toolsDir,TOOL_NAME);
  state.phase='downloading';save();
  await Promise.all([
    (async()=>{
      await download(TOOL_URL,toolFile,'blast');
      const checksum=await fetch(TOOL_URL+'.md5',{signal:AbortSignal.timeout(30000)});
      if(!checksum.ok)throw new Error('BLAST checksum fetch failed');
      const expected=(await checksum.text()).trim().split(/\s+/)[0].toLowerCase();
      const actual=await digest(toolFile,'md5');
      if(!/^[a-f0-9]{32}$/.test(expected)||expected!==actual)throw new Error('BLAST archive checksum mismatch');
      await run(process.platform === 'win32' ? 'tar.exe' : 'tar',['-xzf',toolFile,'-C',toolsDir]);
      state.blast={version:BLAST_VERSION,md5:actual,status:'ready'};save();
    })(),
    ...Object.values(REFERENCES).map(ref=>download(ref.url,path.join(ref.dir,'primary.fa.gz'),ref.id))
  ]);
  for(const ref of Object.values(REFERENCES)) {
    const marker=path.join(ref.dir,'ready.json');
    if(fs.existsSync(marker)){state.references[ref.id]=JSON.parse(fs.readFileSync(marker,'utf8'));continue;}
    state.phase='decompressing';state.activeReference=ref.id;save();
    if(!fs.existsSync(ref.fasta)) {
      await pipeline(fs.createReadStream(path.join(ref.dir,'primary.fa.gz')),zlib.createGunzip(),fs.createWriteStream(ref.fasta+'.partial'));
      await fsp.rename(ref.fasta+'.partial',ref.fasta);
    }
    state.phase='indexing';save();
    const log=await run(path.join(BLAST_BIN,'makeblastdb'+BLAST_EXE),['-in',ref.fasta,'-dbtype','nucl','-parse_seqids','-out',ref.db,'-title',ref.label+' primary assembly '+ref.release,'-blastdb_version','5']);
    await fsp.writeFile(path.join(ref.dir,'makeblastdb.log'),log);
    const info=await run(path.join(BLAST_BIN,'blastdbcmd'+BLAST_EXE),['-db',ref.db,'-info']);
    const manifest={id:ref.id,label:ref.label,assembly:ref.assembly,release:ref.release,url:ref.url,scope:'primary_assembly_no_alt_haplotypes',status:'ready',blastVersion:BLAST_VERSION,fastaSHA256:await digest(ref.fasta,'sha256'),builtAt:new Date().toISOString(),info};
    await fsp.writeFile(marker,JSON.stringify(manifest,null,2));
    state.references[ref.id]=manifest;save();
  }
  state.phase='ready';state.finished=new Date().toISOString();save();console.log('Human and mouse BLAST databases ready.');
}
if(require.main===module)main().catch(error=>{state.phase='error';state.error=error.message;save();console.error(error);process.exitCode=1;});
module.exports={download,digest,run};
