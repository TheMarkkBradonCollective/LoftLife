/** FRIENDR 140-loft + airport invariant check. */
import assert from 'node:assert/strict';
import {HOTEL_FLOORS,HOTEL_TOTAL_ROOMS,ROOM_SLOTS_PER_FLOOR,hotelRoomSlots,roomNumbersForFloor,roomNumberForSlot,firstFreeRoomNumber,roomForAllocationIndex} from '../shared/hotel-layout.mjs';
import {residentialKeySlots,residentialFloorPlan} from '../shared/meridian-residential.mjs';
import {AIRPORT_BOUNDS,AIRPORT_GATE_COUNT,AIRPORT_GATES,AIRPORT_SPACES,CHECK_IN_COUNTER_COUNT} from '../shared/airport-layout.mjs';
import {doorbellAvailability} from '../shared/doorbell-rules.mjs';

assert.deepEqual(HOTEL_FLOORS,[3,4,5,6,7,8,9]);
assert.equal(ROOM_SLOTS_PER_FLOOR,20);
assert.equal(HOTEL_TOTAL_ROOMS,140);
assert.equal(hotelRoomSlots().length,140);
assert.equal(new Set(hotelRoomSlots().map(slot=>slot.number)).size,140);
for(const floor of HOTEL_FLOORS){
  assert.equal(roomNumbersForFloor(floor).length,20);
  assert.equal(roomNumberForSlot(floor,0),`${floor}01`);
  assert.equal(roomNumberForSlot(floor,19),`${floor}20`);
  assert.equal(residentialKeySlots(floor).length,20);
  const plan=residentialFloorPlan(floor);
  assert.deepEqual(plan.bounds,{x:-40,z:-40,w:80,d:80});
  assert.equal(plan.counts.capacity,1209);
  assert.equal(plan.counts.privateCapacity,240);
  assert.equal(plan.counts.loungeCapacity,969);
  assert.equal(residentialKeySlots(floor).filter(slot=>slot.wing==='west').length,10);
  assert.equal(residentialKeySlots(floor).filter(slot=>slot.wing==='east').length,10);
}
assert.equal(firstFreeRoomNumber([]).number,'301');
assert.equal(firstFreeRoomNumber(['301']).number,'302');
assert.equal(roomForAllocationIndex(140).number,'920');
assert.equal(roomForAllocationIndex(141),null);
assert.equal(firstFreeRoomNumber(hotelRoomSlots().map(slot=>slot.number)),null);

assert.equal(Object.keys(AIRPORT_SPACES).length,4);
assert.equal(AIRPORT_GATE_COUNT,12);
assert.equal(CHECK_IN_COUNTER_COUNT,15);
assert.equal(AIRPORT_BOUNDS.maxX-AIRPORT_BOUNDS.minX,112);
assert.equal(AIRPORT_BOUNDS.maxZ-AIRPORT_BOUNDS.minZ,76);
for(const gate of AIRPORT_GATES){
  assert.ok(gate.x>AIRPORT_BOUNDS.minX&&gate.x<AIRPORT_BOUNDS.maxX);
  assert.ok(gate.z>AIRPORT_BOUNDS.minZ&&gate.z<AIRPORT_BOUNDS.maxZ);
}
assert.equal(doorbellAvailability({suite:{owner_id:'owner'},requesterId:'visitor',ownerOnline:false}).reason,'offline');
assert.equal(doorbellAvailability({suite:{owner_id:'owner'},requesterId:'visitor',ownerOnline:true,ownerLocation:'room'}).ok,true);
console.log('FRIENDR residential + airport checks passed: 140 lofts, 20 per floor, 80 × 80 plans.');
