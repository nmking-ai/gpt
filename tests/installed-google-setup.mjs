// Manual acceptance: node tests/installed-google-setup.mjs [path-to-marketplace] [--expect-legacy] [--discovery]
// Inspect the actual Codex server's setup + skill discovery after a clean local install.
// No model turn, remote tool call, browser consent, or personal Codex credentials are used.
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { mkdtemp, mkdir, readFile, realpath, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { once } from 'node:events';

const args = process.argv.slice(2);
const legacy = args.includes('--expect-legacy');
const src = await realpath(args.find(a=>!a.startsWith('--')) || fileURLToPath(new URL('..',import.meta.url)));
const marketPath = path.join(src,'.agents','plugins','marketplace.json');
const market = JSON.parse(await readFile(marketPath,'utf8')).name;
const services = ['nmking-gmail','nmking-google-drive','nmking-google-classroom'];
const profile = await mkdtemp(path.join(tmpdir(),'nmking-installed-setup-'));
const cwd = path.join(profile,'empty-project');
await mkdir(cwd);
// The temp profile is only passed to these child processes; do not inherit API keys or OAuth.
const env = Object.fromEntries(['PATH','SystemRoot','WINDIR','USERPROFILE','HOME','TMPDIR','TMP','TEMP','LANG']
  .filter(k=>process.env[k]).map(k=>[k,process.env[k]]));
env.CODEX_HOME = profile;
const cfg = ['-c','cli_auth_credentials_store="file"','-c','mcp_oauth_credentials_store="file"'];
const bin = process.env.NMKING_CODEX_BIN || 'codex';
const cli = (...arguments_) => execFileSync(bin,[...cfg,...arguments_],{cwd,env,stdio:['ignore','pipe','pipe'],timeout:45000});
let cp, terminal;
try {
  cli('plugin','marketplace','add',src);
  for (const n of services) cli('plugin','add',n + '@' + market);
  cp = spawn(bin,[...cfg,'app-server','--listen','stdio://'],{cwd,env,stdio:['pipe','pipe','ignore']});
  const exited = once(cp,'exit');
  terminal = createInterface({input:cp.stdout});
  const pending = new Map();
  let serial = 0;
  terminal.on('line',line=>{
    let m; try { m=JSON.parse(line); } catch { return; }
    const req=pending.get(m.id); if(!req) return;
    pending.delete(m.id); clearTimeout(req.timer);
    if(m.error) req.fail(new Error(req.method+' failed: '+m.error.code+' '+m.error.message));
    else req.ok(m.result);
  });
  exited.then(()=>{ for(const [,r] of pending){clearTimeout(r.timer);r.fail(new Error('Codex server stopped'));} pending.clear(); });
  const request = (method,params) => new Promise((ok,fail)=>{
    const id=++serial;
    const timer=setTimeout(()=>{pending.delete(id);fail(new Error(method+' timed out'));},30000);
    pending.set(id,{method,timer,ok,fail});
    cp.stdin.write(JSON.stringify({method,id,params})+'\n');
  });
  await request('initialize',{clientInfo:{name:'nmking-setup-qa',version:'1.0'},capabilities:{experimentalApi:true}});
  cp.stdin.write(JSON.stringify({method:'initialized'})+'\n');
  const rows=(await request('skills/list',{cwds:[cwd],forceReload:true})).data.flatMap(row=>row.skills);
  for (const name of services) {
    const {plugin} = await request('plugin/read',{marketplacePath:marketPath,pluginName:name});
    assert.equal(plugin.summary.installed,true,name+' installed');
    assert.equal(plugin.summary.enabled,true,name+' enabled');
    assert.deepEqual(plugin.mcpServers,[name],name+' declared transport');
    const skill=rows.find(s=>s.pluginId===plugin.summary.id && s.name===plugin.onboardingSkill?.name);
    assert.ok(skill?.enabled,name+' onboarding skill discovered in skills/list');
    const setupPath=plugin.onboardingSkill.path;
    assert.ok(setupPath && skill.path,name+' both surfaces resolve a skill entry');
    assert.deepEqual(await readFile(skill.path),await readFile(setupPath),name+' marketplace Setup and installed Skill content');
    const metadata=file=>path.join(path.dirname(file),'agents','openai.yaml');
    assert.deepEqual(await readFile(metadata(skill.path)),await readFile(metadata(setupPath)),name+' Setup and installed metadata');
    const tools=skill.dependencies?.tools||[];
    if(legacy) assert.equal(tools.length,0,name+' regression baseline');
    else {
      assert.equal(tools.length,1,name+' exactly one declared dependency');
      assert.equal(tools[0].type,'mcp',name+' dependency type');
      assert.equal(tools[0].value,name,name+' skill resolves its own MCP');
      assert.equal(tools[0].transport,'streamable_http',name+' parsed transport');
      assert.equal(tools[0].url,'https://connect.composio.dev/mcp',name+' parsed endpoint');
    }
    if (args.includes('--discovery')) {
      const result=await request('mcpServerStatus/list',{serverName:name,detail:'toolsAndAuthOnly'});
      const server=result.data.find(s=>s.name===name && s.pluginId===plugin.summary.id);
      assert.ok(server,name+' registered in the installed Codex MCP inventory');
      assert.equal(server.httpOrigin,'https://connect.composio.dev');
      assert.equal(server.authStatus,'notLoggedIn',name+' disposable profile is unauthenticated');
      console.log(name+' isolated profile authorization: '+server.authStatus);
    }
    console.log([name,plugin.summary.localVersion || plugin.summary.version || '(version unavailable)',skill.name,
      'server='+plugin.mcpServers[0],'dependency='+(tools[0]?.value||'(none)')].join(' '));
  }
} finally {
  terminal?.close();
  if (cp && cp.exitCode===null && cp.signalCode===null) {
    const stopped=once(cp,'exit');
    cp.stdin.end(); cp.kill();
    await stopped;
  }
  // A Codex background marketplace read may finish immediately after app-server exits.
  await rm(profile,{recursive:true,force:true,maxRetries:8,retryDelay:150});
}
