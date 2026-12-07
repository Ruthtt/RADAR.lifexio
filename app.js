'use strict';
const $=id=>document.getElementById(id);
let report=null,page=0,rejectedPage=0,rejectionFilter='all',activeJob=null,operation=0;
let mapSelection=null,mapStart=1,mapSpan=120;
const expandedCandidates=new Set();
const pageSize=8;
const esc=v=>String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const labels={rna_low_risk:'低配对风险 · 功能待验证',rna_offtarget_high:'检出高配对风险额外位点',rna_offtarget_medium:'检出中配对风险额外位点',rna_target_unconfirmed:'目标 RNA 对位未确认',rna_target_ambiguous:'目标基因归属有歧义',rna_incomplete:'匹配/注释结果不完整',both_unique:'两个目标均已确认',one_or_more_unconfirmed:'至少一个目标需核查'};
function invalidate(){report=null;$('results').hidden=true;$('empty').hidden=false;$('error').hidden=true;}
function busy(value){
  document.querySelectorAll('#design-form input,#design-form select,#design-form textarea,#design-form button:not(.tip-trigger)').forEach(el=>{if(el.id!=='cancel-job')el.disabled=value;});
  $('cancel-job').hidden=!value;$('job-status').hidden=!value;
  if(!value)updateRangeControls();
}
async function api(url,options){
  const r=await fetch(url,options);let body;
  try{body=await r.json();}catch(error){if(r.ok)throw error;}
  if(!r.ok){const error=new Error(body?.error||'请求失败（HTTP '+r.status+'）');error.status=r.status;throw error;}
  return body;
}
async function references(){
  try{
    const status=await api('/api/references');
    const ref=status.references.find(r=>r.id===$('species').value);
    $('reference-status').hidden=ref.status==='ready';
    if(ref.status==='ready')$('reference-status').textContent='';
    else{
      const setup=status.setup,d=setup?.downloads?.[$('species').value];
      const progress=d?.total?` · 下载 ${(d.bytes/d.total*100).toFixed(1)}%`:'';
      const phase={downloading:'正在下载',merging:'正在合并成熟转录本',indexing:'正在建立索引',error:'建库失败',ready:'参考库检查中'};
      $('reference-status').textContent=`${ref.label} 尚未就绪${progress} · ${phase[setup?.phase]||'请运行 node setup-transcriptomes.js'}${setup?.error?'：'+setup.error:''}`;
    }
  }catch{$('reference-status').hidden=false;$('reference-status').textContent='无法连接 RADAR 服务。若在本机运行，请执行 npm start 并打开 http://127.0.0.1:8765。';}
}
$('design-form').addEventListener('input',invalidate);
$('species').addEventListener('change',references);
$('upstream-2a').addEventListener('change',()=>{$('upstream-start-note').hidden=$('upstream-2a').value!=='kozak_atg';});
function logicChanged(){
  const mode=$('logic-mode').value;
  $('and-options').hidden=mode!=='and';
  $('not-options').hidden=mode!=='not';
  $('sequence-2').required=mode==='and';
  $('mirna-sites').required=mode==='not';
  if(mode!=='not'){$('mirna-sites').value='';$('mirna-spacer').value='';}
  if(mode!=='and')$('sequence-2').value='';
}
$('logic-mode').addEventListener('change',()=>{logicChanged();invalidate();});
logicChanged();
function updateRangeControls(){
  const enabled=$('limit-design-range').checked;
  $('design-range-fields').hidden=!enabled;
  for(const id of ['range-start','range-end'])$(id).disabled=!enabled;
}
$('limit-design-range').addEventListener('change',()=>{
  for(const id of ['range-start','range-end'])$(id).removeAttribute('aria-invalid');
  updateRangeControls();
  if($('limit-design-range').checked&&!$('range-end').value.trim())try{$('range-end').value=String(Radar.parseSequence($('sequence').value).sequence.length);}catch{}
});
for(const id of ['range-start','range-end'])$(id).addEventListener('input',()=>{$(id).removeAttribute('aria-invalid');});
function readDesignRange(){
  if(!$('limit-design-range').checked)return null;
  for(const id of ['range-start','range-end'])$(id).removeAttribute('aria-invalid');
  const fail=(message,ids)=>{for(const id of ids)$(id).setAttribute('aria-invalid','true');throw new Error(message);};
  const value=(id,label)=>{
    const text=$(id).value.trim();
    if(!/^[0-9]+$/.test(text)||!Number.isSafeInteger(Number(text)))fail(`设计区间${label}${text?'须填写整数坐标，不能使用小数或其他字符':'不能为空'}。`,[id]);
    if(Number(text)<1)fail(`设计区间${label}必须大于或等于 1。`,[id]);
    return Number(text);
  };
  const start=value('range-start','起点'),end=value('range-end','终点'),n=Radar.parseSequence($('sequence').value).sequence.length;
  if(start>end)fail(`设计区间起点 ${start} 不能大于终点 ${end}。`,['range-start','range-end']);
  if(end>n)fail(`设计区间 ${start}–${end} 超出输入序列长度 ${n} nt；最大坐标为 ${n}。`,start>n?['range-start','range-end']:['range-end']);
  const span=end-start+1,tooLong=Radar.parseLengths($('lengths').value).filter(length=>length>span);
  if(tooLong.length)fail(`设计区间 ${start}–${end} 仅 ${span} nt，容纳不了 ${tooLong.join(' / ')} nt 完整窗口；请扩大区间或减小感知长度。`,['range-start','range-end']);
  return {start,end};
}
function modeChanged(){
  const flexible=$('design-mode').value==='adar_sense';
  $('atg-policy').disabled=!flexible;
  $('flexible-options').hidden=!flexible;
  $('flexible-options').querySelectorAll('input,textarea').forEach(el=>{el.disabled=!flexible;});
  for(const option of $('lengths').options)option.disabled=!flexible&&!['72','90'].includes(option.value);
  if(!flexible&&!['72','90'].includes($('lengths').value))$('lengths').value='90';
}
$('design-mode').addEventListener('change',()=>{modeChanged();invalidate();});
$('sequence').addEventListener('input',()=>{try{$('sequence-length').textContent=Radar.parseSequence($('sequence').value).sequence.length.toLocaleString()+' nt · 目标 5′→3′';}catch{$('sequence-length').textContent='接受单条 FASTA · A/C/G/U 或 A/C/G/T';}});
$('sequence').dispatchEvent(new Event('input'));
const sequenceBox=$('sequence');
const defaultSequence=sequenceBox.defaultValue;
const syncDefaultState=()=>sequenceBox.classList.toggle('is-default',defaultSequence!==''&&sequenceBox.value===defaultSequence);
sequenceBox.addEventListener('input',()=>sequenceBox.classList.remove('is-default'));
sequenceBox.addEventListener('focus',()=>{if(sequenceBox.classList.contains('is-default')){sequenceBox.value='';sequenceBox.dispatchEvent(new Event('input'));}});
sequenceBox.addEventListener('blur',()=>{if(sequenceBox.value.trim()===''&&defaultSequence!==''){sequenceBox.value=defaultSequence;sequenceBox.dispatchEvent(new Event('input'));syncDefaultState();}});
syncDefaultState();
const resumeJob=document.createElement('button');
resumeJob.id='resume-job';resumeJob.type='button';resumeJob.textContent='继续查看任务';resumeJob.hidden=true;
$('cancel-job').after(resumeJob);
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const statusText=message=>{$('job-status').textContent=message;};
const showError=message=>{$('error').textContent=message;$('error').hidden=false;$('error').focus();};
function finishJob(){
  activeJob=null;resumeJob.hidden=true;resumeJob.disabled=false;$('cancel-job').disabled=false;
  busy(false);modeChanged();
}
async function jobRequest(id,method){
  const controller=new AbortController();const timer=setTimeout(()=>controller.abort(),10000);
  try{return await api('/api/jobs/'+encodeURIComponent(id),{method,signal:controller.signal});}
  finally{clearTimeout(timer);}
}
async function pollJob(id,token){
  let failures=0;resumeJob.hidden=true;
  while(token===operation&&id===activeJob){
    let job;
    try{job=await jobRequest(id,'GET');}
    catch(error){
      if(token!==operation||id!==activeJob)return;
      if(error.status===404){finishJob();showError('任务不存在或已过期。');return;}
      if(++failures>=4){
        statusText('暂时无法读取任务状态。任务编号：'+id+'。可继续查看或尝试取消。');
        resumeJob.disabled=false;resumeJob.hidden=false;return;
      }
      statusText('连接中断，正在重试（'+failures+'/3）…');await pause(1000*2**(failures-1));continue;
    }
    if(token!==operation||id!==activeJob)return;
    failures=0;
    if(job.status==='failed'){finishJob();showError(job.error||'任务失败。');return;}
    if(job.status==='cancelled'){finishJob();invalidate();return;}
    if(job.status==='completed'){
      finishJob();
      try{report=job.result;page=0;rejectedPage=0;rejectionFilter='all';showReport();}
      catch(error){showError(error.message);}
      return;
    }
    statusText(job.message+'。候选较多时可能需要数分钟。');await pause(1500);
  }
}
resumeJob.addEventListener('click',()=>{if(activeJob&&!$('cancel-job').disabled)void pollJob(activeJob,++operation);});

