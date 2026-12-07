"use strict";

const radarChineseLabels = {
  "SenseRNA: RNA Programming Sensor Design System": "SenseRNA:RNA感知编程智能设计系统",
  "SenseRNA local designer v1.14 · Independent implementation based on published ADAR-Sense methods": "SenseRNA 本地设计器 v1.14 · 借鉴 ADAR-Sense 公开方法的独立实现",
  "RADAR · RNA Sensor Design": "RADAR · RNA 感知区设计",
  "RADAR: ADAR RNA Sensor Designer": "RADAR: ADAR RNA 感知器设计",
  "Endogenous RNA sensing · Transcript matching and off-target screening": "内源 RNA 驱动的表达开关 · 成熟转录本配对与潜在脱靶筛查",
  "Local engine": "本机运行",
  "Sequence and settings": "序列与选项",
  "Target input": "目标输入",
  "Target sequence": "目标序列",
  "Paste a single FASTA or forward RNA / DNA sequence": "粘贴单条 FASTA 或正向 RNA / DNA 序列",
  "One FASTA record · Up to 200,000 nt": "单条 FASTA · 最多 200,000 nt",
  "Limit design range": "限定设计区间",
  "Start": "起点",
  "End": "终点",
  "Enter end coordinate": "输入终点",
  "Coordinates are 1-based and inclusive. The whole sensor window must fit in the range.": "原始输入坐标，从 1 起算、包含两端；完整感知窗口须在区间内。",
  "Sensor length / nt": "感知长度 / nt",
  "Host references": "宿主参考库",
  "Human · cDNA + ncRNA": "人 · cDNA + ncRNA",
  "Mouse · cDNA + ncRNA": "小鼠 · cDNA + ncRNA",
  "Allow unequal arm lengths": "允许左右臂长不同",
  "Sequence rules": "序列规则",
  "Design mode": "设计模式",
  "Flexible repair · 2026": "灵活修复 · 2026",
  "Strict screening": "严格筛选",
  "Central motif": "中心基序",
  "CCA + extended motifs (exploratory)": "CCA + 扩展基序（探索）",
  "Max. extra repairs": "额外修复上限",
  "Protection per arm / nt": "单侧保护 / nt",
  "Min. GC %": "GC 下限 %",
  "Max. GC %": "GC 上限 %",
  "Codon repair": "密码子修复",
  "Downstream in-frame ATG + extra stops": "下游同框 ATG＋额外终止",
  "All in-frame ATG + extra stops": "全部同框 ATG＋额外终止",
  "Extra in-frame stops only": "仅额外同框终止",
  "Homopolymers: ≤5 nt per run, ≤10 nt total in runs ≥4 nt.": "同聚物：最长 ≤5 nt，≥4 nt 累计 ≤10 nt。",
  "Flanking elements": "上下游元件",
  "Logic mode": "逻辑构型",
  "Single sensor (default)": "单 sensor（默认）",
  "AND: Two sensors in series": "AND：串联两个 sensor",
  "NOT: Add miRNA repression sites": "NOT：加入 miRNA 抑制位点",
  "AND second target sequence": "AND 第二条目标序列",
  "Paste a second mature transcript or one FASTA record": "粘贴第二条成熟转录本或单条 FASTA",
  "Each target is designed and screened separately, then paired by score. Both central switches must be edited for downstream readthrough.": "两条目标分别设计并做成熟转录本筛查，再按评分配对串联；两个中心开关都编辑后才连通下游。",
  "NOT miRNA binding-site DNA": "NOT miRNA 结合位点 DNA",
  "One per line, 5′ → 3′": "每行一个，5′ → 3′",
  "Enter one 16–200 nt MRE DNA sequence per line": "输入 16–200 nt 的 MRE DNA 序列，每行一个",
  "Site spacer DNA": "位点间隔 DNA",
  "Optional, e.g. GCGC": "可选，如 GCGC",
  "Sites are recorded in the output 3′ UTR. miRNA names do not establish activity. Sites are excluded from sensor BLAST.": "位点会加入输出 3′ UTR；只作组装记录，不从 miRNA 名称推断活性，也不计入 RADAR 感知区 BLAST。",
  "Upstream of sensor": "感知区上游",
  "None": "不添加",
  "Downstream of sensor": "感知区下游",
  "GCCACC + ATG · Use for translation initiation at the sensor. Position +4 comes from the following sequence.": "GCCACC＋ATG · 从感知区起始翻译时使用；+4 位保留后续序列。",
  "Add a GSG linker to selected 2A elements": "为所选 2A 添加 GSG 连接肽",
  "Generate and match sensors": "生成感知序列并匹配",
  "Cancel matching": "取消匹配",
  "Design results": "设计结果",
  "Quick start": "快速开始",
  "Paste a target transcript, then choose a reference library and sensor length to generate candidates.": "粘贴目标转录本，选择参考库与感知长度，生成候选序列。",
  "Paste a forward mature RNA sequence or one FASTA record.": "粘贴成熟 RNA 的正向序列或单条 FASTA。",
  "Choose a sensor window length from 72 to 153 nt.": "在下拉菜单中选择 72–153 nt 的感知窗口长度。",
  "Optionally set the design range, allow unequal arm lengths, or adjust repair and protection limits.": "可限定设计区间、勾选不同左右臂长，调整修复上限和中心保护区。",
  "Add an upstream Kozak + ATG or 2A, or a downstream 2A. Selected elements appear in the design steps.": "按需选择上游 Kozak＋ATG 或 2A、下游 2A，添加过程会显示在右侧设计步骤中。",
  "Select the human or mouse transcript library and click Generate and match sensors.": "选择人或小鼠成熟转录本库，点击“生成感知序列并匹配”。",
  "Results include scores, sensor DNA, editing steps, BLAST sites, and filter reasons. Click a DNA sequence to copy it.": "结果将在这里显示：推荐评分、感知 DNA、逐步修改记录、BLAST 位点及过滤原因。点击任意 DNA 序列即可复制。",
  "The full input identifies the target gene. The final sensor is screened for off-targets and annotated with transcript coverage, CDS/UTR regions, mismatches, and bystander A positions. Scoring considers RNA structure, target binding, background indicators, and the output path. Missing structure calculations yield a score range. Structure weights are uncalibrated and do not predict editing rates.": "用整条输入识别目标基因，以最终感知区检查潜在脱靶，并标注转录本覆盖、CDS/UTR、错配及旁观者 A。综合评分纳入 RNA 结构、目标结合、低背景线索与输出通路。结构计算未完成时显示分数区间；结构权重为未标定工程规则，不预测实际编辑率。",
  "Core sensor DNA · 5′ → 3′": "核心感知区 DNA · 5′ → 3′",
  "Input sequence and sensor sites": "输入序列与感知位点",
  "Previous": "上一页",
  "Next": "下一页",
  "Filtered windows": "被过滤的窗口",
  "Filter by reason": "按过滤原因查看",
  "RADAR local designer v1.14 · Independent implementation based on published ADAR-Sense methods": "RADAR local designer v1.14 · 借鉴 ADAR-Sense 公开方法的本地独立实现",
  "The pairing risk index does not predict editing probability. Response also depends on RNA abundance, localization, accessibility, and ADAR activity.": "配对风险指数不是编辑概率；响应还取决于 RNA 丰度、定位、可及性及 ADAR 活性。",
  "Language": "语言",
  "The mature transcript the sensor is designed against. A different sequence changes every candidate, the BLAST screen, and the transcript coverage.": "感知区所针对的成熟转录本。更换序列会改变全部候选、BLAST 筛查和转录本覆盖结果。",
  "Off searches the whole input sequence. On searches only inside the start and end positions below. Windows that extend past either position are excluded.": "关闭时搜索整条输入序列。开启后只在下方的起点和终点之间搜索，越过任一端点的窗口会被排除。",
  "First input position of the search range, 1-based and inclusive. A larger value removes candidates near the 5′ end of the input.": "搜索区间的起点，从 1 起算且包含该位置。数值调大会去掉靠近输入 5′ 端的候选。",
  "Last input position of the search range, 1-based and inclusive. A smaller value removes candidates near the 3′ end of the input.": "搜索区间的终点，从 1 起算且包含该位置。数值调小会去掉靠近输入 3′ 端的候选。",
  "Total length of the sensor window in nt. A different length changes which windows are scanned and which candidates pass. In Strict screening mode, only 72 and 90 nt can be selected.": "感知窗口的总长度（nt）。长度不同，扫描的窗口和通过筛选的候选都会变化。严格筛选模式下只能选择 72 和 90 nt。",
  "Selects the human or mouse cDNA and ncRNA library for off-target matching. Each library holds different transcripts, so the same sensor can have different matches in each host.": "选择用于脱靶匹配的人或小鼠 cDNA 与 ncRNA 参考库。两个参考库包含的转录本不同，同一感知区在两种宿主中的匹配结果可能不同。",
  "Adds layouts where the left and right arms differ in length, so the search tests more windows. The candidate count can rise sharply. Each candidate’s details show its arm split, and the top of the ranked list can stay the same.": "加入左右臂长不同的布局，搜索的窗口数量随之增加，候选数可能大幅上升。每个候选的详情会显示臂长分配，排名靠前的结果可能与关闭时相同。",
  "Flexible repair edits extra in-frame codons up to the limit set below and keeps the windows that pass. Strict screening rejects windows that contain extra in-frame stop codons, hides the repair limits, and turns off codon repair, so fewer windows pass.": "灵活修复会在下方的上限内修改额外的同框密码子，并保留通过筛选的窗口。严格筛选会排除含有额外同框终止密码子的窗口，并隐藏修复上限和保护区设置、关闭密码子修复，通过的窗口因此减少。",
  "Sets which central motifs can serve as the editing site. The extended set also allows GCA, TCA, and CAA, which adds candidates. These motifs are exploratory.": "设定可用作编辑位点的中心基序。扩展集另外允许 GCA、TCA 和 CAA，会增加候选数量，这些基序属于探索性选项。",
  "Maximum number of extra codon repairs allowed in one sensor. A higher limit passes more windows, but the sensor differs from the input at more positions. Applies only in Flexible repair mode.": "单个感知区允许的额外密码子修复次数上限。上限越高，通过的窗口越多，但感知区与输入序列的差异位点也越多。仅灵活修复模式生效。",
  "Length on each side of the central switch where codon repairs are not allowed. A larger value protects more of the sequence around the editing site, and any window that needs a repair inside this region is rejected. Applies only in Flexible repair mode.": "中心开关两侧各自禁止修复的长度。数值越大，编辑位点附近受保护的序列越多，需要在保护区内修复的窗口会被排除。仅灵活修复模式生效。",
  "Lowest allowed GC content of the final sensor. Windows below this value are rejected, so raising it removes AT-rich windows.": "最终感知区允许的最低 GC 含量。低于该值的窗口会被排除，调高会去掉 AT 含量高的窗口。",
  "Highest allowed GC content of the final sensor. Windows above this value are rejected, so lowering it removes GC-rich windows.": "最终感知区允许的最高 GC 含量。高于该值的窗口会被排除，调低会去掉 GC 含量高的窗口。",
  "Sets which in-frame ATG codons are repaired in Flexible repair mode. Downstream in-frame ATG repairs only the ATGs after the central switch. All in-frame ATG repairs every ATG, as in the published ADAR-Sense method. Extra in-frame stops only keeps every ATG, so ATG codons that could start translation remain.": "设定灵活修复模式下哪些同框 ATG 会被修复。下游同框 ATG 只修复中心开关下游的 ATG。全部同框 ATG 会修复每一个 ATG，与已发表方法一致。仅额外同框终止会保留所有 ATG，因此可能起始翻译的 ATG 会保留。",
  "Single sensor designs one target. AND places a second sensor in series, so both central switches must be edited before downstream readthrough. NOT adds miRNA binding sites to the 3′ UTR. Changing the mode clears the inputs for the other modes.": "单 sensor 只设计一个目标。AND 串联第二个 sensor，两个中心开关都编辑后下游才会连通。NOT 在 3′ UTR 中加入 miRNA 结合位点。切换模式会清空其他模式的输入。",
  "Second mature transcript for the AND design. Each target is designed and screened separately, and the pair receives the lower of the two sensor scores.": "AND 设计使用的第二条成熟转录本。两个目标分别设计和筛查，配对的综合分取两个 sensor 中较低的分数。",
  "miRNA binding-site DNA added to the output 3′ UTR, one site per line, each 16–200 nt. The sites change the assembled insert but are not screened by BLAST. The sequence alone does not show that the miRNA will repress the sensor.": "加入输出 3′ UTR 的 miRNA 结合位点 DNA，每行一个，每个 16–200 nt。位点会改变组装后的插入片段，但不参与 BLAST 筛查。序列本身不能说明该 miRNA 会抑制感知区。",
  "Optional DNA placed between neighboring binding sites in the 3′ UTR, which changes the spacing between sites. Accepts A, C, G, and T up to 60 nt. Applies only in NOT mode.": "可选的 DNA 间隔，插入相邻结合位点之间，改变位点在 3′ UTR 中的距离。仅接受 A、C、G、T，最长 60 nt，只在 NOT 模式下生效。",
  "Adds an element before the sensor. Kozak＋ATG adds GCCACC and an ATG, and translation starts at that ATG. P2A, T2A, E2A, and F2A add a 2A peptide that separates the upstream product from the sensor during translation.": "在感知区前加入元件。Kozak＋ATG 加入 GCCACC 和 ATG，翻译从该 ATG 开始。P2A、T2A、E2A、F2A 加入 2A 肽段，使翻译时上游产物与感知区产物分开。",
  "Adds a 2A peptide after the sensor, which separates the sensor-linked product from the downstream protein during translation.": "在感知区后加入 2A 肽段，翻译时使感知区相关产物与下游蛋白分开。",
  "Adds a 9 nt GSG linker before each selected 2A element. Has no effect when both 2A selections are None.": "在所选的每个 2A 元件前加入 9 nt 的 GSG 连接肽。上游和下游 2A 都选择“不添加”时不生效。",
  "Explain this setting": "说明此设置"
};

