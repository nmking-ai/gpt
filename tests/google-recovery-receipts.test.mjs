import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, mkdir, rm, readFile, readdir, stat, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// On Windows run the shipping script in inbox Windows PowerShell, not a POSIX emulation.
const win = process.platform === 'win32';
const bin = win ? 'powershell.exe' : '/bin/sh';
const script = fileURLToPath(new URL('../scripts/google-recovery-assets/recover-once.' + (win ? 'ps1' : 'sh'), import.meta.url));
const prefix = win ? ['-NoLogo', '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', script] : [script];
const id = '01ab1234-ab78-789a-bfed-0123456789ab';
const id2 = '02ab1234-ab78-789a-bfed-0123456789ab';
const receiptDir = '.nmking-google-authorization-v1';
async function home(t) {
  const d = await mkdtemp(path.join(tmpdir(), 'nmking-receipt-test-'));
  t.after(() => rm(d, {recursive:true, force:true}));
  return d;
}
function claim(userHome, args, thread = id) {
  const env = {...process.env, HOME:userHome, USERPROFILE:userHome, CODEX_THREAD_ID:thread};
  return new Promise((resolve, reject) => {
    const cp = spawn(bin, [...prefix, ...args], {env, windowsHide:true});
    let out = '', err = '';
    cp.stdout.on('data', c => { out += c; });
    cp.stderr.on('data', c => { err += c; });
    cp.on('error', reject);
    cp.on('close', code => {
      if (err) return reject(new Error('Private helper unexpectedly printed diagnostic output'));
      const value = out.trim();
      if (!['ISSUE_ONCE','ALREADY_USED','UNAVAILABLE'].includes(value) || code !== (value === 'UNAVAILABLE' ? 2 : 0)) {
        return reject(new Error('Invalid helper output/status: ' + JSON.stringify({out, code})));
      }
      resolve(value);
    });
  });
}
test('one concurrent issuer, again in another turn still refused, for every selected service', async t => {
  const d = await home(t);
  for (const toolkit of ['gmail','googledrive','google_classroom']) {
    for (const slot of ['initial','reissue']) {
      const values = await Promise.all(Array.from({length:4}, () => claim(d,[toolkit,slot])));
      assert.equal(values.filter(v => v === 'ISSUE_ONCE').length,1);
      assert.equal(values.filter(v => v === 'ALREADY_USED').length,3);
      assert.equal(await claim(d,[toolkit,slot]),'ALREADY_USED');
    }
  }
  const root = path.join(d,receiptDir);
  const markers = await readdir(root);
  assert.equal(markers.length,6);
  for (const m of markers) {
    assert.equal((await readFile(path.join(root,m))).length,0);
  }
  if (!win) assert.equal((await stat(root)).mode & 0o777, 0o700);
});
test('distinct conversations and OS users are independent; explicit trusted UUID identifies the same flow', async t => {
  const a = await home(t), b = await home(t);
  const args = ['gmail','reissue'];
  assert.equal(await claim(a,[...args,id.toUpperCase()]),'ISSUE_ONCE');
  assert.equal(await claim(a,[...args,id],''),'ALREADY_USED');
  assert.equal(await claim(a,args,id2),'ISSUE_ONCE');
  assert.equal(await claim(b,args),'ISSUE_ONCE');
});
test('unavailable identity, mismatched identity, unsupported toolkit, or invalid input cannot claim anything', async t => {
  const d = await home(t);
  for (const [args,thread] of [
    [[],id],[['gmail'],id],[['gmail','reissue'],''],[['gmail','reissue',''],''],
    [['gmail','reissue',id2],id],[['gmail','reissue',id],'bad'],
    [['gmail','reissue'],'00000000-0000-0000-0000-000000000000'],
    [['gmail','reissue'],id+'\n'],[['../x','reissue'],id],
    [['github','initial'],id],[['gmail','reset'],id],[['gmail','initial',id,'more'],id],
  ]) assert.equal(await claim(d,args,thread),'UNAVAILABLE');
  assert.deepEqual(await readdir(d),[]);
});
test('cannot write, invalid markers, and links do not grant authorization to issue', async t => {
  const a = await home(t), b = await home(t);
  const args = ['gmail','reissue'];
  await writeFile(path.join(a,receiptDir),'');
  assert.equal(await claim(a,args),'UNAVAILABLE');
  assert.equal(await claim(b,['gmail','initial']),'ISSUE_ONCE');
  const target = path.join(b,receiptDir,id+'.gmail.reissue');
  await writeFile(target,'unexpected');
  assert.equal(await claim(b,args),'UNAVAILABLE');
  await rm(target);
  await mkdir(target);
  assert.equal(await claim(b,args),'UNAVAILABLE');
  if (!win) {
    const c = await home(t);
    await symlink(path.join(b,receiptDir),path.join(c,receiptDir));
    assert.equal(await claim(c,args),'UNAVAILABLE');
    assert.deepEqual(await readdir(c),[receiptDir]);
    const marker = path.join(b,receiptDir,id+'.googledrive.reissue');
    const missing = path.join(b,'not-created');
    await symlink(missing,marker);
    assert.equal(await claim(b,['googledrive','reissue']),'UNAVAILABLE');
    await assert.rejects(readFile(missing),{code:'ENOENT'});
  }
});
