'use strict';
const path = require('node:path');
const ROOT = __dirname;
const DATA = path.join(ROOT, 'data');
const BLAST_VERSION = '2.17.0';
const BLAST_PLATFORM = process.platform === 'win32' ? 'win64' : process.platform === 'linux' ? 'linux' : null;
if (!BLAST_PLATFORM) throw new Error(`当前平台 ${process.platform} 暂不支持本地 BLAST；支持 Windows 和 Linux。`);
const TOOL_NAME = `ncbi-blast-${BLAST_VERSION}+-x64-${BLAST_PLATFORM}.tar.gz`;
const TOOL_URL = `https://ftp.ncbi.nlm.nih.gov/blast/executables/blast+/${BLAST_VERSION}/${TOOL_NAME}`;
const BLAST_BIN = path.join(ROOT, 'tools', `ncbi-blast-${BLAST_VERSION}+`, 'bin');
const BLAST_EXE = process.platform === 'win32' ? '.exe' : '';
const REFERENCES = {
  human: { label: '人 GRCh38', assembly: 'GRCh38', release: 'Ensembl 115', url: 'https://ftp.ensembl.org/pub/release-115/fasta/homo_sapiens/dna/Homo_sapiens.GRCh38.dna.primary_assembly.fa.gz' },
  mouse: { label: '小鼠 GRCm39', assembly: 'GRCm39', release: 'Ensembl 115', url: 'https://ftp.ensembl.org/pub/release-115/fasta/mus_musculus/dna/Mus_musculus.GRCm39.dna.primary_assembly.fa.gz' }
};
for (const [id, ref] of Object.entries(REFERENCES)) {
  ref.id = id;
  ref.dir = path.join(DATA, id);
  ref.fasta = path.join(ref.dir, 'primary.fa');
  ref.db = path.join(ref.dir, 'genome');
}
const TRANSCRIPT_REFERENCES = Object.fromEntries(Object.entries(REFERENCES).map(([id,genome])=>{
  const stem=id==='human'?'Homo_sapiens.GRCh38':'Mus_musculus.GRCm39';
  const organism=id==='human'?'homo_sapiens':'mus_musculus';
  const dir=path.join(DATA,id,'transcriptome');
  return [id,{id,label:(id==='human'?'人':'小鼠')+'成熟转录本',assembly:genome.assembly,release:genome.release,
    scope:'ensembl_cdna_all_plus_ncrna',dir,fasta:path.join(dir,'transcripts.fa'),db:path.join(dir,'transcripts'),
    metadata:path.join(dir,'metadata.json'),sources:[
      {name:'cdna',url:`https://ftp.ensembl.org/pub/release-115/fasta/${organism}/cdna/${stem}.cdna.all.fa.gz`},
      {name:'ncrna',url:`https://ftp.ensembl.org/pub/release-115/fasta/${organism}/ncrna/${stem}.ncrna.fa.gz`}
    ]}];
}));
module.exports = { DATA, BLAST_VERSION, BLAST_PLATFORM, TOOL_NAME, TOOL_URL, BLAST_BIN, BLAST_EXE, REFERENCES, TRANSCRIPT_REFERENCES };
