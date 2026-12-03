'use strict';
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');
const { DATA, BLAST_BIN, BLAST_EXE, REFERENCES } = require('./references');
const { scoreAndRank, SCORING } = require('./engine');
const MAX_TARGETS = 10000;
const MAX_HSPS = 100;
const PARAMETERS = { task:'blastn', evalue:1, minIdenticalBases:30, center:'all_3_bases_aligned_without_gap', strand:'both', maxTargetSeqs:MAX_TARGETS, maxHspsPerSubject:MAX_HSPS, dust:'yes', softMasking:true };
function searchArgs(query,db,output){
  return ['-query',query,'-db',db,'-task','blastn','-evalue','1','-num_threads','4','-strand','both','-dust','yes','-soft_masking','true','-max_target_seqs',String(MAX_TARGETS),'-max_hsps',String(MAX_HSPS),'-out',output,'-outfmt','6 qseqid sseqid pident length nident mismatch gapopen qstart qend sstart send evalue bitscore qseq sseq'];
}
function hitLimitReached(hits) {
  const counts=new Map();
  for(const h of hits) counts.set(h.subject,(counts.get(h.subject)||0)+1);
  return counts.size>=MAX_TARGETS || [...counts.values()].some(n=>n>=MAX_HSPS);
}
function queryFasta(report){return report.candidates.map(c=>`>${c.id}\n${c.sensorDNA}\n>${c.id}_target\n${c.targetDNA}\n`).join('');}
function genomeReferenceStatus() {
  const references = Object.values(REFERENCES).map(ref => {
    try {
      const manifest=JSON.parse(fs.readFileSync(path.join(ref.dir,'ready.json'),'utf8'));
      const ready=fs.existsSync(ref.db+'.ndb') && fs.existsSync(path.join(BLAST_BIN,'blastn'+BLAST_EXE));
      return {...manifest,status:ready?'ready':'missing_index'};
    } catch { return {id:ref.id,label:ref.label,assembly:ref.assembly,release:ref.release,status:'not_ready'}; }
  });
  let setup=null;
  try {setup=JSON.parse(fs.readFileSync(path.join(DATA,'setup-status.json'),'utf8'));} catch {}
  return {references,setup};
}
function parseLine(line) {
  const v=line.split('\t');
  if(v.length!==15) throw new Error('BLAST 输出列数异常');
  const h={query:v[0],subject:v[1],identity:Number(v[2]),length:Number(v[3]),identical:Number(v[4]),mismatches:Number(v[5]),gapOpens:Number(v[6]),qstart:Number(v[7]),qend:Number(v[8]),sstart:Number(v[9]),send:Number(v[10]),evalue:Number(v[11]),bitScore:Number(v[12]),queryAlignment:v[13],subjectAlignment:v[14]};
  if(Object.values(h).some(v=>typeof v==='number'&&!Number.isFinite(v)) || h.queryAlignment.length!==h.subjectAlignment.length) throw new Error('BLAST 输出格式异常');
  return h;
}
function mappedPosition(h,queryPosition) {
  const qstep=h.qend>=h.qstart?1:-1, sstep=h.send>=h.sstart?1:-1;
  let q=h.qstart,s=h.sstart;
  for(let i=0;i<h.queryAlignment.length;i++) {
    const qb=h.queryAlignment[i],sb=h.subjectAlignment[i];
    if(qb!=='-' && q===queryPosition) return sb==='-'?null:s;
    if(qb!=='-')q+=qstep;
    if(sb!=='-')s+=sstep;
  }
  return null;
}
function locus(h,queryPosition,isTarget=false) {
  const position=mappedPosition(h,queryPosition);
  if(position===null)return null;
  const orientation=Math.sign(h.qend-h.qstart)*Math.sign(h.send-h.sstart)*(isTarget?-1:1);
  return {key:`${h.subject}:${position}:${orientation}`,subject:h.subject,editCoordinate:position,sensorStrand:orientation===1?'+':'-',start:Math.min(h.sstart,h.send),end:Math.max(h.sstart,h.send),identical:h.identical,alignmentLength:h.length,identity:h.identity,evalue:h.evalue,bitScore:h.bitScore,queryStart:h.qstart,queryEnd:h.qend,subjectStart:h.sstart,subjectEnd:h.send,queryAlignment:h.queryAlignment,subjectAlignment:h.subjectAlignment};
}
function analyzeCandidate(candidate,sensorHits,targetHits) {
  const loci=new Map(),anchors=new Map();
  for(const h of sensorHits) {
    if(h.identical<PARAMETERS.minIdenticalBases)continue;
    if(![candidate.stopStart,candidate.stopStart+1,candidate.stopStart+2].every(p=>mappedPosition(h,p)!==null))continue;
    const l=locus(h,candidate.editPosition);
    if(l && (!loci.has(l.key)||l.bitScore>loci.get(l.key).bitScore))loci.set(l.key,l);
  }
  for(const h of targetHits) {
    const targetLength=candidate.targetLength ?? candidate.length;
    if(h.identical!==targetLength || h.length!==targetLength || h.gapOpens!==0 || Math.min(h.qstart,h.qend)!==1 || Math.max(h.qstart,h.qend)!==targetLength)continue;
    const l=locus(h,candidate.targetEditPosition ?? candidate.left+2,true);
    if(l)anchors.set(l.key,l);
  }
  // Check raw HSP counts before center filtering/deduplication: omitted hits may qualify.
  const cap=hitLimitReached(sensorHits) || hitLimitReached(targetHits);
  const confirmed=[...loci.keys()].filter(key=>anchors.has(key));
  let specificity;
  if((candidate.targetLength ?? candidate.length)<33)specificity='short_sensor_not_assessed';
  else if(cap)specificity='hit_limit_reached';
  else if(loci.size>1 || anchors.size>1)specificity='multiple_genomic_loci';
  else if(loci.size===0)specificity='no_genomic_hit';
  else if(anchors.size===1 && confirmed.length===1)specificity='unique_genomic_locus';
  else specificity='target_not_confirmed';
  return {...candidate,specificity,recommended:specificity==='unique_genomic_locus',genomicLoci:loci.size,exactTargetLoci:anchors.size,confirmedTargetLoci:confirmed.length,additionalLoci:Math.max(0,loci.size-confirmed.length),blastHitLimitReached:cap,blastLoci:[...loci.values()].sort((a,b)=>b.bitScore-a.bitScore),exactTargetMappings:[...anchors.values()]};
}
function annotateReport(report,hits,reference) {
  const byQuery=new Map();
  for(const h of hits){if(!byQuery.has(h.query))byQuery.set(h.query,[]);byQuery.get(h.query).push(h);}
  const candidates=scoreAndRank(report.candidates.map(c=>analyzeCandidate(c,byQuery.get(c.id)||[],byQuery.get(c.id+'_target')||[])));
  return {...report,scoring:SCORING,candidates,lengthSummary:report.settings.lengths.map(length=>({targetLength:length,candidates:candidates.filter(c=>(c.targetLength??c.length)===length).length,recommended:candidates.filter(c=>(c.targetLength??c.length)===length&&c.recommended).length})),blast:{status:'completed',reference,parameters:PARAMETERS,querySHA256:crypto.createHash('sha256').update(queryFasta(report)).digest('hex'),completedAt:new Date().toISOString(),recommendedCount:candidates.filter(c=>c.recommended).length,ranking:'engineering-v1 score descending; genomic eligibility caps; ties: CCA, repairs, homopolymers, target coordinates, length'},warnings:report.warnings.filter(w=>!w.startsWith('尚未检查')).concat('已检查选定 primary assembly 基因组；未检查转录组、跨外显子结合、隐性剪接或实际响应。唯一基因组位点不等于已证实 RNA 特异性或活性。')};
}
async function runGenomeBlast(report,species,{signal,onProgress=()=>{}}={}) {
  const ref=REFERENCES[species];
  if(!ref)throw new Error('请选择人或小鼠参考基因组。');
  const manifest=genomeReferenceStatus().references.find(r=>r.id===species);
  if(manifest.status!=='ready')throw new Error(ref.label+' 参考库尚未就绪，请查看建库状态。');
  if(report.candidates.length>2000)throw new Error('候选超过 2000 条，请缩小目标输入区域后重试，避免静默截断筛选。');
  if(!report.candidates.length)return annotateReport(report,[],manifest);
  const dir=await fsp.mkdtemp(path.join(os.tmpdir(),'radar-blast-'));
  try {
    const query=path.join(dir,'queries.fa'),output=path.join(dir,'hits.tsv');
    await fsp.writeFile(query,queryFasta(report));
    onProgress('正在对 '+report.candidates.length+' 条感知区及其目标片段进行本地 BLAST');
    const args=searchArgs(query,ref.db,output);
    await new Promise((resolve,reject)=>{
      const child=spawn(path.join(BLAST_BIN,'blastn'+BLAST_EXE),args,{windowsHide:true,signal});
      let stderr='';
      child.stderr.on('data',chunk=>{stderr=(stderr+chunk).slice(-8000);});
      child.stdout.resume();
      child.once('error',reject);
      child.once('close',code=>code===0?resolve():reject(new Error('BLAST 运行失败 ('+code+')：'+stderr)));
    });
    onProgress('正在合并同一中心位点的重复 HSP 并排序');
    if((await fsp.stat(output)).size>128*1024*1024)throw new Error('BLAST 命中数据过多，请缩小目标区域后重试；本次不截断结果或推荐候选。');
    const content=await fsp.readFile(output,'utf8');
    const hits=content.trim()?content.trim().split(/\r?\n/).map(parseLine):[];
    return annotateReport(report,hits,manifest);
  } finally { await fsp.rm(dir,{recursive:true,force:true,maxRetries:3,retryDelay:100}); }
}
function referenceStatus(){return require('./transcript-blast').referenceStatus();}
function runBlast(...args){return require('./transcript-blast').runTranscriptBlast(...args);}
module.exports={PARAMETERS,referenceStatus,genomeReferenceStatus,parseLine,mappedPosition,analyzeCandidate,annotateReport,searchArgs,runBlast,runGenomeBlast};
