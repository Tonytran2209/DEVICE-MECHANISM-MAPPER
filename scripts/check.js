import {readdir} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
for(const folder of ['src','public','scripts'])for(const name of await readdir(folder))if(name.endsWith('.js'))execFileSync(process.execPath,['--check',`${folder}/${name}`]);
execFileSync(process.execPath,['--check','server.js']);console.log('All JavaScript syntax checks passed.');
