'use strict';
const fs=require('node:fs');
const fsp=require('node:fs/promises');
const path=require('node:path');
const zlib=require('node:zlib');
const crypto=require('node:crypto');
const readline=require('node:readline');
const {once}=require('node:events');
const {DATA,BLAST_BIN,BLAST_EXE,BLAST_VERSION,TOOL_NAME,TOOL_URL,TRANSCRIPT_REFERENCES}=require('./references');
const {download,digest,run}=require('./setup-references');
const state={started:new Date().toISOString(),phase:'preparing',references:{}};
function save(){fs.mkdirSync(DATA,{recursive:true});fs.writeFileSync(path.join(DATA,'transcriptome-setup-status.json'),JSON.stringify(state,null,2));}
function parseHeader(line,source){
  const transcript=line.slice(1).split(/\s+/)[0];
  const field=name=>line.match(new RegExp('(?:^|\\s)'+name+':(\\S+)'))?.[1]||'';
  const gene=field('gene');
  if(!transcript||!gene)throw new Error('转录本标题缺少稳定的 transcript / gene 标识：'+line.slice(0,180));
  return {transcript,gene:gene.replace(/\.\d+$/,''),geneVersion:gene,symbol:field('gene_symbol'),biotype:field('transcript_biotype')||field('gene_biotype'),source};
}
async function combine(ref){
  const output=fs.createWriteStream(ref.fasta+'.partial');
  let writeError;output.on('error',e=>{writeError=e;});
  const metadata={},hashes=new Map();let duplicates=0;
  async function write(text){if(writeError)throw writeError;if(!output.write(text))await once(output,'drain');}
  try{
    for(const source of ref.sources){
      const input=fs.createReadStream(path.join(ref.dir,source.name+'.fa.gz')).pipe(zlib.createGunzip());
      const lines=readline.createInterface({input,crlfDelay:Infinity});
      let header=null,parts=[];
      async function flush(){
        if(!header)return;
        const sequence=parts.join('').toUpperCase().replace(/U/g,'T');
        if(!sequence||!/^[ACGTNRYKMSWBDHV]+$/.test(sequence))throw new Error('转录本序列格式异常：'+header.transcript);
        const hash=crypto.createHash('sha256').update(sequence).digest('hex');
        if(hashes.has(header.transcript)){
          if(hashes.get(header.transcript)!==hash||metadata[header.transcript].gene!==header.gene)throw new Error('同一转录本标识对应不一致序列/基因：'+header.transcript);
          duplicates++;return;
        }
        hashes.set(header.transcript,hash);metadata[header.transcript]={...header,length:sequence.length};
        await write('>'+header.transcript+'\n'+sequence.match(/.{1,80}/g).join('\n')+'\n');
      }
      for await(const line of lines){if(line.startsWith('>')){await flush();header=parseHeader(line,source.name);parts=[];}else if(line.trim())parts.push(line.trim());}
      await flush();
    }
    output.end();await once(output,'finish');
  }catch(e){output.destroy();throw e;}
  if(!Object.keys(metadata).length)throw new Error('转录本库为空');
  await fsp.rename(ref.fasta+'.partial',ref.fasta);
  await fsp.writeFile(ref.metadata+'.partial',JSON.stringify(metadata));await fsp.rename(ref.metadata+'.partial',ref.metadata);
  return {transcripts:Object.keys(metadata).length,genes:new Set(Object.values(metadata).map(m=>m.gene)).size,duplicateIdsRemoved:duplicates};
}
async function main(){
  save();state.phase='downloading';save();
  if(!fs.existsSync(path.join(BLAST_BIN,'makeblastdb'+BLAST_EXE))){
    const toolsDir=path.join(__dirname,'tools'),archive=path.join(toolsDir,TOOL_NAME);
    await download(TOOL_URL,archive,'blast');
    const checksum=await fetch(TOOL_URL+'.md5',{signal:AbortSignal.timeout(30000)});
    if(!checksum.ok)throw new Error('BLAST checksum fetch failed');
    const expected=(await checksum.text()).trim().split(/\s+/)[0].toLowerCase();
    if(!/^[a-f0-9]{32}$/.test(expected)||expected!==await digest(archive,'md5'))throw new Error('BLAST archive checksum mismatch');
    await run(process.platform === 'win32' ? 'tar.exe' : 'tar',['-xzf',archive,'-C',toolsDir]);
  }
  await Promise.all(Object.values(TRANSCRIPT_REFERENCES).flatMap(ref=>ref.sources.map(s=>download(s.url,path.join(ref.dir,s.name+'.fa.gz'),ref.id+'_'+s.name))));
  for(const ref of Object.values(TRANSCRIPT_REFERENCES)){
    const marker=path.join(ref.dir,'ready.json');
    if(fs.existsSync(marker)&&fs.existsSync(ref.db+'.ndb')&&fs.existsSync(ref.metadata)){state.references[ref.id]=JSON.parse(fs.readFileSync(marker,'utf8'));continue;}
    state.activeReference=ref.id;state.phase='merging';save();
    const counts=await combine(ref);state.phase='indexing';save();
    const log=await run(path.join(BLAST_BIN,'makeblastdb'+BLAST_EXE),['-in',ref.fasta,'-dbtype','nucl','-parse_seqids','-out',ref.db,'-title',ref.label+' cDNA + ncRNA '+ref.release,'-blastdb_version','5']);
    await fsp.writeFile(path.join(ref.dir,'makeblastdb.log'),log);
    const info=await run(path.join(BLAST_BIN,'blastdbcmd'+BLAST_EXE),['-db',ref.db,'-info']);
    const manifest={id:ref.id,label:ref.label,assembly:ref.assembly,release:ref.release,scope:ref.scope,status:'ready',blastVersion:BLAST_VERSION,...counts,
      sources:await Promise.all(ref.sources.map(async s=>({...s,compressedSHA256:await digest(path.join(ref.dir,s.name+'.fa.gz'),'sha256')}))),
      fastaSHA256:await digest(ref.fasta,'sha256'),metadataSHA256:await digest(ref.metadata,'sha256'),builtAt:new Date().toISOString(),info};
    await fsp.writeFile(marker,JSON.stringify(manifest,null,2));state.references[ref.id]=manifest;save();
  }
  state.phase='ready';state.finished=new Date().toISOString();save();console.log('Human and mouse mature transcriptome databases ready.');
}
if(require.main===module)main().catch(error=>{state.phase='error';state.error=error.message;save();console.error(error);process.exitCode=1;});
module.exports={parseHeader,combine};
