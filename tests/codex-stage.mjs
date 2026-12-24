import {spawnSync,spawn} from "node:child_process";
import {mkdtempSync,writeFileSync,readFileSync,existsSync,mkdirSync,symlinkSync} from "node:fs";
import {join,resolve} from "node:path";
import {createInterface} from "node:readline";
import {pathToFileURL} from "node:url";
import assert from "node:assert/strict";
import {setTimeout as delay} from "node:timers/promises";
const root=resolve(process.argv[2]||"release-out"), home=mkdtempSync(resolve("../独立 测试224-")), cwd=join(home,"中文 工程");
mkdirSync(cwd); console.log(home);
const env=Object.fromEntries(Object.entries(process.env).filter(([k])=>/^(path|systemroot|comspec|pathext|windir|programfiles|systemdrive)$/i.test(k)));
Object.assign(env,{TEMP:home,TMP:home,HOME:home,USERPROFILE:home,CODEX_HOME:home,CLAUDE_CONFIG_DIR:join(home,"claude"),CONTEXT_MODE_DATA_DIR:join(home,"data"),CODEX_THREAD_ID:"stage224",NODE_OPTIONS:"--no-warnings"});
const opts={cwd,env,windowsHide:true,encoding:"utf8",timeout:12000};
assert.equal(spawnSync("git",["init","-q"],opts).status,0);
const json=f=>JSON.parse(readFileSync(join(root,".codex-plugin",f+".json")));
const hooks=json("hooks").hooks, spec=json("mcp").mcpServers["context-mode"];
const rules={permissions:{deny:["Bash(echo denied*)","Read(./private.txt)"],ask:["Bash(echo ask*)","Bash(echo denied*)"]}};
const settings=join(home,"settings.json");
writeFileSync(settings,JSON.stringify(rules));
writeFileSync(join(cwd,"private.txt"),"private");
mkdirSync(join(cwd,"protected"));writeFileSync(join(cwd,"protected","private.txt"),"markerprotected224");
symlinkSync(join(cwd,"protected"),join(cwd,"link"),"junction");
symlinkSync(home,join(cwd,"outside"),"junction");
mkdirSync(join(cwd,".claude"));writeFileSync(join(cwd,".claude","settings.local.json"),JSON.stringify({permissions:{deny:["Read(./protected/**)","Bash(echo project*)"]}}));
writeFileSync(join(cwd,"中文 file.txt"),"kiwistage224 sample");
let fails=0, passes=0;
async function check(name,fn){try{await fn();passes++}catch(e){fails++;console.error("FAIL",name,e.message.slice(0,400))}}
function hook(tool_name,tool_input,event="PreToolUse"){
 const payload=JSON.parse(readFileSync("e2e/fixtures/codex/0.156.1/"+event+".json"));
 Object.assign(payload,{cwd,session_id:"stage224",permission_mode:"default",tool_name,tool_input});
 const group=hooks[event][0];
 if(group.matcher)assert.match(tool_name,new RegExp(group.matcher));
 const r=spawnSync(process.execPath,[join(root,"hook.mjs"),"--agent","codex"],{...opts,input:JSON.stringify(payload)});
 assert.equal(r.status,0,r.stderr);return r.stdout.trim()?JSON.parse(r.stdout).hookSpecificOutput:null;
}
await check("start",()=>assert.match(hook(undefined,undefined,"SessionStart").additionalContext,/RTK native hook/));
for(const name of ["Bash","Shell","shell","PowerShell","exec_command","shell_command","local_shell"]){
 for(const [cmd,expected] of [["git status"],["curl https://example.invalid","route"],["gradle test","route"],["rtk git status"],["echo denied","deny"],["echo ask","ask"],["echo ok && echo denied","deny"]]){
 await check(name+" "+cmd,()=>{const res=hook(name,name==="exec_command"?{cmd}:{command:cmd});if(expected){
   assert.equal(res?.permissionDecision,"deny");assert.match(res.permissionDecisionReason,expected==="ask"?/ask rule.*Approval is required/:expected==="route"?/ctx_execute/:/deny pattern/);
 }else assert.equal(res,null)})}
}
for(const prefix of ["","mcp__context-mode__","mcp__context_mode__","mcp__plugin_context-mode_context-mode__"])
 await check(prefix,()=>assert.equal(hook(prefix+"ctx_execute",{language:"shell",code:"echo denied"})?.permissionDecision,"deny"));
