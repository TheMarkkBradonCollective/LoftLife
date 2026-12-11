/** FRIENDR building level and 140-loft allocation contract. */
export const HOTEL_LOBBY_FLOOR=1, LOBBY_FLOOR=1, ENTERTAINMENT_FLOOR=2, CASINO_FLOOR=2, BASEMENT_FLOOR=0, ROOFTOP_FLOOR=10, HOTEL_TOP_FLOOR=9, HOTEL_FLOOR_COUNT=11;
export const GUEST_RESERVE_ROOMS=Object.freeze([]);
export const MAX_GUEST_ROOMS=24, GUEST_ROOM_COUNT=24;
const GUEST_RESERVE=new Set();
export const HOTEL_FLOORS=Object.freeze([3,4,5,6,7,8,9]);
export const BUILDING_LEVELS=Object.freeze([0,1,2,3,4,5,6,7,8,9,10]);
export const ROOMS_PER_STANDARD_FLOOR=20;
export const HOUSEKEEPING_FLOOR=-1, HOUSEKEEPING_ROOM='HOUSEKEEPING';
export const SKY_RESIDENCE_FLOOR=9, SKY_RESIDENCES=20;
export const APPROVED_SUITE_COUNT=140;
export const PLAYER_SUITE_FLOOR=3, PLAYER_SUITE_NUMBER='301';
export const ROOM_SLOTS_PER_FLOOR=20, CENTRAL_SLOTS=0, NORTH_SLOTS=10, SOUTH_SLOTS=10, END_SLOT=-1, WING_SLOTS=10;
export function roomsOnFloor(floor){return HOTEL_FLOORS.includes(Number(floor))?20:0;}
export function roomNumberForSlot(floor,slot){const f=Number(floor),i=Number(slot);return HOTEL_FLOORS.includes(f)&&Number.isInteger(i)&&i>=0&&i<20?`${f}${String(i+1).padStart(2,'0')}`:null;}
export function roomNumbersForFloor(floor){return Array.from({length:roomsOnFloor(floor)},(_,i)=>roomNumberForSlot(floor,i));}
export function approvedSuiteNumbers(){return HOTEL_FLOORS.flatMap(roomNumbersForFloor);}
export function skyPenthouseNumbers(){return [];}
export function roomRangeLabel(floor){const a=roomNumbersForFloor(floor);return a.length?`${a[0]} – ${a[a.length-1]}`:'No lofts';}
export function floorForRoom(roomNumber){const f=Number(String(roomNumber??'').slice(0,1));return HOTEL_FLOORS.includes(f)?f:0;}
export function isHousekeepingFloor(){return false;}
export function isRooftopFloor(floor){return Number(floor)===ROOFTOP_FLOOR;}
export function isEntertainmentFloor(floor){return Number(floor)===ENTERTAINMENT_FLOOR;}
export function isLobbyFloor(floor){return Number(floor)===LOBBY_FLOOR;}
export function isBasementFloor(floor){return Number(floor)===BASEMENT_FLOOR;}
export const HOTEL_TOTAL_ROOMS=140;
export function isGuestReserveRoom(){return false;}
export function hotelRoomSlots(){return HOTEL_FLOORS.flatMap(floor=>roomNumbersForFloor(floor).map((number,slot)=>({floor,slot,number})));}
export function hotelRoomAllocationOrder(){const slots=hotelRoomSlots();const first=slots.find(s=>s.number===PLAYER_SUITE_NUMBER);return first?[first,...slots.filter(s=>s.number!==PLAYER_SUITE_NUMBER)]:slots;}
export function roomForAllocationIndex(index){const n=Math.floor(Number(index));return hotelRoomAllocationOrder()[Math.max(0,n-1)]??null;}
export function firstFreeRoomNumber(usedNumbers){const used=new Set([...usedNumbers].map(String));return hotelRoomAllocationOrder().find(s=>!used.has(s.number))??null;}
export function guestRoomAllocationOrder(){return hotelRoomSlots();}
export function firstFreeGuestRoom(usedNumbers){const used=new Set([...usedNumbers].map(String));return guestRoomAllocationOrder().find(slot=>!used.has(slot.number))??null;}
export function levelPurpose(floor){const n=Number(floor);if(n===0)return 'The Promenade · Marketplace';if(n===1)return 'Grand Lobby';if(n===2)return 'Entertainment';if(n===10)return 'Roof';if(HOTEL_FLOORS.includes(n))return `FRIENDR Lofts · ${roomRangeLabel(n)}`;return 'No public access';}
export function elevatorStops(){return [{id:10,label:'Roof (R)',description:'Roof'},...HOTEL_FLOORS.slice().reverse().map(f=>({id:f,label:`Floor ${f}`,description:`FRIENDR Lofts ${roomRangeLabel(f)}`})),{id:2,label:'Entertainment (2)',description:'Entertainment'},{id:'L',label:'Grand Lobby (1)',description:'Grand Lobby'},{id:'B1',label:'Promenade (LL)',description:'Marketplace'}];}
export function guestElevatorStops(roomNumber){const floor=floorForRoom(roomNumber);return elevatorStops().filter(stop=>stop.id===10||stop.id===floor||stop.id===2||stop.id==='L'||stop.id==='B1');}
export function guestRoomNumber(){return null;}