const radarEnglishLabels = {
  '接受单条 FASTA · A/C/G/U 或 A/C/G/T': 'One FASTA record · A/C/G/U or A/C/G/T',
  '无法连接 RADAR 服务。若在本机运行，请执行 npm start 并打开 http://127.0.0.1:8765。': 'Could not reach RADAR. If running RADAR locally, run npm start and open http://127.0.0.1:8765.',
  '继续查看任务': 'Resume checking job',
  '正在提交任务…': 'Submitting job…',
  '任务不存在或已过期。': 'The job was not found or has expired.',
  '任务失败。': 'The job failed.',
  '正在确认取消…': 'Confirming cancellation…',
  '未能确认取消，任务可能仍在运行。可继续查看或再次取消。': 'Cancellation could not be confirmed. The job may still be running. Resume checking or try to cancel again.',
  '已有 BLAST 任务在运行，请等待完成或取消。': 'A BLAST job is already running. Wait for it to finish, or cancel it.',
  '复制失败，请选中序列手动复制。': 'Copy failed. Select and copy the sequence manually.',
  '点击复制完整 DNA 序列': 'Click to copy the full DNA sequence',
  '复制此处完整 DNA 序列': 'Copy the full DNA sequence',
  '输入长度 / nt': 'Input length / nt',
  '目标窗口 / nt': 'Target window / nt',
  '序列规则候选': 'Candidates passing sequence filters',
  '低配对风险候选': 'Low pairing-risk candidates',
  '输入序列与感知位点': 'Input sequence and sensor sites',
  '全长输入序列的全部候选位置': 'All candidate sites across the input sequence',
  '上一段输入序列': 'Previous sequence segment',
  '下一段输入序列': 'Next sequence segment',
  '输入序列': 'Input sequence',
  '输入链 5′→3′ · 色条左箭头：反向互补的感知链方向 · 红线：开关在输入上的对位 · 坐标从 1 起算': 'Input strand 5′→3′ · Left arrows show the reverse-complement sensor direction · Red lines mark switch positions · Coordinates are 1-based',
  '感知序列候选': 'Sensor candidates',
  '编号': 'ID',
  '序列': 'Sequence',
  '评分': 'Score',
  '左右臂': 'Arms',
  '额外修复数量': 'Extra repairs',
  '待评估': 'Pending',
  '未知': 'Unknown',
  '未确认': 'Unconfirmed',
  '未评估': 'Not assessed',
  '已被元件替换': 'Replaced by an inserted element',
  '低配对风险 · 功能待验证': 'Low pairing risk · Function unverified',
  '检出高配对风险额外位点': 'Additional high-risk pairing sites found',
  '检出中配对风险额外位点': 'Additional medium-risk pairing sites found',
  '目标 RNA 对位未确认': 'Target RNA alignment unconfirmed',
  '目标基因归属有歧义': 'Ambiguous target gene assignment',
  '匹配/注释结果不完整': 'Incomplete matching or annotations',
  '两个目标均已确认': 'Both targets confirmed',
  '至少一个目标需核查': 'At least one target needs review',
  '综合工程评分，按分数从高到低排序': 'Composite score, sorted highest first',
  '宿主搜索证据不足或输入映射无效，无法给出综合评分': 'Composite score unavailable due to insufficient search evidence or invalid input mapping',
  '逐步设计过程 · 原始目标 → 最终序列': 'Design steps · Original target → Final sequence',
  'RNA 配对、结合与背景评估': 'RNA pairing, binding, and background assessment',
  '核心密码子起点': 'Start of core codon',
  '修复': 'Repair',
  '最终变更碱基位置': 'Final position of changed base',
  '输入对位位置': 'Aligned input position',
  '同框 ATG（不一定作为起始位点）': 'In-frame ATG (potential start site)',
  '中心 TAG': 'Central TAG',
  '额外修复碱基': 'Extra repaired base',
  '自定义元件': 'Custom element',
  '终止 / 中心 TAG': 'Stop / central TAG',
  '修改碱基': 'Changed base',
  '插入元件': 'Inserted element',
  '删除区域': 'Deleted region',
  '修改前 · 5′→3′': 'Before · 5′→3′',
  '基因': 'Gene',
  '类别': 'Category',
  '转录本数': 'Transcripts',
  '位点数': 'Sites',
  '最高配对风险': 'Highest pairing risk',
  '全部': 'All',
  '两侧不足': 'Insufficient flanking sequence',
  '额外终止': 'Extra stop codon',
  '保护区修复': 'Repair in protected region',
  '修复超限': 'Repair limit exceeded',
  '阅读框 / 元件': 'Reading frame / element',
  '同聚物': 'Homopolymer',
  '合成筛选条件用于工程取舍，不代表已证明无功能。': 'These filters support design trade-offs. Function has not been experimentally ruled out.',
  '无该类别的保留明细。': 'No retained details for this category.',
  '没有被序列规则过滤的窗口。': 'No windows were rejected by the sequence filters.',
  '未通过序列规则，未进行 BLAST，也未计算推荐评分。': 'Failed the sequence rules. BLAST and the recommendation score were not calculated.',
  '原始目标窗口 · 5′→3′': 'Original target window · 5′→3′',
  '未通过筛选的诊断感知区 · 5′→3′': 'Rejected diagnostic sensor · 5′→3′',
  '中央 TAG': 'Central TAG',
  '目标中心基序': 'Target central motif',
  '该窗口未完成有效感知区构建。': 'A valid sensor could not be built for this window.',
  '提取原始目标窗口': 'Extract original target window',
  '参考 ADAR-Sense 2026 预印本 Fig. 3 的分步标色方式。所有链按 5′→3′ 展示；碱基位置默认 1-based，另行标注的密码子索引为 0-based。点击序列复制该步骤的完整 DNA；选择上游起始或 2A 时，末步序列包含所选元件。': 'Step colors follow Fig. 3 of the ADAR-Sense 2026 preprint. Strands are shown 5′→3′. Base positions are 1-based by default, and codon indices marked separately are 0-based. Click a sequence to copy the full DNA for that step. When an upstream start or 2A is selected, the final step includes the selected elements.',
  '生成反向互补序列 RevComp': 'Generate reverse-complement sequence (RevComp)',
  '以下序列按 5′→3′ 展示；密码子从本窗口第 1 位开始分组。中心识别密码子、同框 ATG 与终止密码子分别标色。': 'Shown 5′→3′. Codons are grouped from position 1 of this window. The central recognition codon, in-frame ATG, and stop codons are colored separately.',
  '核查窗口筛选条件': 'Check window filter criteria',
  '得到最终感知区 Sensor': 'Final sensor region',
  '点击任意 DNA 序列即可复制 · 5′→3′ · 红色中心 TAG · 下划线表示额外修改': 'Click any DNA sequence to copy · 5′→3′ · Red central TAG · Underline marks extra edits',
  '仅列出除开关外的 A，未预测是否发生编辑。紫色标记旁观者，红色标记开关。': 'Only A residues other than the switch are listed. Whether editing occurs is not predicted. Purple marks bystanders, and red marks the switch.',
  'CDS/UTR 注释未确认。覆盖只计精确窗口；注释不代表实际表达，区域不另加分。': 'CDS/UTR annotation is not confirmed. Coverage counts exact windows only. Annotation does not indicate actual expression, and regions add no score.',
  '* 表示终止；其后仅作同框密码子核查。开关 UAG 的 A 编辑为 I 后按 G 解码。': '* marks a stop codon. Codons after it are checked in frame only. After the A in switch UAG is edited to I, it is decoded as G.',
  '修复 UAG 下游同框 ATG 与两侧额外同框终止；保留上游 ATG。以下按各 AUG 自身阅读框查找下一终止；Kozak 仅检查 −3 嘌呤与 +4 G。': 'Repairs the in-frame ATG downstream of the UAG and extra in-frame stops on both sides. The upstream ATG is kept. The next stop is searched in each AUG’s own reading frame. Kozak checks only the −3 purine and the +4 G.',
  '异框终止保留，不按主阅读框修复。': 'Out-of-frame stops are kept and not repaired in the main frame.',
  '保留异框终止 · 感知区': 'Out-of-frame stop kept · sensor region',
  '片段阅读框完整、未编辑时仅中央同框终止、模拟编辑后无同框终止，各 1 分。尚未包含完整输出 CDS、翻译起始、RNA 稳定性或蛋白实测。': 'Insert reading frame intact, only a central in-frame stop when unedited, and no in-frame stop after simulated editing, each worth 1 point. The full output CDS, translation start, RNA stability, and protein measurements are not included yet.',
  '最终感知区（含修复与中心 TAG）对成熟转录本作反向互补匹配；2A 不进入查询。目标结合按输入序列评估，不要求目标存在于宿主库。仅在目标基因、精确窗口及最终感知区对位都确认后豁免该基因；目标未确认或归属有歧义时，全部宿主配对命中计入风险。按基因取最高风险，不按异构体数量重复扣分；不提供异构体特异性结论。': 'The final sensor (including repairs and the central TAG) is reverse-complement matched against mature transcripts. 2A is not used as a query. Target binding is evaluated on the input sequence and does not require the target to exist in the host library. A gene is exempt only when the target gene, exact window, and final sensor alignment are all confirmed. When the target is unconfirmed or its gene assignment is ambiguous, all host pairing hits count as risk. Each gene uses its highest risk, not a separate penalty per isoform. No isoform-specific conclusion is provided.',
  '配对风险指数：100 × [0.45 × 全长互补碱基比例 ＋ 0.55 × 开关 A 两侧各 10 nt 的互补碱基比例]；两项均排除开关 A 本身的必需错配，未覆盖位置计为无支持。≥80 为高、50–79.9 为中、<50 为低；均为工程阈值，不是结合能或编辑概率。中心相对碱基另行报告，未把非 C 碱基直接排除。': 'Pairing risk index: 100 × [0.45 × full-length complementary base fraction ＋ 0.55 × complementary base fraction within 10 nt on each side of switch A]. Both terms exclude the required mismatch at switch A. Uncovered positions count as no support. High is ≥80, moderate is 50–79.9, and low is <50. These are engineering thresholds, not binding energies or editing probabilities. Central relative bases are reported separately, and non-C bases are not excluded directly.',
  '未检出满足本次搜索条件的额外位点；参考库和 BLAST 启发式可能漏检，不等于证明零脱靶。': 'No additional sites met this search condition. The reference library and BLAST heuristics can miss sites, so this does not prove zero off-target binding.',
  '以上为工程评估，不代表实际编辑率、背景量或高表达；未核查完整载体与输出 CDS。': 'These are engineering estimates and do not represent actual editing rate, background level, or high expression. The full vector and output CDS were not checked.',
  '结构计算未完成，相关评分保留未知区间。': 'Structure calculation is incomplete. Related scores keep an unknown range.',
  '结构计算与设计对照': 'Structure calculation and design comparison',
  '◆ 标记开关 A；| 互补，× 错配，· 缺口。内源 RNA 按 3′→5′ 对位展示。该命中表示序列层面的潜在触发，不代表该 RNA 在细胞中表达或已发生编辑。': '◆ marks switch A. | complementary, × mismatch, · gap. The endogenous RNA is aligned 3′→5′. This hit indicates a potential sequence-level trigger. It does not show that the RNA is expressed or edited in cells.',
  'ATG→ATC 不能排除低效率的非 AUG 起始；起始核查也未覆盖全载体重起始与终止读穿。': 'ATG→ATC does not exclude low-efficiency non-AUG initiation. The start check also does not cover whole-vector reinitiation or stop-codon readthrough.',
  '额外密码子修复：无需修改': 'Extra codon repairs: none needed',
  '本候选无需修复额外密码子，RevComp 在此步保持不变。': 'This candidate needs no extra codon repairs, so RevComp is unchanged at this step.',
  '均不满足': 'None met',
  '绕过起始：下游可延伸至输出边界的同框 AUG': 'Bypass start: in-frame downstream AUG that can extend to the output boundary',
  '感知器同源二聚体未计算，保留未知。': 'Sensor homodimer not calculated. Kept as unknown.',
  '目标局部结构未完成。': 'Target local structure is incomplete.',
  '共同折叠中心对位未完成。': 'Co-folded central alignment is incomplete.',
  '感知侧结构未完成。': 'Sensor-side structure is incomplete.',
  '游离插入片段结构未完成。': 'Free insert structure is incomplete.',
  '自身结构可及性': 'Self-structure accessibility',
  '低背景线索': 'Low background indicators',
  '背景线索': 'Background indicators',
  '潜在绕过起始': 'Potential start bypass',
  '自身双侧茎': 'Self duplex stem',
  '分子间双侧茎': 'Intermolecular duplex stem',
  '输出通路': 'Output path',
  '编辑后可读通': 'Readable after editing',
  '未编辑': 'Unedited',
  '仅中央 UAG 终止': 'Central UAG stop only',
  '插入片段阅读框': 'Insert reading frame',
  '完整': 'Complete',
  '检查范围：感知区及所选上下游元件': 'Scope: sensor region and selected flanking elements',
  '完整配对与转录本覆盖': 'Full pairing and transcript coverage',
  '完整序列配对': 'Full sequence pairing',
  '感知位置': 'Sensor position',
  '输入位置': 'Input position',
  '碱基对': 'Base pair',
  '非标准配对': 'Non-standard pair',
  '距开关 / nt': 'Distance from switch / nt',
  '错配': 'Mismatch',
  '编辑开关': 'Editing switch',
  '感知 DNA · 5′→3′': 'Sensor DNA · 5′→3′',
  '目标 DNA · 5′→3′': 'Target DNA · 5′→3′',
  '链': 'Strand',
  '位置': 'Position',
  '5′ 邻域': "5′ neighborhood",
  '对位碱基': 'Aligned base',
  '感知': 'Sensor',
  '目标': 'Target',
  '非目标基因': 'Non-target gene',
  '参考转录本覆盖': 'Reference transcript coverage',
  '精确目标窗口覆盖': 'Exact target window covers',
  '条同基因转录本。': 'same-gene transcripts.',
  '转录本': 'Transcript',
  '窗口 / nt': 'Window / nt',
  '区域': 'Region',
  '反向互补 DNA · 5′→3′': 'Reverse-complement DNA · 5′→3′',
  '翻译与起始位点': 'Translation and start sites',
  '插入片段翻译': 'Insert translation',
  '编辑后': 'After editing',
  '插入位置 / 来源': 'Insertion position / source',
  '阅读框 / 开关侧': 'Frame / switch side',
  'Kozak 线索': 'Kozak context',
  '后续路径': 'Downstream path',
  '一个关键位点': 'One key site',
  '延伸至片段边界': 'Extends to the insert boundary',
  '两个关键位点': 'Two key sites',
  '插入位置': 'Insertion position',
  '密码子': 'Codon',
  '阅读框': 'Frame',
  '处理 / 来源': 'Treatment / source',
  '保留中央开关': 'Central switch kept',
  '中心改造前': 'Before central modification',
  '最终中心 TAG': 'Final central TAG',
  '潜在旁观者 A': 'Potential bystander A',
  '中心预期对位': 'Expected central alignment',
  '目标开放代价': 'Target opening cost',
  '感知开放代价': 'Sensor opening cost',
  'kcal/mol · 开放代价越低，模型中越易露出': 'kcal/mol · Lower opening cost means the region is more exposed in the model',
  '未计算': 'Not calculated',
  '转录本脱靶': 'Transcript off-target',
  '目标结合': 'Target binding',
  '下游输出能力': 'Downstream output capability',
  '合成重复负担': 'Synthetic repeat burden',
  '目标中心可及性': 'Target central accessibility',
  '结合后中心对位': 'Central alignment after binding',
  '感知侧中心可及性': 'Sensor central accessibility',
  '自身开关邻域双侧茎': 'Self switch-neighborhood duplex stem',
  '感知器之间的双侧茎': 'Duplex stem between sensors',
  '非目标位点风险': 'Non-target site risk',
  '最终序列互补': 'Final sequence complementarity',
  '绕过开关的同框 AUG': 'In-frame AUG bypassing the switch',
  '编辑后翻译通路': 'Post-edit translation path',
  '同聚物超出碱基': 'Excess homopolymer bases',
  'CDS（含终止密码子）': 'CDS (including stop codon)',
  '跨 CDS / UTR 边界': 'Spans the CDS/UTR boundary',
  'CDS 上游 · 起点完整性未确认': 'Upstream of CDS · Start completeness unconfirmed',
  'CDS 下游 · 终点完整性未确认': 'Downstream of CDS · End completeness unconfirmed'
};

