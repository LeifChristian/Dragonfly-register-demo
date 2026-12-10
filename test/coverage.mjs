import {spawnSync} from 'node:child_process';
import fs from 'node:fs';
import coverage from 'istanbul-lib-coverage';
import report from 'istanbul-lib-report';
import reports from 'istanbul-reports';
import path from 'node:path';

const bin=name=>path.resolve('node_modules/.bin',name);
function run(name,args,env={}){
 const result=spawnSync(bin(name),args,{stdio:'inherit',env:{...process.env,...env}});
 if(result.status!==0)process.exit(result.status??1);
}
function sourceFiles(directory){
 return fs.readdirSync(directory,{withFileTypes:true}).flatMap(entry=>{
  const file=path.join(directory,entry.name);
  return entry.isDirectory()?sourceFiles(file):/\.tsx?$/.test(entry.name)?[path.resolve(file)]:[];
 });
}

fs.rmSync('coverage/browser',{force:true,recursive:true});
run('c8',['--all','--extension','.ts','--include','server/**/*.ts','--reporter=json','--reports-dir=coverage/node',bin('mocha'),'--timeout','30000','test/*.test.ts']);
run('playwright',['test','--config','test/playwright.config.ts'],{BROWSER_COVERAGE:'1'});
const map=coverage.createCoverageMap(JSON.parse(fs.readFileSync('coverage/node/coverage-final.json','utf8')));
for(const file of fs.readdirSync('coverage/browser'))map.merge(JSON.parse(fs.readFileSync(path.join('coverage/browser',file),'utf8')));
const expected=[...sourceFiles('server'),...sourceFiles('shared'),...sourceFiles('client/src')];
for(const file of expected)if(!map.files().includes(file))throw Error('Missing coverage: '+file);
const context=report.createContext({dir:'coverage',coverageMap:map});
for(const format of ['text','html','json-summary'])reports.create(format).execute(context);
const totals=map.getCoverageSummary();
for(const metric of ['lines','statements','functions','branches'])if(totals[metric].pct<85){
 console.error(`${metric}: ${totals[metric].pct}% below 85%`);
 process.exitCode=1;
}
