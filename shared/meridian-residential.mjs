/**
 * FRIENDR — approved L3-L9 residential blueprint.
 * Seven identical 80 x 80 floors. Each floor has a central open lounge and
 * twenty empty private loft shells: ten behind the west wall and ten behind
 * the east wall. The plan is deliberately shared by all seven levels.
 */
import { roomNumberForSlot } from './hotel-layout.mjs';

export const RESIDENTIAL_FLOORS = Object.freeze([3,4,5,6,7,8,9]);
export const RESIDENTIAL_FIRST = 3;
export const RESIDENTIAL_LAST = 9;
export const RESIDENTIAL_FLOOR_SIZE = 80;
export const RESIDENTIAL_FLOOR_BOUNDS = Object.freeze({x:-40,z:-40,w:80,d:80});
export const SUITE_MODULE = 8;
export const LOOP_WIDTH = 0;
export const RESIDENTIAL_LOOP = Object.freeze({outer:{x:-30,z:-40,w:60,d:80},inner:{x:-30,z:-40,w:60,d:80},width:0});
export const RESIDENTIAL_CORE = Object.freeze({
  block:{x:-5,z:-5,w:10,d:10},
  banks:[
    {id:'lift-bank-a',name:'Elevators 1-4 · LL to Roof',x:-32,z:35,w:64,d:5,cars:4,opens:'south',serves:[0,1,2,3,4,5,6,7,8,9,10]},
    {id:'lift-bank-b',name:'Elevators 5-8 · L3 to L9',x:-32,z:-40,w:64,d:5,cars:4,opens:'north',serves:[3,4,5,6,7,8,9]},
  ],
});
export const RESIDENTIAL_AMENITY = Object.freeze(Object.fromEntries(RESIDENTIAL_FLOORS.map(floor=>[floor,{id:'open-lounge',name:'Open Floor Lounge',kind:'amenity',note:'Shared open lounge; owners customize only their private loft.',features:[]} ])));
export const RESIDENTIAL_LIGHTING = Object.freeze(Object.fromEntries(RESIDENTIAL_FLOORS.map(floor=>[floor,{mood:'day',lux:360,colorTemp:4000,accent:'friendr'}])));
export const RESIDENTIAL_SUITE_TYPES = Object.freeze(Object.fromEntries(RESIDENTIAL_FLOORS.map(floor=>[floor,{outer:'empty-loft',inner:'empty-loft'}])));
export const RESIDENTIAL_SUITE_NAMES = Object.freeze({'empty-loft':'Empty Loft'});

function loftPosition(floor,slot) {
  const side=slot<10?'west':'east';
  const index=slot%10;
  const z=-36+index*8;
  const rect=side==='west'?{x:-40,z:z-4,w:10,d:8}:{x:30,z:z-4,w:10,d:8};
  const wall=side==='west'?'east':'west';
  return {rect,door:{wall,at:z,width:0.9},slot,side,index};
}
export function residentialKeySlots(floor) {
  const level=Number(floor);
  if(!RESIDENTIAL_FLOORS.includes(level)) return [];
  return Array.from({length:20},(_,slot)=>{
    const p=loftPosition(level,slot);
    const number=roomNumberForSlot(level,slot);
    return { ...p, kind:'suite', number, roomId:`L${level}-R${slot+1}`, wing:p.side };
  });
}
export function residentialSuites(floor) { return residentialKeySlots(floor); }
export function residentialSuiteFor(roomNumber) {
  const match=/^(\\d)(\\d{2})$/.exec(String(roomNumber??''));
  if(!match) return null;
  return residentialSuites(Number(match[1])).find(s=>s.number===String(roomNumber))??null;
}
export function residentialSuiteMeta(roomNumber) {
  const suite=residentialSuiteFor(roomNumber);
  if(!suite) return null;
  return {...suite,floor:Number(String(roomNumber)[0]),family:'empty-loft',typeName:'Empty Loft',size:{width:8,depth:10,area:80},lighting:RESIDENTIAL_LIGHTING[Number(String(roomNumber)[0])]};
}
function rect(x,z,w,d){return {x,z,w,d};}
export function residentialSpaces(floor) {
  const level=Number(floor);
  if(!RESIDENTIAL_FLOORS.includes(level)) return [];
  const spaces=[
    {id:`residential-loop-${level}`,name:'Open Floor Lounge',kind:'amenity',rect:rect(-30,-40,60,80),note:'Open shared lounge · capacity 969'},
  ];
  for(const suite of residentialSuites(level)) spaces.push({
    id:`suite-${suite.number}`,name:`Loft ${suite.roomId}`,kind:'suite',rect:suite.rect,door:suite.door,
    note:'Empty private 8 x 10 loft · capacity 12 · owner customization enabled',
    roomId:suite.roomId,ownerOnly:true,
  });
  return spaces;
}
export function residentialFloorPlan(floor) {
  const level=Number(floor);
  if(!RESIDENTIAL_FLOORS.includes(level)) return null;
  return {floor:level,label:`L${level}`,name:`FRIENDR Lofts · L${level}`,use:'residential',
    bounds:{...RESIDENTIAL_FLOOR_BOUNDS},plate:{...RESIDENTIAL_FLOOR_BOUNDS},height:3.6,
    core:RESIDENTIAL_CORE,loop:RESIDENTIAL_LOOP,amenity:RESIDENTIAL_AMENITY[level],
    lighting:RESIDENTIAL_LIGHTING[level],suiteTypes:RESIDENTIAL_SUITE_TYPES[level],
    suites:residentialSuites(level),spaces:residentialSpaces(level),
    counts:{suites:20,spaces:21,doors:20,capacity:1209,privateCapacity:240,loungeCapacity:969}};
}
export function residentialFloorPlans(){return RESIDENTIAL_FLOORS.map(residentialFloorPlan);}
export function allResidentialSuiteNumbers(){return RESIDENTIAL_FLOORS.flatMap(f=>residentialSuites(f).map(s=>s.number));}
export function floorForSuiteNumber(roomNumber){const f=Number(String(roomNumber??'')[0]);return RESIDENTIAL_FLOORS.includes(f)?f:null;}
export function suiteEntryPoint(roomNumber){
  const s=residentialSuiteFor(roomNumber);if(!s)return null;
  return {x:s.door.wall==='east'?s.rect.x+1.2:s.rect.x+s.rect.w-1.2,z:s.door.at,yaw:s.door.wall==='east'?Math.PI/2:-Math.PI/2};
}
export function suiteStandPoint(roomNumber){
  const s=residentialSuiteFor(roomNumber);if(!s)return null;
  return {x:s.door.wall==='east'?s.rect.x+s.rect.w+1.2:s.rect.x-1.2,z:s.door.at};
}
