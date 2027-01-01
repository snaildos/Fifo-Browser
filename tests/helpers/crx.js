// Builds CRX3 files, the format the Chrome Web Store serves.

const { generateKeyPairSync, createHash, createSign } = require('crypto');
const JSZip = require('jszip');

const varint = (value) => {
  const bytes = [];
  while (value > 0x7f) {
    bytes.push((value & 0x7f) | 0x80);
    value >>>= 7;
  }
  bytes.push(value);
  return Buffer.from(bytes);
};

// A length-delimited protobuf field.
const field = (number, data) =>
  Buffer.concat([varint((number << 3) | 2), varint(data.length), data]);

const idFromKey = (publicKey) =>
  [...createHash('sha256').update(publicKey).digest('hex').slice(0, 32)]
    .map((x) => 'abcdefghijklmnop'[parseInt(x, 16)])
    .join('');

const buildCrx = async (files) => {
  const zip = new JSZip();
  for (const [name, content] of Object.entries(files)) {
    zip.file(
      name,
      typeof content === 'string' ? content : JSON.stringify(content),
    );
  }
  const archive = await zip.generateAsync({ type: 'nodebuffer' });

  const { publicKey, privateKey } = generateKeyPairSync('rsa', {
    modulusLength: 2048,
    publicKeyEncoding: { type: 'spki', format: 'der' },
  });

  const signedData = field(
    1,
    createHash('sha256').update(publicKey).digest().subarray(0, 16),
  );
  const signature = createSign('sha256').update(archive).sign(privateKey);
  const header = Buffer.concat([
    field(2, Buffer.concat([field(1, publicKey), field(2, signature)])),
    field(10000, signedData),
  ]);

  const prefix = Buffer.alloc(12);
  prefix.write('Cr24');
  prefix.writeUInt32LE(3, 4);
  prefix.writeUInt32LE(header.length, 8);

  return {
    crx: Buffer.concat([prefix, header, archive]),
    zip: archive,
    publicKey,
    id: idFromKey(publicKey),
  };
};

module.exports = { buildCrx };
