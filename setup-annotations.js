'use strict';
const fs = require('node:fs');
const path = require('node:path');
const {createHash, randomUUID} = require('node:crypto');
const {TRANSCRIPT_REFERENCES} = require('./references');
const usage = '用法：npm run setup:annotations -- <human|mouse> <coding-annotations.json> [--check]';
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const read = file => JSON.parse(fs.readFileSync(file, 'utf8'));
function main(args) {
  if (args.length === 1 && ['-h', '--help'].includes(args[0])) { console.log(usage); return; }
  const [species, input, flag] = args;
  if (!['human', 'mouse'].includes(species) || !input || args.length > 3 || (flag !== undefined && flag !== '--check')) throw new Error(usage);
  const ref = TRANSCRIPT_REFERENCES[species];
  const manifest = read(path.join(ref.dir, 'ready.json'));
  const bytes = fs.readFileSync(ref.metadata);
  const hash = createHash('sha256').update(bytes).digest('hex');
  if (manifest.status !== 'ready' || manifest.release !== ref.release || manifest.assembly !== ref.assembly || manifest.metadataSHA256 !== hash) throw new Error('参考库清单或元数据不匹配。');
  const metadata = JSON.parse(bytes.toString('utf8'));
  const data = read(input);
  if (!object(data) || data.release !== ref.release || data.assembly !== ref.assembly || data.metadataSHA256 !== hash || typeof data.source !== 'string' || !data.source.trim() || !object(data.transcripts)) throw new Error('注释文件与当前参考库不匹配，或格式无效。');
  const entries = Object.entries(data.transcripts);
  if (!entries.length) throw new Error('注释文件没有记录。');
  for (const [id, a] of entries) {
    const m = Object.hasOwn(metadata, id) ? metadata[id] : null;
    if (!m || !Number.isSafeInteger(m.length) || !object(a) || !Number.isSafeInteger(a.start) || !Number.isSafeInteger(a.end) || a.start < 1 || a.end < a.start || a.end > m.length || typeof a.hasStart !== 'boolean' || typeof a.hasStop !== 'boolean') throw new Error('注释记录无效：'+id);
  }
  const destination = path.join(ref.dir, 'coding-annotations.json');
  if (flag !== '--check') {
    const temp = destination+'.'+randomUUID()+'.partial';
    try {
      fs.writeFileSync(temp, JSON.stringify(data), {flag:'wx', mode:0o644});
      fs.linkSync(temp, destination);
    } finally { fs.rmSync(temp, {force:true}); }
  }
  console.log((flag === '--check' ? '校验通过：' : '已导入：')+species+'，'+entries.length+' 条注释。');
}
try { main(process.argv.slice(2)); } catch (error) { console.error(error.code === 'EEXIST' ? '注释文件已存在；未覆盖。' : error.message); process.exitCode = 1; }