$('design-form').addEventListener('submit',async event=>{
  event.preventDefault();if(activeJob||$('cancel-job').disabled)return;invalidate();const token=++operation;
  try{
    if(!$('sequence').value.trim()&&defaultSequence!==''){$('sequence').value=defaultSequence;syncDefaultState();}
    const sequence=$('sequence').value;
    const logicMode=$('logic-mode').value;
    const flexible=$('design-mode').value==='adar_sense';
    const options={mode:$('design-mode').value,label:Radar.parseSequence(sequence).name,region:'unknown',lengths:Radar.parseLengths($('lengths').value),motifs:$('motifs').value.split(','),minGC:Number($('min-gc').value)/100,maxGC:Number($('max-gc').value)/100,...(flexible?{maxRepairs:Number($('max-repairs').value),protectedFlank:Number($('protected-flank').value)}:{})};
    options.allowAsymmetricArms=$('asymmetric-arms').checked;
    options.atgPolicy=$('atg-policy').value;
    options.designRange=readDesignRange();
    const upstream=$('upstream-2a').value;
    const mirnaSites=logicMode==='not'?$('mirna-sites').value.split(/\r?\n/).map(x=>x.trim()).filter(Boolean):[];
    options.logicMode=logicMode;
    options.mirnaSites=mirnaSites;
    options.mirnaSpacer=logicMode==='not'?$('mirna-spacer').value.trim():'';
    options.assembly={upstream2a:upstream==='kozak_atg'?'none':upstream,upstreamStart:upstream==='kozak_atg'?'kozak_atg':'none',downstream2a:$('downstream-2a').value,linker:$('two-a-linker').checked?'GSG':'',logicMode,mirnaSites,mirnaSpacer:options.mirnaSpacer};
    const sequence2=logicMode==='and'?$('sequence-2').value:'';
    const preflightOptions=logicMode==='and'?{...options,logicMode:'single',assembly:{...options.assembly,logicMode:'single'}}:options;
    Radar.design(sequence,preflightOptions);
    busy(true);$('cancel-job').disabled=true;statusText('正在提交任务…');
    const response=await api('/api/design',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({sequence,sequence2,options,species:$('species').value})});
    activeJob=response.id;$('cancel-job').disabled=false;void pollJob(activeJob,token);
  }catch(error){if(token===operation){finishJob();showError(error.message);}}
});
$('cancel-job').addEventListener('click',async()=>{
  const id=activeJob;if(!id||$('cancel-job').disabled)return;
  const token=++operation;$('cancel-job').disabled=true;resumeJob.hidden=true;statusText('正在确认取消…');
  try{
    const result=await jobRequest(id,'DELETE');
    if(token!==operation||id!==activeJob)return;
    if(result.status==='cancelled'){finishJob();invalidate();return;}
    $('cancel-job').disabled=false;void pollJob(id,token);
  }catch(error){
    if(token!==operation||id!==activeJob)return;
    if(error.status===404){finishJob();showError('任务不存在或已过期。');return;}
    $('cancel-job').disabled=false;resumeJob.disabled=false;resumeJob.hidden=false;
    statusText('未能确认取消，任务可能仍在运行。可继续查看或再次取消。');
  }
});
function showReport(){
  expandedCandidates.clear();
  $('empty').hidden=true;$('results').hidden=false;
  const logic=report.logicMode||report.settings?.logicMode||'single';
  const logicSummary=$('logic-summary');
  logicSummary.hidden=logic==='single';
  logicSummary.textContent=logic==='and'
    ? `AND 构型：${report.logic?.pairCount||0} 对串联候选。两个目标分别筛查，组合评分取 Sensor A 与 Sensor B 中较低者；任一目标未确认时需单独核查。上方定位图显示 Sensor A，候选展开后查看 Sensor B 的步骤与摘要。`
    : logic==='not' ? `NOT 构型：已生成 ${(report.settings?.mirnaSites||[]).length} 个独立 3′ UTR miRNA 结合位点片段。它们应接在输出 CDS 终止密码子之后；不参与 RADAR 核心 BLAST，实际抑制取决于细胞内 miRNA–AGO 活性。` : '';
  const preferred=report.blast.recommendedCount;
  $('stats').innerHTML=[[report.input.sequence.length,'输入长度 / nt'],[report.candidates.length,'序列规则候选'],[preferred,'低配对风险候选']].map(([n,t])=>`<div class="stat"><strong>${n.toLocaleString()}</strong><span>${t}</span></div>`).join('');
  $('length-summary').innerHTML='<table><thead><tr><th>目标窗口 / nt</th><th>序列规则候选</th><th>低配对风险候选</th></tr></thead><tbody>'+report.lengthSummary.map(s=>`<tr><td>${s.targetLength}</td><td>${s.candidates}</td><td>${s.recommended}</td></tr>`).join('')+'</tbody></table>';
  const r=report.rejected;
  $('filter-summary').textContent=`两侧不足 ${r.boundary} · 额外终止 ${r.extraStop} · 保护区需修复 ${r.protectedRegion} · 修复超限 ${r.repairLimit} · 阅读框/元件 ${r.customFrame} · GC ${r.gc} · 同聚物 ${r.homopolymer}。统计按每个窗口最先触发的规则计一次；同一窗口可有多项合成不合格原因。`;
  renderRejections();
  $('no-candidates').hidden=report.candidates.length>0;
  const scope=report.settings.designRange?`指定区间 ${report.settings.designRange.start}–${report.settings.designRange.end} 内`:'输入序列中';
  $('no-candidates').textContent=report.sites===0?`${scope}未找到所选中心基序 ${report.settings.motifs.join(' / ')}。可扩大区间或检查基序选项。`:`${scope}没有通过序列规则的完整候选窗口。请查看下方过滤原因；中心位点在区间内但两臂越界的窗口也会被过滤。`;
  setMapSelection(report.candidates[0]?.id);
  renderTargetMap();
  render();
}
function setMapSelection(id){
  const c=report.candidates.find(c=>c.id===id);
  mapSelection=c?.id??null;
  mapSpan=Math.min(report.input.sequence.length,Math.max(120,Math.ceil(((c?.targetLength??90)+20)/60)*60));
  mapStart=c?Math.max(1,Math.min(c.targetStart-Math.floor((mapSpan-c.targetLength)/2),report.input.sequence.length-mapSpan+1)):1;
}
function renderTargetMap(){
  $('target-map').innerHTML=RadarView.targetMapHTML(report,{selectedId:mapSelection,start:mapStart,span:mapSpan});
}
function selectMappedCandidate(id,jump=false){
  const index=report.candidates.findIndex(c=>c.id===id);if(index<0)return;
  setMapSelection(id);page=Math.floor(index/pageSize);renderTargetMap();render();
  if(jump){
    toggleCandidate(id,true);
    const row=candidateRow(id);
    row.querySelector('.candidate-row-toggle').focus({preventScroll:true});
    row.scrollIntoView({block:'start',behavior:'auto'});
  }
}
function candidateRow(id){
  return Array.from($('candidate-list').querySelectorAll('.candidate-row')).find(row=>row.dataset.candidateId===id);
}
function toggleCandidate(id,open=!expandedCandidates.has(id)){
  const row=candidateRow(id);if(!row)return;
  if(open)expandedCandidates.add(id);else expandedCandidates.delete(id);
  row.classList.toggle('is-expanded',open);
  const button=row.querySelector('.candidate-row-toggle');
  button.setAttribute('aria-expanded',String(open));
  row.nextElementSibling.hidden=!open;
  if(open){
    if(id!==mapSelection){setMapSelection(id);renderTargetMap();}
    $('candidate-list').querySelectorAll('.candidate-row').forEach(el=>el.classList.toggle('candidate-located',el.dataset.candidateId===id));
  }
}
function highlightedSensor(c){
  return RadarView.sequenceHTML(c.sensorDNA,{highlights:RadarView.finalHighlights(c)});
}
const rejectionLabels={boundary:'两侧不足',extraStop:'额外终止',protectedRegion:'保护区修复',repairLimit:'修复超限',customFrame:'阅读框 / 元件',gc:'GC',homopolymer:'同聚物'};
function renderRejections(){
  const all=report.rejectedCandidates||[],meta=report.rejectionDetails||{total:0,retained:0,truncated:false};
  $('rejected-count').textContent=`${meta.total.toLocaleString()} 个窗口`;
  $('rejection-scope').textContent=meta.truncated?`保留前 ${meta.retained} / ${meta.total} 个窗口的详细记录；以下筛选仅包含这些明细，统计包含全部窗口。`:'合成筛选条件用于工程取舍，不代表已证明无功能。';
  const filters=[['all','全部',all.length],...Object.entries(rejectionLabels).map(([key,label])=>[key,label,all.filter(c=>c.reasons.some(r=>r.code===key)).length]).filter(f=>f[2])];
  $('rejection-filters').innerHTML=filters.map(([key,label,count])=>`<button type="button" data-reason="${key}" aria-pressed="${key===rejectionFilter}">${label} ${count}</button>`).join('');
  const filtered=all.filter(c=>rejectionFilter==='all'||c.reasons.some(r=>r.code===rejectionFilter));
  const pages=Math.ceil(filtered.length/4);rejectedPage=Math.min(rejectedPage,Math.max(0,pages-1));
  $('rejected-list').innerHTML=filtered.slice(rejectedPage*4,(rejectedPage+1)*4).map(RadarView.rejectionHTML).join('')||(meta.total?'无该类别的保留明细。':'没有被序列规则过滤的窗口。');
  $('rejected-pager').hidden=pages<2;$('rejected-page-info').textContent=`${rejectedPage+1} / ${pages} 页`;
  $('rejected-previous').disabled=rejectedPage===0;$('rejected-next').disabled=rejectedPage+1>=pages;
  makeSequencesCopyable($('rejected-list'));
}
function makeSequencesCopyable(container){
  container.querySelectorAll('.sequence').forEach(el=>{
    el.classList.add('copyable-sequence');el.setAttribute('role','button');el.tabIndex=0;
    el.title='点击复制完整 DNA 序列';el.setAttribute('aria-label','复制此处完整 DNA 序列');
  });
}
function transcriptDetails(c){
  const classifications={expected:'预期精确目标窗口',other_gene:'非目标基因',same_gene_related:'同基因非精确窗口（仅提示）',unresolved:'宿主潜在脱靶（目标未确认）'};
  const riskLevels={high:'高',medium:'中',low:'低'};
  const groups=c.offTargetGroups.map(g=>`<tr><td>${esc(g.symbol||g.gene||'注释缺失')}<br><span class="small">${esc(g.gene||'')}</span></td><td>${classifications[g.classification]}</td><td>${g.transcriptCount}</td><td>${g.siteCount}</td><td>${g.maxRiskIndex} / 100</td></tr>`).join('');
  const expected=c.rnaSites.filter(s=>['expected','same_gene_related'].includes(s.classification)),extra=c.rnaSites.filter(s=>!['expected','same_gene_related'].includes(s.classification));
  const shown=extra.slice(0,25).concat(expected.slice(0,5));
  const marked=(text,index)=>esc(text.slice(0,index))+'<span class="trace-gate">'+esc(text[index]||'')+'</span>'+esc(text.slice(index+1));
  return `<p class="small">最终感知区（含修复与中心 TAG）对成熟转录本作反向互补匹配；2A 不进入查询。目标结合按输入序列评估，不要求目标存在于宿主库。仅在目标基因、精确窗口及最终感知区对位都确认后豁免该基因；目标未确认或归属有歧义时，全部宿主配对命中计入风险。按基因取最高风险，不按异构体数量重复扣分；不提供异构体特异性结论。</p>
    <p class="small">配对风险指数：100 × [0.45 × 全长互补碱基比例 ＋ 0.55 × 开关 A 两侧各 10 nt 的互补碱基比例]；两项均排除开关 A 本身的必需错配，未覆盖位置计为无支持。≥80 为高、50–79.9 为中、<50 为低；均为工程阈值，不是结合能或编辑概率。中心相对碱基另行报告，未把非 C 碱基直接排除。</p>
    ${groups?`<div class="table-scroll"><table><thead><tr><th>基因</th><th>类别</th><th>转录本数</th><th>位点数</th><th>最高配对风险</th></tr></thead><tbody>${groups}</tbody></table></div>`:'<p class="small">未检出满足本次搜索条件的额外位点；参考库和 BLAST 启发式可能漏检，不等于证明零脱靶。</p>'}
    <p class="small">以下展示额外位点 ${Math.min(extra.length,25)} / ${extra.length} 处及预期位点 ${Math.min(expected.length,5)} / ${expected.length} 处。实际表达情况未评估。</p>
    ${shown.map(s=>`<details class="rna-site"><summary>${esc(s.symbol||s.gene||'未知基因')} · ${esc(s.transcript)} · ${classifications[s.classification]} · ${s.riskIndex} / 100（${riskLevels[s.riskLevel]}配对支持）</summary><p class="small">转录本 ${s.start}–${s.end}；开关 A 对位 ${s.editCoordinate??'缺口'}；中心配对 ${esc(s.centerPair)}${s.centerBulge?'（中心缺口，不能据此推断可编辑）':''}。感知区覆盖 ${s.queryCoverage}%；除开关 A 的互补一致率 ${s.identityOutsideEdit}%；中心窗口除 A 外 ${s.centralMatches}/${s.centralExpected} nt 互补，错配 ${s.centralMismatches}、缺口 ${s.centralGaps}、未覆盖 ${s.centralUncovered}。${esc(s.biotype)}</p><pre class="alignment">感知 5′ ${marked(s.sensorAlignment,s.alignedEditIndex)} 3′\n        ${esc(s.alignmentMarkers)}\n内源 3′ ${marked(s.rnaAlignment,s.alignedEditIndex)} 5′</pre><p class="small">◆ 标记开关 A；| 互补，× 错配，· 缺口。内源 RNA 按 3′→5′ 对位展示。该命中表示序列层面的潜在触发，不代表该 RNA 在细胞中表达或已发生编辑。</p></details>`).join('')}`;
}
function render(){
  const visible=report.candidates;
  const rows=visible.slice(page*pageSize,(page+1)*pageSize).map(c=>{
    const repairs=c.repairs.map(r=>`<tr><td>${r.codonStart}</td><td>${r.from} → ${r.to}</td><td>${r.finalPosition??'已被元件替换'}</td><td>${r.targetPosition}</td></tr>`).join('');
    const score=c.recommendationScore;
    const scoreLabel=score.total===null?'待评估':score.range&&score.range.lower!==score.range.upper?score.range.lower+'–'+score.range.upper:String(score.total);
    const comparison=c.structure?.comparison;
    const structureNote=comparison?.status==='frontier'?`<p class="structure-card-note">结构比较保留 · ${comparison.groupSize} 条同组候选中的非支配项 · 非活性预测</p>`:comparison?.status==='dominated'?'<p class="structure-card-note">有同组候选在结构指标上占优 · 可展开查看对照</p>':'';
    const open=expandedCandidates.has(c.id);
    const traceContent=c.logicMode==='and'
      ? `<p class="small">AND 串联结构由两个独立感知器组成；下方分别显示两个 sensor 的设计步骤，最终插入片段按 Sensor A → Sensor B → 下游元件排列。</p>${RadarView.traceHTML(Radar.designSteps(c.logicOperands.a,report.logic.operands[0].settings))}${RadarView.traceHTML(Radar.designSteps(c.logicOperands.b,report.logic.operands[1].settings))}`
      : RadarView.traceHTML(Radar.designSteps(c,report.settings));
    const scoreContent=c.logicMode==='and'
      ? `<p class="small">AND 组合评分取两个独立 sensor 评分的较低值：Sensor A ${c.logicScore.sensorA?.total??'待评估'}，Sensor B ${c.logicScore.sensorB?.total??'待评估'}，组合 ${scoreLabel}。这表示保守工程优先级，不是两个输入必须同时编辑的概率。</p>`
      : RadarView.scoreHTML(score);
    const analysisContent=c.logicMode==='and'
      ? `<p class="small">两个目标分别完成成熟转录本配对与脱靶筛查。Sensor A：${c.logicScore.sensorA?.specificity||'未确认'}；Sensor B：${c.logicScore.sensorB?.specificity||'未确认'}。请在双阳性、单阳性和双阴性条件下验证 AND 行为。</p>`
      : RadarView.analysisHTML(c,report.contextAnnotation);
    const transcriptContent=c.logicMode==='and'
      ? `<p class="small">Sensor A 与 Sensor B 的转录本脱靶详情分别在各自报告中计算；组合候选的最高风险取两者较高值。当前表格只展示组合摘要，不能把一个目标的命中当作另一个目标的命中。</p><p class="small">Sensor A：${c.logicOperands.a.offTargetGeneCount??'未评估'} 个潜在脱靶基因；Sensor B：${c.logicOperands.b.offTargetGeneCount??'未评估'} 个潜在脱靶基因。</p>`
      : transcriptDetails(c);
    return `<tbody><tr class="candidate-row${c.id===mapSelection?' candidate-located':''}${open?' is-expanded':''}" data-candidate-id="${esc(c.id)}">
      <td><button type="button" class="candidate-row-toggle" aria-expanded="${open}" aria-controls="candidate-detail-${c.rank}" aria-label="展开或收起候选 #${c.rank} · ${esc(c.id)}"><span class="candidate-toggle" aria-hidden="true"><svg viewBox="0 0 12 12" focusable="false"><path d="M4 1.5 8.5 6 4 10.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg></span><span><strong>#${c.rank}</strong><small>${esc(c.id)}</small></span></button></td>
      <td><div class="sequence candidate-preview">${highlightedSensor(c)}</div></td><td class="candidate-score-cell${score.total===null?' is-unassessed':''}" title="${score.total===null?'宿主搜索证据不足或输入映射无效，无法给出综合评分':score.range&&score.range.lower!==score.range.upper?'部分评估数据缺失，显示可能区间；按下界 '+score.total+' 排序':'综合工程评分，按分数从高到低排序'}"><strong>${scoreLabel}</strong></td><td>${(c.sensorGC*100).toFixed(1)}%</td><td>${c.right} / ${c.left}</td><td>${c.repairCount}</td>
      </tr><tr id="candidate-detail-${c.rank}" class="candidate-detail-row"${open?'':' hidden'}><td colspan="6"><div class="candidate-body" role="region" aria-label="候选 #${c.rank} · ${esc(c.id)} 详情">
      <details class="trace-details" open><summary>逐步设计过程 · 原始目标 → 最终序列</summary><p class="small">参考 ADAR-Sense 2026 预印本 Fig. 3 的分步标色方式。所有链按 5′→3′ 展示；碱基位置默认 1-based，另行标注的密码子索引为 0-based。点击序列复制该步骤的完整 DNA；选择上游起始或 2A 时，末步序列包含所选元件。</p>${traceContent}
      ${repairs?`<div class="table-scroll"><table><thead><tr><th>核心密码子起点</th><th>修复</th><th>最终变更碱基位置</th><th>输入对位位置</th></tr></thead><tbody>${repairs}</tbody></table></div>`:''}
      <p class="small">中心连续配对模板跨度 ${c.centralDuplexSpan} nt。</p></details>
      <div class="candidate-detail-heading"><span>${c.length} nt · ${esc(c.motif)} · 综合评分 <strong>${scoreLabel}${score.total===null?'':' / 100'}</strong></span><span class="specificity ${c.recommended?'preferred':''}">${labels[c.specificity]}</span></div>
      ${c.rnaAssessment.targetConfirmed?'':`<p class="small host-target-note">${c.rnaAssessment.targetState==='ambiguous'?'宿主目标归属有歧义':'宿主库未确认目标对位'}；目标结合按输入评估，全部宿主配对命中计入风险。</p>`}${structureNote}<p class="small">点击任意 DNA 序列即可复制 · 5′→3′ · 红色中心 TAG · 下划线表示额外修改</p>
      <div class="metrics"><span>目标 ${c.targetStart}–${c.targetEnd}（${c.targetLength} nt）</span><span>感知左/右臂 ${c.right}/${c.left} nt</span><span>修复 ${c.repairCount} 处</span><span>最终点错配 ${c.mismatchCount} 处</span><span>宿主预期转录本 ${c.expectedTranscriptCount}</span><span>宿主潜在脱靶基因 ${c.offTargetGeneCount}</span><span>宿主潜在脱靶转录本 ${c.offTargetTranscriptCount}</span><span>同基因非精确窗口 ${c.sameGeneAdditionalSiteCount}（仅提示）</span><span>GC ${(c.sensorGC*100).toFixed(1)}%</span><span>编辑 A：${c.editPosition}</span></div>
      ${c.designNotes.map(n=>`<p class="small design-note">${esc(n)}</p>`).join('')}
      <details class="score-details"><summary>评分依据 · ${scoreLabel}${score.total===null?'':' / 100'}</summary>${scoreContent}</details>
      <details class="analysis-details"><summary>RNA 配对、结合与背景评估</summary>${analysisContent}</details>
      <details class="transcript-details"><summary>转录本脱靶与配对详情${c.logicMode==='and'?' · 两个 sensor 分别统计':` · ${c.rnaSites.length} 个位点`}</summary>${transcriptContent}</details>

</div></td></tr></tbody>`;
  }).join('');
  $('candidate-list').innerHTML=rows?`<div class="candidate-table-scroll"><table class="candidate-table" aria-label="感知序列候选"><colgroup><col class="candidate-id-col"><col><col class="candidate-score-col"><col class="candidate-gc-col"><col class="candidate-arms-col"><col class="candidate-repairs-col"></colgroup><thead><tr><th scope="col">编号</th><th scope="col">序列 <span class="candidate-direction">5′→3′</span></th><th scope="col" aria-sort="descending">评分 <span class="candidate-unit">/100 ↓</span></th><th scope="col">GC</th><th scope="col">左右臂 <span class="candidate-unit">nt</span></th><th scope="col">额外修复数量</th></tr></thead>${rows}</table></div>`:'';
  makeSequencesCopyable($('candidate-list'));
  const pages=Math.ceil(visible.length/pageSize);
  $('pager').hidden=pages<2;$('page-info').textContent=`${page+1} / ${pages} 页`;$('previous').disabled=page===0;$('next').disabled=page+1>=pages;
}
let copyStatusTimer;
function legacyCopy(text){
  const fallback=document.createElement('textarea');
  fallback.value=text;
  fallback.setAttribute('readonly','');
  fallback.style.position='fixed';fallback.style.left='-9999px';fallback.style.top='0';fallback.style.opacity='0';
  document.body.appendChild(fallback);
  fallback.focus();fallback.select();fallback.setSelectionRange(0,fallback.value.length);
  let copied=false;
  try{copied=document.execCommand('copy');}catch{}
  fallback.remove();
  return copied;
}
async function writeClipboardText(text){
  if(legacyCopy(text))return true;
  if(navigator.clipboard&&typeof navigator.clipboard.writeText==='function'){
    try{await navigator.clipboard.writeText(text);return true;}catch{}
  }
  return false;
}
async function copySequence(event){
  const sequence=event.target.closest('.copyable-sequence');if(!sequence)return;
  if(event.type==='keydown'&&!['Enter',' '].includes(event.key))return;
  event.preventDefault();event.stopPropagation();
  const dna=sequence.textContent;
  if(await writeClipboardText(dna)){
    $('copy-status').textContent=`已复制 ${dna.length} nt DNA 序列`;
  }else{$('copy-status').textContent='复制失败，请选中序列手动复制。';}
  $('copy-status').hidden=false;clearTimeout(copyStatusTimer);
  copyStatusTimer=setTimeout(()=>{$('copy-status').hidden=true;},2500);
}
$('candidate-list').addEventListener('click',copySequence);
$('candidate-list').addEventListener('keydown',copySequence);
$('rejected-list').addEventListener('click',copySequence);
$('rejected-list').addEventListener('keydown',copySequence);
$('rejection-filters').addEventListener('click',event=>{const button=event.target.closest('[data-reason]');if(!button)return;rejectionFilter=button.dataset.reason;rejectedPage=0;renderRejections();});
$('rejected-previous').addEventListener('click',()=>{rejectedPage--;renderRejections();});
$('rejected-next').addEventListener('click',()=>{rejectedPage++;renderRejections();});
$('previous').addEventListener('click',()=>{page--;render();});$('next').addEventListener('click',()=>{page++;render();});
$('target-map').addEventListener('click',event=>{
  const feature=event.target.closest('[data-map-candidate]');
  if(feature){selectMappedCandidate(feature.dataset.mapCandidate);return;}
  const open=event.target.closest('[data-map-open]');
  if(open){selectMappedCandidate(open.dataset.mapOpen,true);return;}
  const nav=event.target.closest('[data-map-page]');
  if(nav){mapStart=Math.max(1,Math.min(mapStart+Number(nav.dataset.mapPage)*mapSpan,report.input.sequence.length-mapSpan+1));renderTargetMap();}
});
$('target-map').addEventListener('keydown',event=>{
  const feature=event.target.closest('[data-map-candidate]');
  if(feature&&['Enter',' '].includes(event.key)){event.preventDefault();selectMappedCandidate(feature.dataset.mapCandidate);}
});
$('candidate-list').addEventListener('click',event=>{
  if(event.defaultPrevented||event.target.closest('.copyable-sequence'))return;
  const row=event.target.closest('.candidate-row');if(!row)return;
  toggleCandidate(row.dataset.candidateId);
});
modeChanged();references();setInterval(references,15000);

