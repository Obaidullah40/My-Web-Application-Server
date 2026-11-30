// Run: node scripts/testCloudinary.js
// Tests the Cloudinary signature and the check of picture addresses. No network needed.
const assert = require('assert');
const { signParams, buildUploadSignature, isCloudinaryImageUrl } = require('../src/services/cloudinary');

// The example from Cloudinary's own documentation
const docExample = signParams(
  {
    eager: 'w_400,h_300,c_pad|w_260,h_200,c_crop',
    public_id: 'sample_image',
    timestamp: '1315060510',
  },
  'abcd'
);
assert.strictEqual(docExample, 'bfd09f95f331f558cbd1320e67aa8d488770583e');
console.log('PASS  signature matches the example in the Cloudinary documentation');

// order of the parameters and empty values do not change the signature
assert.strictEqual(
  signParams({ timestamp: 1, folder: 'a', empty: '' }, 'secret'),
  signParams({ folder: 'a', timestamp: 1 }, 'secret')
);
assert.notStrictEqual(signParams({ folder: 'a', timestamp: 1 }, 'secret'), signParams({ folder: 'b', timestamp: 1 }, 'secret'));
assert.notStrictEqual(signParams({ folder: 'a', timestamp: 1 }, 'secret'), signParams({ folder: 'a', timestamp: 1 }, 'other'));
console.log('PASS  parameter order is ignored; a different folder or secret gives a different signature');

const upload = buildUploadSignature({ apiSecret: 'topsecret', timestamp: 1700000000 });
assert.strictEqual(upload.params.folder, 'devledger/portfolio');
assert.strictEqual(upload.params.allowed_formats, 'jpg,jpeg,png,webp');
assert.strictEqual(upload.signature.length, 40);
assert.ok(!JSON.stringify(upload).includes('topsecret'));
console.log('PASS  upload settings are fixed (folder, picture formats only) and the secret is not in the result');

assert.strictEqual(buildUploadSignature({ apiSecret: 's', timestamp: 1, kind: 'blog' }).params.folder, 'devledger/blog');
assert.strictEqual(buildUploadSignature({ apiSecret: 's', timestamp: 1, kind: '../evil' }).params.folder, 'devledger/portfolio');
assert.strictEqual(buildUploadSignature({ apiSecret: 's', timestamp: 1, kind: '__proto__' }).params.folder, 'devledger/portfolio');
console.log('PASS  blog pictures get their own folder; unknown folder names fall back to the portfolio folder');

const url = 'https://res.cloudinary.com/mycloud/image/upload/v1700000000/devledger/portfolio/abc123.png';
assert.strictEqual(isCloudinaryImageUrl(url, 'mycloud'), true);
assert.strictEqual(isCloudinaryImageUrl(url, 'othercloud'), false);
assert.strictEqual(isCloudinaryImageUrl('https://evil.example.com/a.png', 'mycloud'), false);
assert.strictEqual(isCloudinaryImageUrl('http://res.cloudinary.com/mycloud/image/upload/v1/a.png', 'mycloud'), false);
assert.strictEqual(isCloudinaryImageUrl('https://res.cloudinary.com/mycloud/image/upload/v1/a.png?x=1', 'mycloud'), false);
assert.strictEqual(isCloudinaryImageUrl('https://res.cloudinary.com/mycloud/image/upload/<script>', 'mycloud'), false);
assert.strictEqual(isCloudinaryImageUrl('javascript:alert(1)', 'mycloud'), false);
assert.strictEqual(isCloudinaryImageUrl(url, ''), false);
assert.strictEqual(isCloudinaryImageUrl({ a: 1 }, 'mycloud'), false);
console.log('PASS  only pictures from our own Cloudinary account are accepted');

console.log('\nAll Cloudinary tests passed.');
