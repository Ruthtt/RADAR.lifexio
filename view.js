(function(root){
  'use strict';
  const esc=v=>String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const kinds=new Set(['motif','start','stop','gate','changed','element','deleted','twoa','bystander']);
  function sequenceHTML(sequence,{codonStyle,highlights=[]}={}){
    const flags=Array.from(sequence,()=>({classes:new Set(),titles:new Set()}));
    const add=(start,end,kind,label)=>{
      if(!kinds.has(kind))return;
      for(let i=Math.max(0,start);i<Math.min(sequence.length,end);i++){
        flags[i].classes.add('trace-'+kind);if(label)flags[i].titles.add(label);
      }
    };
    if(codonStyle==='target'||codonStyle==='reverse'){
      for(let i=0;i+2<sequence.length;i+=3){
        const codon=sequence.slice(i,i+3);
        if(codon==='ATG')add(i,i+3,'start','同框 ATG（不一定作为起始位点）');
        else if(['TAA','TAG','TGA'].includes(codon))add(i,i+3,'stop','同框终止密码子 '+codon);
        else if(codon===(codonStyle==='target'?'CCA':'TGG'))add(i,i+3,'motif','同框识别密码子 '+codon);
      }
    }
    for(const h of highlights)add(h.start,h.end,h.kind,h.label);
    let html='',start=0;
    for(let end=1;end<=sequence.length;end++){
      const f=flags[start],cls=[...f.classes].sort().join(' '),title=[...f.titles].join('；');
      if(end<sequence.length&&cls===[...flags[end].classes].sort().join(' ')&&title===[...flags[end].titles].join('；'))continue;
      const text=esc(sequence.slice(start,end));
      html+=cls?`<span class="${cls}" title="${esc(title)}">${text}</span>`:text;
      start=end;
    }
    return html;
  }
  function finalHighlights(c,offset=0){
    const h=[{start:offset+c.stopStart-1,end:offset+c.stopStart+2,kind:'gate',label:'中心 TAG'}];
    for(const r of c.repairs)if(r.finalPosition!==null)h.push({start:offset+r.finalPosition-1,end:offset+r.finalPosition,kind:'changed',label:'额外修复碱基'});
    for(let i=0;i<c.sensorToTarget.length;i++)if(c.sensorToTarget[i]===null)h.push({start:offset+i,end:offset+i+1,kind:'element',label:'自定义元件'});
    return h;
  }
  function traceHTML(steps){
    return '<div class="trace-legend"><span class="trace-motif">CCA / TGG</span><span class="trace-start">ATG</span><span class="trace-stop">终止 / 中心 TAG</span><span class="trace-changed">修改碱基</span><span class="trace-element">插入元件</span><span class="trace-deleted">删除区域</span><span class="trace-twoa">2A</span></div><div class="design-timeline">'+steps.map((s,i)=>`<section class="trace-step" data-stage="${esc(s.key)}"><h4><span class="step-number">${i+1}</span>${esc(s.title)}</h4><p class="small">${esc(s.description)}</p>${s.before!==undefined?`<p class="sequence-title">修改前 · 5′→3′</p><div class="sequence trace-sequence" data-sequence="before">${sequenceHTML(s.before,{codonStyle:s.codonStyle,highlights:s.beforeHighlights})}</div>`:''}${s.sequence!==undefined?`<p class="sequence-title">${s.before!==undefined?'修改后':'序列'} · 5′→3′ · ${s.sequence.length} nt</p><div class="sequence trace-sequence" data-sequence="after">${sequenceHTML(s.sequence,{codonStyle:s.codonStyle,highlights:s.highlights})}</div>`:''}</section>`).join('')+'</div>';
  }
  function scoreHTML(score){
    if(['rna-composite-v4','rna-composite-v5'].includes(score.version))return `<p class="small">原始分：脱靶 35 · 目标结合 25 · 自身结构 10 · 低背景线索 7 · 下游输出通路 3 · 合成 5。总分按原始合计 × 100 / 85 换算为百分制，保留各项相对权重。</p><div class="score-dimensions">${score.components.map(c=>`<details><summary><span>${esc(c.label)}</span><strong>${c.assessedMax===c.max?c.knownPoints:c.knownPoints+'–'+Math.round((c.knownPoints+c.max-c.assessedMax)*10)/10} / ${c.max}</strong></summary>${c.parts.map(p=>`<p class="score-part"><strong>${esc(p.label)} · ${p.points===null?'未知':p.points} / ${p.max}</strong><br>${esc(p.reason)}</p>`).join('')}</details>`).join('')}</div><p class="small">${score.total===null?'宿主搜索证据不足或输入映射无效，暂不提供综合分。':score.range.lower===score.range.upper?`综合评分 ${score.total} / 100；已评估全部工程项目。`:`综合区间 ${score.range.lower}–${score.range.upper} / 100；排序下界 ${score.total}，已评估 ${score.assessedMax}% 权重。缺失项目未补为良好，也未按已知项目重新归一化。`}结构的开放代价以 10 kcal/mol 作工程尺度，未经活性标定；低风险资格独立于总分。${score.missing.length?'缺失项：'+score.missing.map(x=>esc(x.label)).join('、')+'；区间不是统计置信区间。':''}</p>`;
    if(score.version==='rna-priority-v2')return `<p class="small">转录本风险 80 分＋最终序列配对保留 15 分＋连续重复负担 5 分。权重由本项目定义，用于工程排序，不是论文验证的活性模型或编辑概率。</p><div class="table-scroll"><table class="score-table"><thead><tr><th>项目</th><th>得分 / 上限</th><th>依据</th></tr></thead><tbody>${score.components.map(c=>`<tr><td>${esc(c.label)}</td><td>${c.points===null?'待评估':c.points} / ${c.max}</td><td>${esc(c.reason)}</td></tr>`).join('')}</tbody></table></div><p class="small">${score.total===null?`证据不足，暂不提供总分；已评估项目 ${score.partialTotal} / ${score.assessedMax}，不放大成百分制分数。`:`总分 ${score.total} / 100，不再按风险档位二次封顶。`}低配对风险资格仍要求目标确认、搜索完整且最高额外位点配对风险 &lt;50；总分不能代替此条件。GC、阅读框与保护区已参与筛选；不额外奖励基序、长度或已通过的筛选条件。结构单独比较，2A、RNA 丰度及共定位不进入此分数。同分沿用基序、修复数、同聚物和输入坐标排序。</p>`;
    return `<p class="small">由当前可核查的工程条件计分，权重为本项目定义；不是预印本的活性模型，也不是编辑率或成功概率。</p><div class="table-scroll"><table class="score-table"><thead><tr><th>项目</th><th>得分 / 上限</th><th>依据</th></tr></thead><tbody>${score.components.map(c=>`<tr><td>${esc(c.label)}</td><td>${c.points} / ${c.max}</td><td>${esc(c.reason)}</td></tr>`).join('')}</tbody></table></div><p class="small">项目合计 ${score.rawTotal} 分；当前匹配状态上限 ${score.ceiling} 分；最终 ${score.total} / 100。${score.capped?'已应用匹配状态上限。':''} ${score.provisional?'当前为 BLAST 前暂定分。':''}GC 已按输入范围筛选，不另假定某个 GC 值为最优。2A、目标 RNA 丰度及 RNA 结构未计分。</p>`;
  }
  function rejectionHTML(c) {
    return `<details class="rejected-window"><summary><span><strong>目标窗口 ${c.targetStart}–${c.targetEnd}</strong><span class="small"> · ${c.targetLength} nt · 目标臂 ${c.left}/${c.right} nt</span><span class="rejection-reasons">${c.reasons.map(r=>`<span>${esc(r.message)}</span>`).join('')}</span></span></summary><p class="small">未通过序列规则，未进行 BLAST，也未计算推荐评分。</p>${c.targetDNA?`<p class="sequence-title">原始目标窗口 · 5′→3′</p><div class="sequence">${sequenceHTML(c.targetDNA,{highlights:[{start:c.left,end:c.left+3,kind:'motif',label:'目标中心基序'}]})}</div>`:''}${c.sensorDNA?`<p class="sequence-title">未通过筛选的诊断感知区 · 5′→3′</p><div class="sequence">${sequenceHTML(c.sensorDNA,{highlights:[{start:c.stopStart-1,end:c.stopStart+2,kind:'gate',label:'中央 TAG'}]})}</div>`:'<p class="small">该窗口未完成有效感知区构建。</p>'}</details>`;
  }
  const regionLabels={CDS:'CDS（含终止密码子）','5UTR':'5′ UTR','3UTR':'3′ UTR',CDS_boundary:'跨 CDS / UTR 边界',unannotated:'未确认',upstream_CDS_boundary_uncertain:'CDS 上游 · 起点完整性未确认',downstream_CDS_boundary_uncertain:'CDS 下游 · 终点完整性未确认'};
  function structureDetailsHTML(c,table){
    const s=c.structure,t=s.targetContext;
    const pct=p=>Number.isFinite(p)?(p*100).toFixed(1)+'%':'未计算';
    const signed=x=>Number.isFinite(x)?(x>0?'+':'')+x:'未计算';
    let html=`<p class="small">ViennaRNA ${esc(s.version)} · ${s.temperatureC} °C · 目标上下文：输入 ${t.inputStart}–${t.inputEnd}。开放代价为强制中心区段未配对的系综自由能增量；目标约束范围 ${t.openingInputStart}–${t.openingInputEnd}，感知侧采用实际插入片段（含所选上下游元件）。目标中心平均未配对概率 ${pct(t.centralMeanUnpairedProbability)}，不等于整段同时开放概率。</p>`;
    if(s.comparison){
      const p=s.comparison;
      const labels={frontier:'结构比较保留',dominated:'有同组候选在三项结构指标上占优',insufficient_comparators:'同组候选不足，未判定结构优劣',not_compared:'未纳入结构比较'};
      html+=`<p class="structure-comparison"><strong>${labels[p.status]||'结构比较未确认'}</strong>${p.groupSize?' · 同组 '+p.groupSize+' 条':''}${p.dominatedBy?.length?' · 对照 '+p.dominatedBy.slice(0,4).map(esc).join('、')+(p.dominatedBy.length>4?' 等':''):''}</p><p class="small">仅比较风险同档、长度与上下文一致的候选；对照需两侧开放代价均不高、中心对位不少，且至少一项改善。比较标签不另加分。</p>`;
    }
    if(s.localSwitch){
      const labels={self:'与自身配对',unpaired:'未配对',intended_target:'目标预期对位',alternative_target:'目标其他位置'};
      html+=`<details><summary>开关附近结构对照 · 逐位数据 ${s.localSwitch.length} nt</summary>${table(['感知位置 / 距开关','目标输入位置 / 碱基','单链核心未配对概率','单链插入片段配对位置','共同折叠核心 / 完整片段'],s.localSwitch.map(p=>[`${p.sensorPosition} / ${signed(p.relativeToEdit)}${p.switch?' · 开关':''}`,`${p.targetInputPosition??'—'} / ${p.targetBase||'—'}`,pct(p.freeSensor.unpairedProbability),p.freeInsert.selfPartnerPositionInMFE??'未配对',`${labels[p.boundCore.state]} / ${p.boundInsert?labels[p.boundInsert.state]:'未计算'}`]))}</details>`;
    }
    if(s.stageComparison){
      const stages={gate_only:'仅引入 TAG · 修复前诊断',final_sensor:'密码子修复后的感知区',assembled_insert:'拼接上下游元件后'};
      html+=`<details><summary>修复与上下游元件对结构的影响</summary>${table(['阶段','长度 / nt','单链 MFE / kcal/mol','中心开放代价 / kcal/mol','含目标上下文的预期对位'],s.stageComparison.map(f=>[stages[f.stage],f.sequence.length,f.mfe,f.centralOpeningEnergyKcalMol,f.boundContext?.status==='completed'?`${f.boundContext.expectedCentralPairsInMFE} / ${f.boundContext.centralPositionsExceptSwitch}`:'未计算']))}<p class="small">相同目标上下文、相同编辑中心；修复前诊断保留同样元件并撤销额外密码子修复，可能含额外终止，不能用于克隆。修复使中心开放代价变化 ${signed(s.stageEffects.repairs.centralOpeningEnergyDelta)} kcal/mol、预期对位变化 ${signed(s.stageEffects.repairs.expectedCentralPairsDelta)}；上下游拼接分别变化 ${signed(s.stageEffects.assembly.centralOpeningEnergyDelta)} kcal/mol、${signed(s.stageEffects.assembly.expectedCentralPairsDelta)} 个对位。不同长度的整链 MFE 不直接用于判定优劣。</p></details>`;
    }
    const folds=[['游离感知区',s.sensor],...(s.insert?[['含所选上下游元件的插入片段',s.insert]]:[]),['目标局部上下文',t],['核心 & 孤立目标窗口',s.cofold],...(s.contextCofold?[['核心 & 目标上下文',s.contextCofold]]:[]),...(s.insert&&s.assemblyContextCofold?[['插入片段 & 目标上下文',s.assemblyContextCofold]]:[])];
    html+=`<details><summary>折叠结构与自由能</summary>${folds.map(([label,f])=>f.status&&f.status!=='completed'?`<p class="small">${label}：未计算，长度超限。</p>`:`<p class="small">${label} · MFE ${f.mfe} kcal/mol</p><pre class="alignment">${esc(f.dotBracket)}</pre>`).join('')}</details>`;
    if(s.homodimer)html+=`<p class="small">同源二聚体：${s.homodimer.status==='completed'?'计算完成':'未完成'} · MFE 差 ${esc(s.homodimer.formationMFEDelta??'未知')} kcal/mol；未建模浓度，不换算二聚比例。</p>`;
    html+='<p class="small">括号表示配对、点表示未配对，& 分隔两条 RNA。采用线性局部模型，无 ADAR 专用 A:C 参数；不含蛋白、核糖体、共定位与环状拓扑。结构评分采用未标定工程规则。</p>';
    return html;
  }
  function analysisTable(heads,rows){
    return `<div class="table-scroll"><table><thead><tr>${heads.map(h=>`<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.map(row=>`<tr>${row.map(v=>`<td>${esc(v??'—')}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  }
  function assessmentOverviewHTML(c){
    const s=c.structure,ready=s?.status==='completed',b=ready?s.assemblyContextCofold:null;
    const tc=c.sequenceAudit?.translationCheck,ev=c.recommendationScore?.backgroundEvidence;
    const number=n=>Number.isFinite(n)?n.toFixed(1):'未计算';
    const stem=x=>x?`${x.leftRun} / ${x.rightRun} nt`:'未计算';
    const bypass=c.sequenceAudit?.alternativeStarts?.filter(p=>p.outputFrameBypassPotential).length;
    const outputKnown=tc&&[tc.frameIntact,tc.onlyCentralSwitchStop,tc.editedInsertHasNoInFrameStops].every(v=>typeof v==='boolean');
    const outputOK=outputKnown&&tc.frameIntact&&tc.onlyCentralSwitchStop&&tc.editedInsertHasNoInFrameStops;
    let html=`<div class="assessment-overview"><section><h4>目标结合</h4><strong>${b?.status==='completed'?`${b.expectedCentralPairsInMFE} / ${b.centralPositionsExceptSwitch}`:'未计算'}<small>中心预期对位</small></strong><dl><div><dt>目标开放代价</dt><dd>${number(ready?s.targetContext?.centralOpeningEnergyKcalMol:null)}</dd></div><div><dt>感知开放代价</dt><dd>${number(ready?(s.insert||s.sensor)?.centralOpeningEnergyKcalMol:null)}</dd></div></dl><p>kcal/mol · 开放代价越低，模型中越易露出</p></section><section><h4>背景线索</h4><strong>${bypass===undefined?'未核查':bypass+' 处'}<small>潜在绕过起始</small></strong><dl><div><dt>自身双侧茎</dt><dd>${stem(ev?.monomer)}</dd></div><div><dt>分子间双侧茎</dt><dd>${stem(ev?.dimer)}</dd></div></dl><p>绕过起始：下游可延伸至输出边界的同框 AUG</p></section><section><h4>输出通路</h4><strong class="${outputKnown&&!outputOK?'assessment-review':''}">${outputKnown?outputOK?'编辑后可读通':'需核查':'未核查'}</strong><dl><div><dt>未编辑</dt><dd>${!outputKnown?'未核查':tc.onlyCentralSwitchStop?'仅中央 UAG 终止':'终止位点需核查'}</dd></div><div><dt>插入片段阅读框</dt><dd>${!outputKnown?'未核查':tc.frameIntact?'完整':'需核查'}</dd></div></dl><p>检查范围：感知区及所选上下游元件</p></section></div>`;
    if(ready&&s.localSwitch?.length){
      const strip=(label,target=false)=>`<div class="binding-row"><span>${label}</span><div class="binding-bases">${s.localSwitch.map(p=>{
        const state=p.boundInsert?.state,kind=p.switch?'gate':state==='intended_target'?'paired':state?'other':'unknown';
        const description=p.switch?'编辑开关':state==='intended_target'?'形成预期对位':state?'未形成预期对位':'未计算';
        return `<span class="binding-base binding-${kind}" title="${esc(`感知 ${p.sensorPosition} · 输入 ${p.targetInputPosition??'缺口'} · ${description}`)}">${esc(target?(p.targetBase||'–'):p.base)}</span>`;
      }).join('')}</div></div>`;
      html+=`<div class="binding-map"><div class="assessment-map-heading"><strong>中心配对图</strong><span>开关两侧各最多 10 nt · 开关 A 不计标准配对</span></div>${strip('感知 5′→3′')}${strip('目标 3′→5′',true)}<div class="binding-legend"><span><i class="binding-paired"></i>预期对位</span><span><i class="binding-gate"></i>编辑开关</span><span><i class="binding-other"></i>未形成预期对位</span><span><i class="binding-unknown"></i>未计算</span></div></div>`;
    }
    return html;
  }
  function pairingDetailsHTML(c,annotation){
    const a=c.sequenceAudit,coverage=c.transcriptCoverage,regions=c.targetRegions||[];
    let html=`<section class="assessment-section"><h4>完整序列配对</h4><pre class="alignment">感知 5′ ${esc(c.alignment.sensor)} 3′\n        ${esc(c.alignment.markers)}\n目标 3′ ${esc(c.alignment.target)} 5′</pre><p class="small">| 互补 · × 点错配 · · / - 插入或删除。此图表示序列对应关系；中心图另叠加共同折叠结果。输入坐标均为 1-based。</p>`;
    if(a){
      html+=analysisTable(['感知位置','输入位置','碱基对','非标准配对','距开关 / nt'],a.pairs.map(p=>[p.sensorPosition,p.targetPosition,`${p.sensor} : ${p.target||'—'}`,p.switch?'编辑开关':p.type==='GU'?'GU 配对':p.type==='insertion'?'插入':'错配',p.relativeToEdit]));
      html+=`<details><summary>潜在旁观者 A · 感知 ${a.sensorBystanderA.length} / 目标 ${a.targetBystanderA.length}</summary><p class="small">仅列出除开关外的 A，未预测是否发生编辑。紫色标记旁观者，红色标记开关。</p><p class="sequence-title">感知 DNA · 5′→3′</p><div class="sequence">${sequenceHTML(c.sensorDNA,{highlights:[...a.sensorBystanderA.map(p=>({start:p.sensorPosition-1,end:p.sensorPosition,kind:'bystander',label:'潜在旁观者 A'})),...finalHighlights(c)]})}</div><p class="sequence-title">目标 DNA · 5′→3′</p><div class="sequence">${sequenceHTML(c.targetDNA,{highlights:a.targetBystanderA.map(p=>({start:p.targetPosition-c.targetStart,end:p.targetPosition-c.targetStart+1,kind:'bystander',label:'潜在旁观者 A'}))})}</div>${analysisTable(['链','位置','5′ 邻域','对位碱基','距开关 / nt'],[...a.sensorBystanderA.map(p=>['感知',p.sensorPosition,p.context+(p.contextComplete?'':'（边界）'),p.target,p.relativeToEdit]),...a.targetBystanderA.map(p=>['目标',p.targetPosition,p.context+(p.contextComplete?'':'（边界）'),p.sensor,p.relativeToEdit])])}</details>`;
    }
    html+='</section><section class="assessment-section"><h4>参考转录本覆盖</h4>';
    if(coverage?.gene){
      html+=`<p class="small">精确目标窗口覆盖 <strong>${coverage.exactWindowTranscripts} / ${coverage.totalGeneTranscripts}</strong> 条同基因转录本。</p>${analysisTable(['转录本','窗口 / nt','区域'],regions.slice(0,15).map(r=>[r.transcript,`${r.start}–${r.end}`,regionLabels[r.type]||r.type]))}`;
      if(regions.length>15)html+=`<p class="small">显示前 15 / ${regions.length} 条。</p>`;
      if(coverage.notExactWindowTranscripts.length)html+=`<details><summary>未确认精确窗口 · ${coverage.notExactWindowTranscripts.length} 条</summary><p class="small transcript-ids">${coverage.notExactWindowTranscripts.map(esc).join(' · ')}</p></details>`;
    }else html+='<p class="small">宿主目标归属未确认，覆盖比例未计算；目标结合按输入评估，全部宿主配对命中计入风险。</p>';
    html+=`<p class="small">${annotation.status==='ready'?'区域采用同版本 Ensembl GTF 注释。':'CDS/UTR 注释未确认。'}覆盖只计精确窗口；注释不代表实际表达，区域不另加分。</p></section><section class="assessment-section"><h4>反向互补 DNA · 5′→3′</h4><div class="sequence">${esc(c.reverseStrandDNA)}</div></section>`;
    return html;
  }
  function translationDetailsHTML(c){
    const a=c.sequenceAudit,tc=a?.translationCheck;
    const segments={upstreamStart:'Kozak＋ATG',sensor:'感知区',upstream2a:'上游 2A',downstream2a:'下游 2A',junction:'连接处'};
    const policyNames={downstream_atg:'修复 UAG 下游同框 ATG 与两侧额外同框终止；保留上游 ATG。',all_atg:'修复感知区全部同框 ATG 与额外终止。',stops_only:'仅修复额外同框终止，保留 ATG。',strict_no_start_repair:'严格筛选，不执行 ATG 修复。'};
    const insert=c.assembly;
    let html=`<section class="assessment-section"><h4>${insert?'插入片段':'感知区'}翻译</h4><div class="translation-comparison"><div><span>未编辑</span><code>${esc(insert?.proteinBefore??c.proteinBefore)}</code></div><div><span>编辑后</span><code>${esc(insert?.proteinAfter??c.proteinAfter)}</code></div></div><p class="small">* 表示终止；其后仅作同框密码子核查。开关 UAG 的 A 编辑为 I 后按 G 解码。${insert?.upstreamStart==='kozak_atg'?'从第 7 位 ATG 翻译，前 6 nt Kozak 上下文不计入肽链。':''}</p></section>`;
    if(!a)return html+'<p class="small">起始与终止位点未核查。</p>';
    html+=`<section class="assessment-section"><h4>起始位点 · ${a.alternativeStarts.length} 处 AUG</h4><p class="small">${esc(policyNames[tc?.atgPolicy]||'修复策略未记录。')}以下按各 AUG 自身阅读框查找下一终止；Kozak 仅检查 −3 嘌呤与 +4 G。</p>`;
    if(a.alternativeStarts.length)html+=analysisTable(['插入位置 / 来源','阅读框 / 开关侧','−3 / +4','Kozak 线索','后续路径'],a.alternativeStarts.map(p=>[`${p.insertPosition} · ${segments[p.segmentRole]||'未记录'}`,`${p.frame} · ${p.relativeToGate==='upstream'?'上游':'下游'}`,`${p.minus3||'?'} / ${p.plus4||'?'}`,{both_key_bases:'两个关键位点',one_key_base:'一个关键位点',neither_key_base:'均不满足',boundary_unknown:'侧翼不完整'}[p.kozakSupport],p.nextStop?`${p.nextStop.codon} @ ${p.nextStop.insertPosition}`:p.reachesInsertBoundaryWithoutStop?'延伸至片段边界'+(p.outputFrameBypassPotential?'（与输出同框，需核查）':''):'未计算']));
    else html+='<p class="small">片段内未检出 AUG。</p>';
    html+='</section>';
    if(a.stopCodons?.length)html+=`<details><summary>三框终止密码子 · ${a.stopCodons.length} 处</summary>${analysisTable(['插入位置','密码子','阅读框','处理 / 来源'],a.stopCodons.map(p=>[p.insertPosition,p.codon,p.frame,p.gate?'保留中央开关':(p.frame===1?'额外同框终止，需核查':'保留异框终止')+' · '+(segments[p.segmentRole]||'未记录')]))}<p class="small">异框终止保留，不按主阅读框修复。</p></details>`;
    if(c.repairs.some(r=>r.type==='start'))html+='<p class="small">ATG→ATC 不能排除低效率的非 AUG 起始；起始核查也未覆盖全载体重起始与终止读穿。</p>';
    return html;
  }
  function analysisHTML(c,annotation={}){
    return `<div class="assessment-content">${assessmentOverviewHTML(c)}<div class="assessment-details"><details><summary>完整配对与转录本覆盖</summary>${pairingDetailsHTML(c,annotation)}</details><details><summary>翻译与起始位点</summary>${translationDetailsHTML(c)}</details><details><summary>结构计算与设计对照</summary>${c.structure?.status==='completed'?structureDetailsHTML(c,analysisTable):'<p class="small">结构计算未完成，相关评分保留未知区间。</p>'}</details></div><p class="assessment-footnote">以上为工程评估，不代表实际编辑率、背景量或高表达；未核查完整载体与输出 CDS。</p></div>`;
  }
  function packMapIntervals(features){
    const ends=[];
    return features.map(f=>({...f})).sort((a,b)=>a.start-b.start||a.end-b.end||a.rank-b.rank).map(f=>{
      let lane=ends.findIndex(end=>end<f.start);if(lane<0)lane=ends.length;
      ends[lane]=f.end;return {...f,lane};
    });
  }
  function targetMapModel(report,state={}){
    const sequence=report.input.alphabet==='RNA'?report.input.sequence.replace(/T/g,'U'):report.input.sequence,n=sequence.length;
    const features=packMapIntervals(report.candidates.flatMap((c,index)=>{
      if(!Number.isInteger(c.targetStart)||!Number.isInteger(c.targetEnd)||c.targetStart<1||c.targetEnd>n||c.targetEnd<c.targetStart)return [];
      const mapped=c.sensorToTarget?.[c.editPosition-1];
      let edit=Array.isArray(c.sensorToTarget)?Number.isInteger(mapped)?c.targetStart+mapped:null:c.targetOppositeEdit;
      if(!Number.isInteger(edit)||edit<c.targetStart||edit>c.targetEnd)edit=null;
      return [{id:c.id,rank:c.rank??index+1,start:c.targetStart,end:c.targetEnd,edit,color:index%8,score:c.recommendationScore?.total??null}];
    }));
    const selected=features.find(f=>f.id===state.selectedId)||features.find(f=>f.id===report.candidates[0]?.id)||null;
    const span=Math.min(n,Number.isInteger(state.span)&&state.span>0?state.span:120);
    const start=Math.max(1,Math.min(Number.isInteger(state.start)?state.start:1,n-span+1)),end=start+span-1;
    const rows=[];
    for(let a=start;a<=end;a+=60){
      const b=Math.min(a+59,end);
      const segments=packMapIntervals(features.filter(f=>f.start<=b&&f.end>=a).map(f=>({...f,targetStart:f.start,targetEnd:f.end,
        clippedLeft:f.start<a,clippedRight:f.end>b,start:Math.max(a,f.start),end:Math.min(b,f.end)})));
      rows.push({start:a,end:b,sequence:sequence.slice(a-1,b),segments,lanes:segments.reduce((max,f)=>Math.max(max,f.lane+1),0)});
    }
    return {sequenceLength:n,features,selected,start,end,span,rows,lanes:features.reduce((max,f)=>Math.max(max,f.lane+1),0)};
  }
  function mapFeatureHTML(f,x1,x2,y,selected){
    const h=18,w=Math.max(0.5,x2-x1),head=Math.min(6,w/2),x=x1;
    const d=f.clippedLeft?`M${x},${y}H${x+w}V${y+h}H${x}Z`:`M${x},${y+h/2}L${x+head},${y}H${x+w}V${y+h}H${x+head}Z`;
    const label=`#${f.rank} · ${f.id} · 输入 ${f.targetStart??f.start}–${f.targetEnd??f.end} · 开关对位 ${f.edit??'未确认'} · 评分 ${f.score??'待评估'}`;
    const shown=w>=68?f.id:w>=26?'#'+f.rank:'';
    return `<g class="map-feature map-color-${f.color}${selected?' is-selected':''}" data-map-candidate="${esc(f.id)}" role="button" tabindex="0" aria-pressed="${selected}" aria-label="${esc(label)}"><title>${esc(label)}</title><rect class="map-hit" x="${Math.max(0,x-Math.max(0,(12-w)/2))}" y="${y-3}" width="${Math.max(12,w)}" height="24"/><path class="map-feature-shape" d="${d}"/>${shown?`<text class="map-feature-label" x="${x+w/2+head/3}" y="${y+12}" text-anchor="middle">${esc(shown)}</text>`:''}</g>`;
  }
  function targetMapHTML(report,state={}){
    const m=targetMapModel(report,state),n=m.sequenceLength,selected=m.selected,range=report.settings?.designRange;
    const x=pos=>56+984*pos/n,h=62+m.lanes*25;
    const ticks=Array.from(new Set(Array.from({length:7},(_,i)=>i===0?1:Math.max(1,Math.round(n*i/6)))));
    const overview=`<svg class="map-overview-svg" viewBox="0 0 1100 ${h}" role="group" aria-label="全长输入序列的全部候选位置">${range?`<rect class="map-design-range" x="${x(range.start-1)}" y="28" width="${x(range.end)-x(range.start-1)}" height="${h-34}"><title>设计区间 ${range.start}–${range.end}，含两端</title></rect>`:''}<rect class="map-view-window" x="${x(m.start-1)}" y="31" width="${x(m.end)-x(m.start-1)}" height="${h-38}"/>${ticks.map(t=>`<path class="map-grid" d="M${x(t-1)},28V${h-6}"/><text class="map-tick" x="${x(t-1)}" y="19" text-anchor="middle">${t.toLocaleString()}</text>`).join('')}<path class="map-backbone" d="M56,35H1040l-6,-4m6,4l-6,4"/><text class="map-direction" x="22" y="39">5′</text><text class="map-direction" x="1060" y="39">3′</text>${m.features.map(f=>{
      const y=49+f.lane*25;
      return mapFeatureHTML(f,x(f.start-1),x(f.end),y,f.id===selected?.id)+(f.edit!==null?`<path class="map-edit-tick" d="M${x(f.edit-.5)},${y-2}v22"/>`:'');
    }).join('')}</svg>`;
    const cell=i=>80+i*15.5+Math.floor(i/10)*7;
    let y=0;
    const detail=m.rows.map(row=>{
      const baseY=y+34,trackY=y+50;
      const bases=[...row.sequence].map((base,i)=>{
        const coordinate=row.start+i,inside=selected&&coordinate>=selected.start&&coordinate<=selected.end,edit=coordinate===selected?.edit;
        return `${inside?`<rect class="map-base-cover${edit?' map-base-edit':''}" x="${cell(i)-7}" y="${baseY-13}" width="14" height="19"/>`:''}<text class="map-base${edit?' map-base-edit-letter':''}" x="${cell(i)}" y="${baseY}" text-anchor="middle"><title>输入 ${coordinate} · ${base}${edit?' · 开关对位':''}</title>${esc(base)}</text>`;
      }).join('');
      const result=`${Array.from({length:Math.ceil(row.sequence.length/10)},(_,i)=>`<text class="map-tick" x="${cell(i*10)}" y="${y+12}" text-anchor="middle">${row.start+i*10}</text>`).join('')}<text class="map-row-label" x="18" y="${baseY}">${row.start}</text>${bases}<text class="map-row-label" x="1082" y="${baseY}" text-anchor="end">${row.end}</text>${row.segments.map(f=>{
        const i=f.start-row.start,j=f.end-row.start,fy=trackY+f.lane*23;
        return mapFeatureHTML(f,cell(i)-7,cell(j)+7,fy,f.id===selected?.id)+(f.edit!==null&&f.edit>=row.start&&f.edit<=row.end?`<path class="map-edit-tick" d="M${cell(f.edit-row.start)},${fy-2}v22"/>`:'');
      }).join('')}`;
      y+=60+row.lanes*23;return result;
    }).join('');
    return `<div class="target-map-heading"><h3>输入序列与感知位点</h3><span>${n.toLocaleString()} nt${range?` · 设计区间 ${range.start}–${range.end}`:''} · 全部 ${m.features.length.toLocaleString()} 条候选</span></div><div class="map-overview-scroll">${overview}</div><div class="target-map-toolbar"><div><strong>${selected?esc(selected.id):'输入序列'}</strong>${selected?`<span>覆盖 ${selected.start}–${selected.end} · 开关对位 ${selected.edit??'未确认'}</span>`:''}</div><div class="map-navigation"><button type="button" data-map-page="-1" aria-label="上一段输入序列" ${m.start===1?'disabled':''}>←</button><span>${m.start.toLocaleString()}–${m.end.toLocaleString()} nt</span><button type="button" data-map-page="1" aria-label="下一段输入序列" ${m.end===n?'disabled':''}>→</button>${selected?`<button type="button" class="map-open-candidate" data-map-open="${esc(selected.id)}">查看候选 #${selected.rank}</button>`:''}</div></div><div class="map-sequence-scroll"><svg class="map-sequence-svg" viewBox="0 0 1100 ${y}" role="group" aria-label="输入序列 ${m.start} 到 ${m.end} 位及候选覆盖区">${detail}</svg></div><p class="target-map-legend">输入链 5′→3′ · 色条左箭头：反向互补的感知链方向 · 红线：开关在输入上的对位 · 坐标从 1 起算</p>`;
  }
  const api={sequenceHTML,finalHighlights,traceHTML,scoreHTML,rejectionHTML,analysisHTML,targetMapModel,targetMapHTML};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
  else root.RadarView=api;
})(typeof globalThis!=='undefined'?globalThis:this);
