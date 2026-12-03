(function (root) {
  'use strict';
  const VERSION = '1.14.0';
  const SCORING = Object.freeze({ version: 'engineering-v1', name: '推荐评分（工程规则）', range: [0, 100],
    weightsOrigin: 'project_defined_not_a_published_activity_model', activityPrediction: false,
    weights: { genomic: 60, modifications: 15, centralDuplex: 10, repeats: 10, motif: 5 },
    ceilings: { multiple_genomic_loci: 59, target_not_confirmed: 39, no_genomic_hit: 39, hit_limit_reached: 19, short_sensor_not_assessed: 19, not_checked: 39 },
    description: '基因组唯一定位与目标确认占 60 分；其余 40 分衡量序列工程条件。多位点最高 59 分，定位未确认/无命中最高 39 分，结果不完整/窗口不适用最高 19 分。分数不是编辑效率、成功概率或 RNA 特异性预测；长度达到中心配对条件后不额外加分。' });
  // Off-target risk tiers (0-100). Low risk is strictly below `medium`; high is at or above `high`.
  // Every eligibility, specificity, and display rule reads these values.
  const RNA_RISK_THRESHOLDS = Object.freeze({ medium: 50, high: 80 });
  const RNA_SCORING = Object.freeze({version:'rna-composite-v5',name:'综合工程评分',range:[0,100],
    weightsOrigin:'project_defined_not_a_published_activity_model',activityPrediction:false,leakagePrediction:false,
    rawWeights:{rnaOffTarget:35,targetBinding:25,selfStructure:10,background:7,output:3,repeats:5},
    weights:{rnaOffTarget:35/85*100,targetBinding:25/85*100,selfStructure:10/85*100,background:7/85*100,output:3/85*100,repeats:5/85*100},rawMaximum:85,ceilings:{},
    openingScaleKcalMol:10,missingEvidence:'bounded_interval_no_imputation_no_renormalization',structureIncluded:true,
    ranking:'conservative_lower_bound_then_existing_tiebreaks',
    description:'移除实测 ON/OFF 评分；保留脱靶35、目标结合25、自身可及性10、低背景线索7、输出通路3、重复负担5的原始相对权重，合计85，统一乘100/85转为百分制。结构指标是未标定的工程代理；10 kcal/mol 开放代价尺度为项目规则。未知结构项目形成分数区间，不补为良好，不按已知项目重新归一化。默认按区间下界排序；低风险资格仍独立于综合分。目标结合按输入评估；宿主脱靶不要求参考库确认目标，未确认时全部宿主配对计入风险。'});
  const TWO_A_SOURCE = '10.1371/journal.pone.0018556';
  const KOZAK_START = Object.freeze({dna:'GCCACCATG',contextLength:6,startPosition:7});
  // Kim et al., Methods forward oligos: remove cloning overhangs and the initial GSG.
  const TWO_A_LIBRARY = Object.freeze(Object.fromEntries(Object.entries({
    P2A: ['ATNFSLLKQAGDVEENPGP', 'GCTACTAACTTCAGCCTGCTGAAGCAGGCTGGAGACGTGGAGGAGAACCCTGGACCT'],
    T2A: ['EGRGSLLTCGDVEENPGP', 'GAGGGCAGAGGAAGTCTGCTAACATGCGGTGACGTCGAGGAGAATCCTGGACCT'],
    E2A: ['QCTNYALLKLAGDVESNPGP', 'CAGTGTACTAATTATGCTCTCTTGAAATTGGCTGGAGATGTTGAGAGCAACCCTGGACCT'],
    F2A: ['VKQTLNFDLLKLAGDVESNPGP', 'GTGAAACAGACTTTGAATTTTGACCTTCTCAAGTTGGCGGGAGACGTGGAGTCCAACCCTGGACCT']
  }).map(([name, [peptide, dna]]) => [name, Object.freeze({ peptide, dna, source: TWO_A_SOURCE })])));
  const DESIGN_SOURCE = '10.64898/2026.04.16.719097';
  const REPAIRS = { ATG: 'ATC', TAG: 'TAC', TAA: 'TAC', TGA: 'TCA' };
  const CODON_RULES = Object.freeze({version:'codon-repair-v2',source:'10.64898/2026.04.16.719097',
    directionalRuleOrigin:'project_engineering_policy_not_a_published_validated_optimum',
    atgPolicies:{downstream_atg:'修复 UAG 下游同框 ATG',all_atg:'全部同框 ATG 修复（论文复现）',stops_only:'ATG 全部保留并标注'},
    stopPolicy:'repair_extra_in_frame_stops_on_both_sides_preserve_central_TAG_and_out_of_frame_stops',
    repairedStart:'ATG→ATC removes AUG but does not exclude non-AUG initiation',activityPrediction:false});
  const repairATG = (position, gate, policy) => policy === 'all_atg' || policy === 'downstream_atg' && position > gate;
  function repairReason(codon, position, gate, policy) {
    if (codon !== 'ATG') return position < gate ? '避免上游提前终止，保留核糖体到达中央开关的同框路径。' : '避免开关编辑后在下游再次同框终止。';
    return policy === 'downstream_atg' ? '下游同框 AUG 可能绕过 UAG 起始；按定向工程策略移除该 AUG。' : '按 ADAR-Sense 论文复现策略处理额外同框 ATG。';
  }
  const COMP = { A: 'T', C: 'G', G: 'C', T: 'A' };
  const STOPS = new Set(['TAA', 'TAG', 'TGA']);
  const TABLE = 'FFLLSSSSYY**CC*WLLLLPPPPHHQQRRRRIIIMTTTTNNKKSSRRVVVVAAAADDEEGGGG';
  const BASES = 'TCAG';
  const rc = s => [...s].reverse().map(b => COMP[b]).join('');
  const gc = s => [...s].filter(b => b === 'G' || b === 'C').length / s.length;
  const translate = s => {
    let out = '';
    for (let i = 0; i + 2 < s.length; i += 3) {
      out += TABLE[BASES.indexOf(s[i]) * 16 + BASES.indexOf(s[i + 1]) * 4 + BASES.indexOf(s[i + 2])];
    }
    return out;
  };
  function normalizeMirnaSites(value) {
    if (value === undefined || value === null || value === '') return [];
    if (!Array.isArray(value) || value.length > 12) throw new Error('NOT 模式最多添加 12 个 miRNA 结合位点。');
    return value.map((site, i) => {
      if (typeof site !== 'string') throw new Error(`miRNA 结合位点 ${i + 1} 必须是 DNA 序列。`);
      const sequence = site.replace(/\s/g, '').toUpperCase().replace(/U/g, 'T');
      if (!sequence || !/^[ACGT]+$/.test(sequence) || sequence.length < 16 || sequence.length > 200) throw new Error(`miRNA 结合位点 ${i + 1} 必须是 16–200 nt 的 A/C/G/T 序列。`);
      return sequence;
    });
  }
  function normalizeAssembly(value = {}) {
    if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).some(k => !['upstream2a', 'downstream2a', 'linker', 'upstreamStart', 'logicMode', 'mirnaSites', 'mirnaSpacer'].includes(k))) throw new Error('拼接设置须为对象，仅支持上下游 2A、linker、upstreamStart、logicMode、mirnaSites、mirnaSpacer。');
    const a = { upstream2a: 'none', downstream2a: 'none', linker: 'GSG', upstreamStart:'none', logicMode:'single', mirnaSites:[], mirnaSpacer:'', ...value };
    if (a.mirnaSites === undefined || a.mirnaSites === null) a.mirnaSites = [];
    if (a.mirnaSpacer === undefined || a.mirnaSpacer === null) a.mirnaSpacer = '';
    if (![a.upstream2a, a.downstream2a].every(n => n === 'none' || Object.hasOwn(TWO_A_LIBRARY, n))) throw new Error('上下游 2A 请选择 none、P2A、T2A、E2A 或 F2A。');
    if (!['GSG', ''].includes(a.linker)) throw new Error('2A 连接肽请选择 GSG 或空字符串。');
    if (!['none','kozak_atg'].includes(a.upstreamStart)) throw new Error('上游起始请选择 none 或 kozak_atg。');
    if (!['single','and','not'].includes(a.logicMode)) throw new Error('逻辑构型须为 single、and 或 not。');
    a.mirnaSites = normalizeMirnaSites(a.mirnaSites);
    if (typeof a.mirnaSpacer !== 'string' || !/^[ACGT]*$/i.test(a.mirnaSpacer)) throw new Error('miRNA 位点间隔只能包含 A/C/G/T。');
    a.mirnaSpacer = a.mirnaSpacer.toUpperCase();
    if (a.mirnaSpacer.length > 60) throw new Error('miRNA 位点间隔最多 60 nt。');
    if (a.logicMode !== 'not' && a.mirnaSites.length) throw new Error('miRNA 结合位点只能在 NOT 构型中使用。');
    if (a.logicMode !== 'not' && a.mirnaSpacer) throw new Error('miRNA 位点间隔只能在 NOT 构型中使用。');
    return a;
  }
  function assembleInsert(c, settings) {
    const segments = [];
    const utrSegments = [];
    let dna = '', utrDNA = '';
    function add(role, name, sequence, extra = {}) {
      segments.push({ role, name, start: dna.length + 1, end: dna.length + sequence.length, dna: sequence, ...extra });
      dna += sequence;
    }
    function add2a(role, name) {
      if (name === 'none') return;
      const entry = TWO_A_LIBRARY[name];
      const sequence = (settings.linker === 'GSG' ? 'GGAAGCGGA' : '') + entry.dna;
      add(role, name, sequence, { linker: settings.linker, peptide: (settings.linker || '') + entry.peptide, source: entry.source,
        skipAfterBase: dna.length + sequence.length - 3, downstreamProStart: dna.length + sequence.length - 2 });
    }
    if(settings.upstreamStart==='kozak_atg')add('upstreamStart','Kozak＋ATG',KOZAK_START.dna,{startPosition:KOZAK_START.startPosition,contextLength:KOZAK_START.contextLength});
    add2a('upstream2a', settings.upstream2a);
    const sensorStart = dna.length + 1;
    add('sensor', 'RADAR', c.sensorDNA);
    const sensorEnd = dna.length;
    add2a('downstream2a', settings.downstream2a);
    if (settings.logicMode === 'not') {
      settings.mirnaSites.forEach((site, i) => {
        if (i && settings.mirnaSpacer) { utrSegments.push({ role:'utrSpacer', name:`miRNA 位点间隔 ${i}`, start:utrDNA.length + 1, end:utrDNA.length + settings.mirnaSpacer.length, dna:settings.mirnaSpacer, index:i }); utrDNA += settings.mirnaSpacer; }
        utrSegments.push({ role:'mirnaSite', name:`miRNA 结合位点 ${i + 1}`, start:utrDNA.length + 1, end:utrDNA.length + site.length, dna:site, index:i + 1, utr:true });
        utrDNA += site;
      });
    }
    const editPosition = sensorStart + c.editPosition - 1;
    const edited = dna.slice(0, editPosition - 1) + 'G' + dna.slice(editPosition);
    const codingEnd = segments.find(s => s.role === 'mirnaSite' || s.role === 'utrSpacer')?.start - 1 || dna.length;
    const codingStart = settings.upstreamStart === 'kozak_atg' ? KOZAK_START.contextLength : 0;
    return { dna, length: dna.length, sensorStart, sensorEnd, editPosition, stopStart: sensorStart + c.stopStart - 1,
      upstream2a: settings.upstream2a, downstream2a: settings.downstream2a, linker: settings.linker, upstreamStart:settings.upstreamStart,
      logicMode: settings.logicMode || 'single', mirnaSites: settings.mirnaSites || [], mirnaSpacer: settings.mirnaSpacer || '',
      utrDNA, utrLength: utrDNA.length,
      utrSegments,
      codingStart:settings.upstreamStart==='kozak_atg'?KOZAK_START.startPosition:1, codingEnd,
      segments, proteinBefore: translate(dna.slice(codingStart, codingEnd)), proteinAfter: translate(edited.slice(codingStart, codingEnd)),
      scope: 'in_frame_insert_without_vector_junction_validation' };
  }
  function parseSequence(text) {
    const lines = text.replace(/^\uFEFF/, '').trim().split(/\r?\n/);
    const headers = lines.filter(l => l.trim().startsWith('>'));
    if (headers.length > 1) throw new Error('每次请输入一条转录本；不能将多条 FASTA 拼接设计。');
    if (headers.length && !lines[0].startsWith('>')) throw new Error('FASTA 标题必须位于第一行。');
    const raw = lines.filter(l => !l.startsWith('>')).join('').replace(/\s/g, '').toUpperCase();
    if (!raw) throw new Error('请输入目标 RNA 的 5′→3′ 序列。');
    const bad = [...new Set([...raw].filter(b => !'ACGTU'.includes(b)))];
    if (bad.length) throw new Error('不支持的字符：' + bad.join(' ') + '。请移除编号、方向标签及不确定碱基。');
    if (raw.includes('U') && raw.includes('T')) throw new Error('同一条序列同时出现 U 和 T，请确认输入是 RNA 还是 DNA 表示。');
    if (raw.length > 200000) throw new Error('单次最多支持 200,000 nt，请输入目标转录本或选定区域。');
    return { name: headers.length ? headers[0].slice(1).trim() : 'target', sequence: raw.replace(/U/g, 'T'), alphabet: raw.includes('U') ? 'RNA' : 'DNA' };
  }
  function homopolymers(s) {
    const runs = s.match(/(.)\1*/g) || [];
    return { longest: Math.max(0, ...runs.map(r => r.length)), total: runs.filter(r => r.length >= 4).reduce((a, r) => a + r.length, 0) };
  }
  function parseLengths(text) {
    const tokens = String(text).trim().split(/[,，\s]+/).filter(Boolean);
    if (!tokens.length || tokens.some(t => !/^\d+$/.test(t))) throw new Error('长度请输入整数，以逗号分隔。');
    return validateLengths(tokens.map(Number));
  }
  function validateLengths(lengths) {
    if (!Array.isArray(lengths) || !lengths.length || lengths.length > 12 || lengths.some(n => !Number.isInteger(n) || n < 27 || n > 999 || n % 3 !== 0)) {
      throw new Error('每次支持 1–12 种长度；每种须为 27–999 nt 内的 3 的倍数。上限是本地计算限制，不代表生物学最优值。');
    }
    return [...new Set(lengths)];
  }
  function parseCustomElements(text) {
    if (!String(text).trim()) return [];
    return String(text).trim().split(/\r?\n/).filter(l => l.trim()).map((line, i) => {
      const cells = line.trim().split(/[,，\s]+/);
      if (cells.length !== 3 || !/^\d+$/.test(cells[0]) || !/^\d+$/.test(cells[1])) throw new Error(`元件第 ${i + 1} 行须为：0-based 起点, 删除碱基数, DNA 序列。`);
      return { start: Number(cells[0]), deleteCount: Number(cells[1]), sequence: cells[2].toUpperCase() };
    });
  }
  function validateElements(elements, lengths, mode) {
    if (!Array.isArray(elements) || elements.length > 8) throw new Error('自定义元件须为数组，每次最多 8 个。');
    if (elements.length && (mode !== 'adar_sense' || lengths.length !== 1)) throw new Error('自定义元件请在灵活设计模式下使用，并仅选择一种目标窗口长度，避免坐标歧义。');
    const normalized = elements.map(e => {
      if (!e || typeof e !== 'object' || typeof e.sequence !== 'string') throw new Error('自定义元件格式不正确。');
      const sequence = e.sequence.toUpperCase();
      if (!Number.isInteger(e.start) || !Number.isInteger(e.deleteCount) || e.start < 0 || e.deleteCount < 0 || !/^[ACGT]+$/.test(sequence) || sequence.length > 300) throw new Error('元件起点和删除数须为非负整数；每个元件须为 1–300 nt 的 A/C/G/T 序列。');
      if (e.start + e.deleteCount > lengths[0]) throw new Error('元件替换范围超出了目标窗口长度。');
      if ((sequence.length - e.deleteCount) % 3 !== 0) throw new Error('每个元件的插入长度减去删除长度必须为 3 的倍数，以保持中心和下游阅读框。');
      return { start: e.start, deleteCount: e.deleteCount, sequence };
    }).sort((a, b) => a.start - b.start);
    for (let i = 1; i < normalized.length; i++) {
      if (normalized[i].start === normalized[i - 1].start || normalized[i].start < normalized[i - 1].start + normalized[i - 1].deleteCount) throw new Error('元件替换范围不能重叠或使用同一起点。');
    }
    return normalized;
  }
  function compareCandidates(a, b) {
    // Engineering order only: length is a final tie-breaker, never an activity score.
    return (a.motif !== 'CCA') - (b.motif !== 'CCA') || a.repairCount - b.repairCount || a.longestRun - b.longestRun || a.totalRun - b.totalRun || a.targetStart - b.targetStart || a.targetLength - b.targetLength;
  }
  function scoreCandidate(c) {
    if(c.rnaAssessment)return scoreRNACandidate(c);
    const round = n => Math.round(n * 10) / 10;
    const gateChanges = [...c.reverseComplementDNA.slice(c.right, c.right + 3)].filter((b, i) => b !== 'TAG'[i]).length;
    const extraMismatches = Math.max(0, c.mismatchCount - gateChanges);
    const deletedBases = c.targetLength - c.sensorToTarget.filter(i => i !== null).length;
    const indelFraction = Math.min(1, (c.insertedBases + deletedBases) / c.targetLength);
    const status = c.specificity || 'not_checked';
    const mappingPoints = status === 'unique_genomic_locus' ? 60 : status === 'multiple_genomic_loci' ? 20 / (1 + Math.log2(1 + c.additionalLoci)) : 0;
    const components = [
      { key: 'genomic', label: '基因组匹配', max: 60, points: round(mappingPoints), reason: status === 'unique_genomic_locus' ? '感知区只有一个合格位点，且原始目标窗口完整精确定位到同一位点。' : status === 'multiple_genomic_loci' ? `多位点匹配；额外位点 ${c.additionalLoci}。按 20 ÷ [1＋log₂(1＋额外位点数)] 计分，额外位点越多得分越低。` : '尚未获得完整、唯一且对应的目标定位证据，不给匹配分。' },
      { key: 'modifications', label: '额外序列改动', max: 15, points: round(Math.max(0, 15 - 3 * extraMismatches - 15 * indelFraction)), reason: `15 − 3 × ${extraMismatches} 个额外点错配 − 15 × 插入/删除比例 ${(indelFraction * 100).toFixed(1)}%；最低 0 分。必需的中心改造 ${gateChanges} 个碱基不在此扣分。` },
      { key: 'centralDuplex', label: '中心连续配对模板', max: 10, points: round(10 * Math.min(1, c.centralDuplexSpan / 41)), reason: `中心连续模板跨度 ${c.centralDuplexSpan} nt；采用预印本讨论的 41 nt 作工程参考，达到即得 10 分，更长不额外加分。允许设计的点错配，插入/删除会截断跨度；不是普适活性阈值或结构预测。` },
      { key: 'repeats', label: '连续重复负担', max: 10, points: round(Math.max(0, 10 - 2 * Math.max(0, c.longestRun - 3) - 0.5 * c.totalRun)), reason: `10 − 2 × max(0, 最长同聚物 ${c.longestRun} − 3) − 0.5 × ≥4 nt 同聚物累计 ${c.totalRun}；最低 0 分。` },
      { key: 'motif', label: '标准中心基序', max: 5, points: c.motif === 'CCA' ? 5 : 0, reason: c.motif === 'CCA' ? '使用标准 CCA → TGG → TAG 设计路线。' : `${c.motif} 属于扩展探索基序，此项不加分。` }
    ];
    const rawTotal = round(components.reduce((n, item) => n + item.points, 0));
    const model=SCORING;
    const ceiling = model.ceilings[status] ?? 39;
    const total = Math.min(rawTotal, status === 'unique_genomic_locus' ? 100 : ceiling);
    return { version: model.version, total, rawTotal, ceiling: status === 'unique_genomic_locus' ? 100 : ceiling,
      capped: total < rawTotal, components, specificity: status, provisional: status === 'not_checked',
      eligibility: status === 'unique_genomic_locus' ? 'genomic_rule_passed' : 'review_required', activityPrediction: false,
      extraMismatches, gateChanges, deletedBases, indelFraction };
  }
  function scoreRNACandidate(c) {
    const round=n=>Math.round(n*10)/10,a=c.rnaAssessment,risk=a.maxOffTargetRisk;
    const riskValid=Number.isFinite(risk)&&risk>=0&&risk<=100;
    const targetConfirmed=a.targetConfirmed===true&&(a.targetState===undefined||a.targetState==='confirmed');
    const searchComplete=a.complete===true;
    const mappingValid=Array.isArray(c.sensorToTarget)&&c.sensorToTarget.length===c.sensorDNA.length&&
      c.sensorToTarget.every(i=>i===null||Number.isInteger(i)&&i>=0&&i<c.targetDNA.length);
    const mapped=mappingValid?c.sensorToTarget.filter(i=>i!==null):[];
    const sequenceValid=mappingValid&&new Set(mapped).size===mapped.length&&c.targetLength===c.targetDNA.length&&
      /^[ACGT]+$/.test(c.sensorDNA)&&/^[ACGT]+$/.test(c.targetDNA)&&Number.isInteger(c.stopStart)&&c.stopStart>=1&&
      c.stopStart+2<=c.sensorDNA.length&&c.sensorDNA.slice(c.stopStart-1,c.stopStart+2)==='TAG';
    let fidelity=null,pairingEvidence=null,repeatExcess=null;
    if(sequenceValid){
      const deletedBases=c.targetDNA.length-mapped.length;
      const columns=c.sensorDNA.length+deletedBases-3;
      let matched=0,extraMismatches=0,insertedBases=0;
      for(let i=0;i<c.sensorDNA.length;i++){
        if(i>=c.stopStart-1&&i<c.stopStart+2)continue;
        const j=c.sensorToTarget[i];
        if(j===null)insertedBases++;
        else if(COMP[c.sensorDNA[i]]===c.targetDNA[j])matched++;
        else extraMismatches++;
      }
      fidelity=columns>0?matched/columns:null;
      pairingEvidence={matched,columns,extraMismatches,insertedBases,deletedBases,excludedGateBases:3};
      repeatExcess=(c.sensorDNA.match(/(.)\1*/g)||[]).reduce((n,run)=>n+Math.max(0,run.length-3),0);
    }
    const riskAssessed=searchComplete&&riskValid;
    const s=c.structure,free=s?.insert||s?.sensor,bound=s?.assemblyContextCofold;
    const structureReady=s?.status==='completed';
    const validEnergy=n=>Number.isFinite(n)&&n>=0;
    const openPoints=(n,max)=>validEnergy(n)?round(max*Math.exp(-n/RNA_SCORING.openingScaleKcalMol)):null;
    const targetOpen=structureReady?s.targetContext?.centralOpeningEnergyKcalMol:null;
    const selfOpen=structureReady?free?.centralOpeningEnergyKcalMol:null;
    const pairDenom=bound?.centralPositionsExceptSwitch,pairs=bound?.expectedCentralPairsInMFE;
    const validPairs=structureReady&&bound?.status==='completed'&&Number.isFinite(pairDenom)&&pairDenom>0&&Number.isFinite(pairs)&&pairs>=0&&pairs<=pairDenom;
    const monomer=structureReady?gateStemEvidence(c.assembly.dna,free?.dotBracket,c.assembly.editPosition):null;
    const dimer=structureReady&&s.homodimer?.status==='completed'?gateStemEvidence(c.assembly.dna,s.homodimer.dotBracket,c.assembly.editPosition,true):null;
    const tc=c.sequenceAudit?.translationCheck;
    const starts=c.sequenceAudit?.alternativeStarts;
    const bypass=Array.isArray(starts)?starts.filter(x=>x.outputFrameBypassPotential):null;
    const startBurden=bypass?.reduce((n,x)=>n+({both_key_bases:1,one_key_base:0.75,neither_key_base:0.5,boundary_unknown:1}[x.kozakSupport]??1),0);
    const part=(key,label,max,points,reason)=>({key,label,max,points,reason});
    const group=(key,label,parts)=>({key,label,max:parts.reduce((n,x)=>n+x.max,0),
      points:parts.every(x=>x.points!==null)?round(parts.reduce((n,x)=>n+x.points,0)):null,
      knownPoints:round(parts.reduce((n,x)=>n+(x.points??0),0)),
      assessedMax:parts.filter(x=>x.points!==null).reduce((n,x)=>n+x.max,0),parts});
    const components=[
      group('rnaOffTarget','转录本脱靶',[part('risk','非目标位点风险',35,riskAssessed?round(35*(1-risk/100)):null,
        riskAssessed?`35 × (1 − ${risk} / 100)，取最高宿主潜在脱靶位点；目标未确认时全部宿主命中计入。异构体不重复计罚，未检出不证明无脱靶。`:'宿主搜索不完整或风险无效。')]),
      group('targetBinding','目标结合',[part('fidelity','最终序列互补',5,Number.isFinite(fidelity)?round(5*fidelity):null,
        pairingEvidence?`${pairingEvidence.matched}/${pairingEvidence.columns} 个有效列标准互补；中央 TAG 排除，错配/插入/删除各计一次。`:'最终序列映射无效。'),
        part('targetOpening','目标中心可及性',10,openPoints(targetOpen,10),validEnergy(targetOpen)?`10 × exp(−${targetOpen}/10)，局部中心开放代价，单位 kcal/mol。`:'目标局部结构未完成。'),
        part('boundPairs','结合后中心对位',10,validPairs?round(10*pairs/pairDenom):null,validPairs?`10 × ${pairs}/${pairDenom}，含所选 2A 的目标上下文共同折叠；不惩罚中央 A:C。`:'共同折叠中心对位未完成。')]),
      group('selfStructure','自身结构可及性',[part('sensorOpening','感知侧中心可及性',10,openPoints(selfOpen,10),validEnergy(selfOpen)?`10 × exp(−${selfOpen}/10)，实际插入片段（含所选 2A）中心开放代价。`:'感知侧结构未完成。')]),
      group('background','低背景线索',[part('selfStem','自身开关邻域双侧茎',2,monomer?round(2*(1-monomer.support)):null,monomer?`同一游离 RNA 的开关两侧连续茎 ${monomer.leftRun}/${monomer.rightRun} nt；2 × (1 − 双侧支持)。不以 A 是否未配对单独判背景。`:'游离插入片段结构未完成。'),
        part('dimerStem','感知器之间的双侧茎',2,dimer?round(2*(1-dimer.support)):null,dimer?`双分子 MFE 中开关两侧连续茎 ${dimer.leftRun}/${dimer.rightRun} nt；未建模浓度，不是自发编辑概率。`:'感知器同源二聚体未计算，保留未知。'),
        part('bypass','绕过开关的同框 AUG',3,bypass?round(3/(1+startBurden)):null,bypass?`可延伸到输出边界的下游同框 AUG ${bypass.length} 个，Kozak 线索加权负担 ${startBurden}；3/(1+负担)。未覆盖非 AUG 起始和全载体重起始。`:'翻译起始核查不可用。')]),
      group('output','下游输出能力',[part('translation','编辑后翻译通路',3,tc&&[tc.frameIntact,tc.onlyCentralSwitchStop,tc.editedInsertHasNoInFrameStops].every(x=>typeof x==='boolean')?[tc.frameIntact,tc.onlyCentralSwitchStop,tc.editedInsertHasNoInFrameStops].filter(Boolean).length:null,
        '片段阅读框完整、未编辑时仅中央同框终止、模拟编辑后无同框终止，各 1 分。尚未包含完整输出 CDS、翻译起始、RNA 稳定性或蛋白实测。')]),
      group('repeats','合成重复负担',[part('runs','同聚物超出碱基',5,repeatExcess===null?null:Math.max(0,5-repeatExcess),repeatExcess===null?'序列无效。':`超出 3 nt 的同聚物碱基共 ${repeatExcess}，max(0,5−${repeatExcess})，每段只计一次。`)])
    ];
    const flat=components.flatMap(x=>x.parts);
    const rawLower=round(components.reduce((n,x)=>n+x.knownPoints,0));
    const rawAssessedMax=components.reduce((n,x)=>n+x.assessedMax,0),scale=100/RNA_SCORING.rawMaximum;
    const lower=round(rawLower*scale),assessedMax=round(rawAssessedMax*scale);
    const upper=round((rawLower+RNA_SCORING.rawMaximum-rawAssessedMax)*scale);
    const qualified=riskAssessed&&sequenceValid;
    const missing=flat.filter(x=>x.points===null).map(x=>({key:x.key,label:x.label,max:x.max}));
    return {version:RNA_SCORING.version,total:qualified?lower:null,rawTotal:qualified?rawLower:null,partialTotal:lower,
      rawMaximum:RNA_SCORING.rawMaximum,rawAssessedMax,normalizationFactor:scale,
      range:{lower,upper},assessedMax,ceiling:null,capped:false,components,missing,
      specificity:c.specificity,status:!qualified?'awaiting_evidence':missing.length?'partial':'scored',provisional:missing.length>0||!qualified,
      eligibility:qualified&&risk<RNA_RISK_THRESHOLDS.medium?'rna_sequence_screen_passed':'review_required',activityPrediction:false,leakagePrediction:false,
      evidence:{targetConfirmed,searchComplete,riskValid,sequenceValid,structureReady},pairingEvidence,repeatExcess,
      structureIncluded:true,ranking:'conservative_lower_bound',backgroundEvidence:{monomer,dimer,bypassCount:bypass?.length??null},
      interpretation:'区间表示缺失项目可能贡献的工程分，不是统计置信区间；下界用于排序，不表示未知项目实际为零。'};
  }
  function gateStemEvidence(sequence,db,editPosition,dimer=false){
    if(typeof sequence!=='string'||typeof db!=='string'||!Number.isInteger(editPosition))return null;
    const n=sequence.length,e=editPosition-1,raw=db.replace('&','');
    if(e<10||e+10>=n||raw.length!==n*(dimer?2:1)||!/^[(.)]+$/.test(raw)||
      (dimer?(db.split('&').length!==2||db.split('&').some(x=>x.length!==n)):db.includes('&')))return null;
    const stack=[],pairs=new Map();
    for(let i=0;i<raw.length;i++){if(raw[i]==='(')stack.push(i);else if(raw[i]===')'){if(!stack.length)return null;const j=stack.pop();pairs.set(i,j);pairs.set(j,i);}}
    if(stack.length)return null;
    const centers=new Set();
    for(let i=e-10;i<=e+10;i++)if(i!==e&&pairs.has(i))centers.add(pairs.get(i)+i-e);
    let best={leftRun:0,rightRun:0,support:0,partnerCenterPosition:null};
    for(const j of centers){
      if(dimer?(j<n||j>=2*n):(j<0||j>=n||Math.abs(j-e)<=20))continue;
      let leftRun=0,rightRun=0;
      for(let d=1;d<=10&&pairs.get(e-d)===j+d;d++)leftRun++;
      for(let d=1;d<=10&&pairs.get(e+d)===j-d;d++)rightRun++;
      const support=Math.min(leftRun,rightRun)/10;
      if(support>best.support||support===best.support&&leftRun+rightRun>best.leftRun+best.rightRun)best={leftRun,rightRun,support,partnerCenterPosition:j-(dimer?n:0)+1};
    }
    return best;
  }
  function finalizeScores(report){
    report.candidates=scoreAndRank(report.candidates);
    if(report.candidates.some(c=>c.rnaAssessment)||report.blast?.mode==='mature_transcriptome'){
      report.scoring=RNA_SCORING;
      if(report.blast){report.blast.recommendedCount=report.candidates.filter(c=>c.recommended).length;report.blast.ranking=RNA_SCORING.ranking;}
      for(const row of report.lengthSummary||[])row.recommended=report.candidates.filter(c=>c.targetLength===row.targetLength&&c.recommended).length;
    }
    report.version=VERSION;
    return report;
  }
  // Recommended first, then assessed score (missing evidence last), then engineering tie-breaks.
  function compareRanked(a, b) {
    return (Number(b.recommended===true)-Number(a.recommended===true)) ||
      (Number.isFinite(b.recommendationScore.total)?b.recommendationScore.total:-1) -
      (Number.isFinite(a.recommendationScore.total)?a.recommendationScore.total:-1) || compareCandidates(a, b);
  }
  function scoreAndRank(candidates) {
    const scored = candidates.map(c => {
      const recommendationScore=scoreCandidate(c);
      return {...c,recommendationScore,...(c.rnaAssessment?{recommended:recommendationScore.eligibility==='rna_sequence_screen_passed'}:{})};
    });
    // Missing evidence is not a zero-risk or zero-score result; place it after assessed candidates.
    // Recommended candidates always rank above non-recommended ones, so the list top matches the flag.
    scored.sort(compareRanked);
    const groups = new Map();
    for (const c of scored) {
      const key = String(c.targetOppositeEdit);
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(c);
    }
    scored.forEach((c, i) => { c.rank = i + 1; const group = groups.get(String(c.targetOppositeEdit)); c.editSiteGroup = {key:String(c.targetOppositeEdit),count:group.length,representativeId:group[0].id,isRepresentative:group[0]===c}; });
    return scored;
  }
  function designSteps(c, settings = {}) {
    const mark = (start, end, kind, label) => ({ start, end, kind, label });
    const steps = [
      { key: 'target', title: '提取原始目标窗口', description: `输入第 ${c.targetStart}–${c.targetEnd} 位，${c.targetLength} nt；目标左右臂 ${c.left}/${c.right} nt（对应感知链 ${c.right}/${c.left} nt）；目标基序 ${c.motif} 位于输入阅读相位 ${c.inputMotifFrame}。这不是目标自身 CDS 阅读框的自动注释。`, sequence: c.targetDNA, codonStyle: 'target', highlights: [mark(c.left, c.left + 3, 'motif', '用于本候选的目标中心基序')] },
      { key: 'reverseComplement', title: '生成反向互补序列 RevComp', description: '以下序列按 5′→3′ 展示；密码子从本窗口第 1 位开始分组。中心识别密码子、同框 ATG 与终止密码子分别标色。', sequence: c.reverseComplementDNA, codonStyle: 'reverse', highlights: [mark(c.right, c.right + 3, 'motif', '中心反向互补密码子')] },
      { key: 'filter', title: '核查窗口筛选条件', description: `${settings.mode === 'classic' ? '基础模式：额外同框终止密码子已排除。' : `灵活模式：计划修复 ${c.repairCount} 处，上限 ${settings.maxRepairs ?? 5}；中心两侧各保护 ${settings.protectedFlank ?? 12} nt。`} 最终感知区 GC ${(c.sensorGC * 100).toFixed(1)}%；最长同聚物 ${c.longestRun} nt，≥4 nt 同聚物累计 ${c.totalRun} nt。通过条件不等于活性验证。` }
    ];
    steps[2].description += settings.mode === 'adar_sense' ? (settings.atgPolicy === 'stops_only' ? ' ATG 保留并单独标注；仅额外同框终止密码子参与修复。' : settings.atgPolicy === 'downstream_atg' ? ' 定向策略：仅修复中央 UAG 下游同框 ATG，上游 ATG 保留；两侧额外同框终止均修复，异框终止保留。该策略为工程取舍，未证明零泄漏。' : ' 按论文复现策略，额外同框 ATG 与终止密码子均参与修复。') : '';
    let current = c.reverseComplementDNA;
    for (const [index, r] of c.repairs.entries()) {
      const before = current, start = r.codonStart - 1;
      current = current.slice(0, start) + r.to + current.slice(start + 3);
      steps.push({ key: `repair-${index + 1}`, title: `修复额外${r.type === 'start' ? ' ATG' : '终止'}密码子 ${r.from} → ${r.to}`,
        description: `原始感知链第 ${r.codonStart}–${r.codonStart + 2} 位（0-based 密码子索引 ${start / 3}）；变更第 ${r.position} 位，对应输入第 ${r.targetPosition} 位。${r.finalPosition === null ? '该修复随后被自定义元件替换。' : `在最终感知区中的变更位置为 ${r.finalPosition}。`} ${r.reason || ''}${r.type==='start'?' ATC 仍可能参与低效率非 AUG 起始，不能据此认定零背景。':''}`,
        before, sequence: current, codonStyle: 'reverse',
        beforeHighlights: [mark(start, start + 3, r.type, '待修复密码子'), mark(r.position - 1, r.position, 'changed', '本步改变的碱基')],
        highlights: [mark(r.position - 1, r.position, 'changed', `${r.from} → ${r.to}`)] });
    }
    if (!c.repairs.length) steps.push({ key: 'noRepairs', title: '额外密码子修复：无需修改', description: '本候选无需修复额外密码子，RevComp 在此步保持不变。', sequence: current, codonStyle: 'reverse', highlights: [] });
    const gateBefore = current;
    current = current.slice(0, c.right) + 'TAG' + current.slice(c.right + 3);
    steps.push({ key: 'gate', title: `引入中心开关 ${gateBefore.slice(c.right, c.right + 3)} → TAG`, description: `加入元件前的感知链第 ${c.right + 1}–${c.right + 3} 位改为 TAG。此 TAG 保留在待克隆 DNA 中；ADAR 的 A→I 是细胞内后续事件。`, before: gateBefore, sequence: current, codonStyle: 'sensor',
      beforeHighlights: [mark(c.right, c.right + 3, 'motif', '中心改造前')], highlights: [mark(c.right, c.right + 3, 'gate', '中心开关 TAG')] });
    let shift = 0, gate = c.right;
    for (const [index, e] of c.customElements.entries()) {
      const start = e.start + shift, before = current;
      current = current.slice(0, start) + e.sequence + current.slice(start + e.deleteCount);
      const beforeGate = gate;
      if (start < gate) gate += e.sequence.length - e.deleteCount;
      steps.push({ key: `element-${index + 1}`, title: `自定义元件 ${index + 1}：删除 ${e.deleteCount} nt，插入 ${e.sequence.length} nt`,
        description: `原始感知核心 0-based 起点 ${e.start}；应用前面步骤后本步 0-based 起点 ${start}。删除区用紫色删除线表示，插入区用紫色底纹表示；净变化 ${e.sequence.length - e.deleteCount} nt。`,
        before, sequence: current, codonStyle: 'sensor', beforeHighlights: [mark(beforeGate, beforeGate + 3, 'gate', '中心 TAG'), mark(start, start + e.deleteCount, 'deleted', '本步删除区')],
        highlights: [mark(gate, gate + 3, 'gate', '中心 TAG'), mark(start, start + e.sequence.length, 'element', '本步插入元件')] });
      shift += e.sequence.length - e.deleteCount;
    }
    const finalHighlights = [mark(c.stopStart - 1, c.stopStart + 2, 'gate', '最终中心 TAG')];
    for (const r of c.repairs) if (r.finalPosition !== null) finalHighlights.push(mark(r.finalPosition - 1, r.finalPosition, 'changed', '额外修复碱基'));
    for (let i = 0; i < c.sensorToTarget.length; i++) if (c.sensorToTarget[i] === null) finalHighlights.push(mark(i, i + 1, 'element', '自定义元件'));
    steps.push({ key: 'sensor', title: '得到最终感知区 Sensor', description: `${c.length} nt；中心 TAG 起点 ${c.stopStart}，编辑 A 位于第 ${c.editPosition} 位。${c.mismatchCount} 个点错配（含中心改造），不含插入/删除。此序列用于感知区 BLAST；以下均为 1-based 碱基坐标。`, sequence: c.sensorDNA, codonStyle: 'sensor', highlights: finalHighlights });
    const a = c.assembly;
    if (a) {
      current = c.sensorDNA;
      let assemblyHighlights=finalHighlights;
      const up = a.segments.find(s => s.role === 'upstream2a');
      const start = a.segments.find(s => s.role === 'upstreamStart');
      const down = a.segments.find(s => s.role === 'downstream2a');
      if (up) {
        const before = current; current = up.dna + current;
        assemblyHighlights=[mark(0, up.dna.length, 'twoa', up.name), ...finalHighlights.map(h => ({ ...h, start: h.start + up.dna.length, end: h.end + up.dna.length }))];
        steps.push({ key: 'upstream2a', title: `接入上游 ${up.name}${up.linker ? '＋' + up.linker : ''}`, description: `上游增加 ${up.dna.length} nt；本步感知区起点 ${up.dna.length+1}，编辑 A 位置 ${up.dna.length+c.editPosition}。`, before, sequence: current, codonStyle: 'sensor', beforeHighlights: finalHighlights, highlights:assemblyHighlights });
      }
      if(start){
        const before=current,beforeHighlights=assemblyHighlights;current=start.dna+current;
        assemblyHighlights=[mark(0,start.contextLength,'element','Kozak 起始上下文'),mark(start.contextLength,start.dna.length,'start','同框起始 ATG'),...assemblyHighlights.map(h=>({...h,start:h.start+start.dna.length,end:h.end+start.dna.length}))];
        steps.push({key:'upstream-start',title:'接入上游 Kozak＋ATG',description:`添加 GCCACC 起始上下文及同框 ATG，共 9 nt；从插入片段第 7 位 ATG 起始，感知区起点 ${a.sensorStart}，编辑 A 位置 ${a.editPosition}。+4 位由后续序列决定，不强制修改感知碱基；不额外添加 GSG。该选项用于从本片段起始翻译。`,before,sequence:current,codonStyle:'sensor',beforeHighlights,highlights:assemblyHighlights});
      }
      if (down) {
        const before = current; current += down.dna;
        steps.push({ key: 'downstream2a', title: `接入下游 ${down.name}${down.linker ? '＋' + down.linker : ''}`, description: `下游增加 ${down.dna.length} nt；整段插入片段 ${a.length} nt，感知区区间 ${a.sensorStart}–${a.sensorEnd}。2A 不进入核心转录本 BLAST；其结构影响纳入综合分。`, before, sequence: current, codonStyle: 'sensor',
          beforeHighlights: assemblyHighlights, highlights: [mark(before.length, current.length, 'twoa', down.name), ...assemblyHighlights] });
      }
      for (const segment of a.utrSegments || []) {
        const before = current;
        steps.push({ key: `${segment.role}-${segment.index || segment.start}`, title: segment.name,
          description: segment.role === 'mirnaSite' ? `将第 ${segment.index} 个 miRNA 结合位点（${segment.dna.length} nt）作为独立 3′ UTR 片段，接在输出 CDS 的终止密码子之后。该位点不参与 RADAR 感知区 BLAST，也不预测实际 miRNA 抑制强度。` : `在相邻 miRNA 位点之间加入 ${segment.dna.length} nt 间隔，随 3′ UTR 片段一起克隆。`,
          sequence: segment.dna, codonStyle: 'sensor', highlights: [mark(0, segment.dna.length, 'element', segment.name)] });
      }

    }
    return steps;
  }
  function pairingAlignment(sensor, mapping, target) {
    const top = [], bottom = [], markers = [];
    let expected = target.length - 1;
    for (let i = 0; i < sensor.length; i++) {
      const t = mapping[i];
      if (t !== null) {
        while (expected > t) { top.push('-'); bottom.push(target[expected--]); markers.push('·'); }
        expected = t - 1;
      }
      top.push(sensor[i]); bottom.push(t === null ? '-' : target[t]);
      markers.push(t === null ? '·' : COMP[sensor[i]] === target[t] ? '|' : '×');
    }
    while (expected >= 0) { top.push('-'); bottom.push(target[expected--]); markers.push('·'); }
    return { sensor: top.join('').replace(/T/g, 'U'), target: bottom.join('').replace(/T/g, 'U'), markers: markers.join('') };
  }
  function armLayouts(length, settings) {
    const right = Math.floor(length / 6) * 3, left = length - 3 - right;
    const layouts = [{left, right}];
    if (!settings.allowAsymmetricArms) return layouts;
    const minimum = Math.max(12, settings.mode === 'adar_sense' ? settings.protectedFlank : 0);
    for (let l = minimum; l <= length - 3 - minimum; l += 3) {
      if (l !== left) layouts.push({left: l, right: length - 3 - l});
    }
    return layouts.filter(a => Math.min(a.left, a.right) >= minimum);
  }
  function sequenceAudit(c) {
    const comp = {A:'T',T:'A',G:'C',C:'G'};
    const rna = b => b?.replace(/T/g,'U') ?? null;
    const pairs = [], sensorA = [], targetA = [], mapped = new Set();
    for (let i = 0; i < c.sensorDNA.length; i++) {
      const j = c.sensorToTarget[i], s = c.sensorDNA[i], t = j === null ? null : c.targetDNA[j];
      if (j !== null) mapped.add(j);
      const type = t === null ? 'insertion' : comp[s] === t ? 'Watson-Crick' : (s==='G'&&t==='T'||s==='T'&&t==='G') ? 'GU' : 'mismatch';
      const p = {sensorPosition:i+1,targetPosition:j===null?null:c.targetStart+j,sensor:rna(s),target:rna(t),type,relativeToEdit:i+1-c.editPosition,switch:i+1===c.editPosition};
      if (type !== 'Watson-Crick') pairs.push(p);
      if (s === 'A' && !p.switch) sensorA.push({...p,context:rna(c.sensorDNA.slice(Math.max(0,i-1),i+2)),contextComplete:i>0&&i<c.length-1});
      if (t === 'A') targetA.push({...p,context:rna(c.targetDNA.slice(Math.max(0,j-1),j+2)),contextComplete:j>0&&j<c.targetLength-1});
    }
    const deletedTargetPositions = [...c.targetDNA].flatMap((b,j)=>mapped.has(j)?[]:[c.targetStart+j]);
    for (let j=0;j<c.targetLength;j++) if(c.targetDNA[j]==='A'&&!mapped.has(j)) targetA.push({targetPosition:c.targetStart+j,sensorPosition:null,sensor:null,target:'A',type:'deleted_target',relativeToEdit:null,context:rna(c.targetDNA.slice(Math.max(0,j-1),j+2)),contextComplete:j>0&&j<c.targetLength-1});
    targetA.sort((a,b)=>a.targetPosition-b.targetPosition);
    const a = c.assembly, starts = [], stopCodons = [], codingEnd = a.dna.length;
    const segmentAt=(i)=>a.segments.find(s=>i>=s.start-1&&i+3<=s.end)?.role||'junction';
    for(let i=0;i+2<codingEnd;i++) if(STOPS.has(a.dna.slice(i,i+3))) {
      stopCodons.push({insertPosition:i+1,codon:a.dna.slice(i,i+3),frame:i%3+1,gate:i===a.stopStart-1,
        relativeToGate:i<a.stopStart-1?'upstream':i===a.stopStart-1?'gate':'downstream',segmentRole:segmentAt(i)});
    }
    for(let i=0;i+2<codingEnd;i++) if(a.dna.slice(i,i+3)==='ATG') {
      const minus3 = i>=3?a.dna[i-3]:null, plus4 = i+3<a.dna.length?a.dna[i+3]:null;
      let nextStop=null;
      for(let j=i+3;j+2<codingEnd;j+=3) if(STOPS.has(a.dna.slice(j,j+3))){nextStop={insertPosition:j+1,codon:a.dna.slice(j,j+3),aminoAcidsBeforeStop:(j-i)/3};break;}
      const role=segmentAt(i);
      starts.push({insertPosition:i+1,sensorPosition:role==='sensor'?i+2-a.sensorStart:null,frame:i%3+1,segmentRole:role,
        relativeToGate:i<a.stopStart-1?'upstream':'downstream',minus3,plus4,
        kozakSupport:minus3===null||plus4===null?'boundary_unknown':/[AG]/.test(minus3)&&plus4==='G'?'both_key_bases':/[AG]/.test(minus3)||plus4==='G'?'one_key_base':'neither_key_base',
        context:a.dna.slice(Math.max(0,i-6),Math.min(a.length,i+9)),nextStop,
        reachesInsertBoundaryWithoutStop:nextStop===null,
        outputFrameBypassPotential:i>a.stopStart-1&&i%3===0&&nextStop===null});
    }
    const inFrameStops=stopCodons.filter(s=>s.frame===1);
    const editedAssembly = a.dna.slice(0, a.editPosition - 1) + 'G' + a.dna.slice(a.editPosition);
    const codingStart = a.upstreamStart === 'kozak_atg' ? KOZAK_START.contextLength : 0;
    const editedCodingProtein = translate(editedAssembly.slice(codingStart, codingEnd));
    const translationCheck={scope:'generated_coding_region_before_utr',codingEnd,
      frameIntact:codingEnd%3===0&&(a.stopStart-1)%3===0,
      onlyCentralSwitchStop:inFrameStops.length===1&&inFrameStops[0].gate,
      editedInsertHasNoInFrameStops:!editedCodingProtein.includes('*'),
      downstreamInFrameStarts:starts.filter(s=>s.frame===1&&s.relativeToGate==='downstream').length,
      downstreamOutOfFrameStarts:starts.filter(s=>s.frame!==1&&s.relativeToGate==='downstream').length,
      outOfFrameStops:stopCodons.filter(s=>s.frame!==1).length,
      retainedUpstreamInFrameStarts:starts.filter(s=>s.frame===1&&s.relativeToGate==='upstream').length,
      atgPolicy:c.codonPolicy?.atgPolicy||'unknown',fullVectorChecked:false,leakagePrediction:false};
    return {version:'sequence-audit-v2',pairs,sensorBystanderA:sensorA,targetBystanderA:targetA,deletedTargetPositions,alternativeStarts:starts,stopCodons,translationCheck,
      scope:'final_core_sensor_and_intended_target_window; translation_context_is_insert_only',activityPrediction:false,
      notes:['旁观者表枚举所有 A，不等于这些位点会被 ADAR 编辑；目标链也单独标注。', 'AUG 位点覆盖插入片段三个阅读框；Kozak 两个关键位点只作线索，缺少载体上下文，不能预测泄漏。']};
  }
  function design(text, options = {}) {
    const input = parseSequence(text);
    if (!options || typeof options !== 'object' || Array.isArray(options)) throw new Error('设计参数须为对象。');
    const settings = { mode: 'classic', lengths: [90, 72], motifs: ['CCA'], maxRepairs: 5, protectedFlank: 12, customElements: [], allowAsymmetricArms: false, atgPolicy: 'all_atg', minGC: 0.35, maxGC: 0.80, maxRun: 5, maxRunTotal: 10, region: '3UTR', label: input.name, designRange:null, ...options };
    if (!Object.hasOwn(CODON_RULES.atgPolicies, settings.atgPolicy)) throw new Error('ATG 策略须为 downstream_atg、all_atg 或 stops_only。');
    if (typeof settings.allowAsymmetricArms !== 'boolean') throw new Error('左右臂长选项须为布尔值。');
    const rawAssembly = settings.assembly === undefined ? {} : settings.assembly;
    settings.logicMode = settings.logicMode || rawAssembly?.logicMode || 'single';
    if (!['single','and','not'].includes(settings.logicMode)) throw new Error('逻辑构型须为 single、and 或 not。');
    const assemblyInput = (rawAssembly && typeof rawAssembly === 'object' && !Array.isArray(rawAssembly)) ? {
      ...rawAssembly, logicMode: settings.logicMode,
      mirnaSites: settings.mirnaSites ?? rawAssembly.mirnaSites,
      mirnaSpacer: settings.mirnaSpacer ?? rawAssembly.mirnaSpacer
    } : rawAssembly;
    settings.assembly = normalizeAssembly(assemblyInput);
    settings.logicMode = settings.assembly.logicMode;
    settings.mirnaSites = settings.assembly.mirnaSites;
    settings.mirnaSpacer = settings.assembly.mirnaSpacer;
    if (settings.logicMode === 'and') throw new Error('AND 构型需要由服务端分别设计两条目标序列；请通过 /api/design 提交 sequence 和 sequence2。');
    if (settings.logicMode === 'not' && !settings.mirnaSites.length) throw new Error('NOT 构型至少需要一个 miRNA 结合位点 DNA 序列。');
    if (settings.logicMode !== 'not' && settings.mirnaSites.length) throw new Error('只有 NOT 构型可以添加 miRNA 结合位点。');
    if (settings.logicMode === 'not' && settings.mirnaSites.reduce((n, s) => n + s.length, 0) + Math.max(0, settings.mirnaSites.length - 1) * settings.mirnaSpacer.length > 3000) throw new Error('NOT 模式的 miRNA 位点和间隔总长度不能超过 3000 nt。');
    if (!['classic', 'adar_sense'].includes(settings.mode)) throw new Error('请选择基础严格筛选或 ADAR-Sense 灵活设计。');
    settings.lengths = validateLengths(settings.lengths);
    if(settings.designRange!=null){
      const range=settings.designRange;
      if(typeof range!=='object'||Array.isArray(range)||Object.keys(range).some(k=>!['start','end'].includes(k))||!Number.isSafeInteger(range.start)||!Number.isSafeInteger(range.end))throw new Error('设计区间须填写起点和终点两个整数，坐标从 1 起算，包含两端。');
      if(range.start<1||range.end<1)throw new Error('设计区间起点和终点必须大于或等于 1。');
      if(range.start>range.end)throw new Error(`设计区间起点 ${range.start} 不能大于终点 ${range.end}。`);
      if(range.end>input.sequence.length)throw new Error(`设计区间 ${range.start}–${range.end} 超出输入序列长度 ${input.sequence.length} nt；最大坐标为 ${input.sequence.length}。`);
      const span=range.end-range.start+1,tooLong=settings.lengths.filter(n=>n>span);
      if(tooLong.length)throw new Error(`设计区间 ${range.start}–${range.end} 仅 ${span} nt，容纳不了 ${tooLong.join(' / ')} nt 完整窗口；请扩大区间或减小感知长度。`);
      settings.designRange={start:range.start,end:range.end};
    }else settings.designRange=null;
    const rangeStart=settings.designRange?settings.designRange.start-1:0,rangeEnd=settings.designRange?.end??input.sequence.length;
    if (settings.mode === 'classic' && settings.lengths.some(n => ![90, 72].includes(n))) throw new Error('基础严格筛选仅支持 90 / 72 nt；其他长度请使用灵活设计。');
    if (!Number.isInteger(settings.maxRepairs) || settings.maxRepairs < 0 || settings.maxRepairs > 20) throw new Error('额外密码子修复上限须为 0–20 的整数。');
    if (!Number.isInteger(settings.protectedFlank) || settings.protectedFlank < 0 || settings.protectedFlank > 120 || settings.protectedFlank % 3 !== 0) throw new Error('中心单侧保护区须为 0–120 nt 内的 3 的倍数。');
    settings.customElements = validateElements(settings.customElements, settings.lengths, settings.mode);
    if (settings.allowAsymmetricArms && settings.customElements.length) throw new Error('比较不同臂长时不能使用固定坐标的自定义元件；请先确定窗口边界。');
    for (const length of settings.lengths) {
      const gate = Math.floor(length / 6) * 3;
      const flank = settings.mode === 'adar_sense' ? settings.protectedFlank : 0;
      if (Math.min(gate, length - gate - 3) < flank) throw new Error(`${length} nt 窗口容纳不了中心两侧各 ${flank} nt 的保护区。`);
      for (const e of settings.customElements) {
        const overlaps = e.deleteCount ? e.start < gate + 3 + flank && e.start + e.deleteCount > gate - flank : e.start > gate - flank && e.start < gate + 3 + flank;
        if (overlaps) throw new Error('自定义元件不能替换中心 TAG 或打断设置的中心保护区。请移动元件位置。');
      }
      const finalLength = length + settings.customElements.reduce((n, e) => n + e.sequence.length - e.deleteCount, 0);
      if (finalLength < 27 || finalLength > 1500) throw new Error('加入元件后的感知区总长度须在 27–1500 nt 内。');
    }
    if (!Array.isArray(settings.motifs) || !settings.motifs.length || settings.motifs.some(m => !['CCA', 'GCA', 'TCA', 'CAA'].includes(m))) throw new Error('不支持的中心基序。');
    if (!Number.isFinite(settings.minGC) || !Number.isFinite(settings.maxGC) || settings.minGC < 0 || settings.maxGC > 1 || settings.minGC > settings.maxGC) throw new Error('GC 范围必须满足 0 ≤ 下限 ≤ 上限 ≤ 100%。');
    if (!['3UTR', 'CDS', 'unknown'].includes(settings.region)) throw new Error('请选择目标区域类型。');
    const rejected = { boundary: 0, extraStop: 0, repairLimit: 0, protectedRegion: 0, customFrame: 0, gc: 0, homopolymer: 0 };
    const rejectedCandidates = [], rejectionDetailLimit = 2000;
    function reject(code, context, reasons) {
      rejected[code]++;
      if (rejectedCandidates.length < rejectionDetailLimit) rejectedCandidates.push({
        ...context, primaryReason: code, reasons, status: 'sequence_rules_rejected', blastChecked: false
      });
    }
    const candidates = [];
    let sites = 0;
    for (let p = rangeStart; p <= rangeEnd - 3; p++) {
      const motif = input.sequence.slice(p, p + 3);
      if (!settings.motifs.includes(motif)) continue;
      sites++;
      for (const length of [...new Set(settings.lengths)]) {
       for (const {left, right} of armLayouts(length, settings)) {
        // Target-left and target-right arms are swapped in the reverse-complement sensor.
        const start = p - left, end = p + 3 + right;
        const context = {targetStart: start + 1, targetEnd: end, targetLength: length, motifStart: p + 1, motif, left, right, stopStart: right + 1};
        if (start < rangeStart || end > rangeEnd) {
          reject('boundary', context, [{code: 'boundary', message: `${settings.designRange?`指定区间 ${settings.designRange.start}–${settings.designRange.end}`:'输入'}两侧不足：左侧缺 ${Math.max(0, rangeStart-start)} nt，右侧缺 ${Math.max(0, end-rangeEnd)} nt。完整窗口须位于${settings.designRange?'指定区间':'输入序列'}内。`}]); continue;
        }
        const target = input.sequence.slice(start, end);
        const complement = rc(target);
        context.targetDNA = target;
        let repaired = complement;
        const repairs = [];
        const extraStops = [], protectedRepairs = [];
        for (let k = 0; k < length; k += 3) {
          if (k === right) continue;
          const codon = complement.slice(k, k + 3);
          if (settings.mode === 'classic') { if (STOPS.has(codon)) extraStops.push(`${k + 1} (${codon})`); continue; }
          if (codon === 'ATG' && !repairATG(k, right, settings.atgPolicy)) continue;
          if (!REPAIRS[codon]) continue;
          const replacement = REPAIRS[codon];
          const offset = [...codon].findIndex((b, i) => b !== replacement[i]);
          repairs.push({ type: codon === 'ATG' ? 'start' : 'stop', codonStart: k + 1, position: k + offset + 1, from: codon, to: replacement, targetPosition: end - k - offset,
            gateSide:k<right?'upstream':'downstream',reason:repairReason(codon,k,right,settings.atgPolicy),
            protected:k < right + 3 + settings.protectedFlank && k + 3 > right - settings.protectedFlank });
          if (k < right + 3 + settings.protectedFlank && k + 3 > right - settings.protectedFlank) protectedRepairs.push(`${k + 1} (${codon}→${replacement})`);
          repaired = repaired.slice(0, k) + replacement + repaired.slice(k + 3);
        }
        context.repairCount = repairs.length;
        context.repairPlan = repairs;
        if (extraStops.length) { reject('extraStop', context, [{code:'extraStop', message:`严格模式下存在额外同框终止密码子，反向互补感知链起点：${extraStops.join('、')}（1-based）。`}]); continue; }
        if (protectedRepairs.length) { reject('protectedRegion', context, [{code:'protectedRegion', message:`中央密码子两侧各 ${settings.protectedFlank} nt 的保护区内需要修复，反向互补感知链密码子起点：${protectedRepairs.join('、')}（1-based）。当前策略不放行也不强改保护区，请改选窗口或位点。`,repairs:repairs.filter(r=>r.protected)}]); continue; }
        if (repairs.length > settings.maxRepairs) { reject('repairLimit', context, [{code:'repairLimit', message:`需要修复 ${repairs.length} 处，超过上限 ${settings.maxRepairs} 处。`}]); continue; }
        const coreSensor = repaired.slice(0, right) + 'TAG' + repaired.slice(right + 3);
        let sensor = '', sensorToTarget = [], cursor = 0;
        for (const e of settings.customElements) {
          sensor += coreSensor.slice(cursor, e.start) + e.sequence;
          for (let i = cursor; i < e.start; i++) sensorToTarget.push(length - 1 - i);
          sensorToTarget.push(...Array(e.sequence.length).fill(null));
          cursor = e.start + e.deleteCount;
        }
        sensor += coreSensor.slice(cursor);
        for (let i = cursor; i < length; i++) sensorToTarget.push(length - 1 - i);
        const gateIndex = sensorToTarget.indexOf(length - 1 - right);
        let invalidFrame = sensor.length % 3 !== 0 || gateIndex < 0 || gateIndex % 3 !== 0 || sensor.slice(gateIndex, gateIndex + 3) !== 'TAG';
        const finalCodonViolations = [];
        for (let k = 0; k < sensor.length; k += 3) {
          if(k===gateIndex)continue;
          const codon=sensor.slice(k,k+3);
          if(STOPS.has(codon)||settings.mode==='adar_sense'&&codon==='ATG'&&repairATG(k,gateIndex,settings.atgPolicy)) {
            invalidFrame=true;finalCodonViolations.push({position:k+1,codon,gateSide:k<gateIndex?'upstream':'downstream'});
          }
        }
        if (invalidFrame) { reject('customFrame', {...context,sensorDNA:sensor,stopStart:gateIndex+1}, [{code:'customFrame', message:'最终序列存在额外同框终止、当前策略禁用的同框 ATG，或中央开关发生移框；不自动改变插入元件。'+finalCodonViolations.map(v=>` 第 ${v.position} 位 ${v.codon}（${v.gateSide==='upstream'?'上游':'下游'}）`).join(''),violations:finalCodonViolations}]); continue; }
        const sensorGC = gc(sensor), targetGC = gc(target);
        const runs = homopolymers(sensor);
        const qualityReasons = [];
        if (sensorGC < settings.minGC || sensorGC > settings.maxGC) qualityReasons.push({code:'gc', message:`最终感知区 GC ${(sensorGC*100).toFixed(2)}%，不在 ${(settings.minGC*100).toFixed(1)}–${(settings.maxGC*100).toFixed(1)}% 范围。`});
        if (runs.longest > settings.maxRun) qualityReasons.push({code:'homopolymer', message:`最长同聚物 ${runs.longest} nt，超过上限 ${settings.maxRun} nt。`});
        if (runs.total > settings.maxRunTotal) qualityReasons.push({code:'homopolymer', message:`所有 ≥4 nt 同聚物累计 ${runs.total} nt，超过上限 ${settings.maxRunTotal} nt。`});
        if (qualityReasons.length) { reject(qualityReasons[0].code, {...context, sensorDNA: sensor, sensorGC, longestRun: runs.longest, totalRun: runs.total, stopStart: gateIndex+1}, qualityReasons); continue; }
        const edited = sensor.slice(0, gateIndex + 1) + 'G' + sensor.slice(gateIndex + 2);
        const alignment = pairingAlignment(sensor, sensorToTarget, target);
        const mismatchCount = [...alignment.markers].filter(m => m === '×').length;
        for (const repair of repairs) {
          const finalIndex = sensorToTarget.indexOf(length - repair.position);
          repair.finalPosition = finalIndex < 0 ? null : finalIndex + 1;
        }
        let spanStart = gateIndex, spanEnd = gateIndex + 2;
        while (spanStart > 0 && sensorToTarget[spanStart - 1] !== null && sensorToTarget[spanStart - 1] === sensorToTarget[spanStart] + 1) spanStart--;
        while (spanEnd + 1 < sensor.length && sensorToTarget[spanEnd + 1] !== null && sensorToTarget[spanEnd + 1] === sensorToTarget[spanEnd] - 1) spanEnd++;
        const designNotes = [];
        if (length < 33) designNotes.push('此窗口短于现有 BLAST ≥30 个相同碱基规则的可靠评估范围，不给出基因组唯一定位推荐。');
        if (settings.customElements.length && spanEnd - spanStart + 1 < 41) designNotes.push('中心连续配对模板跨度不足 41 nt；预印本建议保留更长的中心双链窗口，此变体需单独验证。');
        candidates.push({
          targetStart: start + 1, targetEnd: end, motifStart: p + 1, motif,
          length: sensor.length, targetLength: length, left, right, inputMotifFrame: p % 3 + 1,
          sensorDNA: sensor, sensorRNA: sensor.replace(/T/g, 'U'),
          reverseComplementDNA: complement, editedReverseComplementDNA: repaired, coreSensorDNA: coreSensor,
          repairCount: repairs.length, repairs, mismatchCount, insertedBases: sensorToTarget.filter(i => i === null).length,
          customElements: settings.customElements, sensorToTarget, centralDuplexSpan: spanEnd - spanStart + 1, designNotes,
          codonPolicy:{version:CODON_RULES.version,mode:settings.mode,atgPolicy:settings.mode==='adar_sense'?settings.atgPolicy:'strict_no_start_repair',source:CODON_RULES.source,directionalRuleOrigin:CODON_RULES.directionalRuleOrigin},
          reverseStrandDNA: rc(sensor), targetDNA: target, sensorGC, targetGC,
          longestRun: runs.longest, totalRun: runs.total,
          stopStart: gateIndex + 1, editPosition: gateIndex + 2, targetEditPosition: left + 2,
          targetOppositeEdit: p + 2,
          proteinBefore: translate(sensor), proteinAfter: translate(edited),
          alignment,
          specificity: 'not_checked', activity: 'not_validated', cloningFrame: 'sensor_base_1_is_codon_base_1'
        });
        if (candidates.length > 2000) throw new Error('通过序列规则的候选超过 2000 条，请缩小输入区域或减少长度种类；本次不截断候选。');
       }
      }
    }
    // Transparent engineering order, not a learned activity or efficiency score.
    candidates.sort(compareCandidates);
    candidates.forEach((c, i) => { c.id = 'RADAR_' + String(i + 1).padStart(3, '0'); c.assembly = assembleInsert(c, settings.assembly); c.sequenceAudit = sequenceAudit(c); });
    const rejectedWindowCount = Object.values(rejected).reduce((n, count) => n + count, 0);
    return { version: VERSION, scoring: SCORING, codonRules:CODON_RULES, source: '10.1038/s41587-022-01493-x', designSource: settings.mode === 'adar_sense' ? DESIGN_SOURCE : '10.1038/s41587-022-01493-x', input, settings, sites, rejected,
      rejectedCandidates, rejectionDetails: {total: rejectedWindowCount, retained: rejectedCandidates.length, limit: rejectionDetailLimit, truncated: rejectedWindowCount > rejectedCandidates.length, counting: 'first_rejection_per_window; synthesis_stage_records_all_quality_reasons'},
      candidates: scoreAndRank(candidates), warnings: [
      '候选感知区 DNA，所有输出链均按 5′→3′ 书写；未添加载体连接臂。',
      '感知区第 1 位须在载体中对应密码子的第 1 位，并与下游输出保持同一阅读框。',
      '尚未检查全基因组/转录组脱靶、RNA 二级结构、隐性剪接或实际响应。',
      '内源 RNA 的丰度、定位、区域可及性及 ADAR 活性会影响响应；序列通过筛选不代表功能已验证。',
      ...(settings.assembly.upstream2a !== 'none' || settings.assembly.downstream2a !== 'none' ? ['2A 通过 Gly–Pro 处核糖体跳跃分隔翻译产物，不招募 ADAR。2A 本身不提供启动 ATG；须检查完整翻译框及载体中是否已有 2A。下游产物以 Pro 起始，上游保留 2A 尾部；跳跃效率依赖上下文。'] : []),
      ...(settings.assembly.upstreamStart==='kozak_atg'?['上游添加 GCCACCATG，从第 7 位 ATG 起始；前 6 nt 为非编码起始上下文，+4 位由后续序列决定。用于从本片段起始翻译，未核查完整载体的起始与重起始。']:[]),
      ...(settings.logicMode === 'not' ? [`NOT 构型在输出 3′ UTR 加入 ${settings.mirnaSites.length} 个 miRNA 结合位点${settings.mirnaSpacer ? `，位点间隔 ${settings.mirnaSpacer.length} nt` : ''}；位点序列只作工程组装记录，不代表细胞内 miRNA 丰度、AGO 装载或抑制效率已被预测。`] : []),
      ...(settings.mode === 'adar_sense' ? ['借鉴 ADAR-Sense 2026 预印本的方法独立实现；修复上限不含中心 TAG 引入的错配，插入元件不计入点错配数。参数扫描不预测实验最优值。'] : [])
    ] };
  }
  const scoreHeader=c=>c.recommendationScore.range?' score_interval='+(c.recommendationScore.total===null?'unassessed':c.recommendationScore.range.lower+'-'+c.recommendationScore.range.upper)+' assessed_weight='+c.recommendationScore.assessedMax+' score_model='+c.recommendationScore.version:'';
  function fasta(report, { allCandidates = false } = {}) {
    const candidates = report.blast?.status === 'completed' && !allCandidates ? report.candidates.filter(c => c.recommended) : report.candidates;
    return candidates.map(c => '>' + c.id + ' core_DNA_5to3 target=' + c.targetStart + '-' + c.targetEnd + ' edit_A=' + c.editPosition + ' repairs=' + c.repairCount + ' mismatch=' + c.mismatchCount + ' specificity=' + c.specificity + ' engineering_score=' + (c.recommendationScore.total??'unassessed') + scoreHeader(c) + (c.rnaAssessment?' pairing_risk_index='+(c.maxOffTargetRisk??'unconfirmed')+' non_target_genes='+c.offTargetGeneCount+' activity=not_validated':'') + (report.blast ? ' assembly=' + report.blast.reference.assembly : '') + '\n' + c.sensorDNA.match(/.{1,60}/g).join('\n')).join('\n') + '\n';
  }
  function csv(report) {
    const columns = ['id','rank','targetStart','targetEnd','motifStart','motif','inputMotifFrame','targetLength','length','left','right','sensorDNA','reverseStrandDNA','sensorRNA','reverseComplementDNA','editedReverseComplementDNA','coreSensorDNA','repairCount','mismatchCount','insertedBases','centralDuplexSpan','sensorGC','targetGC','longestRun','totalRun','stopStart','editPosition','targetOppositeEdit','proteinBefore','proteinAfter','specificity','recommended','genomicLoci','exactTargetLoci','confirmedTargetLoci','additionalLoci','activity','cloningFrame'];
    const quote = v => '"' + String(v).replace(/"/g, '""') + '"';
    const extra = ['repairsJSON','customElementsJSON','designNotesJSON','designMode','designSource','logicMode','logicScoreJSON','secondTargetStart','secondTargetEnd','secondTargetLength','secondMotif','secondRepairCount','referenceAssembly','referenceRelease','referenceSHA256','insertDNA','insertLength','insertSensorStart','insertSensorEnd','insertEditPosition','upstream2a','downstream2a','twoALinker','assemblyJSON','engineeringScore','scoreJSON','designStepsJSON','targetGene','expectedTranscriptCount','offTargetGeneCount','offTargetTranscriptCount','sameGeneAdditionalSiteCount','maxOffTargetRisk','rnaAssessmentJSON','rnaSitesJSON','offTargetGroupsJSON','targetIdentificationJSON','atgPolicy','sequenceAuditJSON','transcriptCoverageJSON','targetRegionsJSON','structureJSON','editSiteGroupJSON'];
    return '\uFEFF' + [columns.concat(extra).join(','), ...report.candidates.map(c => columns.map(k => quote(c[k] ?? '')).concat([JSON.stringify(c.repairs || []),JSON.stringify(c.customElements || []),JSON.stringify(c.designNotes || []),report.settings.mode,report.designSource,report.logicMode||report.settings.logicMode||'single',JSON.stringify(c.logicScore||{}),c.secondTargetStart??'',c.secondTargetEnd??'',c.secondTargetLength??'',c.secondMotif??'',c.secondRepairCount??'',report.blast?.reference.assembly ?? '',report.blast?.reference.release ?? '',report.blast?.reference.fastaSHA256 ?? '',c.assembly?.dna ?? '',c.assembly?.length ?? '',c.assembly?.sensorStart ?? '',c.assembly?.sensorEnd ?? '',c.assembly?.editPosition ?? '',c.assembly?.upstream2a ?? '',c.assembly?.downstream2a ?? '',c.assembly?.linker ?? '',JSON.stringify(c.assembly || {}),c.recommendationScore.total??'',JSON.stringify(c.recommendationScore),JSON.stringify(designSteps(c,report.settings)),c.targetGene??'',c.expectedTranscriptCount??'',c.offTargetGeneCount??'',c.offTargetTranscriptCount??'',c.sameGeneAdditionalSiteCount??'',c.maxOffTargetRisk??'',JSON.stringify(c.rnaAssessment||{}),JSON.stringify(c.rnaSites||[]),JSON.stringify(c.offTargetGroups||[]),JSON.stringify(report.blast?.targetIdentification||{}),report.settings.atgPolicy,JSON.stringify(c.sequenceAudit||{}),JSON.stringify(c.transcriptCoverage||{}),JSON.stringify(c.targetRegions||[]),JSON.stringify(c.structure||{}),JSON.stringify(c.editSiteGroup||{})].map(quote)).join(','))].join('\r\n');
  }
  function assembledFasta(report, { allCandidates = false } = {}) {
    const candidates = report.blast?.status === 'completed' && !allCandidates ? report.candidates.filter(c => c.recommended) : report.candidates;
    return candidates.map(c => {
      const a = c.assembly;
      const coding=`>${c.id} insert_DNA_5to3 logic=${a.logicMode||'single'} mirna_sites=${a.mirnaSites?.length||0} upstream2a=${a.upstream2a} downstream2a=${a.downstream2a} linker=${a.linker || 'none'} upstream_start=${a.upstreamStart||'none'} coding_start=${a.codingStart||1} sensor=${a.sensorStart}-${a.sensorEnd} edit_A=${a.editPosition} specificity=${c.specificity} engineering_score=${c.recommendationScore.total??'unassessed'}${scoreHeader(c)}${c.rnaAssessment?' pairing_risk_index='+(c.maxOffTargetRisk??'unconfirmed')+' non_target_genes='+c.offTargetGeneCount:''} activity=not_validated vector_junctions=not_checked\n${a.dna.match(/.{1,60}/g).join('\n')}`;
      const utr=a.utrDNA?`\n>${c.id}_3pUTR_miRNA_sites count=${a.mirnaSites?.length||0} length=${a.utrDNA.length}\n${a.utrDNA.match(/.{1,60}/g).join('\n')}`:'';
      return coding+utr;
    }).join('\n') + '\n';
  }
  const api = { VERSION, TWO_A_LIBRARY, SCORING, RNA_SCORING, RNA_RISK_THRESHOLDS, compareRanked, CODON_RULES, gateStemEvidence, finalizeScores, sequenceAudit, scoreCandidate, scoreAndRank, designSteps, parseSequence, parseLengths, parseCustomElements, compareCandidates, design, reverseComplement: rc, translate, homopolymers, fasta, assembledFasta, csv };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Radar = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
