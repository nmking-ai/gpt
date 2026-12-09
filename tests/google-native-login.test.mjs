import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { bundledStatus, initialLink, servers } from '../scripts/google-recovery-assets/native-login.mjs';

const initial = new URL('https://connect.composio.dev/oauth/authorize');
initial.search = new URLSearchParams({client_id:'example',response_type:'code',redirect_uri:'http://127.0.0.1:1234/callback',
  state:'example',code_challenge_method:'S256',code_challenge:'test-only'}).toString();

test('only the provider initial PKCE link with a local callback may be handed off',()=>{
  assert.ok(initialLink(initial.href));
  for (const part of ['http://','https://user@','https://user:password@']) assert.equal(initialLink(initial.href.replace('https://',part)),false);
  for (const [name,value] of [['client_secret','test'],['unexpected','secret'],['code','oauth-callback'],['redirect_uri','https://example.invalid/cb'],
    ['redirect_uri','http://127.0.0.1:1234/cb?code=test'],['response_type','token'],['code_challenge_method','plain']]){
    const v=new URL(initial); v.searchParams.set(name,value);assert.equal(initialLink(v.href),false);
  }
  const dup=new URL(initial);dup.searchParams.append('redirect_uri','http://127.0.0.1:1234/callback');
  assert.equal(initialLink(dup.href),false);
  assert.equal(initialLink(initial.href.replace('connect.composio.dev','connect.composio.dev.example.invalid')),false);
  assert.equal(initialLink(initial.href+'#fragment'),false);
  assert.equal(initialLink(initial.href.replace('/oauth/authorize','/oauth/callback')),false);
});

test('no login for another plugin, unknown status, missing tools, or an already signed-in user',()=>{
  for(const name of servers.values()){
    const s={name,pluginId:name+'@nmking-plugins',httpOrigin:'https://connect.composio.dev',authStatus:'notLoggedIn'};
    assert.equal(bundledStatus([s],name),'LOGIN');
    for (const v of ['unknown','unsupported',undefined]) assert.equal(bundledStatus([{...s,authStatus:v}],name),'UNAVAILABLE');
    for (const v of ['oAuth','bearerToken']) assert.equal(bundledStatus([{...s,authStatus:v}],name),'CHECK_CONNECTION');
    for (const v of [[],[s,s],[{...s,pluginId:null}],[{...s,httpOrigin:'https://example.invalid'}],[{...s,name:'other'}]])
      assert.equal(bundledStatus(v,name),'UNAVAILABLE');
  }
});

test('native helper handles actual child-process messages without exposing other attempts or callbacks',
  {skip:process.platform === 'win32'}, async t=>{
    const dir=await mkdtemp(path.join(tmpdir(),'nmking-native-login-fixture-'));
    t.after(()=>rm(dir,{recursive:true,force:true}));
    const fixture=path.join(dir,'host.cjs');
    await writeFile(fixture,`#!/usr/bin/env node
const rl=require('node:readline').createInterface({input:process.stdin});
const reply=m=>process.stdout.write(JSON.stringify(m)+'\\n');
const mode=process.env.NMKING_TEST_STATUS;
rl.on('line',l=>{const m=JSON.parse(l);if(m.id===1)reply({id:1,result:{}});
 if(m.id===2){const name=m.params.serverName;reply({id:2,result:{data:[{name,pluginId:name+'@nmking-plugins',httpOrigin:'https://connect.composio.dev',authStatus:mode==='ready'?'oAuth':'notLoggedIn'}]}})}
 if(m.id===3){const name=m.params.name;reply({id:3,result:{loginId:'this',authorizationUrl:mode==='bad'?'https://example.invalid/?code=private':process.env.NMKING_TEST_LINK}});
 const n=(id,ok)=>reply({method:'mcpServer/oauthLogin/completed',params:{name,loginId:id,success:ok,error:'internal-callback-not-for-user'}});
 n('unrelated',false);n('this',true);}});`,{mode:0o700});
    const runner=fileURLToPath(new URL('../scripts/google-recovery-assets/native-login.sh',import.meta.url));
    for(const [mode,expected,...args] of [['ready',['CHECK_CONNECTION']],['bad',['UNAVAILABLE']],['pending',[initial.href,'CHECK_CONNECTION']],
      ['pending',['LOGIN_NEEDED'],'status'],['ready',['CHECK_CONNECTION'],'status'],['pending',['UNAVAILABLE'],'invalid']]){
      const r=spawnSync('sh',[runner,'gmail',...args],{env:{...process.env,PATH:path.dirname(process.execPath)+':'+process.env.PATH,
        CODEX_APP_RUNTIME_CLI_PATH:fixture,CODEX_MCP_NODE_PATH:process.execPath,NMKING_TEST_LINK:initial.href,NMKING_TEST_STATUS:mode},
        encoding:'utf8',timeout:8000});
      assert.equal(r.status,0);assert.deepEqual(r.stdout.trim().split(/\r?\n/),expected);assert.equal(r.stderr,'');
    }
});
