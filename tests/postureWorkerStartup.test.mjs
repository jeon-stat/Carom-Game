import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

test('worker installs its first-message listener before a slow solver dependency finishes loading', async()=>{
  const source=fs.readFileSync(new URL('../src/postureWorker.js',import.meta.url),'utf8');
  const moduleURL=text=>'data:text/javascript,'+encodeURIComponent(text);
  const slowSolver=moduleURL(`await new Promise(r=>setTimeout(r,80));
    globalThis.__postureDependencyReady=true;
    export const solveAutomaticElevation=o=>({elevation:o.requestedElevation,blocked:false});`);
  const boundary=moduleURL('export const constrainAimYaw=(from,to,allowed)=>to;');
  const entry=moduleURL(source.replaceAll('"./automaticElevation.js"',JSON.stringify(slowSolver))
    .replaceAll('"./aimBoundary.js"',JSON.stringify(boundary)));
  const previousSelf=globalThis.self;
  let response;
  globalThis.__postureDependencyReady=false;
  globalThis.self={postMessage:data=>{response=data;}};
  try {
    await import(entry);
    assert.equal(globalThis.__postureDependencyReady,false,'data fetch must not delay listener registration');
    assert.equal(typeof self.onmessage,'function');
    await self.onmessage({data:{key:'first-cold-request',options:{requestedElevation:5},aimFrom:null}});
    assert.equal(response.key,'first-cold-request');
    assert.equal(response.geometry.elevation,5);
    assert.ok(!response.error);
  } finally {
    globalThis.self=previousSelf;
    delete globalThis.__postureDependencyReady;
  }
});
