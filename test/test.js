'use strict';

/**
 * Test: BinaryProtocol encode/decode round-trip
 * Run: node test/test.js
 */

const { CMD, encode, decode, PacketParser } = require('../core/BinaryProtocol');

let pass = 0, fail = 0;
function assert(desc, condition) {
    if (condition) { console.log(`  ✅ ${desc}`); pass++; }
    else            { console.error(`  ❌ ${desc}`); fail++; }
}

console.log('\n🐬 Dolphin Hardware — Protocol Tests\n');

// Test 1: encode + decode round-trip
{
    const payload = { pin: 13, value: 1, _id: 42 };
    const buf = encode(CMD.GPIO_WRITE, payload);
    const result = decode(buf);
    assert('encode/decode round-trip valid', result.valid === true);
    assert('cmd matches', result.cmd === CMD.GPIO_WRITE);
    assert('payload.pin matches', result.payload.pin === 13);
    assert('payload._id matches', result.payload._id === 42);
}

// Test 2: bad magic rejected
{
    const buf = encode(CMD.PING, {});
    buf[0] = 0x00; // corrupt magic
    const result = decode(buf);
    assert('bad magic rejected', result.valid === false && result.error === 'bad_magic');
}

// Test 3: PacketParser handles stream correctly
{
    const packets = [];
    const parser = new PacketParser(pkt => packets.push(pkt));

    const pkt1 = encode(CMD.GPIO_READ, { pin: 5, _id: 1 });
    const pkt2 = encode(CMD.ADC_READ,  { pin: 0, _id: 2 });

    // Simulate fragmented stream (send in 3 chunks)
    const combined = Buffer.concat([pkt1, pkt2]);
    const chunk1 = combined.slice(0, 5);
    const chunk2 = combined.slice(5, 12);
    const chunk3 = combined.slice(12);

    parser.push(chunk1);
    parser.push(chunk2);
    parser.push(chunk3);

    assert('stream parser found 2 packets', packets.length === 2);
    assert('first packet cmd correct', packets[0]?.cmd === CMD.GPIO_READ);
    assert('second packet cmd correct', packets[1]?.cmd === CMD.ADC_READ);
}

console.log(`\nResults: ${pass} passed, ${fail} failed\n`);
if (fail > 0) process.exit(1);
