import test from 'node:test';
import assert from 'node:assert/strict';
import {
  HOTEL_FLOORS,HOTEL_TOTAL_ROOMS,ROOM_SLOTS_PER_FLOOR,PLAYER_SUITE_NUMBER,
  roomNumberForSlot,roomNumbersForFloor,roomsOnFloor,hotelRoomAllocationOrder,
  firstFreeRoomNumber,roomForAllocationIndex,guestRoomAllocationOrder,MAX_GUEST_ROOMS,
} from '../../shared/hotel-layout.mjs';
import {residentialKeySlots,residentialFloorPlan,residentialSpaces} from '../../shared/meridian-residential.mjs';

test('FRIENDR has seven residential floors and exactly 140 lofts',()=>{
  assert.deepEqual(HOTEL_FLOORS,[3,4,5,6,7,8,9]);
  assert.equal(HOTEL_TOTAL_ROOMS,140);
  assert.equal(ROOM_SLOTS_PER_FLOOR,20);
  for(const floor of HOTEL_FLOORS) assert.equal(roomsOnFloor(floor),20);
  assert.equal(roomNumbersForFloor(3)[0],'301');
  assert.equal(roomNumbersForFloor(9)[19],'920');
  assert.equal(PLAYER_SUITE_NUMBER,'301');
  assert.equal(MAX_GUEST_ROOMS,140);
  assert.equal(guestRoomAllocationOrder().length,140);
  assert.deepEqual(guestRoomAllocationOrder(),hotelRoomAllocationOrder(), 'visitors and registered users share the same floor-3-up order');
});

test('every floor repeats the same 20 loft slots and stable FRIENDR room IDs',()=>{
  for(const floor of HOTEL_FLOORS){
    const slots=residentialKeySlots(floor);
    assert.equal(slots.length,20);
    assert.equal(new Set(slots.map(s=>s.roomId)).size,20);
    assert.equal(slots[0].roomId,`L${floor}-R1`);
    assert.equal(slots[19].roomId,`L${floor}-R20`);
    assert.equal(slots.filter(s=>s.wing==='west').length,10);
    assert.equal(slots.filter(s=>s.wing==='east').length,10);
    for(const slot of slots){
      assert.equal(slot.rect.w*slot.rect.d,80);
      assert.equal(slot.door.width,0.9);
    }
    const plan=residentialFloorPlan(floor);
    assert.deepEqual(plan.bounds,{x:-40,z:-40,w:80,d:80});
    assert.equal(plan.counts.suites,20);
    assert.equal(plan.counts.capacity,1209);
    assert.equal(plan.counts.privateCapacity,240);
    assert.equal(plan.counts.loungeCapacity,969);
    assert.equal(residentialSpaces(floor).filter(s=>s.kind==='suite').length,20);
  }
});

test('new accounts receive the next available loft and allocation stops at 140',()=>{
  const order=hotelRoomAllocationOrder();
  assert.equal(order.length,140);
  assert.equal(firstFreeRoomNumber([]).number,'301');
  assert.equal(firstFreeRoomNumber(['301']).number,'302');
  assert.equal(roomForAllocationIndex(140).number,'920');
  assert.equal(roomForAllocationIndex(141),null);
  assert.equal(firstFreeRoomNumber(order.map(s=>s.number)),null);
});
