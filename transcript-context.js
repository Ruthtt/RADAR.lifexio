'use strict';
const fs=require('node:fs'),path=require('node:path');
const cache=new Map();
function loadAnnotations(ref,manifest){
  const file=path.join(ref.dir,'coding-annotations.json');
  try{
    const stamp=fs.statSync(file).mtimeMs;let data=cache.get(file);
    if(data?.stamp!==stamp){data={stamp,value:JSON.parse(fs.readFileSync(file,'utf8'))};cache.set(file,data);}
    const a=data.value;
    if(a.release!==ref.release||a.assembly!==ref.assembly||a.metadataSHA256!==manifest.metadataSHA256)return {status:'reference_mismatch'};
    return {...a,status:'ready'};
  }catch(e){return {status:e.code==='ENOENT'?'not_installed':'unavailable',message:e.message};}
}
function regionFor(start,end,annotation,biotype){
  if(!annotation)return {type:'unannotated',biotype};
  const a=annotation;if(end<a.start)return {type:a.hasStart?'5UTR':'upstream_CDS_boundary_uncertain'};
  if(start>a.end)return {type:a.hasStop?'3UTR':'downstream_CDS_boundary_uncertain'};
  if(start>=a.start&&end<=a.end)return {type:'CDS'};
  return {type:'CDS_boundary',parts:[...(start<a.start?['5prime']:[]),'CDS',...(end>a.end?['3prime']:[])]};
}
function annotateContext(report,metadata,annotations){
  const gene=report.blast.targetIdentification.gene;
  const members=gene?Object.values(metadata).filter(m=>m.gene===gene):[];
  for(const c of report.candidates){
    const exact=c.rnaSites.filter(s=>s.classification==='expected');
    const transcripts=[...new Set(exact.map(s=>s.transcript))];
    c.transcriptCoverage={scope:'exact_intended_window_with_confirmed_final_sensor_alignment',gene,totalGeneTranscripts:members.length,
      exactWindowTranscripts:transcripts.length,fraction:members.length?transcripts.length/members.length:null,
      transcripts,notExactWindowTranscripts:members.filter(m=>!transcripts.includes(m.transcript)).map(m=>m.transcript),
      interpretation:'分母为参考库收录的该基因全部转录本，包含非编码/截短异构体；未精确覆盖不等于不能触发，未使用表达量。'};
    c.targetRegions=exact.map(s=>{
      const start=s.editCoordinate-c.targetEditPosition+1,end=start+c.targetLength-1;
      return {transcript:s.transcript,start,end,editCoordinate:s.editCoordinate,...regionFor(start,end,annotations.status==='ready'?annotations.transcripts[s.transcript]:null,metadata[s.transcript]?.biotype)};
    });
  }
  report.contextAnnotation={status:annotations.status,release:annotations.release,source:annotations.source,scope:'exact_expected_transcripts_only; automatic_GTF_annotation_no_region_score'};
  return report;
}
module.exports={loadAnnotations,regionFor,annotateContext};
