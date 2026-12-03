'use strict';
const fs=require('node:fs');
const fsp=require('node:fs/promises');
const os=require('node:os');
const path=require('node:path');
const crypto=require('node:crypto');
const {spawn}=require('node:child_process');
const {TRANSCRIPT_REFERENCES,BLAST_BIN,BLAST_EXE,DATA}=require('./references');
const {parseLine,mappedPosition}=require('./blast');
const Radar=require('./engine');
const RNA_RISK=Radar.RNA_RISK_THRESHOLDS;
const {loadAnnotations,annotateContext}=require('./transcript-context');
const {enrichStructure}=require('./structure');
const INPUT_QUERY='__radar_input_target';
const PARAMETERS=Object.freeze({task:'blastn-short',wordSize:7,evalue:1000,dust:'no',softMasking:false,strand:'both',
  acceptedSensorOrientation:'antiparallel_to_sense_transcript',minIdenticalBases:30,maxTargetSeqs:1000000,maxHspsPerSubject:null,
  anchorSearch:{task:'blastn',wordSize:11,minQueryCoverage:95,minIdentity:98,evalue:1},
  centralRadius:10,localWeight:0.55,globalWeight:0.45,highRiskFrom:RNA_RISK.high,mediumRiskFrom:RNA_RISK.medium,
  targetIdentityPolicy:'full_input_exact_else_coverage_95_percent_identity_98_percent_single_gene',
  expectedSitePolicy:'exclude_confirmed_target_gene_only_after_exact_window_and_sensor_pairing; otherwise_count_all_host_sites',
  expressionDataUsed:false,activityPrediction:false,scope:'final_sensor_switch_editing_potential_not_transcriptome_wide_bystander_editing'});
