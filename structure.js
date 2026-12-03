'use strict';
const fs=require('node:fs'),path=require('node:path'),readline=require('node:readline');
const {spawn}=require('node:child_process');
const Radar=require('./engine');
const STRUCTURE_TIMEOUT_MS=45*60*1000;
function pythonExecutable(){
  if(process.env.RADAR_PYTHON)return process.env.RADAR_PYTHON;
  try{return JSON.parse(fs.readFileSync(path.join(__dirname,'tools','structure-runtime.json'),'utf8')).python;}catch{return null;}
}
function structureInput(c,sequence,temperature=37){
  const from=Math.max(0,c.targetStart-1-60),to=Math.min(sequence.length,c.targetEnd+60);
  const openingStart=Math.max(c.targetStart-1,c.targetOppositeEdit-1-10)-from;
  const openingEnd=Math.min(c.targetEnd,c.targetOppositeEdit+10)-from;
  const comp={A:'T',T:'A',G:'C',C:'G'};
  const unmodified=[...c.sensorDNA].map((base,i)=>c.sensorToTarget[i]===null?base:comp[c.targetDNA[c.sensorToTarget[i]]]).join('');
  const gate=c.stopStart-1,gateOnlySensor=unmodified.slice(0,gate)+'TAG'+unmodified.slice(gate+3);
  return {id:c.id,sensor:c.sensorDNA,target:c.targetDNA,insert:c.assembly.dna,insertEditIndex:c.assembly.editPosition-1,
    context:sequence.slice(from,to),contextStart:from+1,contextEnd:to,openingStart,openingEnd,
    editIndex:c.editPosition-1,mapping:c.sensorToTarget,temperature,gateOnlySensor,targetStart:c.targetStart,
    targetContextOffset:c.targetStart-1-from,targetEditContextIndex:c.targetOppositeEdit-1-from,
    insertSensorOffset:c.assembly.sensorStart-1};
}
function compareStructures(report){
  const groups=new Map();
  for(const c of report.candidates){
    const s=c.structure,a=c.rnaAssessment;
    const reason=s?.status!=='completed'?'structure_not_completed':s.assemblyContextCofold?.status!=='completed'?'bound_context_not_completed':!a?.complete||!Number.isFinite(a.maxOffTargetRisk)?'rna_evidence_not_confirmed':null;
    if(reason){if(s)s.comparison={status:'not_compared',reason};continue;}
    const riskBand=a.maxOffTargetRisk>=(a.thresholds?.high??Radar.RNA_RISK_THRESHOLDS.high)?'high':a.maxOffTargetRisk>=(a.thresholds?.medium??Radar.RNA_RISK_THRESHOLDS.medium)?'medium':'low';
    const bound=s.assemblyContextCofold,free=s.insert||s.sensor;
    // Same risk band, sequence lengths, arm layout, upstream start/2A choices and context extents only.
    const key=JSON.stringify([riskBand,c.targetLength,c.length,c.stopStart,c.assembly.upstream2a,c.assembly.downstream2a,c.assembly.linker,c.assembly.upstreamStart||'none',
      c.assembly.length,c.targetStart-s.targetContext.inputStart,s.targetContext.inputEnd-c.targetEnd,bound.centralPositionsExceptSwitch,s.temperatureC]);
    const metrics={targetOpening:s.targetContext.centralOpeningEnergyKcalMol,sensorOpening:free.centralOpeningEnergyKcalMol,centralPairs:bound.expectedCentralPairsInMFE};
    if(!Object.values(metrics).every(Number.isFinite)){s.comparison={status:'not_compared',reason:'non_finite_metrics'};continue;}
    if(!groups.has(key))groups.set(key,[]);groups.get(key).push({c,metrics});
  }
  let frontier=0,dominated=0,insufficient=0;
  for(const members of groups.values())for(const {c,metrics:m}of members){
    const better=members.filter(({c:other,metrics:n})=>other!==c&&n.targetOpening<=m.targetOpening&&n.sensorOpening<=m.sensorOpening&&n.centralPairs>=m.centralPairs&&
      (n.targetOpening<m.targetOpening||n.sensorOpening<m.sensorOpening||n.centralPairs>m.centralPairs));
    const status=members.length<2?'insufficient_comparators':better.length?'dominated':'frontier';
    c.structure.comparison={status,method:'pareto-v1',groupSize:members.length,metrics:m,dominatedBy:better.map(x=>x.c.id),
      directions:{targetOpening:'lower',sensorOpening:'lower',centralPairs:'higher'},activityPrediction:false,changesRecommendationScore:false};
    if(status==='frontier')frontier++;else if(status==='dominated')dominated++;else insufficient++;
  }
  report.structureAssessment.comparison={method:'pareto-v1',frontier,dominated,insufficient,groups:groups.size,
    scope:'same_rna_risk_band_lengths_gate_position_start_2a_and_context_extents',
    interpretation:'工程比较：两项中心开放代价不高、上下文 MFE 预期对位不少，且至少一项严格改善；不证明活性更优；比较标签本身不直接计分或排序。'};
  return report;
}
async function enrichStructure(report,{signal,onProgress=()=>{},limit=200,python=pythonExecutable()}={}){
  signal?.throwIfAborted();
  report.structureAssessment={engine:'ViennaRNA',analysisVersion:'linear-structure-v3',temperatureC:37,maxCandidates:limit,contextFlank:60,maxBoundContextLength:900,selection:'pre_structure_conservative_score',includedInScore:report.candidates.some(c=>!!c.rnaAssessment)};
  // Repeated analysis uses the same budget order; previous structure results cannot select themselves.
  const originals=new Map(report.candidates.map(c=>[c.id,c]));
  const priority=Radar.scoreAndRank(report.candidates.map(c=>({...c,structure:undefined})));
  // Length limits apply before the budget cut, so over-length candidates do not use up slots.
  const selected=priority.filter(c=>c.length<=300&&c.targetLength<=300&&c.assembly.length<=600).slice(0,limit).map(c=>originals.get(c.id));
  for(const c of report.candidates)c.structure={status:!python?'unavailable':selected.includes(c)?'pending':c.length>300||c.targetLength>300||c.assembly.length>600?'not_assessed_length':'not_assessed_budget',reason:!python?'请运行 npm run setup:structure -- <Python 路径>':undefined};
  report.structureAssessment.notAssessed=report.candidates.length-selected.length;
  report.structureAssessment.completed=0;
  if(!python||!selected.length){report.structureAssessment.status=!python?'unavailable':report.candidates.length?'not_assessed':'completed';return finish(report);}
  let stderr='',processed=0;
  await new Promise((resolve,reject)=>{
    const child=spawn(python,['-u',path.join(__dirname,'structure-worker.py')],{windowsHide:true,signal,cwd:__dirname});
    const timer=setTimeout(()=>child.kill('SIGKILL'),STRUCTURE_TIMEOUT_MS);
    const lines=readline.createInterface({input:child.stdout});
    lines.on('line',line=>{
      try{
        const result=JSON.parse(line),c=selected.find(c=>c.id===result.id);
        if(c){c.structure=result.error?{status:'failed',reason:result.error}:result.result;processed++;onProgress(`RNA 结构评估 ${processed} / ${selected.length}`);}
      }catch{stderr=(stderr+'\n'+line).slice(-4000);}
    });
    child.stderr.on('data',b=>{stderr=(stderr+b).slice(-4000);});
    child.once('error',error=>{clearTimeout(timer);reject(error);});
    child.stdin.on('error',e=>{if(e.code!=='EPIPE')stderr=e.message;});
    child.once('close',(code,killedBy)=>{clearTimeout(timer);
      if(code===0)resolve();
      else if(killedBy==='SIGKILL')reject(new Error('结构计算超过 '+STRUCTURE_TIMEOUT_MS/60000+' 分钟，已终止：'+stderr));
      else reject(new Error('结构计算失败：'+stderr));});
    for(const c of selected)child.stdin.write(JSON.stringify(structureInput(c,report.input.sequence))+'\n');
    child.stdin.end();
  }).catch(error=>{
    if(signal?.aborted)throw error;
    for(const c of selected)if(c.structure.status==='pending')c.structure={status:'failed',reason:error.message};
  });
  for(const c of selected)if(c.structure.status==='pending')c.structure={status:'failed',reason:'结构进程未返回此候选结果'};
  report.structureAssessment.status=selected.every(c=>c.structure.status==='completed')?'completed':'partial';
  report.structureAssessment.completed=selected.filter(c=>c.structure.status==='completed').length;
  report.structureAssessment.notAssessed=Math.max(0,report.candidates.length-selected.length);
  return finish(report);
}
function finish(report){
  compareStructures(report);
  for(const c of report.candidates)if(c.structure?.status==='completed')c.structure.includedInScore=!!c.rnaAssessment;
  return Radar.finalizeScores(report);
}
module.exports={pythonExecutable,structureInput,compareStructures,enrichStructure};
