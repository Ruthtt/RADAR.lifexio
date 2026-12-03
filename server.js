'use strict';
const http=require('node:http');
const fs=require('node:fs');
const path=require('node:path');
const crypto=require('node:crypto');
const zlib=require('node:zlib');
const Radar=require('./engine');
const {referenceStatus,runBlast}=require('./blast');
const files={'/':['index.html','text/html'],'/index.html':['index.html','text/html'],'/styles.css':['styles.css','text/css'],'/blast-styles.css':['blast-styles.css','text/css'],'/engine.js':['engine.js','text/javascript'],'/results.css':['results.css','text/css'],'/locale.js':['locale.js','text/javascript'],'/view.js':['view.js','text/javascript'],'/app.js':['app.js','text/javascript'],'/assets/lifexio-logo.png':['assets/lifexio-logo.png','image/png']};
const port=Number(process.env.RADAR_PORT||8765);
const bind=process.env.RADAR_BIND||'127.0.0.1';
const parseList=value=>String(value||'').split(',').map(x=>x.trim()).filter(Boolean);
const allowedHosts=new Set(parseList(process.env.RADAR_ALLOWED_HOSTS||`127.0.0.1:${port},localhost:${port}`));
const defaultOrigins=[...allowedHosts].flatMap(host=>[`http://${host}`,`https://${host}`]);
const allowedOrigins=new Set(parseList(process.env.RADAR_ALLOWED_ORIGINS||defaultOrigins.join(',')));
const jobs=new Map();
function andPrefix(assembly){return (assembly?.segments||[]).filter(s=>s.role==='upstreamStart'||s.role==='upstream2a').sort((a,b)=>a.start-b.start).map(s=>s.dna).join('');}
function andSuffix(assembly){return (assembly?.segments||[]).filter(s=>s.role==='downstream2a').sort((a,b)=>a.start-b.start).map(s=>s.dna).join('');}
function composeAnd(first, second){
  const count=Math.min(first.candidates.length,second.candidates.length), candidates=[];
  for(let i=0;i<count;i++){
    const a=first.candidates[i],b=second.candidates[i],prefix=andPrefix(a.assembly),suffix=andSuffix(b.assembly);
    const sensorDNA=a.sensorDNA+b.sensorDNA, dna=prefix+sensorDNA+suffix;
    const scoreA=a.recommendationScore,scoreB=b.recommendationScore;
    const finite=Number.isFinite(scoreA?.total)&&Number.isFinite(scoreB?.total);
    const total=finite?Math.min(scoreA.total,scoreB.total):null;
    const assembly={dna,length:dna.length,sensorStart:prefix.length+1,sensorEnd:prefix.length+sensorDNA.length,
      editPosition:prefix.length+a.editPosition,secondEditPosition:prefix.length+a.sensorDNA.length+b.editPosition,
      stopStart:prefix.length+a.stopStart,secondStopStart:prefix.length+a.sensorDNA.length+b.stopStart,
      upstream2a:a.assembly.upstream2a,downstream2a:b.assembly.downstream2a,linker:a.assembly.linker,upstreamStart:a.assembly.upstreamStart,
      logicMode:'and',segments:[...(a.assembly.segments||[]).filter(s=>s.role==='upstreamStart'||s.role==='upstream2a').map(s=>({...s,start:s.start,end:s.end})),
        {role:'sensor',name:'RADAR sensor A',start:prefix.length+1,end:prefix.length+a.sensorDNA.length,dna:a.sensorDNA},
        {role:'sensor',name:'RADAR sensor B',start:prefix.length+a.sensorDNA.length+1,end:prefix.length+sensorDNA.length,dna:b.sensorDNA},
        ...(b.assembly.segments||[]).filter(s=>s.role==='downstream2a').map(s=>({...s,start:s.start+prefix.length+a.sensorDNA.length,end:s.end+prefix.length+a.sensorDNA.length}))],
      scope:'two_sensor_serial_logic_without_vector_junction_validation'};
    const gc=(sensorDNA.match(/[GC]/g)||[]).length/sensorDNA.length;
    candidates.push({...a,id:`AND_${String(i+1).padStart(3,'0')}`,rank:i+1,logicMode:'and',specificity:a.specificity==='unique_genomic_locus'&&b.specificity==='unique_genomic_locus'?'both_unique':'one_or_more_unconfirmed',sensorDNA,sensorRNA:sensorDNA.replace(/T/g,'U'),sensorGC:gc,length:sensorDNA.length,assembly,
      logicOperands:{a,b},logicScore:{sensorA:scoreA,sensorB:scoreB,total,rule:'min(sensorA,sensorB)'},recommendationScore:{version:'and-v1',total,rawTotal:total,ceiling:total===null?null:Math.min(scoreA.ceiling??100,scoreB.ceiling??100),capped:false,components:[],specificity: a.specificity==='unique_genomic_locus'&&b.specificity==='unique_genomic_locus'?'both_unique':'one_or_more_unconfirmed',eligibility:total===null?'review_required':'and_pair',activityPrediction:false},recommended:Boolean(a.recommended&&b.recommended),
      secondTargetStart:b.targetStart,secondTargetEnd:b.targetEnd,secondTargetLength:b.targetLength,secondMotif:b.motif,secondRepairCount:b.repairCount,
      offTargetGeneCount:Math.max(a.offTargetGeneCount||0,b.offTargetGeneCount||0),offTargetTranscriptCount:Math.max(a.offTargetTranscriptCount||0,b.offTargetTranscriptCount||0),
      designNotes:[...(a.designNotes||[]),...(b.designNotes||[]),'AND 构型将两个独立 RADAR 感知区按同一阅读框串联；两个中央 TAG 均需完成 A→I 事件后才会到达下游输出。']});
  }
  const report={...first,version:first.version,logicMode:'and',input2:second.input,settings:{...first.settings,logicMode:'and',assembly:{...first.settings.assembly,logicMode:'and'}},candidates,
    logic:{mode:'and',operands:[{label:'Sensor A',input:first.input,settings:first.settings},{label:'Sensor B',input:second.input,settings:second.settings}],pairing:'按各自综合评分排序后同序配对',pairCount:candidates.length,rule:'AND 总评分取两个 sensor 评分的较低值；任一 sensor 未通过目标确认或搜索完整性，组合需核查。'},
    lengthSummary:[...new Set(candidates.map(c=>c.targetLength))].map(length=>({targetLength:length,candidates:candidates.filter(c=>c.targetLength===length).length,recommended:candidates.filter(c=>c.targetLength===length&&c.recommended).length})),
    blast:{status:'completed',reference:first.blast?.reference,parameters:{sensorA:first.blast?.parameters,sensorB:second.blast?.parameters},recommendedCount:candidates.filter(c=>c.recommended).length,ranking:'AND-v1：两个独立转录本筛查结果按较低评分配对；组合评分不是实验活性预测'},
    warnings:[...(first.warnings||[]),...(second.warnings||[]),'AND 构型的两个目标分别进行成熟转录本筛查；串联后两个中心开关都需要被编辑，方可连通下游翻译。组合逻辑仍需在目标双阳性、单阳性和双阴性条件下实测。']};
  candidates.forEach((c,i)=>{c.rank=i+1;});
  return report;
}
function json(res,status,body){res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(JSON.stringify(body));}
// Job results can exceed 2 MB of JSON. Gzip cuts that to about one tenth, so status polls finish within the browser's request timeout.
function jsonCompressed(req,res,status,body){
  const acceptsGzip=/\bgzip\b/.test(req.headers['accept-encoding']||'');
  if(!acceptsGzip){json(res,status,body);return;}
  res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Content-Encoding':'gzip','Vary':'Accept-Encoding','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});
  res.end(zlib.gzipSync(JSON.stringify(body)));
}
async function readJSON(req){
  if(!req.headers['content-type']?.startsWith('application/json'))throw new Error('请求必须使用 application/json。');
  const chunks=[];let bytes=0;
  for await(const chunk of req){
    bytes+=chunk.length;if(bytes>1000000)throw new Error('请求过大。');
    chunks.push(chunk);
  }
  return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(chunks,bytes)));
}
const server=http.createServer(async(req,res)=>{
  if(!allowedHosts.has(req.headers.host)){json(res,403,{error:'Invalid host'});return;}
  if(req.headers.origin && !allowedOrigins.has(req.headers.origin)){json(res,403,{error:'Invalid origin'});return;}
  const route=(req.url||'/').split('?')[0];
  try{
    if(route==='/api/health'&&req.method==='GET'){json(res,200,{status:'ok',version:Radar.VERSION});return;}
    if(route==='/api/references'&&req.method==='GET'){json(res,200,referenceStatus());return;}
    if(route==='/api/design'&&req.method==='POST'){
      for(const [id,j]of jobs)if(Date.now()-j.created>30*60*1000 && j.status!=='running')jobs.delete(id);
      const body=await readJSON(req);
      if(typeof body.sequence!=='string'||!['human','mouse'].includes(body.species))throw new Error('请提供序列并选择人或小鼠。');
      if([...jobs.values()].some(j=>j.status==='running')){json(res,409,{error:'已有 BLAST 任务在运行，请等待完成或取消。'});return;}
      const opts=body.options||{};
      const filtered={};
      for(const key of ['mode','lengths','motifs','minGC','maxGC','region','maxRepairs','protectedFlank','customElements','assembly','allowAsymmetricArms','atgPolicy','designRange','logicMode','mirnaSites','mirnaSpacer'])if(opts[key]!==undefined)filtered[key]=opts[key];
      filtered.label=typeof opts.label==='string'?opts.label.slice(0,300):'target';
      const logicMode=filtered.logicMode||filtered.assembly?.logicMode||'single';
      if(!['single','and','not'].includes(logicMode))throw new Error('逻辑构型须为 single、and 或 not。');
      if(logicMode==='and' && typeof body.sequence2!=='string')throw new Error('AND 构型需要第二条目标转录本序列。');
      if(logicMode==='and' && (filtered.mirnaSites?.length || filtered.assembly?.mirnaSites?.length))throw new Error('AND 构型不能同时添加 NOT 的 miRNA 位点。');
      const baseOptions={...filtered,logicMode:'single',assembly:{...(filtered.assembly||{}),logicMode:'single',mirnaSites:[],mirnaSpacer:''}};
      const report=logicMode==='and'?Radar.design(body.sequence,baseOptions):Radar.design(body.sequence,{...filtered,logicMode,assembly:{...(filtered.assembly||{}),logicMode,mirnaSites:filtered.mirnaSites??filtered.assembly?.mirnaSites,mirnaSpacer:filtered.mirnaSpacer??filtered.assembly?.mirnaSpacer}});
      const id=crypto.randomUUID(),controller=new AbortController();
      const job={id,status:'running',message:'准备本地 BLAST',created:Date.now(),controller};jobs.set(id,job);
      json(res,202,{id});
      const run=logicMode==='and'
        ? runBlast(report,body.species,{signal:controller.signal,onProgress:message=>{job.message='Sensor A：'+message;}}).then(first=>Radar.design(body.sequence2,{...baseOptions,label:(typeof body.options?.label2==='string'?body.options.label2:'target 2')}).then(secondDraft=>runBlast(secondDraft,body.species,{signal:controller.signal,onProgress:message=>{job.message='Sensor B：'+message;}}).then(second=>composeAnd(first,second))))
        : runBlast(report,body.species,{signal:controller.signal,onProgress:message=>{job.message=message;}});
      run.then(result=>{
        if(job.status==='cancelled')return;job.status='completed';job.result=result;job.message='完成';
      }).catch(error=>{if(job.status!=='cancelled'){job.status='failed';job.error=error.message;}});
      return;
    }
    if(route.startsWith('/api/jobs/')){
      const job=jobs.get(route.slice('/api/jobs/'.length));
      if(!job){json(res,404,{error:'任务不存在或已过期。'});return;}
      if(req.method==='DELETE'){if(job.status==='running'){job.status='cancelled';job.controller.abort();}json(res,200,{status:job.status});return;}
      if(req.method==='GET'){jsonCompressed(req,res,200,{id:job.id,status:job.status,message:job.message,error:job.error,result:job.status==='completed'?job.result:undefined});return;}
    }
    const item=files[route];
    if(!item||!['GET','HEAD'].includes(req.method)){json(res,404,{error:'Not found'});return;}
    res.writeHead(200,{'Content-Type':item[1]+'; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'});
    res.end(req.method==='HEAD'?undefined:fs.readFileSync(path.join(__dirname,item[0])));
  }catch(error){json(res,400,{error:error.message});}
});
server.on('error',error=>{console.error('RADAR could not start:',error.message);process.exitCode=1;});
const socketPath=process.env.RADAR_SOCKET;
if(socketPath){
  const previous=fs.lstatSync(socketPath,{throwIfNoEntry:false});
  if(previous){if(!previous.isSocket())throw new Error("RADAR_SOCKET exists and is not a socket");fs.unlinkSync(socketPath);}
  server.listen(socketPath,()=>{fs.chmodSync(socketPath,0o600);console.log("RADAR ready: "+socketPath);});
}else{
  server.listen(port,bind,()=>console.log(`RADAR ready: http://${bind}:${port}`));
}
