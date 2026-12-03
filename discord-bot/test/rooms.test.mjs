import assert from 'node:assert/strict';
import test from 'node:test';
import {
  RoomRegistry,
  canControlRoom,
  chatName,
  describeChannel,
  ownerIdFromChannel,
  parseRoomAction,
  parseRoomChatTopic,
  planRoomRecovery,
  roomBaseName,
  roomChatTopic,
  roomName,
  sanitizeRoomRename,
} from '../lib/rooms.mjs';
import { tierForRoleName } from '../lib/roles.mjs';

const VOICE = 2;

function fakeVoice(id, { ownerId, members = 0, parentId = 'cat' } = {}) {
  return {
    id,
    name: `${id}-room`,
    type: VOICE,
    parentId,
    members: { size: members },
    permissionOverwrites: {
      cache: new Map(
        ownerId
          ? [
              [
                ownerId,
                {
                  id: ownerId,
                  type: 1,
                  allow: { has: (flag) => flag === 268435456n },
                },
              ],
            ]
          : []
      ),
    },
  };
}

function fakeChat(id, { voiceId, ownerId, parentId = 'cat' } = {}) {
  return {
    id,
    name: `${id}-chat`,
    type: 0,
    parentId,
    topic: voiceId ? roomChatTopic({ voiceId, ownerId }) : null,
    permissionOverwrites: { cache: new Map() },
  };
}

test('room names stay channel-safe', () => {
  assert.equal(roomBaseName('Dre Ward'), 'dre-ward');
  assert.equal(roomBaseName('  Mýah ✨  '), 'myah');
  assert.equal(roomBaseName('***'), 'room');
  assert.equal(roomName('dre-ward'), 'dre-ward-room');
  assert.equal(chatName('dre-ward'), 'dre-ward-chat');
  assert.ok(roomName('x'.repeat(200)).length <= 90);
});

test('renames reject unusable input', () => {
  assert.equal(sanitizeRoomRename('  Chill Lounge  '), 'Chill Lounge');
  assert.equal(sanitizeRoomRename('@everyone'), 'everyone');
  assert.equal(sanitizeRoomRename('§'), null);
  assert.equal(sanitizeRoomRename('a'), null);
  assert.ok(sanitizeRoomRename('a'.repeat(200)).length <= 90);
});

test('chat topic round-trips owner and voice ids', () => {
  const topic = roomChatTopic({ voiceId: '999', ownerId: '123' });
  assert.deepEqual(parseRoomChatTopic(topic), { ownerId: '123', voiceId: '999' });
  assert.equal(parseRoomChatTopic('unrelated'), null);
  assert.equal(parseRoomChatTopic('LoftLife Temp Room | owner:123'), null);
});

test('owner is read from the per-member overwrite', () => {
  const channel = fakeVoice('501', { ownerId: '42' });
  assert.equal(ownerIdFromChannel(channel), '42');
  assert.equal(ownerIdFromChannel(fakeVoice('502')), null);
});

test('recovery adopts live rooms and removes empty ones', () => {
  const voiceA = '111111111111111111';
  const voiceB = '222222222222222222';
  const channels = [
    describeChannel(fakeVoice(voiceA, { ownerId: '101010101010101010', members: 2 })),
    describeChannel(fakeVoice(voiceB, { ownerId: '111111111111111111', members: 0 })),
    describeChannel(fakeChat('201010101010101010', { voiceId: voiceA, ownerId: '101010101010101010' })),
    describeChannel(fakeChat('211111111111111111', { voiceId: voiceB, ownerId: '111111111111111111' })),
    describeChannel(fakeChat('221212121212121212', { voiceId: '404404404404404404', ownerId: '121212121212121212' })),
  ];
  const plan = planRoomRecovery(channels, { lobbyId: 'lobby', categoryId: 'cat' });
  assert.deepEqual(plan.rooms, [
    { voiceId: voiceA, ownerId: '101010101010101010', chatId: '201010101010101010' },
  ]);
  assert.deepEqual(plan.deleteVoices, [voiceB]);
  assert.deepEqual(plan.deleteChats.sort(), ['211111111111111111', '221212121212121212']);
  assert.equal(plan.needsAttention.length, 0);
});

test('a voice channel the bot did not create is left alone', () => {
  const plan = planRoomRecovery([describeChannel(fakeVoice('333333333333333333', { members: 1 }))], {
    lobbyId: 'lobby',
    categoryId: 'cat',
  });
  assert.equal(plan.rooms.length, 0);
  assert.deepEqual(plan.deleteVoices, []);
  assert.equal(plan.needsAttention.length, 0);
});

test('an ownerless temporary room is flagged or removed, never orphaned', () => {
  const voiceId = '444444444444444444';
  const chatId = '244444444444444444';
  const plan = planRoomRecovery(
    [
      describeChannel(fakeVoice(voiceId, { members: 1 })),
      describeChannel(fakeChat(chatId, { voiceId, ownerId: '141414141414141414' })),
    ],
    { lobbyId: 'lobby', categoryId: 'cat' }
  );
  assert.equal(plan.rooms.length, 0);
  assert.equal(plan.needsAttention[0].reason, 'no owner overwrite');
  assert.deepEqual(plan.deleteVoices, []);
});

test('the lobby itself is never treated as a temporary room', () => {
  const lobby = { ...fakeVoice('lobby', { ownerId: '99', members: 0 }) };
  const plan = planRoomRecovery([describeChannel(lobby)], { lobbyId: 'lobby', categoryId: 'cat' });
  assert.deepEqual(plan.deleteVoices, []);
});

test('registry indexes rooms by owner and chat', () => {
  const registry = new RoomRegistry([{ voiceId: '1', ownerId: '10', chatId: '20' }]);
  assert.equal(registry.byOwner('10').voiceId, '1');
  registry.setChat('1', '21');
  assert.equal(registry.get('1').chatId, '21');
  assert.equal(registry.remove('1').ownerId, '10');
  assert.equal(registry.size, 0);
});

test('only the owner or staff can control a room', () => {
  const room = { voiceId: '1', ownerId: '10', chatId: '20' };
  assert.equal(canControlRoom({ room, userId: '10', tier: null }).allowed, true);
  assert.equal(canControlRoom({ room, userId: '11', tier: null }).allowed, false);
  assert.equal(
    canControlRoom({ room, userId: '12', tier: tierForRoleName('Moderator') }).allowed,
    true
  );
  assert.equal(canControlRoom({ room: null, userId: '10', tier: null }).allowed, false);
});

test('room button ids parse without capturing unrelated components', () => {
  assert.equal(parseRoomAction('loftlife:room:rename'), 'rename');
  assert.equal(parseRoomAction('loftlife:room:delete'), 'delete');
  assert.equal(parseRoomAction('loftlife:self-roles'), null);
});