const BLAST_TIMEOUT_MS=20*60*1000;
const complement=b=>({A:'T',T:'A',C:'G',G:'C','-':'-'}[b]||'N');
const normalizeId=id=>id.replace(/^lcl\|/,'').replace(/\|$/,'');
const orientation=h=>(h.qend>=h.qstart?1:-1)*(h.send>=h.sstart?1:-1);
const round=n=>Math.round(n*10)/10;
function searchArgs(query,db,output){
  return ['-query',query,'-db',db,'-task','blastn-short','-word_size','7','-evalue','1000','-num_threads','4','-strand','both',
    '-dust','no','-soft_masking','false','-max_target_seqs',String(PARAMETERS.maxTargetSeqs),
    '-out',output,'-outfmt','6 qseqid sseqid pident length nident mismatch gapopen qstart qend sstart send evalue bitscore qseq sseq'];
}
function anchorSearchArgs(query,db,output){
  return ['-query',query,'-db',db,'-task','blastn','-word_size','11','-evalue','1','-num_threads','4','-strand','plus','-dust','no',
    '-qcov_hsp_perc','95','-perc_identity','98','-max_target_seqs',String(PARAMETERS.maxTargetSeqs),'-out',output,
    '-outfmt','6 qseqid sseqid pident length nident mismatch gapopen qstart qend sstart send evalue bitscore qseq sseq'];
}
function queryFasta(report,{kind='all'}={}){
  const sensor=report.candidates.map(c=>`>${c.id}\n${c.sensorDNA}\n`).join('');
  const anchors=`>${INPUT_QUERY}\n${report.input.sequence}\n`+report.candidates.map(c=>`>${c.id}_target\n${c.targetDNA}\n`).join('');
  return kind==='sensor'?sensor:kind==='anchors'?anchors:sensor+anchors;
}
function hitLimitReached(hits){
  const counts=new Map();for(const h of hits)counts.set(h.subject,(counts.get(h.subject)||0)+1);
  return counts.size>=PARAMETERS.maxTargetSeqs;
}
function referenceStatus(){
  const references=Object.values(TRANSCRIPT_REFERENCES).map(ref=>{
    try{
      const manifest=JSON.parse(fs.readFileSync(path.join(ref.dir,'ready.json'),'utf8'));
       const ready=manifest.scope===ref.scope&&fs.existsSync(ref.db+'.ndb')&&fs.existsSync(ref.metadata)&&fs.existsSync(path.join(BLAST_BIN,'blastn'+BLAST_EXE));
      return {...manifest,status:ready?'ready':'missing_index'};
    }catch{return {id:ref.id,label:ref.label,assembly:ref.assembly,release:ref.release,scope:ref.scope,status:'not_ready'};}
  });
  let setup=null;
  try{
    setup=JSON.parse(fs.readFileSync(path.join(DATA,'transcriptome-setup-status.json'),'utf8'));
    const downloads=JSON.parse(fs.readFileSync(path.join(DATA,'setup-status.json'),'utf8')).downloads||{};
    setup.downloads=Object.fromEntries(Object.keys(TRANSCRIPT_REFERENCES).map(id=>{
      const items=['cdna','ncrna'].map(k=>downloads[id+'_'+k]).filter(Boolean);
      return [id,{bytes:items.reduce((n,d)=>n+(d.bytes||0),0),total:items.reduce((n,d)=>n+(d.total||d.bytes||0),0)}];
    }));
  }catch{}
  return {references,setup};
}
const metadataCache=new Map();
function loadMetadata(ref){
  const mtime=fs.statSync(ref.metadata).mtimeMs,cached=metadataCache.get(ref.id);
  if(cached?.mtime===mtime)return cached.data;
  const data=JSON.parse(fs.readFileSync(ref.metadata,'utf8'));metadataCache.set(ref.id,{mtime,data});return data;
}
function exactWindow(h,length){return orientation(h)===1&&h.identical===length&&h.length===length&&h.gapOpens===0&&Math.min(h.qstart,h.qend)===1&&Math.max(h.qstart,h.qend)===length;}
function identifyTarget(report,hits,metadata){
  const sense=hits.filter(h=>orientation(h)===1);
  const exact=sense.filter(h=>exactWindow(h,report.input.sequence.length));
  const qualifying=exact.length?exact:sense.filter(h=>Math.abs(h.qend-h.qstart)+1>=0.95*report.input.sequence.length&&h.identity>=98);
  const missing=qualifying.some(h=>!metadata[normalizeId(h.subject)]?.gene);
  const genes=[...new Set(qualifying.map(h=>metadata[normalizeId(h.subject)]?.gene).filter(Boolean))];
  return {state:missing?'metadata_incomplete':genes.length===1?'confirmed':genes.length>1?'ambiguous':'unconfirmed',
    genes,gene:genes.length===1?genes[0]:null,method:exact.length?'full_input_exact':'near_full_input_95_coverage_98_identity',
    matchingTranscripts:[...new Set(qualifying.map(h=>normalizeId(h.subject)))],inputHitLimitReached:hitLimitReached(hits),
    description:'使用整条原始输入识别目标基因；标题、用户填写名称和单个候选窗口不作为目标基因归属证据。'};
}
function alignmentColumns(h){
  const qstep=h.qend>=h.qstart?1:-1,sstep=h.send>=h.sstart?1:-1;
  let q=h.qstart,s=h.sstart;
  const result=[];
  for(let i=0;i<h.queryAlignment.length;i++){
    const qb=h.queryAlignment[i].toUpperCase(),sb=h.subjectAlignment[i].toUpperCase();
    const sensor=qstep===1?qb:complement(qb),referenceComplement=qstep===1?sb:complement(sb);
    result.push({queryPosition:qb==='-'?null:q,transcriptPosition:sb==='-'?null:s,sensor,referenceComplement,
      rnaOpposite:complement(referenceComplement),matched:/^[ACGT]$/.test(sensor)&&sensor===referenceComplement,gap:qb==='-'||sb==='-'});
    if(qb!=='-')q+=qstep;if(sb!=='-')s+=sstep;
  }
  return qstep===1?result:result.reverse();
}
function siteEvidence(c,h,meta){
  if(orientation(h)!==-1||h.identical<PARAMETERS.minIdenticalBases)return null;
  const columns=alignmentColumns(h),edit=columns.find(x=>x.queryPosition===c.editPosition);
  if(!edit)return null;
  const positions=columns.filter(x=>x.queryPosition!==null),outside=positions.filter(x=>x.queryPosition!==c.editPosition);
  const start=Math.max(1,c.editPosition-PARAMETERS.centralRadius),end=Math.min(c.length,c.editPosition+PARAMETERS.centralRadius);
  const central=positions.filter(x=>x.queryPosition>=start&&x.queryPosition<=end&&x.queryPosition!==c.editPosition);
  const globalMatches=outside.filter(x=>x.matched).length,localMatches=central.filter(x=>x.matched).length;
  // Transparent sequence support index. The mandatory switch A is excluded from
  // the match fraction; its actual opposite base is reported, never required to be C.
  const riskIndex=round(100*(PARAMETERS.globalWeight*globalMatches/Math.max(1,c.length-1)+PARAMETERS.localWeight*localMatches/Math.max(1,end-start)));
  const coord=edit.transcriptPosition;
  const gapKey=columns.filter(x=>x.queryPosition!==null&&x.queryPosition<c.editPosition&&x.transcriptPosition!==null).at(-1)?.transcriptPosition;
  const transcript=normalizeId(h.subject);
  const wobble=x=>!x.gap&&((x.sensor==='G'&&x.rnaOpposite==='T')||(x.sensor==='T'&&x.rnaOpposite==='G'));
  return {key:`${transcript}:${coord??'gap@'+gapKey}`,transcript,gene:meta?.gene||null,symbol:meta?.symbol||'',biotype:meta?.biotype||'',
    transcriptLength:meta?.length??null,editCoordinate:coord,oppositeBase:edit.rnaOpposite.replace('T','U'),centerPair:'A:'+edit.rnaOpposite.replace('T','U'),centerBulge:edit.gap,
    start:Math.min(h.sstart,h.send),end:Math.max(h.sstart,h.send),sensorStrand:'-',identity:h.identity,identical:h.identical,alignmentLength:h.length,
    queryCoverage:round(100*positions.length/c.length),identityOutsideEdit:round(100*globalMatches/Math.max(1,outside.length)),
    centralStart:start,centralEnd:end,centralCovered:central.length,centralExpected:end-start,centralMatches:localMatches,
    centralMismatches:central.filter(x=>!x.matched&&!x.gap).length,centralGaps:central.filter(x=>x.gap).length,
    centralUncovered:end-start-central.length,alignmentGapColumns:columns.filter(x=>x.gap).length,
    guPairs:columns.filter(wobble).map(x=>({sensorPosition:x.queryPosition,transcriptPosition:x.transcriptPosition,pair:x.sensor.replace('T','U')+':'+x.rnaOpposite.replace('T','U'),distanceToSwitch:x.queryPosition-c.editPosition})),
    mismatchPositions:columns.filter(x=>!x.matched&&!x.gap).map(x=>({sensorPosition:x.queryPosition,transcriptPosition:x.transcriptPosition,type:wobble(x)?'GU':'mismatch',switch:x.queryPosition===c.editPosition})),
    riskIndex,riskLevel:riskIndex>=RNA_RISK.high?'high':riskIndex>=RNA_RISK.medium?'medium':'low',evalue:h.evalue,bitScore:h.bitScore,
    sensorAlignment:columns.map(x=>x.sensor.replace(/T/g,'U')).join(''),rnaAlignment:columns.map(x=>x.rnaOpposite.replace(/T/g,'U')).join(''),
    alignmentMarkers:columns.map(x=>x.queryPosition===c.editPosition?'◆':x.matched?'|':x.gap?'·':'×').join(''),
    alignedEditIndex:columns.indexOf(edit),activityPrediction:false};
}
function analyzeTranscriptCandidate(c,sensorHits,targetHits,targetIdentity,metadata,{incomplete=false}={}){
  const anchors=new Set();
  for(const h of targetHits){
    const id=normalizeId(h.subject),meta=metadata[id];
    if(targetIdentity.state!=='confirmed'||meta?.gene!==targetIdentity.gene||!exactWindow(h,c.targetLength))continue;
    const coord=mappedPosition(h,c.targetEditPosition);if(coord!==null)anchors.add(`${id}:${coord}`);
  }
  const sites=new Map();let ignoredSense=0,ignoredNoncentral=0,missingMetadata=false;
  for(const h of sensorHits){
    if(orientation(h)!==-1){ignoredSense++;continue;}
    const meta=metadata[normalizeId(h.subject)],site=siteEvidence(c,h,meta);
    if(!site){ignoredNoncentral++;continue;}
    if(!site.gene)missingMetadata=true;
    site.classification=targetIdentity.state!=='confirmed'?'unresolved':anchors.has(site.key)?'expected':site.gene===targetIdentity.gene?'same_gene_related':'other_gene';
    const previous=sites.get(site.key);
    if(!previous||site.riskIndex>previous.riskIndex||(site.riskIndex===previous.riskIndex&&site.bitScore>previous.bitScore))sites.set(site.key,site);
  }
  const all=[...sites.values()].sort((a,b)=>b.riskIndex-a.riskIndex||b.bitScore-a.bitScore||a.key.localeCompare(b.key));
  const exactExpected=all.filter(s=>s.classification==='expected');
  const confirmed=targetIdentity.state==='confirmed'&&exactExpected.length>0;
  // A host gene is exempt only after this candidate has an exact anchored pairing.
  // An unassigned input can be exogenous; every host pairing then remains a risk.
  if(!confirmed)for(const site of all)site.classification='unresolved';
  const related=all.filter(s=>s.classification==='same_gene_related');
  const expected=exactExpected.concat(related);
  const unexpected=all.filter(s=>!['expected','same_gene_related'].includes(s.classification));
  const groups=new Map();
  for(const site of unexpected){
    const key=site.gene||'unknown:'+site.transcript;
    if(!groups.has(key))groups.set(key,{gene:site.gene,symbol:site.symbol,classification:site.classification,maxRiskIndex:0,transcripts:new Set(),siteCount:0});
    const g=groups.get(key);g.maxRiskIndex=Math.max(g.maxRiskIndex,site.riskIndex);g.transcripts.add(site.transcript);g.siteCount++;
  }
  const offTargetGroups=[...groups.values()].map(g=>({...g,transcripts:[...g.transcripts],transcriptCount:g.transcripts.size})).sort((a,b)=>b.maxRiskIndex-a.maxRiskIndex);
  const cap=incomplete||targetIdentity.inputHitLimitReached||hitLimitReached(sensorHits)||hitLimitReached(targetHits)||missingMetadata||targetIdentity.state==='metadata_incomplete';
  const maxRisk=Math.max(0,...unexpected.map(s=>s.riskIndex));
  let specificity;
  if(cap)specificity='rna_incomplete';
  else if(maxRisk>=RNA_RISK.high)specificity='rna_offtarget_high';
  else if(maxRisk>=RNA_RISK.medium)specificity='rna_offtarget_medium';
  else specificity='rna_low_risk';
  return {...c,specificity,recommended:specificity==='rna_low_risk',rnaSites:all,offTargetGroups,
    expectedTranscriptCount:new Set(expected.map(s=>s.transcript)).size,
    offTargetGeneCount:new Set(unexpected.map(s=>s.gene).filter(Boolean)).size,
    offTargetTranscriptCount:new Set(unexpected.map(s=>s.transcript)).size,
    sameGeneAdditionalSiteCount:related.length,
    targetGene:targetIdentity.gene,maxOffTargetRisk:maxRisk,
    rnaAssessment:{version:'rna-pairing-v2',targetConfirmed:confirmed,targetState:targetIdentity.state,complete:!cap,maxOffTargetRisk:maxRisk,
      hostTargetExclusion:confirmed?'confirmed_gene':'none_all_host_sites_counted',
      expectedSiteCount:expected.length,exactExpectedSiteCount:exactExpected.length,sameGeneAdditionalSiteCount:related.length,
      unexpectedSiteCount:unexpected.length,ignoredSenseHSPs:ignoredSense,ignoredNoncentralOrShortHSPs:ignoredNoncentral,
      expressionDataUsed:false,activityPrediction:false,thresholds:{high:RNA_RISK.high,medium:RNA_RISK.medium},centralWindow:21,
      scope:PARAMETERS.scope,interpretation:'分数为潜在开关编辑的序列配对风险指数，不是实测编辑率；未覆盖所有 ADAR 旁观者编辑。'},
    blastHitLimitReached:cap};
}
function annotateTranscriptReport(report,hits,reference,metadata){
  const byQuery=new Map();for(const h of hits){if(!byQuery.has(h.query))byQuery.set(h.query,[]);byQuery.get(h.query).push(h);}
  const targetIdentity=identifyTarget(report,byQuery.get(INPUT_QUERY)||[],metadata);
  const candidates=Radar.scoreAndRank(report.candidates.map(c=>analyzeTranscriptCandidate(c,byQuery.get(c.id)||[],byQuery.get(c.id+'_target')||[],targetIdentity,metadata)));
  return {...report,version:Radar.VERSION,scoring:Radar.RNA_SCORING,candidates,
    lengthSummary:report.settings.lengths.map(n=>({targetLength:n,candidates:candidates.filter(c=>c.targetLength===n).length,recommended:candidates.filter(c=>c.targetLength===n&&c.recommended).length})),
    blast:{status:'completed',mode:'mature_transcriptome',reference,parameters:PARAMETERS,targetIdentification:targetIdentity,
      querySHA256:crypto.createHash('sha256').update(queryFasta(report)).digest('hex'),completedAt:new Date().toISOString(),recommendedCount:candidates.filter(c=>c.recommended).length,
      ranking:Radar.RNA_SCORING.ranking},
    warnings:report.warnings.filter(w=>!w.startsWith('尚未检查')).concat([
      '已检查 Ensembl 成熟 cDNA 与 ncRNA；无基因组唯一定位门槛。非目标同源转录本包括假基因 RNA。',
      '本结果为最终感知区开关 A 的配对风险筛查，不是编辑活性、结合能或全转录组旁观者编辑预测。2A 不进入此感知区匹配。',
      '综合分纳入局部结构、目标对位、自身/同源二聚体背景线索及片段内翻译通路；是未标定工程代理，不是 ADAR 活性或漏表达概率。结构计算未完成时保留未知分数区间；未命中不证明无脱靶。',
      '目标结合按用户输入评估，不要求目标存在于宿主库。仅在目标基因、精确窗口及最终感知区对位均确认时豁免该基因；其他情况将全部宿主配对命中计入风险，目标归属仍单独保留。不提供异构体特异性结论。'
    ])};
}
async function runTranscriptBlast(report,species,{signal,onProgress=()=>{}}={}){
  const ref=TRANSCRIPT_REFERENCES[species];if(!ref)throw new Error('请选择人或小鼠转录本库。');
  const manifest=referenceStatus().references.find(r=>r.id===species);
  if(manifest?.status!=='ready')throw new Error(ref.label+'尚未就绪，请运行 node setup-transcriptomes.js。');
  if(report.candidates.length>2000)throw new Error('候选超过 2000 条，请缩小输入区域。');
  const metadata=loadMetadata(ref);
  if(!report.candidates.length)return enrichStructure(annotateContext(annotateTranscriptReport(report,[],manifest,metadata),metadata,loadAnnotations(ref,manifest)),{signal,onProgress});
  const dir=await fsp.mkdtemp(path.join(os.tmpdir(),'radar-transcript-'));
  try{
    const query=path.join(dir,'sensors.fa'),output=path.join(dir,'sensors.tsv'),anchorQuery=path.join(dir,'anchors.fa'),anchorOutput=path.join(dir,'anchors.tsv');
    await fsp.writeFile(query,queryFasta(report,{kind:'sensor'}));await fsp.writeFile(anchorQuery,queryFasta(report,{kind:'anchors'}));
    onProgress(`正在匹配 ${manifest.transcripts.toLocaleString()} 条成熟转录本，查询 ${report.candidates.length} 条最终感知区及原始目标`);
    async function search(args){await new Promise((resolve,reject)=>{
       const child=spawn(path.join(BLAST_BIN,'blastn'+BLAST_EXE),args,{windowsHide:true,signal});let stderr='';
      const timer=setTimeout(()=>child.kill('SIGKILL'),BLAST_TIMEOUT_MS);
      child.stderr.on('data',b=>{stderr=(stderr+b).slice(-8000);});child.stdout.resume();
      child.once('error',error=>{clearTimeout(timer);reject(error);});
      child.once('close',(code,killedBy)=>{clearTimeout(timer);
        if(code===0)resolve();
        else if(killedBy==='SIGKILL')reject(new Error('转录本 BLAST 超过 '+BLAST_TIMEOUT_MS/60000+' 分钟，已终止：'+stderr));
        else reject(new Error('转录本 BLAST 失败 ('+code+')：'+stderr));});
    });}
    await search(searchArgs(query,ref.db,output));
    onProgress('正在用原始输入及目标窗口确认目标基因和预期转录本');
    await search(anchorSearchArgs(anchorQuery,ref.db,anchorOutput));
    onProgress('正在检查开关 A 附近配对、归属目标基因并汇总非目标转录本');
    const size=(await fsp.stat(output)).size+(await fsp.stat(anchorOutput)).size;
    if(size>256*1024*1024)throw new Error('转录本命中过多，请缩小输入区域；不截断后给出低风险结论。');
    const content=((await fsp.readFile(output,'utf8'))+'\n'+(await fsp.readFile(anchorOutput,'utf8'))).trim(),hits=content?content.split(/\r?\n/).filter(Boolean).map(parseLine):[];
    const result=annotateContext(annotateTranscriptReport(report,hits,manifest,metadata),metadata,loadAnnotations(ref,manifest));
    onProgress('正在评估目标局部可及性、感知区折叠和双链结构');
    return await enrichStructure(result,{signal,onProgress});
  }finally{await fsp.rm(dir,{recursive:true,force:true,maxRetries:3,retryDelay:100});}
}
module.exports={PARAMETERS,INPUT_QUERY,searchArgs,anchorSearchArgs,queryFasta,referenceStatus,hitLimitReached,identifyTarget,alignmentColumns,siteEvidence,analyzeTranscriptCandidate,annotateTranscriptReport,runTranscriptBlast};