const radarEnglishPatterns = [
  [/^(.+ nt) · 目标 5′→3′$/, '$1 · Target 5′→3′'],
  [/^请求失败（HTTP (\d+)）$/, 'Request failed (HTTP $1)'],
  [/^人(成熟转录本) 尚未就绪/, 'Human transcript reference is not ready'],
  [/^小鼠(成熟转录本) 尚未就绪/, 'Mouse transcript reference is not ready'],
  [/下载 ([\d.]+)%/, 'Download $1%'],
  [/正在下载/, 'Downloading'],
  [/正在合并成熟转录本/, 'Merging mature transcripts'],
  [/正在建立索引/, 'Building the index'],
  [/建库失败/, 'Reference setup failed'],
  [/参考库检查中/, 'Checking the reference'],
  [/请运行 node setup-transcriptomes\.js/, 'Run node setup-transcriptomes.js'],
  [/^设计区间(起点|终点)不能为空。$/, (_, field) => `Enter the range ${field === '起点' ? 'start' : 'end'}.`],
  [/^设计区间(起点|终点)须填写整数坐标，不能使用小数或其他字符。$/, (_, field) => `Enter an integer for the range ${field === '起点' ? 'start' : 'end'}.`],
  [/^设计区间(起点|终点)必须大于或等于 1。$/, (_, field) => `The range ${field === '起点' ? 'start' : 'end'} must be at least 1.`],
  [/^设计区间起点 (\d+) 不能大于终点 (\d+)。$/, 'Range start $1 must be at or before range end $2.'],
  [/^设计区间 (\d+–\d+) 超出输入序列长度 (\d+) nt；最大坐标为 \d+。$/, 'Range $1 extends past the $2 nt input sequence.'],
  [/^设计区间 (\d+–\d+) 仅 (\d+) nt，容纳不了 (.+) nt 完整窗口；请扩大区间或减小感知长度。$/, 'Range $1 is $2 nt and cannot fit a $3 nt window. Widen the range or choose a shorter sensor length.'],
  [/^连接中断，正在重试（(\d+\/3)）…$/, 'Connection interrupted. Retrying ($1)…'],
  [/^暂时无法读取任务状态。任务编号：(.+)。可继续查看或尝试取消。$/, 'Job status is temporarily unavailable. Job ID: $1. Resume checking or try to cancel.'],
  [/^Sensor ([AB])：/, 'Sensor $1: '],
  [/准备本地 BLAST/, 'Preparing local BLAST'],
  [/正在匹配 (.+) 条成熟转录本，查询 (\d+) 条最终感知区及原始目标/, 'Matching $2 final sensors and the original target against $1 mature transcripts'],
  [/正在用原始输入及目标窗口确认目标基因和预期转录本/, 'Confirming the target gene and expected transcripts'],
  [/正在检查开关 A 附近配对、归属目标基因并汇总非目标转录本/, 'Checking pairing near switch A and summarizing matches'],
  [/正在评估目标局部可及性、感知区折叠和双链结构/, 'Assessing target accessibility, sensor folding, and duplex structure'],
  [/。候选较多时可能需要数分钟。$/, '. Large candidate sets can take several minutes.'],
  [/^已复制 (\d+) nt DNA 序列$/, 'Copied $1 nt of DNA'],
  [/^(.+) 个窗口$/, '$1 windows'],
  [/^保留前 (\d+) \/ (\d+) 个窗口的详细记录；以下筛选仅包含这些明细，统计包含全部窗口。$/, 'Details retained for the first $1 of $2 windows. The filters apply to retained records and the totals cover all windows.'],
  [/^(\d+ \/ \d+) 页$/, 'Page $1'],
  [/^(?:两侧不足) (\d+) · 额外终止 (\d+) · 保护区需修复 (\d+) · 修复超限 (\d+) · 阅读框\/元件 (\d+) · GC (\d+) · 同聚物 (\d+)。统计按每个窗口最先触发的规则计一次；同一窗口可有多项合成不合格原因。$/, 'Insufficient flanks $1 · Extra stop $2 · Protected-region repair $3 · Repair limit $4 · Frame/element $5 · GC $6 · Homopolymer $7. Each window is counted under its first failing rule.'],
  [/^(?:指定区间 (\d+–\d+)|输入)两侧不足：左侧缺 (\d+) nt，右侧缺 (\d+) nt。完整窗口须位于(?:指定区间|输入序列)内。$/, (_, range, left, right) => `${range ? `Design range ${range}` : 'Input'} lacks flanking sequence: ${left} nt missing on the left and ${right} nt on the right. A complete window must fit inside ${range ? 'the design range' : 'the input sequence'}.`],
  [/^严格模式下存在额外同框终止密码子，反向互补感知链起点：(.+)（1-based）。$/, 'Strict screening found extra in-frame stop codons at reverse-complement sensor start positions $1 (1-based).'],
  [/^中央密码子两侧各 (\d+) nt 的保护区内需要修复，反向互补感知链密码子起点：(.+)（1-based）。当前策略不放行也不强改保护区，请改选窗口或位点。$/, (_, flank, starts) => `Repairs are needed inside the ${flank} nt protected region on each side of the central codon, at reverse-complement sensor codon starts ${starts.split('、').join(', ')} (1-based). This setting neither passes nor edits the protected region. Choose a different window or site.`],
  [/^目标窗口 (\d+–\d+)$/, 'Target window $1'],
  [/^· (\d+) nt · 目标臂 (\d+)\/(\d+) nt$/, '· $1 nt · Target arms $2/$3 nt'],
  [/^(全部|两侧不足|额外终止|保护区修复|修复超限|阅读框 \/ 元件|同聚物) (\d+)$/, (_, label, count) => `${radarEnglishLabels[label]} ${count}`],
  [/^需要修复 (\d+) 处，超过上限 (\d+) 处。$/, 'Needs $1 repairs, which exceeds the limit of $2.'],
  [/^最终感知区 GC (.+)%，不在 (.+)–(.+)% 范围。$/, 'Final sensor GC $1%, outside the $2–$3% range.'],
  [/^最长同聚物 (\d+) nt，超过上限 (\d+) nt。$/, 'Longest homopolymer is $1 nt, above the $2 nt limit.'],
  [/^所有 ≥4 nt 同聚物累计 (\d+) nt，超过上限 (\d+) nt。$/, 'Homopolymers of 4 nt or more total $1 nt, above the $2 nt limit.'],
  [/^下游同框 AUG 可能绕过 UAG 起始；按定向工程策略移除该 AUG。$/, 'A downstream in-frame AUG could bypass the UAG start. The current policy removes this AUG.'],
  [/^按 ADAR-Sense 论文复现策略处理额外同框 ATG。$/, 'Extra in-frame ATG codons are handled with the ADAR-Sense paper reproduction policy.'],
  [/^避免上游提前终止，保留核糖体到达中央开关的同框路径。$/, 'Avoids an early upstream stop and keeps the in-frame path to the central switch.'],
  [/^避免开关编辑后在下游再次同框终止。$/, 'Avoids a second in-frame stop downstream after switch editing.'],
  [/^指定区间 (\d+–\d+) 内/, 'In range $1, '],
  [/^输入序列中/, 'In the input sequence, '],
  [/未找到所选中心基序 (.+)。可扩大区间或检查基序选项。$/, 'no selected central motif ($1) was found. Widen the range or check the motif settings.'],
  [/没有通过序列规则的完整候选窗口。请查看下方过滤原因；中心位点在区间内但两臂越界的窗口也会被过滤。$/, 'no complete candidate window passed the sequence filters. See the reasons below. Windows extending outside the range are excluded.'],
  [/^查看候选 #(\d+)$/, 'View candidate #$1'],
  [/^展开或收起候选 (#.+)$/, 'Expand or collapse candidate $1'],
  [/^候选 (#.+) 详情$/, 'Candidate $1 details'],
  [/^中心连续配对模板跨度 (\d+) nt。$/, 'Central continuous pairing span: $1 nt.'],
  [/^评分依据 · (.+)$/, 'Score breakdown · $1'],
  [/^转录本脱靶与配对详情 · (\d+) 个位点$/, 'Transcript off-target and pairing details · $1 sites'],
  [/^输入序列 (\d+) 到 (\d+) 位及候选覆盖区$/, 'Input positions $1 to $2 and candidate coverage'],
  [/^覆盖 (\d+–\d+) · 开关对位 (.+)$/, 'Coverage $1 · Switch alignment $2'],
  [/^设计区间 (\d+–\d+)，含两端$/, 'Design range $1, inclusive'],
  [/ · 设计区间 (\d+–\d+)/, ' · Design range $1'],
  [/ · 全部 ([\d,]+) 条候选$/, ' · $1 candidates'],
  [/^输入第 (\d+)–(\d+) 位，(\d+) nt；目标左右臂 (\d+)\/(\d+) nt（对应感知链 (\d+)\/(\d+) nt）；目标基序 (\w+) 位于输入阅读相位 (\d+)。这不是目标自身 CDS 阅读框的自动注释。$/, (_, start, end, length, left, right, sensorLeft, sensorRight, motif, phase) => `Input positions ${start}–${end}, ${length} nt. Target arms ${left}/${right} nt (sensor strand ${sensorLeft}/${sensorRight} nt). Target motif ${motif} lies in input reading phase ${phase}. This is not an automatic annotation of the target’s own CDS reading frame.`],
  [/^序列 · 5′→3′ · (\d+) nt$/, 'Sequence · 5′→3′ · $1 nt'],
  [/^修改后 · 5′→3′ · (\d+) nt$/, 'Modified · 5′→3′ · $1 nt'],
  [/灵活模式：计划修复 (\d+) 处，上限 (\d+)；中心两侧各保护 (\d+) nt。/, 'Flexible mode: $1 planned repairs, limit $2. The central switch is protected by $3 nt on each side.'],
  [/最终感知区 GC ([\d.]+)%；最长同聚物 (\d+) nt，≥4 nt 同聚物累计 (\d+) nt。通过条件不等于活性验证。/, 'Final sensor GC $1%; longest homopolymer $2 nt; homopolymers of 4 nt or more total $3 nt. Passing these criteria does not establish activity.'],
  [/定向策略：仅修复中央 UAG 下游同框 ATG，上游 ATG 保留；两侧额外同框终止均修复，异框终止保留。该策略为工程取舍，未证明零泄漏。/, 'Targeted policy: only the in-frame ATG downstream of the central UAG is repaired, and the upstream ATG is kept. Extra in-frame stops on both sides are repaired, and out-of-frame stops are kept. This is an engineering trade-off and does not prove zero leakage.'],
  [/^修复额外终止密码子 (\w+) → (\w+)$/, 'Repair extra stop codon $1 → $2'],
  [/^修复额外 ATG密码子 (\w+) → (\w+)$/, 'Repair extra ATG codon $1 → $2'],
  [/^引入中心开关 (\w+) → TAG$/, 'Introduce central switch $1 → TAG'],
  [/^加入元件前的感知链第 (\d+)–(\d+) 位改为 TAG。此 TAG 保留在待克隆 DNA 中；ADAR 的 A→I 是细胞内后续事件。$/, 'Before insert elements are added, sensor-strand positions $1–$2 are changed to TAG. This TAG is kept in the DNA to be cloned. ADAR A→I editing is a later event inside the cell.'],
  [/^原始感知链第 (\d+)–(\d+) 位（0-based 密码子索引 (\d+)）；变更第 (\d+) 位，对应输入第 (\d+) 位。在最终感知区中的变更位置为 (\d+)。\s*/, 'Original sensor-strand positions $1–$2 (0-based codon index $3). Changed position $4 corresponds to input position $5. Position in the final sensor: $6. '],
  [/避免上游提前终止，保留核糖体到达中央开关的同框路径。/, 'Avoids an early upstream stop and keeps the in-frame path that ribosomes follow to the central switch.'],
  [/避免开关编辑后在下游再次同框终止。/, 'Avoids a second in-frame stop downstream after switch editing.'],
  [/下游同框 AUG 可能绕过 UAG 起始；按定向工程策略移除该 AUG。/, 'A downstream in-frame AUG could bypass the UAG start. Under the targeted engineering policy, this AUG is removed.'],
  [/ATC 仍可能参与低效率非 AUG 起始，不能据此认定零背景。/, 'ATC may still support low-efficiency non-AUG initiation, so background cannot be considered zero on this basis.'],
  [/^ATG→ATC 不能排除低效率的非 AUG 起始；起始核查也未覆盖全载体重起始与终止读穿。$/, 'ATG→ATC does not exclude low-efficiency non-AUG initiation. The start check also does not cover whole-vector reinitiation or stop-codon readthrough.'],
  [/^(\d+) nt；中心 TAG 起点 (\d+)，编辑 A 位于第 (\d+) 位。(\d+) 个点错配（含中心改造），不含插入\/删除。此序列用于感知区 BLAST；以下均为 1-based 碱基坐标。$/, '$1 nt. Central TAG starts at $2, and the edited A is at position $3. $4 point mismatches (including the central modification), no insertions or deletions. This sequence is used for sensor BLAST. All base coordinates are 1-based.'],
  [/^(\d+) nt · ([ACGTU]+) · 综合评分 (.+)$/, '$1 nt · $2 · Composite score $3'],
  [/^目标 (\d+–\d+)（(\d+) nt）$/, 'Target $1 ($2 nt)'],
  [/^感知左\/右臂 (\d+\/\d+) nt$/, 'Sensor left/right arms $1 nt'],
  [/^修复 (\d+) 处$/, 'Repairs: $1'],
  [/^最终点错配 (\d+) 处$/, 'Final mismatches: $1'],
  [/^宿主预期转录本 (\d+)$/, 'Expected host transcripts: $1'],
  [/^宿主潜在脱靶基因 (\d+)$/, 'Potential host off-target genes: $1'],
  [/^宿主潜在脱靶转录本 (\d+)$/, 'Potential host off-target transcripts: $1'],
  [/^同基因非精确窗口 (\d+)（仅提示）$/, 'Same-gene inexact windows: $1 (advisory only)'],
  [/^编辑 A：(\d+)$/, 'Edited A position: $1'],
  [/^原始分：脱靶 (\d+) · 目标结合 (\d+) · 自身结构 (\d+) · 低背景线索 (\d+) · 下游输出通路 (\d+) · 合成 (\d+)。总分按原始合计 × (\d+) \/ (\d+) 换算为百分制，保留各项相对权重。$/, 'Raw scores: off-target $1 · target binding $2 · self-structure $3 · low background $4 · downstream output $5 · synthesis $6. The total is the raw sum × $7 / $8, converted to a 100-point scale. Relative weights are kept.'],
  [/^非目标位点风险 · (.+)$/, 'Non-target site risk · $1'],
  [/^(\d+) × \(1 − ([\d.]+) \/ 100\)，取最高宿主潜在脱靶位点；目标未确认时全部宿主命中计入。异构体不重复计罚，未检出不证明无脱靶。$/, '$1 × (1 − $2 / 100), using the highest host potential off-target site. All host hits count when the target is unconfirmed. Isoforms are not penalized repeatedly. Non-detection does not prove the absence of off-target binding.'],
  [/^最终序列互补 · (.+)$/, 'Final sequence complementarity · $1'],
  [/^(\d+\/\d+) 个有效列标准互补；中央 TAG 排除，错配\/插入\/删除各计一次。$/, '$1 valid columns are standard complementary pairs. The central TAG is excluded. Mismatches, insertions, and deletions are each counted once.'],
  [/^(目标中心可及性|结合后中心对位|感知侧中心可及性|自身开关邻域双侧茎|感知器之间的双侧茎) · (未知|[\d.]+) \/ (\d+)$/, (_, label, points, max) => `${radarEnglishLabels[label]} · ${radarEnglishLabels[points] ?? points} / ${max}`],
  [/^绕过开关的同框 AUG · (.+)$/, 'In-frame AUG bypassing the switch · $1'],
  [/^可延伸到输出边界的下游同框 AUG (\d+) 个，Kozak 线索加权负担 (\d+)；3\/\(1\+负担\)。未覆盖非 AUG 起始和全载体重起始。$/, 'Downstream in-frame AUGs that extend to the output boundary: $1. Weighted Kozak burden: $2. Score: 3 / (1 + burden). Non-AUG starts and whole-vector reinitiation are not covered.'],
  [/^编辑后翻译通路 · (.+)$/, 'Post-edit translation path · $1'],
  [/^同聚物超出碱基 · (.+)$/, 'Homopolymer bases over limit · $1'],
  [/^超出 3 nt 的同聚物碱基共 (\d+)，max\(0,5−\d+\)，每段只计一次。$/, 'Homopolymer bases beyond 3 nt total $1, computed as max(0, 5 − $1) and counted once per run.'],
  [/^综合区间 ([\d.]+–[\d.]+) \/ 100；排序下界 ([\d.]+)，已评估 ([\d.]+)% 权重。缺失项目未补为良好，也未按已知项目重新归一化。/, 'Composite range $1 / 100. Lower bound used for sorting: $2. Evaluated weight: $3%. Missing items receive no assumed score. The original weights are retained. '],
  [/^综合评分 ([\d.]+) \/ 100；已评估全部工程项目。/, 'Composite score $1 / 100. All engineering criteria were assessed. '],
  [/^宿主搜索证据不足或输入映射无效，暂不提供综合分。/, 'Composite score unavailable because the host search evidence is insufficient or the input mapping is invalid. '],
  [/结构的开放代价以 10 kcal\/mol 作工程尺度，未经活性标定；低风险资格独立于总分。/, 'The opening cost uses 10 kcal/mol as an engineering scale without activity calibration. Low-risk eligibility is independent of the total score.'],
  [/缺失项：(.+)；区间不是统计置信区间。$/, (_, labels) => {
    const missing = labels.split('、').map(label => radarEnglishLabels[label] ?? label).join(', ');
    return ` Missing assessments: ${missing}. The range is not a statistical confidence interval.`;
  }],
  [/^(\d+) 处$/, '$1 sites'],
  [/^(\d+) · 感知区$/, '$1 · Sensor region'],
  [/^(\d+) · 上游$/, '$1 · Upstream'],
  [/^(\d+) · 下游$/, '$1 · Downstream'],
  [/^三框终止密码子 · (\d+) 处$/, 'Stop codons in all three frames · $1'],
  [/^起始位点 · (\d+) 处 AUG$/, 'Start sites · $1 AUG'],
  [/^潜在旁观者 A · 感知 (\d+) \/ 目标 (\d+)$/, 'Potential bystander A · sensor $1 / target $2'],
  [/^([ACGTU]+)（边界）$/, '$1 (boundary)'],
  [/^显示前 (\d+) \/ (\d+) 条。$/, 'Showing first $1 of $2.'],
  [/^未确认精确窗口 · (\d+) 条$/, 'Exact window unconfirmed · $1'],
  [/^以下展示额外位点 (\d+) \/ (\d+) 处及预期位点 (\d+) \/ (\d+) 处。实际表达情况未评估。$/, 'Showing $1 of $2 additional sites and $3 of $4 expected sites. Actual expression is not assessed.'],
  [/ · (预期精确目标窗口|非目标基因|同基因非精确窗口（仅提示）|宿主潜在脱靶（目标未确认）) · (\d+(?:\.\d+)? \/ 100)（([高中低])配对支持）$/, (_, category, score, level) => {
    const categories = { 预期精确目标窗口: 'Expected exact target window', 非目标基因: 'Non-target gene', '同基因非精确窗口（仅提示）': 'Inexact same-gene window (advisory)', '宿主潜在脱靶（目标未确认）': 'Potential host off-target (target unconfirmed)' };
    const levels = { 高: 'high', 中: 'moderate', 低: 'low' };
    return ` · ${categories[category]} · ${score} (${levels[level]} pairing support)`;
  }],
  [/^未知基因(?= · )/, 'Unknown gene'],
  [/^转录本 (\d+–\d+)；开关 A 对位 (\d+|缺口)；中心配对 ([^（。]+)(（中心缺口，不能据此推断可编辑）)?。/, (_, range, position, pair, gap) => {
    const alignment = position === '缺口' ? 'gap' : position;
    const note = gap ? ' (a central gap prevents inference about editability)' : '';
    return `Transcript ${range}. Switch A alignment: ${alignment}. Central pair: ${pair}${note}. `;
  }],
  [/感知区覆盖 ([\d.]+)%；除开关 A 的互补一致率 ([\d.]+)%；中心窗口除 A 外 (\d+\/\d+) nt 互补，错配 (\d+)、缺口 (\d+)、未覆盖 (\d+)。/, 'Sensor coverage $1%. Complementary identity excluding switch A $2%. Central window excluding A: $3 nt complementary, $4 mismatches, $5 gaps, $6 uncovered. '],
  [/^同框识别密码子 (\w+)；用于本候选的目标中心基序$/, 'In-frame recognition codon $1; target central motif for this candidate'],
  [/^同框识别密码子 (\w+)；中心反向互补密码子$/, 'In-frame recognition codon $1; central reverse-complement codon'],
  [/^同框识别密码子 (\w+)$/, 'In-frame recognition codon $1'],
  [/^同框终止密码子 (\w+)$/, 'In-frame stop codon $1'],
  [/^同框终止密码子 (\w+)；待修复密码子$/, 'In-frame stop codon $1; codon to be repaired'],
  [/^同框终止密码子 (\w+)；待修复密码子；本步改变的碱基$/, 'In-frame stop codon $1; codon to be repaired; base changed in this step'],
  [/^同框 ATG（不一定作为起始位点）；待修复密码子$/, 'In-frame ATG (not necessarily a start site); codon to be repaired'],
  [/^同框 ATG（不一定作为起始位点）；待修复密码子；本步改变的碱基$/, 'In-frame ATG (not necessarily a start site); codon to be repaired; base changed in this step'],
  [/^中心开关 (\w+)$/, 'Central switch $1'],
  [/^部分评估数据缺失，显示可能区间；按下界 ([\d.]+) 排序$/, 'Partial assessment data is missing. The possible range is shown, sorted by its lower bound $1.'],
  [/^#(\d+) · (RADAR_\d+) · 输入 (\d+–\d+) · 开关对位 (\d+) · 评分 ([\d.]+)$/, 'Candidate #$1 · $2 · Input $3 · Switch alignment $4 · Score $5'],
  [/^输入 (\d+) · ([ACGTU])$/, 'Input $1 · $2'],
  [/^输入 (\d+) · ([ACGTU]) · 开关对位$/, 'Input $1 · $2 · Switch alignment'],
  [/^(.+?) · 未知 \/ (\d+)$/, (_, label, max) => `${radarEnglishLabels[label] ?? label} · Unknown / ${max}`],
  [/^(\d+) nt · ([ACGTU]+) · 综合评分$/, '$1 nt · $2 · Composite score'],
  [/^\| 互补 · × 点错配 · · \/ - 插入或删除。此图表示序列对应关系；中心图另叠加共同折叠结果。输入坐标均为 1-based。$/, '| Complementary · × mismatch · · / - insertion or deletion. This diagram shows sequence correspondence. The central diagram also overlays the co-folded result. Input coordinates are 1-based.'],
  [/^ {8}(?=[|×·◆-]+\r?\n(?:目标|内源) 3′)/m, '          '],
  [/^内源 (3′)/m, 'Native $1'],
  [/^感知 (5′)/m, 'Sensor $1'],
  [/^目标 (3′)/m, 'Target $1'],
];

(() => {
  const switcher = document.querySelector('.language-switch');
  const links = [...switcher.querySelectorAll('[data-language]')];
  const staticText = new Map();
  const localizedAttributes = new Map();
  const walker = document.createTreeWalker(document.documentElement, NodeFilter.SHOW_TEXT);

  const chineseFor = (text) => {
    const key = text.trim();
    return Object.hasOwn(radarChineseLabels, key)
      ? text.replace(key, () => radarChineseLabels[key])
      : null;
  };

  while (walker.nextNode()) {
    const node = walker.currentNode;
    if (node.parentElement.closest('textarea, script, style, [data-language]')) continue;
    const chinese = chineseFor(node.data);
    if (chinese !== null) staticText.set(node, { en: node.data, 'zh-CN': chinese });
  }

  for (const element of document.querySelectorAll('[aria-label], [placeholder]')) {
    const translations = [];
    for (const name of ['aria-label', 'placeholder']) {
      if (!element.hasAttribute(name)) continue;
      const english = element.getAttribute(name);
      const chinese = chineseFor(english);
      if (chinese !== null) translations.push({ name, en: english, 'zh-CN': chinese });
    }
    if (translations.length) localizedAttributes.set(element, translations);
  }

  const runtimeRoots = '#sequence-length, #reference-status, #job-status, #resume-job, #error, #copy-status, #results';
  const runtimeText = new WeakMap();
  const runtimeAttributes = new WeakMap();
  const observedAttributes = ['aria-label', 'title'];

  function runtimeEnglish(text) {
    const key = text.trim();
    if (!/\p{Script=Han}/u.test(key)) return text;
    const translation = Object.hasOwn(radarEnglishLabels, key) ? radarEnglishLabels[key]
      : radarEnglishPatterns.reduce((label, [pattern, replacement]) => label.replace(pattern, replacement), key);
    return text.replace(key, () => translation);
  }

  function translatedRuntime(cache, value) {
    const original = cache?.displayed === value ? cache.original : value;
    const displayed = document.documentElement.lang === 'en' ? runtimeEnglish(original) : original;
    return { original, displayed };
  }

  function localizeRuntime(node) {
    if (node.nodeType === Node.TEXT_NODE) {
      if (staticText.has(node) || !node.parentElement?.closest(runtimeRoots)) return;
      const text = translatedRuntime(runtimeText.get(node), node.data);
      runtimeText.set(node, text);
      if (node.data !== text.displayed) node.data = text.displayed;
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return;
    if (node.closest(runtimeRoots)) {
      const attributes = runtimeAttributes.get(node) ?? {};
      for (const name of observedAttributes) {
        if (localizedAttributes.get(node)?.some(attribute => attribute.name === name)) continue;
        const value = node.getAttribute(name);
        if (value === null) continue;
        const attribute = translatedRuntime(attributes[name], value);
        attributes[name] = attribute;
        if (attribute.displayed !== value) node.setAttribute(name, attribute.displayed);
      }
      runtimeAttributes.set(node, attributes);
    }
    for (const child of node.childNodes) localizeRuntime(child);
  }

  function applyLanguage(language) {
    document.documentElement.lang = language;
    for (const [node, labels] of staticText) node.data = labels[language];
    for (const [element, translations] of localizedAttributes) {
      for (const { name, [language]: label } of translations) element.setAttribute(name, label);
    }
    for (const link of links) {
      if (link.dataset.language === language) link.setAttribute('aria-current', 'true');
      else link.removeAttribute('aria-current');
    }
    document.querySelectorAll(runtimeRoots).forEach(localizeRuntime);
  }

  function languageFromURL() {
    return new URLSearchParams(location.search).get('lang') === 'zh-CN' ? 'zh-CN' : 'en';
  }

  for (const link of links) {
    const url = new URL(location.href);
    url.searchParams.set('lang', link.dataset.language);
    link.href = url.href;
    link.addEventListener('click', (event) => {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      if (document.documentElement.lang === link.dataset.language) return;
      history.pushState(null, '', link.href);
      applyLanguage(link.dataset.language);
    });
  }
  addEventListener('popstate', () => applyLanguage(languageFromURL()));
  applyLanguage(languageFromURL());

  const observer = new MutationObserver((records) => {
    for (const record of records) {
      if (record.type === 'childList') record.addedNodes.forEach(localizeRuntime);
      else localizeRuntime(record.target);
    }
  });
  observer.observe(document.querySelector('.workspace'), {
    subtree: true,
    childList: true,
    characterData: true,
    attributes: true,
    attributeFilter: observedAttributes
  });
})();
