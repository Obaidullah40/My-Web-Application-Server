// Run: node scripts/testProjectAllocation.js
// Tests multi-project invoice rules and how an invoice is shared between projects.
// No database needed.
const assert = require('assert');
const { calculateInvoiceTotals } = require('../src/services/invoiceCalc');
const { normalizeItemProjects, getInvoiceProjectIds, sameIds } = require('../src/services/invoiceProjects');
const { projectShare, buildProjectSummary } = require('../src/services/projectAllocation');
const { buildInvoiceViews } = require('../src/services/invoiceReport');

// ---- normalizeItemProjects ----
const items = [{ description: 'a' }, { description: 'b', projectId: 'P2' }];
const normalized = normalizeItemProjects(items, ['P1', 'P2']);
assert.strictEqual(normalized[0].projectId, 'P1'); // no project -> main project
assert.strictEqual(normalized[1].projectId, 'P2');
assert.throws(() => normalizeItemProjects([{ description: 'x', projectId: 'P9' }], ['P1', 'P2']), /not on this invoice/);
console.log('PASS  items without a project go to the main project; unknown projects are rejected');

assert.deepStrictEqual(getInvoiceProjectIds({ projectId: 'P1' }), ['P1']);
assert.deepStrictEqual(getInvoiceProjectIds({ projectId: 'P1', projectIds: [] }), ['P1']);
assert.deepStrictEqual(getInvoiceProjectIds({ projectId: 'P1', projectIds: ['P1', 'P2'] }), ['P1', 'P2']);
assert.ok(sameIds(['P1', 'P2'], ['P2', 'P1']));
assert.ok(!sameIds(['P1'], ['P1', 'P2']));
console.log('PASS  old single-project invoices still work');

// ---- a two project invoice: website A 30,000, app B 20,000, domain for A, 10% discount ----
const calc = calculateInvoiceTotals({
  items: [
    { description: 'Website', itemType: 'project', projectId: 'A', quantity: 1, rate: 30000 },
    { description: 'App', itemType: 'project', projectId: 'B', quantity: 1, rate: 20000 },
    { description: 'Domain', itemType: 'domain', projectId: 'A', quantity: 1, rate: 1500 },
  ],
  discountPercent: 10,
});
assert.strictEqual(calc.discount, 5000);
assert.strictEqual(calc.total, 46500);

const invoice = { _id: 'i1', projectId: 'A', projectIds: ['A', 'B'], ...calc };
const shareA = projectShare(invoice, 'A');
const shareB = projectShare(invoice, 'B');
assert.strictEqual(Math.round(invoice.total * shareA), 28500); // 31,500 - 3,000 discount
assert.strictEqual(Math.round(invoice.total * shareB), 18000); // 20,000 - 2,000 discount
assert.ok(Math.abs(shareA + shareB - 1) < 1e-9);
assert.strictEqual(projectShare(invoice, 'C'), 0);
console.log('PASS  shares: project A 28,500 and project B 18,000 add up to 46,500');

// tax and extra charge are split by item amounts and the total still adds up
const withCharges = calculateInvoiceTotals({
  items: [
    { description: 'Website', itemType: 'project', projectId: 'A', quantity: 1, rate: 30000 },
    { description: 'App', itemType: 'project', projectId: 'B', quantity: 1, rate: 10000 },
  ],
  additionalCharge: 400,
  tax: 600,
});
const inv2 = { projectId: 'A', projectIds: ['A', 'B'], ...withCharges };
assert.ok(Math.abs(projectShare(inv2, 'A') + projectShare(inv2, 'B') - 1) < 1e-9);
assert.strictEqual(Math.round(inv2.total * projectShare(inv2, 'A')), 30750); // 30,000 + 75% of 1,000
console.log('PASS  extra charge and tax are shared by item amounts');

// single-project and old invoices belong fully to their project
assert.strictEqual(projectShare({ projectId: 'A', total: 100, items: [] }, 'A'), 1);
assert.strictEqual(projectShare({ projectId: 'A', projectIds: ['A'], total: 100, items: [] }, 'A'), 1);
console.log('PASS  single-project invoices belong fully to their project');

// ---- project summary with payments ----
const future = new Date(Date.now() + 30 * 86400000);
const raw = [{ ...invoice, invoiceNumber: 'INV-1', currency: 'BDT', status: 'sent', dueDate: future }];
const payments = [{ invoiceId: 'i1', amount: 20000 }];
const views = buildInvoiceViews({ invoices: raw, payments });
const summaryA = buildProjectSummary({ rawInvoices: raw, views, projectId: 'A' });
const summaryB = buildProjectSummary({ rawInvoices: raw, views, projectId: 'B' });
assert.strictEqual(summaryA.summary.totalInvoiced, 28500);
assert.strictEqual(summaryB.summary.totalInvoiced, 18000);
assert.ok(Math.abs(summaryA.summary.totalPaid + summaryB.summary.totalPaid - 20000) <= 0.01);
assert.ok(Math.abs(summaryA.summary.totalOutstanding + summaryB.summary.totalOutstanding - 26500) <= 0.01);
assert.strictEqual(summaryA.invoices[0].projectAmount, 28500);
console.log('PASS  project summaries add up to the invoice (invoiced 46,500, paid 20,000, outstanding 26,500)');

// drafts are not counted
const draft = [{ ...raw[0], status: 'draft' }];
const draftSummary = buildProjectSummary({
  rawInvoices: draft,
  views: buildInvoiceViews({ invoices: draft, payments: [] }),
  projectId: 'A',
});
assert.strictEqual(draftSummary.summary.totalInvoiced, 0);
console.log('PASS  draft invoices are not counted in a project summary');

// project names of a shared invoice
const names = buildInvoiceViews({
  invoices: raw,
  payments: [],
  projectNameById: new Map([['A', 'Corporate Website'], ['B', 'Mobile App']]),
});
assert.strictEqual(names[0].projectName, 'Corporate Website, Mobile App');
console.log('PASS  shared invoice shows all project names');

console.log('\nAll project allocation tests passed.');
