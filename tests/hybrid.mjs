import {decide} from '../src/core/policy/decide.ts';
import {getAdapter} from '../src/adapters/table.ts';
import {mkdtempSync,writeFileSync} from 'node:fs';
import {resolve,join} from 'node:path';
import assert from 'node:assert/strict';
import {test} from 'node:test';
const cwd=mkdtempSync(resolve('../hybrid-fixture-')),row=getAdapter('codex');
for(const [file,n] of [['small.log',16384],['large.log',16385],['中文 full.log',65536]])writeFileSync(join(cwd,file),'x'.repeat(n));
const run=(name,input,deny=[],ask=[])=>decide(row.decode({hook_event_name:'PreToolUse',tool_name:name,tool_input:input,cwd,session_id:'hybrid'}),row,deny,cwd,ask);
const shell=cmd=>run('exec_command',{cmd});
for(const cmd of ['rtk git status --short','rtk.exe git status --short','echo ok && rtk git status --short','rtk -v git status --short','rtk bypass git status --short']){
 test('wrapper '+cmd,()=>{for(const [name,input] of [['exec_command',{cmd}],['ctx_execute',{language:'shell',code:cmd}],['ctx_batch',{commands:[cmd]}]]){
 const rules=['Bash(git status --short*)'];
 assert.equal(run(name,input,[],rules).kind,'ask');
 assert.equal(run(name,input,rules,rules).kind,'deny');
 }});
}
for(const cmd of ['git log -3','git diff','git status','rtk git log -3','rtk gradlew build','rtk mvn package','rtk bypass git diff','rtk bypass cat large.log','curl -sLo output https://example.invalid','curl --version','curl https://example.invalid | head -c 300','wget -q -O x https://example.invalid','gradle --version','mvn test > results.log','gradle test | wc -l','Get-Content -TotalCount 2 large.log','Get-Content large.log | Select-Object -First 3','cat small.log','head -c 300 large.log','cat large.log > output','iwr https://example.invalid -OutFile x','echo "requests.get(123)"','python -c "import json; print(json.dumps(1))"','npm test','rg hello .'])
 test('pass '+cmd,()=>assert.equal(shell(cmd).kind,'allow'));
for(const cmd of ['curl https://example.invalid','curl.exe https://example.invalid','wget https://example.invalid','curl -v -o out https://example.invalid','rtk git status && curl https://example.invalid','rtk bypass git status && curl https://example.invalid','mvn test','./gradlew build','sbt compile','mvn.cmd package','Get-Content large.log','Get-Content -Raw "中文 full.log"','cat large.log','cat "中文 full.log"','Invoke-RestMethod https://example.invalid','python -c "import requests;print(requests.get(1).text)"','node -e "fetch(\'https://example.invalid\')"','python -c "import json;print(json.dumps(json.load(open(1))))"'])
 test('route '+cmd,()=>{const d=shell(cmd);assert.equal(d.kind,'deny');assert.match(d.reason,/ctx_execute/)});
for(const [path,limit,kind] of [['small.log',undefined,'allow'],['large.log',undefined,'deny'],['large.log',5,'allow']])
 test('read '+path+limit,()=>assert.equal(run('Read',{file_path:path,limit}).kind,kind));
test('fetch',()=>assert.match(run('WebFetch',{url:'https://example.invalid'}).reason,/ctx_index/));
test('permission ahead of output',()=>{assert.match(run('Bash',{command:'curl https://example.invalid'},['Bash(curl *)']).reason,/deny pattern/);assert.equal(run('Bash',{command:'gradle test'},[],['Bash(gradle *)']).kind,'ask')});
test('no loop',()=>assert.equal(run('mcp__context_mode__ctx_execute',{code:'curl https://example.invalid',language:'shell'}).kind,'allow'));
test('exact still gated',()=>assert.match(run('Bash',{command:'rtk bypass curl https://example.invalid'},['Bash(curl *)']).reason,/deny pattern/));
