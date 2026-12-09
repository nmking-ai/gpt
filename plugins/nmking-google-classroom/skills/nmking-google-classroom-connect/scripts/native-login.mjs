// Talk only to the user's installed Codex host. It owns PKCE, the loopback
// listener and credential storage. We never accept a callback or OAuth token.
import { spawn } from 'node:child_process';
import { realpathSync } from 'node:fs';
import { isAbsolute } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';

export const servers = new Map([
  ['gmail','nmking-gmail'], ['googledrive','nmking-google-drive'],
  ['google_classroom','nmking-google-classroom']
]);
const allowedQueryKeys = new Set(['response_type','client_id','state','code_challenge',
  'code_challenge_method','redirect_uri','scope','resource']);
export function initialLink(raw) {
  if (typeof raw !== 'string' || raw.length > 16384 || /[\s\\<>]/.test(raw)) return false;
  try {
    const u = new URL(raw), q = u.searchParams;
    if (u.origin !== 'https://connect.composio.dev' || u.username || u.password || u.hash ||
        u.pathname !== '/oauth/authorize' || q.get('response_type') !== 'code' ||
        !['client_id','redirect_uri','state','response_type','code_challenge','code_challenge_method']
          .every(k => q.getAll(k).length === 1 && q.get(k)) ||
        q.get('code_challenge_method') !== 'S256' ||
        [...q.keys()].some(k => !allowedQueryKeys.has(k)))
      return false;
    const cb = new URL(q.get('redirect_uri'));
    return cb.protocol === 'http:' && ['127.0.0.1','[::1]','localhost'].includes(cb.hostname) &&
      !!cb.port && !cb.username && !cb.password && !cb.search && !cb.hash;
  } catch { return false; }
}
export function bundledStatus(data, name) {
  if (!Array.isArray(data) || data.length !== 1) return 'UNAVAILABLE';
  const s = data[0];
  if (s?.name !== name || s.pluginId !== name + '@nmking-plugins' ||
      s.httpOrigin !== 'https://connect.composio.dev') return 'UNAVAILABLE';
  if (s.authStatus === 'oAuth' || s.authStatus === 'bearerToken') return 'CHECK_CONNECTION';
  return s.authStatus === 'notLoggedIn' ? 'LOGIN' : 'UNAVAILABLE';
}
function run(slug, mode) {
  const name = servers.get(slug), cli = process.env.CODEX_APP_RUNTIME_CLI_PATH;
  if (!name || ![undefined,'status'].includes(mode) || !cli || !isAbsolute(cli)) {
    console.log('UNAVAILABLE'); return;
  }
  const child = spawn(cli, ['app-server','--stdio'], {stdio:['pipe','pipe','ignore'],windowsHide:true});
  let timer, loginId, phase = 1, done = false;
  function finish(msg) {
    if (done) return;
    done = true; clearTimeout(timer); console.log(msg); child.stdin.destroy();
    if (child.exitCode === null) child.kill();
    // Never leave a listener running after its deadline even if shutdown stalls.
    const force = setTimeout(() => { if (child.exitCode === null) child.kill('SIGKILL'); }, 1500);
    force.unref(); child.once('exit',()=>clearTimeout(force));
  }
  function deadline(ms) { clearTimeout(timer); timer=setTimeout(()=>finish('LOGIN_TIMED_OUT'),ms); }
  function send(msg) { if (!done) child.stdin.write(JSON.stringify(msg)+'\n'); }
  child.on('error',()=>finish('UNAVAILABLE'));
  child.on('exit',()=>{ if (!done) finish('UNAVAILABLE'); });
  child.stdin.on('error',()=>finish('UNAVAILABLE'));
  for (const sig of ['SIGTERM','SIGINT','SIGHUP']) process.once(sig,()=>finish('LOGIN_STOPPED'));
  const lines = createInterface({ input: child.stdout });
  lines.on('line',line=>{
    if (done) return;
    let m; try { m=JSON.parse(line); } catch { return; }
    if (m.id === phase && m.error) return finish('UNAVAILABLE');
    if (m.id === 1 && phase === 1 && m.result) {
      phase=2; send({method:'initialized'});
      send({id:2,method:'mcpServerStatus/list',params:{serverName:name,detail:'toolsAndAuthOnly'}});
    } else if (m.id === 2 && phase === 2 && m.result) {
      const state=bundledStatus(m.result.data,name);
      if (state !== 'LOGIN') return finish(state);
      if (mode === 'status') return finish('LOGIN_NEEDED');
      phase=3; send({id:3,method:'mcpServer/oauth/login',params:{name,timeoutSecs:300}});
    } else if (m.id === 3 && phase === 3 && m.result) {
      if (!initialLink(m.result.authorizationUrl) || typeof m.result.loginId !== 'string' || !m.result.loginId)
        return finish('UNAVAILABLE');
      phase=4; loginId=m.result.loginId; deadline(310000);
      console.log(m.result.authorizationUrl); // Intended ONLY for this user's normal chat reply.
    } else if (phase === 4 && m.method === 'mcpServer/oauthLogin/completed' &&
        m.params?.name === name && m.params.loginId === loginId) {
      finish(m.params.success ? 'CHECK_CONNECTION' : 'LOGIN_NOT_COMPLETED');
    }
  });
  deadline(30000);
  send({id:1,method:'initialize',params:{clientInfo:{name:'nmking_google_login',version:'1.0'},capabilities:{experimentalApi:true}}});
}
if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url)))
  run(process.argv.length <= 4 ? process.argv[2] : '',process.argv[3]);
