import test from 'node:test';import assert from 'node:assert/strict';
import {finishSessionShot,cleanSettings,defaultSettings,players} from '../src/session.js';import {newMatch} from '../src/matchRules.js';
const hit=b=>({kind:'ball',ids:['white',b]});
test('practice retains cue/turn and never ends, while local rules remain intact',()=>{
 for(const events of [[hit('yellow')],[hit('red'),hit('red2')],[]]){
 const p=finishSessionShot('practice',newMatch(1),events);assert.equal(p.turn,0);assert.equal(p.winner,null);assert.ok(p.last);
 }
 assert.equal(finishSessionShot('local',newMatch(1),[hit('yellow')]).turn,1);
 assert.equal(finishSessionShot('local',newMatch(1),[hit('red'),hit('red2')]).winner,0);
});
test('settings recover invalid stored values and players carry reusable cue colours',()=>{
 assert.deepEqual(cleanSettings({look:-1,stroke:null,quality:'oops',volume:10}),defaultSettings);
 const p=players([' 민수 ','지수']);assert.equal(p[0].name,'민수');assert.equal(p[1].cueBall,'yellow');assert.equal(p[1].color,'#e7b72d');
});
