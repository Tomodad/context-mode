import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {cachedCodexIdentity} from '../src/core/ops/codex-identity.ts';
import {codexNativeDir} from '../src/core/ops/doctor-config.ts';
import {pluginHooksFromReply} from '../src/setup/codex-trust.ts';
const home=mkdtempSync(resolve('../fixture-')),env={CODEX_HOME:home};
const root=join(home,'plugins/cache/ctx-hybrid/context-mode/2.2.24-codex.6');
const id='context-mode@ctx-hybrid';
const config=enabled=>writeFileSync(join(home,'config.toml'),'[plugins."context-mode@context-mode"]\nenabled = true\n[plugins."'+id+'"]\nenabled = '+enabled+'\n');
test('exact custom and official identities',()=>{
 assert.equal(cachedCodexIdentity(home,root).id,id);
 assert.equal(cachedCodexIdentity(home,root.replace('ctx-hybrid','context-mode')).id,'context-mode@context-mode');
});
test('reject unrelated paths',()=>{
 for(const path of [root.replace('context-mode','other'),root+'/extra',home,root.replace('ctx-hybrid','bad@market')]) assert.equal(cachedCodexIdentity(home,path),null);
});
test('use only the enabled running version',()=>{
 config(true);assert.equal(codexNativeDir(env,home,root),join(root,'.codex-plugin'));
 config(false);assert.equal(codexNativeDir(env,home,root),null);
});
test('wrong market and user hooks never satisfy a missing hook',()=>{
 const hook={source:'plugin',pluginId:'context-mode@context-mode',key:'k',currentHash:'x',trustStatus:'trusted'};
 const hooks=[hook,{...hook,source:'user',pluginId:id}];
 const reply={result:{data:[{hooks}]}};
 assert.deepEqual(pluginHooksFromReply(reply,id),[]);
 hooks.push({...hook,pluginId:id,trustStatus:'untrusted'});
 assert.equal(pluginHooksFromReply(reply,id)[0].trusted,false);
});