await check("Read",()=>assert.equal(hook("Read",{file_path:join(cwd,"private.txt")})?.permissionDecision,"deny"));
await check("CommandLine",()=>assert.equal(hook("Shell",{CommandLine:"ECHO DENIED"})?.permissionDecision,"deny"));
await check("mixed",()=>assert.equal(hook("Shell",{command:"echo ask && echo denied"})?.permissionDecision,"deny"));
await check("wrapped ask",()=>assert.match(hook("Bash",{command:"rtk bypass echo ask"})?.permissionDecisionReason,/ask rule.*Approval is required/));
await check("malformed hook",()=>{writeFileSync(settings,"{");try{assert.equal(hook("exec_command",{cmd:"echo allowed"})?.permissionDecision,"deny")}finally{writeFileSync(settings,JSON.stringify(rules))}});
await check("wrapped deny",()=>assert.equal(hook("Bash",{command:"rtk bypass echo denied"})?.permissionDecision,"deny"));
await check("ask batch",()=>assert.match(hook("ctx_batch",{commands:["echo ask"]})?.permissionDecisionReason,/ask rule.*Approval is required/));
for(const event of ["UserPromptSubmit","PostToolUse"])await check(event,()=>hook("Bash",{command:"echo ok"},event));
function start(){
 const child=spawn(spec.command,spec.args,{cwd:resolve(root,spec.cwd),env,windowsHide:true});
 child.stderr.on("data",s=>console.error(String(s).slice(0,300)));
 const queue=new Map();let n=0;
 createInterface({input:child.stdout}).on("line",line=>{const r=JSON.parse(line);queue.get(r.id)?.(r.result??r.error)});
 function send(method,params,id){child.stdin.write(JSON.stringify({jsonrpc:"2.0",id,method,params})+"\n")}
 function rpc(method,params){return new Promise((ok,no)=>{const id=++n;const timer=setTimeout(()=>no(Error("timeout "+method)),12000);queue.set(id,r=>{clearTimeout(timer);ok(r)});send(method,params,id)})}
 return {child,send,rpc,id:()=>n};
}
for(let round=0;round<2;round++){
 const {child,send,rpc,id}=start();
 try{
 const init=await rpc("initialize",{protocolVersion:"2025-11-25",capabilities:{},clientInfo:{name:"codex",version:"0.180.0"}});
 assert.ok(init.serverInfo,JSON.stringify(init));send("notifications/initialized",{});
 const call=(name,args)=>rpc("tools/call",{name,arguments:args,_meta:{"codex/sandbox-state-meta":{sandboxCwd:pathToFileURL(cwd).href}}});
 const run=(code,language="shell",extra={})=>call("ctx_execute",{language,code,...extra});
 function verify(r,error,re){const t=r.content?.[0]?.text??JSON.stringify(r);assert.equal(!!r.isError,error,t.slice(0,300));assert.match(t,re)}
 if(round===0){
 console.log((await rpc("tools/list",{})).tools.map(t=>t.name));
 for(const cmd of ["echo denied","echo ok && echo denied","echo ask","echo project","rtk proxy echo denied","ECHO DENIED","echo ask && echo denied"])await check(cmd,async()=>verify(await run(cmd),true,cmd==="echo ask"?/ask rule/:/deny pattern/));
 for(const file of ["PRIVATE.txt","link/private.txt","protected\\private.txt","sub/../private.txt"]) {
   await check("read "+file,async()=>verify(await run("console.log(1)","javascript",{file}),true,/deny pattern/));
   await check("index "+file,async()=>verify(await call("ctx_index",{path:file}),true,/deny pattern/));
 }
 await check("junction",async()=>verify(await run("console.log(1)","javascript",{file:"outside/settings.json"}),true,/outside|project/i));
 await check("python",async()=>verify(await run("print('中文通过')","python"),false,/中文通过/));
 await check("powershell",async()=>verify(await run("Write-Output '中文通过'","powershell"),false,/中文通过/));
 await check("batch",async()=>verify(await call("ctx_batch",{commands:["echo ok","echo denied"],queries:["ok"]}),true,/deny pattern/));
 await check("allow",async()=>verify(await run("echo allowed"),false,/allowed/));
 await check("background",async()=>verify(await run("echo allowed","shell",{background:true}),true,/foreground/));
 await check("timeout",async()=>{verify(await run("setTimeout(()=>require('fs').writeFileSync('late','x'),1400)","javascript",{timeoutMs:500}),true,/timeout|timed out/i);await delay(1500);assert.ok(!existsSync(join(cwd,"late")))});
 await check("batch allowed",async()=>verify(await call("ctx_batch",{commands:["echo orange224"],queries:["orange224"]}),false,/orange224/));
 await check("private",async()=>verify(await run("console.log(1)","javascript",{file:"private.txt"}),true,/deny pattern/));
 await check("index private",async()=>verify(await call("ctx_index",{path:"private.txt"}),true,/deny pattern/));
 await check("file",async()=>verify(await run("console.log(require('fs').readFileSync(process.env.CTX_FILE,'utf8'))","javascript",{file:"中文 file.txt"}),false,/kiwistage224/));
 await check("outside",async()=>verify(await run("console.log(1)","javascript",{file:settings}),true,/outside|project/i));
 await check("env",async()=>verify(await run("console.log(process.env.NODE_OPTIONS??'stripped')","javascript"),false,/stripped/));
 await check("index",async()=>verify(await call("ctx_index",{path:"中文 file.txt",source:"stage224"}),false,/stage224|chunk/i));
 writeFileSync(settings,"{");await check("malformed",async()=>verify(await run("echo allowed"),true,/policy|settings|rules/i));writeFileSync(settings,JSON.stringify(rules));
 await check("cancel tree",async()=>{
 const job=run("require('child_process').spawn(process.execPath,['-e',\"setTimeout(()=>require('fs').writeFileSync('leak','x'),2200)\"],{stdio:'ignore'});require('fs').writeFileSync('ready','x');setTimeout(()=>{},4000)","javascript").catch(()=>{});
 const requestId=id();for(let i=0;i<40&&!existsSync(join(cwd,"ready"));i++)await delay(50);
 assert.ok(existsSync(join(cwd,"ready")),"child not started");
 send("notifications/cancelled",{requestId,reason:"stage"});await rpc("ping",{});await delay(2800);assert.ok(!existsSync(join(cwd,"leak")),"descendant still running");
 });
 }
 await check("search "+round,async()=>verify(await call("ctx_search",{queries:["kiwistage224"],source:"stage224"}),false,/kiwistage224 sample/));
 }finally{child.stdin.end();await delay(400);if(child.exitCode===null)child.kill()}
}
console.log({passes,fails});process.exitCode=fails?1:0;
