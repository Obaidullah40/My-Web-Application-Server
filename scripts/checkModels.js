// Run: node scripts/checkModels.js
// Checks that all 5 models load and validate correctly. Does NOT touch the database.
const assert = require('assert');
const mongoose = require('mongoose');

const User = require('../src/models/User');
const Client = require('../src/models/Client');
const Project = require('../src/models/Project');
const Invoice = require('../src/models/Invoice');
const Payment = require('../src/models/Payment');

const id = () => new mongoose.Types.ObjectId();

async function mustFail(doc, label) {
  try {
    await doc.validate();
  } catch (err) {
    console.log(`PASS  ${label} is rejected`);
    return;
  }
  throw new Error(`${label} should have been rejected`);
}

(async () => {
  await new User({ name: 'Admin', email: 'a@b.com', password: 'longenough1' }).validate();
  console.log('PASS  User');
  await mustFail(new User({ name: 'Admin', email: 'a@b.com', password: 'short' }), 'short password');

  await new Client({ name: 'AHS Properties & Development Ltd.' }).validate();
  console.log('PASS  Client');

  await new Project({ name: 'Corporate Website', clientId: id() }).validate();
  console.log('PASS  Project');
  await mustFail(new Project({ name: 'No client' }), 'project without client');

  const invoice = new Invoice({
    invoiceNumber: 'INV-2026-010',
    clientId: id(),
    projectId: id(),
    items: [
      { description: 'Website Design & Development', quantity: 1, rate: 25000 },
      { description: 'Domain Registration', quantity: 2, rate: 1350 },
    ],
    discount: 2500,
    total: 1, // a wrong value sent by a client must be ignored
  });
  await invoice.validate();
  assert.strictEqual(invoice.total, 25200);
  assert.strictEqual(invoice.items[1].amount, 2700);
  console.log('PASS  Invoice (total recalculated by server = 25,200)');
  await mustFail(new Invoice({ invoiceNumber: 'X', clientId: id(), projectId: id(), items: [] }), 'invoice without items');

  await new Payment({
    invoiceId: id(), clientId: id(), projectId: id(), amount: 10000, method: 'cash',
  }).validate();
  console.log('PASS  Payment');
  await mustFail(
    new Payment({ invoiceId: id(), clientId: id(), projectId: id(), amount: 0, method: 'cash' }),
    'zero payment'
  );

  console.log('\nAll models are OK.');
  process.exit(0);
})().catch((err) => {
  console.error('FAILED:', err.message);
  process.exit(1);
});
