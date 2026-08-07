import assert from 'node:assert/strict';
import test from 'node:test';
import {
  calculateIncomingInvoiceValidityBalance,
  formatIncomingInvoiceExpirationDate,
  formatIncomingInvoiceExpirationDatePickerValue,
  getIncomingInvoiceExpirationDatePickerValue,
  getIncomingInvoiceRemainingValidityQuantity,
  isValidIncomingInvoiceValidityInput,
  normalizeIncomingInvoiceExpirationDateInput,
  parseIncomingInvoiceExpirationDate,
  parseIncomingInvoiceValidityDrafts,
} from './validities';

test('sincroniza a digitação manual com o valor selecionado no calendário', () => {
  const typedDate = getIncomingInvoiceExpirationDatePickerValue(
    '29/02/2028',
    new Date(2030, 5, 15),
  );

  assert.equal(typedDate.getFullYear(), 2028);
  assert.equal(typedDate.getMonth(), 1);
  assert.equal(typedDate.getDate(), 29);
  assert.equal(
    formatIncomingInvoiceExpirationDatePickerValue(new Date(2029, 4, 6)),
    '06/05/2029',
  );

  const incompleteDate = getIncomingInvoiceExpirationDatePickerValue(
    '29/02',
    new Date(2030, 5, 15, 18, 30),
  );
  assert.equal(
    formatIncomingInvoiceExpirationDatePickerValue(incompleteDate),
    '15/06/2030',
  );
});

test('normaliza, valida e formata a data de validade sem depender do fuso horário', () => {
  assert.equal(normalizeIncomingInvoiceExpirationDateInput('31122027'), '31/12/2027');
  assert.equal(normalizeIncomingInvoiceExpirationDateInput('31/1a/2027'), '31/12/027');
  assert.equal(parseIncomingInvoiceExpirationDate('29/02/2028'), '2028-02-29');
  assert.equal(formatIncomingInvoiceExpirationDate('2028-02-29'), '29/02/2028');
  assert.throws(
    () => parseIncomingInvoiceExpirationDate('29/02'),
    /formato DD\/MM\/AAAA/,
  );
  assert.throws(
    () => parseIncomingInvoiceExpirationDate('29/02/2027'),
    /data de validade válida/,
  );
});

test('mantém a seção opcional e rejeita linha parcialmente preenchida', () => {
  assert.deepEqual(
    parseIncomingInvoiceValidityDrafts(
      [],
      { allowDecimal: true, decimalScale: 3 },
      null,
    ),
    [],
  );
  assert.throws(
    () =>
      parseIncomingInvoiceValidityDrafts(
        [{ clientId: 'empty', expirationDateInput: '', quantityInput: '' }],
        { allowDecimal: true, decimalScale: 3 },
        10,
      ),
    /Preencha a data e a quantidade/,
  );
  assert.throws(
    () =>
      parseIncomingInvoiceValidityDrafts(
        [
          {
            clientId: 'partial',
            expirationDateInput: '31/12/2027',
            quantityInput: '',
          },
        ],
        { allowDecimal: true, decimalScale: 3 },
        10,
      ),
    /Preencha a data e a quantidade/,
  );
});

test('aceita várias validades com quantidade positiva na precisão da coleta', () => {
  assert.deepEqual(
    parseIncomingInvoiceValidityDrafts(
      [
        {
          clientId: 'one',
          expirationDateInput: '31/12/2027',
          quantityInput: '1.125',
        },
        {
          clientId: 'two',
          expirationDateInput: '29/02/2028',
          quantityInput: '2,5',
        },
      ],
      { allowDecimal: true, decimalScale: 3 },
      3.625,
    ),
    [
      { expirationDate: '2027-12-31', quantity: 1.125 },
      { expirationDate: '2028-02-29', quantity: 2.5 },
    ],
  );
  assert.throws(
    () =>
      parseIncomingInvoiceValidityDrafts(
        [
          {
            clientId: 'zero',
            expirationDateInput: '31/12/2027',
            quantityInput: '0',
          },
        ],
        { allowDecimal: true, decimalScale: 3 },
        1,
      ),
    /maior que zero/,
  );
  assert.equal(
    isValidIncomingInvoiceValidityInput({
      expirationDate: '2027-12-31',
      quantity: 0.001,
    }, { allowDecimal: true, decimalScale: 3 }),
    true,
  );
  assert.equal(
    isValidIncomingInvoiceValidityInput({
      expirationDate: '2027-02-29',
      quantity: 1,
    }, { allowDecimal: true, decimalScale: 3 }),
    false,
  );
  assert.equal(
    isValidIncomingInvoiceValidityInput(
      { expirationDate: '2027-12-31', quantity: 1.25 },
      { allowDecimal: false, decimalScale: 0 },
    ),
    false,
  );
});

