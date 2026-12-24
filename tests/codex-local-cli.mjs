import http from "node:http";
import {spawn,execFileSync} from "node:child_process";
import {mkdtempSync,mkdirSync,writeFileSync} from "node:fs";
import {resolve,join} from "node:path";
import {once} from "node:events";
const home=mkdtempSync(resolve("../本机 CLI224-")),cwd=join(home,"测试 repo"),root=resolve(process.argv[2]||"release-out");
mkdirSync(cwd);console.log(home);
const env=Object.fromEntries(Object.entries(process.env).filter(([k])=>/^(path|systemroot|comspec|pathext|windir|programfiles|systemdrive|processor_architecture|username)$/i.test(k)));
Object.assign(env,{TEMP:home,TMP:home,HOME:home,USERPROFILE:home,CODEX_HOME:home,APPDATA:home,LOCALAPPDATA:home,CONTEXT_MODE_DATA_DIR:join(home,"data"),NO_PROXY:"127.0.0.1,localhost"});
mkdirSync(join(home,"temp"));env.TEMP=env.TMP=join(home,"temp");
execFileSync("git",["init","-q"],{cwd,env,windowsHide:true});
writeFileSync(join(home,"settings.json"),JSON.stringify({permissions:{deny:["Bash(echo denied*)"],ask:["Bash(echo ask*)"]}}));
let n=0;const evidence=[];
const server=http.createServer(async(req,res)=>{
 const chunks=[];for await(const c of req)chunks.push(c);
 console.log(req.method,req.url);
 if(!req.url.includes("/responses")){res.writeHead(404);res.end();return}
 let b;try{b=JSON.parse(Buffer.concat(chunks))}catch{res.writeHead(400);res.end();return}
 const tools=b.tools??[],names=tools.map(t=>t.name);
 if(!n)console.log("tools",names,tools.filter(t=>t.type==="namespace").map(t=>[t.name,t.tools.map(s=>s.name)]));
 const prev=b.input?.filter(x=>x.type==="function_call_output").at(-1);
 if(prev){const t=JSON.stringify(prev.output);console.log("output",t.slice(0,360));evidence.push(t)}
 const command=["echo allowed","echo denied","echo ask"][n++];
 const id="resp_"+n;
 res.writeHead(200,{"Content-Type":"text/event-stream","Cache-Control":"no-cache"});
 const emit=(type,data)=>res.write("event: "+type+"\ndata: "+JSON.stringify({type,...data})+"\n\n");
 emit("response.created",{response:{id,status:"in_progress",output:[]}});
 const item=command?{type:"function_call",name:"mcp__context_mode__ctx_execute",call_id:"call_"+n,id:"fc_"+n,arguments:JSON.stringify({language:"shell",code:command})}:{type:"message",role:"assistant",id:"msg_"+n,content:[{type:"output_text",text:"stage complete",annotations:[]}]};
 if(command){item.namespace="mcp__context_mode";item.name="ctx_execute"}
 emit("response.output_item.added",{output_index:0,item});
 emit("response.output_item.done",{output_index:0,item});
 emit("response.completed",{response:{id,status:"completed",output:[item],usage:{input_tokens:10,output_tokens:5,total_tokens:15}}});res.end();
});
server.listen(0,"127.0.0.1");await once(server,"listening");
const cfg={model_provider:'stage',model:'gpt-5.4','model_providers.stage':{name:'stage',base_url:'http://127.0.0.1:'+server.address().port+'/v1',wire_api:'responses',request_max_retries:0,stream_max_retries:0,requires_openai_auth:false},'mcp_servers.context-mode':{command:process.execPath,args:[join(root,"server.mjs"),"--agent","codex"],cwd:root,env:{CODEX_HOME:home,CONTEXT_MODE_DATA_DIR:env.CONTEXT_MODE_DATA_DIR,HOME:home,USERPROFILE:home,TMP:home,TEMP:home},default_tools_approval_mode:"approve"}};
delete cfg["mcp_servers.context-mode"].env.CONTEXT_MODE_DATA_DIR;
delete env.CONTEXT_MODE_DATA_DIR;
function toml(v){return v&&typeof v==="object"&&!Array.isArray(v)?"{"+Object.entries(v).map(([k,x])=>k+"="+toml(x)).join(",")+"}":JSON.stringify(v)}
const args=["exec","--ephemeral","--skip-git-repo-check","--sandbox","read-only","--json",...Object.entries(cfg).flatMap(([k,v])=>["-c",k+"="+toml(v)]),"Local fixture only"];
const p=spawn("codex.exe",args,{env,cwd,windowsHide:true,stdio:["ignore","pipe","pipe"],timeout:50000});
p.stdout.on("data",s=>console.log(String(s).slice(0,450)));p.stderr.on("data",s=>console.log(String(s).slice(0,450)));
const [status]=await once(p,"exit");server.close();server.closeAllConnections();
const ok=status===0&&/allowed/.test(evidence[0])&&/deny pattern/.test(evidence[1])&&/ask rule/.test(evidence[2]);
console.log({status,n,ok});process.exitCode=ok?0:1;
