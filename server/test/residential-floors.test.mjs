/**
 * FRIENDR L3-L9 acceptance tests: identical 80 x 80 floors and 140 empty lofts.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync} from 'node:fs';
import os from 'node:os';
import path from 'node:path';
process.env.LOFTLIFE_DATA_DIR=mkdtempSync(path.join(os.tmpdir(),'friendr-residential-'));
import {HOTEL_FLOORS,approvedSuiteNumbers,roomNumbersForFloor} from '../../shared/hotel-layout.mjs';
import {levelByNumber,levelPlates,roomPlanFor,suiteEntryPoint,suiteStandPoint,suiteNumbersOnLevel} from '../../shared/resort-architecture.mjs';
import {arrivalShellForLevel,routeBetween,shellAt,shellById,shellCanEnter,shellForDoor,suiteShellForRoom} from '../../shared/meridian-shells.mjs';
const {db}=await import('../../server/db.mjs');
const {getShellDesign,publishShellDesign}=await import('../../server/meridianDesigns.mjs');
const loungeId=floor=>`meridian.l${floor}.residential-loop-${floor}`;

test('L3-L9 are seven identical 80 x 80 floors with 20 loft doors each',()=>{
  assert.deepEqual(HOTEL_FLOORS,[3,4,5,6,7,8,9]);
  for(const floor of HOTEL_FLOORS){
    const level=levelByNumber(floor);
    assert.deepEqual(levelPlates(level),[{x:-40,z:-40,w:80,d:80}]);
    assert.equal(suiteNumbersOnLevel(floor).length,20);
    assert.equal(roomNumbersForFloor(floor).length,20);
    assert.ok(level.spaces.some(space=>space.id===`residential-loop-${floor}`));
    const suites=level.spaces.filter(space=>space.kind==='suite');
    assert.equal(suites.length,20);
    assert.equal(suites.filter(space=>space.rect.x<0).length,10);
    assert.equal(suites.filter(space=>space.rect.x>=0).length,10);
    for(const suite of suites){
      assert.equal(suite.rect.w*suite.rect.d,80);
      assert.equal(suite.door.width,0.9);
    }
  }
});

test('the inventory is exactly 140 unique lofts with stable FRIENDR labels',()=>{
  assert.equal(approvedSuiteNumbers().length,140);
  assert.equal(new Set(approvedSuiteNumbers()).size,140);
  for(const floor of HOTEL_FLOORS){
    const rooms=suiteNumbersOnLevel(floor);
    assert.equal(rooms[0],`${floor}01`);
    assert.equal(rooms[19],`${floor}20`);
    assert.equal(levelByNumber(floor).spaces.filter(space=>space.kind==='suite').length,20);
  }
});

test('each private loft has an empty 8 x 10 interior and a 12-player shell',()=>{
  for(const floor of HOTEL_FLOORS){
    for(const number of suiteNumbersOnLevel(floor)){
      const plan=roomPlanFor(number);
      assert.equal(plan.width,8);
      assert.equal(plan.depth,10);
      assert.equal(plan.area,80);
      assert.equal(plan.type.id,'empty-loft');
      assert.deepEqual(plan.zones,[]);
      assert.deepEqual(plan.fixtures,[]);
      const shell=suiteShellForRoom(number);
      assert.ok(shell);
      assert.equal(shell.capacity,12);
      assert.equal(shell.roomId,`L${floor}-R${Number(number.slice(1))}`);
      assert.equal(shell.rect.w*shell.rect.d,80);
      assert.equal(shell.access.mode,'owner');
      assert.equal(shell.private,true);
    }
  }
});

test('loft doors resolve to the private shell and open onto the shared lounge',()=>{
  for(const floor of HOTEL_FLOORS){
    const lounge=shellById(loungeId(floor));
    assert.ok(lounge);
    assert.equal(lounge.capacity,969);
    assert.equal(shellAt(floor,0,0)?.id,lounge.id);
    for(const number of suiteNumbersOnLevel(floor)){
      const shell=suiteShellForRoom(number);
      const entry=suiteEntryPoint(number);
      const stand=suiteStandPoint(number);
      assert.equal(shellAt(floor,entry.x,entry.z)?.id,shell.id);
      assert.equal(shellAt(floor,stand.x,stand.z)?.id,lounge.id);
      const door=shellForDoor(`suite-entry:${number}`);
      assert.equal(door.shell.id,shell.id);
      assert.equal(door.from.id,lounge.id);
    }
  }
});

test('the eight lift entrances lead to the right residential arrival floors',()=>{
  for(const floor of HOTEL_FLOORS){
    const arrival=arrivalShellForLevel(floor);
    assert.equal(arrival.id,loungeId(floor));
    for(const number of suiteNumbersOnLevel(floor)){
      const route=routeBetween(arrival.id,suiteShellForRoom(number).id);
      assert.ok(route&&route.length>=2);
    }
  }
});

test('loft access is owner-only and staff can administer a shell',()=>{
  const shell=suiteShellForRoom('301');
  assert.equal(shellCanEnter(shell,{userId:'owner-301',suiteNumber:'301',suiteFloor:3}),true);
  assert.equal(shellCanEnter(shell,{userId:'another-player',suiteNumber:'302',suiteFloor:3}),false);
  assert.equal(shellCanEnter(shell,{userId:'staff',role:'staff'}),true);
});

test('a loft design saves independently while the default remains empty',()=>{
  db.prepare(`INSERT INTO users (id,handle,email,password_hash,role,created_at) VALUES (?,?,?,?,?,?)`)
    .run('friendr_staff','friendr_staff','friendr_staff@example.test','x','staff',Date.now());
  const staff={id:'friendr_staff',role:'staff'};
  const shell=suiteShellForRoom('301');
  const neighbour=suiteShellForRoom('302');
  const before=getShellDesign(shell.id);
  const neighbourBefore=getShellDesign(neighbour.id);
  assert.deepEqual(before.furniture,[]);
  assert.deepEqual(before.features,[]);
  const saved=publishShellDesign(shell.id,{materials:{floor:'veined_marble',wall:'ink'},lighting:{mood:'night',lux:90},furniture:[],features:[]},staff,{expectedRevision:before.revision});
  assert.equal(saved.revision,before.revision+1);
  assert.deepEqual(getShellDesign(shell.id).furniture,[]);
  assert.deepEqual(getShellDesign(neighbour.id),neighbourBefore);
});