test('preenche automaticamente a quantidade restante sem sobrescrever valor existente', () => {
  const drafts = [
    {
      clientId: 'first',
      expirationDateInput: '31/12/2027',
      quantityInput: '6',
    },
    {
      clientId: 'second',
      expirationDateInput: '31/01/2028',
      quantityInput: '',
    },
  ];

  assert.equal(
    getIncomingInvoiceRemainingValidityQuantity(
      drafts,
      'second',
      10,
      { allowDecimal: true, decimalScale: 3 },
    ),
    '4',
  );
  assert.equal(
    getIncomingInvoiceRemainingValidityQuantity(
      drafts.map((draft) =>
        draft.clientId === 'second'
          ? { ...draft, quantityInput: '2' }
          : draft,
      ),
      'second',
      10,
      { allowDecimal: true, decimalScale: 3 },
    ),
    null,
  );
});

test('recalcula o restante após alteração e exclusão de outras validades', () => {
  const configuration = { allowDecimal: true, decimalScale: 3 };
  const target = {
    clientId: 'target',
    expirationDateInput: '31/03/2028',
    quantityInput: '',
  };
  const initialDrafts = [
    {
      clientId: 'first',
      expirationDateInput: '31/01/2028',
      quantityInput: '6',
    },
    {
      clientId: 'second',
      expirationDateInput: '29/02/2028',
      quantityInput: '1',
    },
    target,
  ];

  const beforeInclusion = initialDrafts.filter(
    (draft) => draft.clientId !== 'second',
  );
  assert.equal(
    getIncomingInvoiceRemainingValidityQuantity(
      beforeInclusion,
      target.clientId,
      10,
      configuration,
    ),
    '4',
  );

  assert.equal(
    getIncomingInvoiceRemainingValidityQuantity(
      initialDrafts,
      target.clientId,
      10,
      configuration,
    ),
    '3',
  );

  const changedDrafts = initialDrafts.map((draft) =>
    draft.clientId === 'first' ? { ...draft, quantityInput: '5.5' } : draft,
  );
  assert.equal(
    getIncomingInvoiceRemainingValidityQuantity(
      changedDrafts,
      target.clientId,
      10,
      configuration,
    ),
    '3.5',
  );

  const afterDeletion = changedDrafts.filter(
    (draft) => draft.clientId !== 'second',
  );
  assert.equal(
    getIncomingInvoiceRemainingValidityQuantity(
      afterDeletion,
      target.clientId,
      10,
      configuration,
    ),
    '4.5',
  );
});

test('rejeita quantidade excedente e informa exatamente quanto ultrapassou', () => {
  const drafts = [
    {
      clientId: 'first',
      expirationDateInput: '31/12/2027',
      quantityInput: '6',
    },
    {
      clientId: 'second',
      expirationDateInput: '31/01/2028',
      quantityInput: '5',
    },
  ];
  const configuration = { allowDecimal: false, decimalScale: 0 };

  assert.throws(
    () => parseIncomingInvoiceValidityDrafts(drafts, configuration, 10),
    /excedem o total coletado em 1/,
  );
  assert.deepEqual(
    calculateIncomingInvoiceValidityBalance(drafts, 10, configuration),
    {
      status: 'exceeded',
      difference: '1',
      message: 'As validades excedem o total coletado em 1.',
    },
  );
});

test('rejeita soma incompleta e compara decimais por unidades inteiras', () => {
  const incompleteDrafts = [
    {
      clientId: 'first',
      expirationDateInput: '31/12/2027',
      quantityInput: '6',
    },
    {
      clientId: 'second',
      expirationDateInput: '31/01/2028',
      quantityInput: '3',
    },
  ];

  assert.throws(
    () =>
      parseIncomingInvoiceValidityDrafts(
        incompleteDrafts,
        { allowDecimal: false, decimalScale: 0 },
        10,
      ),
    /Ainda faltam 1 nas validades/,
  );

  assert.equal(
    parseIncomingInvoiceValidityDrafts(
      [
        {
          clientId: 'decimal-one',
          expirationDateInput: '31/12/2027',
          quantityInput: '0.1',
        },
        {
          clientId: 'decimal-two',
          expirationDateInput: '31/01/2028',
          quantityInput: '0.2',
        },
      ],
      { allowDecimal: true, decimalScale: 3 },
      0.3,
    ).length,
    2,
  );
});
