'use strict';
const fs=require('node:fs'),path=require('node:path');
const {spawnSync}=require('node:child_process');
const python=process.argv[2]||process.env.RADAR_PYTHON||'python';
const target=path.join(__dirname,'tools','python');fs.mkdirSync(target,{recursive:true});
const result=spawnSync(python,['-m','pip','install','--upgrade','--target',target,'ViennaRNA==2.7.2'],{windowsHide:true,stdio:'inherit'});
if(result.error||result.status!==0){console.error(result.error?.message||'ViennaRNA install failed. Pass a Python 3 executable as the first argument.');process.exitCode=1;}
else{fs.writeFileSync(path.join(__dirname,'tools','structure-runtime.json'),JSON.stringify({python,package:'ViennaRNA',version:'2.7.2'},null,2));console.log('Local RNA structure runtime ready.');}
