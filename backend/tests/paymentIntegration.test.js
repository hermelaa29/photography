const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const { PassThrough } = require('node:stream');
const jwt = require('jsonwebtoken');
const express = require('express');

const {
  SimbaVerifyError,
  isUsableQrPayload,
  validateExpectedAmount,
  mapResultCodeToStatus,
  verifyWebhookSignature,
  createSimbaClient,
} = require('../lib/simbaVerifyService');
const {
  createPaymentService,
  verifyCollectionUnlockToken,
} = require('../lib/paymentRecordService');
const { createPaymentRouter } = require('../routes/paymentRoutes');
const { createWebhookRouter } = require('../routes/webhookRoutes');

function createMockPrisma() {
  const state = {
    bookings: new Map([
      [
        10,
        {
          id: 10,
          clientName: 'Abebe Bikila',
          clientEmail: 'abebe@example.com',
          status: 'PENDING',
          paymentStatus: 'UNPAID',
          service: { id: 1, name: 'Photo Shoot' },
        },
      ],
    ]),
    collections: new Map([
      [
        5,
        {
          id: 5,
          name: 'Wedding Premium Gallery',
          isPaid: true,
          price: '500.00',
        },
      ],
    ]),
    verifications: [],
    nextVerificationId: 1,
  };

  const prisma = {
    _state: state,
    booking: {
      findUnique: async ({ where }) => state.bookings.get(where.id) || null,
      update: async ({ where, data }) => {
        const existing = state.bookings.get(where.id);
        if (!existing) throw new Error('Booking not found');
        const updated = { ...existing, ...data };
        state.bookings.set(where.id, updated);
        return updated;
      },
    },
    collection: {
      findUnique: async ({ where }) => state.collections.get(where.id) || null,
    },
    paymentVerification: {
      create: async ({ data }) => {
        const record = {
          id: state.nextVerificationId++,
          ...data,
          booking: data.bookingId ? state.bookings.get(data.bookingId) || null : null,
          collection: data.collectionId ? state.collections.get(data.collectionId) || null : null,
          createdAt: new Date(),
          updatedAt: new Date(),
        };
        state.verifications.push(record);
        return record;
      },
      findUnique: async ({ where }) => {
        if (where.id !== undefined) {
          return state.verifications.find((v) => v.id === where.id) || null;
        }
        if (where.simbaVerificationId !== undefined) {
          return (
            state.verifications.find(
              (v) => v.simbaVerificationId === where.simbaVerificationId
            ) || null
          );
        }
        return null;
      },
      findFirst: async ({ where }) => {
        const list = [...state.verifications].reverse();
        if (Array.isArray(where?.OR)) {
          return (
            list.find((v) =>
              where.OR.some((cond) =>
                Object.entries(cond).every(([k, val]) => v[k] === val)
              )
            ) || null
          );
        }
        return list[0] || null;
      },
      findMany: async () => [...state.verifications].reverse(),
      update: async ({ where, data }) => {
        const idx = state.verifications.findIndex((v) => v.id === where.id);
        if (idx === -1) throw new Error('Verification not found');
        const updated = {
          ...state.verifications[idx],
          ...data,
          updatedAt: new Date(),
        };
        updated.booking = updated.bookingId
          ? state.bookings.get(updated.bookingId) || null
          : null;
        updated.collection = updated.collectionId
          ? state.collections.get(updated.collectionId) || null
          : null;
        state.verifications[idx] = updated;
        return updated;
      },
    },
  };

  return prisma;
}

function makeMockFetch(handler) {
  return async (url, options) => {
    const res = await handler(url, options);
    const status = res.status || 200;
    const jsonBody = res.body ?? { success: true, data: {} };
    return {
      ok: status >= 200 && status < 300,
      status,
      headers: {
        get: (name) =>
          name.toLowerCase() === 'content-type' ? 'application/json' : null,
      },
      json: async () => jsonBody,
      text: async () => JSON.stringify(jsonBody),
    };
  };
}

/**
 * Dispatches an HTTP request directly through an Express app in-process (no TCP bind needed).
 */
function dispatchExpress(app, { method = 'GET', url = '/', headers = {}, body = '' }) {
  return new Promise((resolve, reject) => {
    const rawBuffer = Buffer.isBuffer(body) ? body : Buffer.from(body, 'utf8');
    const socket = new PassThrough();
    const req = new http.IncomingMessage(socket);
    req.method = method;
    req.url = url;
    req.headers = Object.fromEntries(
      Object.entries({
        'content-length': String(rawBuffer.length),
        ...headers,
      }).map(([k, v]) => [k.toLowerCase(), v])
    );

    const res = new http.ServerResponse(req);
    res.assignSocket(socket);
    const chunks = [];
    const responseHeaders = {};

    const origSetHeader = res.setHeader.bind(res);
    res.setHeader = (name, value) => {
      responseHeaders[name.toLowerCase()] = value;
      return origSetHeader(name, value);
    };

    res.write = (chunk) => {
      if (chunk) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
      return true;
    };

    res.end = (chunk) => {
      if (chunk) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
      const text = Buffer.concat(chunks).toString('utf8');
      let json = null;
      try {
        json = JSON.parse(text);
      } catch {
        // non-JSON response
      }
      resolve({
        status: res.statusCode,
        headers: responseHeaders,
        text,
        json,
      });
      return res;
    };

    app.handle(req, res, (err) => {
      if (err) reject(err);
    });

    // Push body bytes after Express middleware attaches stream listeners
    process.nextTick(() => {
      req.push(rawBuffer);
      req.complete = true;
      req.push(null);
    });
  });
}

test('validateExpectedAmount rejects missing, zero, negative, and non-numeric values', () => {
  for (const invalid of [undefined, null, '', '   ', 0, '0', '0.00', -10, '-5.50', 'abc', NaN]) {
    assert.throws(
      () => validateExpectedAmount(invalid),
      (err) => err instanceof SimbaVerifyError && err.status === 400
    );
  }

  assert.equal(validateExpectedAmount(250), '250.00');
  assert.equal(validateExpectedAmount('250.5'), '250.50');
  assert.equal(validateExpectedAmount('99.994'), '99.99');
});

test('mapResultCodeToStatus maps verified, manual review, and rejected_* codes accurately', () => {
  assert.equal(mapResultCodeToStatus('verified'), 'PAID');
  assert.equal(mapResultCodeToStatus('needs_manual_review'), 'PENDING_REVIEW');
  assert.equal(mapResultCodeToStatus('bank_unavailable'), 'PENDING_REVIEW');

  for (const rejectedCode of [
    'rejected_amount',
    'rejected_receiver',
    'rejected_status',
    'rejected_expired',
    'rejected_duplicate',
  ]) {
    assert.equal(mapResultCodeToStatus(rejectedCode), 'FAILED');
  }
});

test('verifyWebhookSignature validates HMAC-SHA256 with constant-time comparison', () => {
  const secret = 'whsec_test_secret_123';
  const rawBody = Buffer.from(
    JSON.stringify({ event: 'verification.completed', verification: { id: 'ver_1' } }),
    'utf8'
  );
  const validSig =
    'sha256=' + crypto.createHmac('sha256', secret).update(rawBody).digest('hex');

  assert.equal(verifyWebhookSignature(rawBody, validSig, secret), true);
  assert.equal(
    verifyWebhookSignature(Buffer.from('{"tampered":true}', 'utf8'), validSig, secret),
    false
  );
  assert.equal(verifyWebhookSignature(rawBody, 'sha256=' + '0'.repeat(64), secret), false);
  assert.equal(verifyWebhookSignature(rawBody, 'invalid-format', secret), false);
  assert.equal(verifyWebhookSignature(rawBody, '', secret), false);
  assert.equal(verifyWebhookSignature(rawBody, validSig, ''), false);
});

test('POST /api/payments/verify rejects missing or zero expected_amount without calling Simba API', async () => {
  let simbaCalled = false;
  const mockSimba = createSimbaClient({
    env: {
      SIMBATECH_API_BASE_URL: 'https://simba.test',
      SIMBATECH_API_KEY: 'sv_test_123',
    },
    fetchImpl: makeMockFetch(() => {
      simbaCalled = true;
      return { status: 200, body: { success: true, data: {} } };
    }),
  });

  const app = express();
  app.use(express.json());
  app.use('/api/payments', createPaymentRouter({ prismaClient: createMockPrisma(), simbaClient: mockSimba }));

  for (const amount of [undefined, 0, '0.00', -25]) {
    const resp = await dispatchExpress(app, {
      method: 'POST',
      url: '/api/payments/verify',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        bank_id: 'cbe',
        expected_amount: amount,
        input: 'FT123456',
        input_type: 'reference',
      }),
    });
    assert.equal(resp.status, 400);
    assert.equal(resp.json.success, false);
    assert.equal(resp.json.error.code, 'INVALID_EXPECTED_AMOUNT');
  }
  assert.equal(simbaCalled, false);
});

test('Payment verification maps verified, needs_manual_review, and rejected_* and reconciles Booking & Collection', async () => {
  const prisma = createMockPrisma();
  const responses = [
    {
      id: 'ver_verified_1',
      result_code: 'verified',
      paid_amount: '500.00',
      currency: 'ETB',
      payer_name: 'Abebe Bikila',
      payment_time: '2026-12-15T10:00:00Z',
    },
    {
      id: 'ver_review_2',
      result_code: 'needs_manual_review',
      decision_reason: 'Receipt requires manual staff check',
    },
    {
      id: 'ver_rejected_3',
      result_code: 'rejected_amount',
      paid_amount: '100.00',
      decision_reason: 'Paid amount 100.00 is below expected 500.00',
    },
    {
      id: 'ver_col_4',
      result_code: 'verified',
      paid_amount: '500.00',
      currency: 'ETB',
    },
  ];

  let idx = 0;
  const mockSimba = createSimbaClient({
    env: {
      SIMBATECH_API_BASE_URL: 'https://simba.test',
      SIMBATECH_API_KEY: 'sv_test_123',
    },
    fetchImpl: makeMockFetch((url, opts) => {
      assert.equal(opts.headers['X-API-Key'], 'sv_test_123');
      const data = responses[idx++];
      return { status: 200, body: { success: true, data } };
    }),
  });

  let emailSentCount = 0;
  const paymentService = createPaymentService({
    prisma,
    simbaClient: mockSimba,
    emailService: {
      sendApprovalEmail: async () => {
        emailSentCount += 1;
      },
    },
    getJwtSecret: () => 'test_jwt_secret',
  });

  // 1. verified -> booking becomes PAID + APPROVED
  const res1 = await paymentService.verifyAndRecordPayment({
    body: {
      booking_id: 10,
      bank_id: 'cbe',
      expected_amount: '500',
      input: 'FT24001',
      input_type: 'reference',
    },
  });
  assert.equal(res1.verification.status, 'PAID');
  assert.equal(res1.booking.paymentStatus, 'PAID');
  assert.equal(res1.booking.status, 'APPROVED');
  assert.equal(emailSentCount, 1);

  // Reset booking for manual review test
  prisma._state.bookings.get(10).status = 'PENDING';
  prisma._state.bookings.get(10).paymentStatus = 'UNPAID';

  // 2. needs_manual_review -> booking paymentStatus becomes PENDING_REVIEW, status stays PENDING
  const res2 = await paymentService.verifyAndRecordPayment({
    body: {
      booking_id: 10,
      bank_id: 'telebirr',
      expected_amount: '500.00',
      input: 'TB999',
      input_type: 'reference',
    },
  });
  assert.equal(res2.verification.status, 'PENDING_REVIEW');
  assert.equal(res2.booking.paymentStatus, 'PENDING_REVIEW');
  assert.equal(res2.booking.status, 'PENDING');

  // 3. rejected_amount -> booking paymentStatus becomes FAILED, decisionReason saved
  const res3 = await paymentService.verifyAndRecordPayment({
    body: {
      booking_id: 10,
      bank_id: 'boa',
      expected_amount: '500.00',
      input: 'BOA111',
      input_type: 'reference',
    },
  });
  assert.equal(res3.verification.status, 'FAILED');
  assert.equal(res3.verification.decisionReason, 'Paid amount 100.00 is below expected 500.00');
  assert.equal(res3.booking.paymentStatus, 'FAILED');

  // 4. verified for collection -> returns verifiable unlockToken
  const res4 = await paymentService.verifyAndRecordPayment({
    body: {
      collection_id: 5,
      bank_id: 'cbe',
      expected_amount: '500.00',
      input: 'FT24002',
      input_type: 'reference',
    },
  });
  assert.equal(res4.verification.status, 'PAID');
  assert.ok(res4.unlockToken);
  assert.equal(verifyCollectionUnlockToken(res4.unlockToken, 5, 'test_jwt_secret'), true);
});

test('createVerification does not send proof_file_name as input when input is empty', async () => {
  let capturedBody = null;
  const mockSimba = createSimbaClient({
    env: {
      SIMBATECH_API_BASE_URL: 'https://simba.test',
      SIMBATECH_API_KEY: 'sv_test_123',
    },
    fetchImpl: makeMockFetch((url, opts) => {
      capturedBody = JSON.parse(opts.body);
      return { status: 200, body: { success: true, data: { id: 'ver_img_1', result_code: 'needs_manual_review' } } };
    }),
  });

  await mockSimba.createVerification({
    bank_id: 'boa',
    expected_amount: '500',
    input: '',
    input_type: 'image',
    extra: '12345',
    proof_file_name: 'photo_2026-12-09_20-37-10.jpg',
    proof_mime_type: 'image/jpeg',
    proof_data_base64: 'ZmFrZQ==',
  });

  assert.equal(capturedBody.input, '');
  assert.equal(capturedBody.proof_file_name, 'photo_2026-12-09_20-37-10.jpg');
});

test('POST /api/payments/extract-proof forwards multipart PDF and JSON text to Simba Verify', async () => {
  const seen = [];
  const mockSimba = createSimbaClient({
    env: {
      SIMBATECH_API_BASE_URL: 'https://simba.test',
      SIMBATECH_API_KEY: 'sv_test_123',
    },
    fetchImpl: makeMockFetch(async (url, opts) => {
      seen.push({ url, isFormData: opts.body instanceof FormData, body: opts.body });
      return {
        status: 200,
        body: {
          success: true,
          data: { bank_id: 'cbe_new', reference: 'FT24312XYZ99' },
        },
      };
    }),
  });

  const app = express();
  app.use(express.json());
  app.use('/api/payments', createPaymentRouter({ prismaClient: createMockPrisma(), simbaClient: mockSimba }));

  // 1. JSON text extraction
  const textResp = await dispatchExpress(app, {
    method: 'POST',
    url: '/api/payments/extract-proof',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text: 'Paid 500 ETB Ref FT24312XYZ99' }),
  });
  assert.equal(textResp.status, 200);
  assert.equal(textResp.json.data.bank_id, 'cbe_new');
  assert.equal(textResp.json.data.reference, 'FT24312XYZ99');
  assert.equal(seen[0].isFormData, false);

  // 2. Multipart PDF extraction
  const boundary = '----TestBoundary123';
  const multipartBody =
    `--${boundary}\r\n` +
    `Content-Disposition: form-data; name="file"; filename="receipt.pdf"\r\n` +
    `Content-Type: application/pdf\r\n\r\n` +
    `%PDF-1.4 sample\r\n` +
    `--${boundary}--\r\n`;

  const pdfResp = await dispatchExpress(app, {
    method: 'POST',
    url: '/api/payments/extract-proof',
    headers: { 'Content-Type': `multipart/form-data; boundary=${boundary}` },
    body: multipartBody,
  });
  assert.equal(pdfResp.status, 200);
  assert.equal(pdfResp.json.data.reference, 'FT24312XYZ99');
  assert.equal(seen[1].isFormData, true);
});

test('isUsableQrPayload rejects superappreceipt_ and binary Base64 while accepting valid QR payloads', () => {
  assert.equal(isUsableQrPayload(''), false);
  assert.equal(isUsableQrPayload('superappreceipt_abc123xyz'), false);
  assert.equal(isUsableQrPayload('SUPERAPPRECEIPT_999'), false);
  // Binary Base64 payload (e.g. BOA encrypted binary QR)
  const binaryBase64 = Buffer.from([0x01, 0x02, 0xff, 0xfe, 0x10, 0x89, 0xab, 0xcd, 0xef, 0x00, 0x11, 0x22, 0x33, 0x44, 0x55, 0x66, 0x77, 0x88]).toString('base64');
  assert.equal(isUsableQrPayload(binaryBase64), false);
  // Non-ASCII string
  assert.equal(isUsableQrPayload('pay\u00e9123'), false);

  // Valid QR payloads
  assert.equal(isUsableQrPayload('https://apps.cbe.com.et:100/?id=FT24312ABCD123'), true);
  assert.equal(isUsableQrPayload('FT24312ABCD123'), true);
  assert.equal(isUsableQrPayload('{"ref":"TXN998877"}'), true);
});

test('createVerification accepts screenshot_text with expected_currency ETB and rejects unusable QR', async () => {
  let capturedBody = null;
  const mockSimba = createSimbaClient({
    env: {
      SIMBATECH_API_BASE_URL: 'https://simba.test',
      SIMBATECH_API_KEY: 'sv_test_123',
    },
    fetchImpl: makeMockFetch((url, opts) => {
      capturedBody = JSON.parse(opts.body);
      return { status: 200, body: { success: true, data: { id: 'ver_ocr_1', result_code: 'verified' } } };
    }),
  });

  await mockSimba.createVerification({
    bank_id: 'boa',
    expected_amount: '350',
    input: 'BOA123456789',
    input_type: 'screenshot_text',
    extra: '54321',
    proof_file_name: 'receipt.jpg',
    proof_mime_type: 'image/jpeg',
    proof_data_base64: 'ZmFrZQ==',
  });

  assert.equal(capturedBody.input_type, 'screenshot_text');
  assert.equal(capturedBody.expected_currency, 'ETB');
  assert.equal(capturedBody.extra, '54321');

  await assert.rejects(
    () =>
      mockSimba.createVerification({
        bank_id: 'dashen',
        expected_amount: '350',
        input: 'superappreceipt_encrypted123',
        input_type: 'qr',
      }),
    (err) => err instanceof SimbaVerifyError && err.code === 'UNUSABLE_QR_PAYLOAD'
  );
});

test('POST /api/webhooks/simbatech verifies raw-body HMAC signature and updates pending booking on completion', async () => {
  const prisma = createMockPrisma();
  const webhookSecret = 'whsec_live_super_secret';

  // Seed a verification currently in PENDING_REVIEW linked to Booking #10
  prisma._state.bookings.get(10).paymentStatus = 'PENDING_REVIEW';
  prisma._state.bookings.get(10).status = 'PENDING';
  await prisma.paymentVerification.create({
    data: {
      simbaVerificationId: 'ver_async_99',
      bookingId: 10,
      collectionId: null,
      orderReference: 'booking:10',
      bankId: 'cbe',
      input: 'FT_ASYNC_99',
      inputType: 'reference',
      expectedAmount: '750.00',
      paidAmount: null,
      currency: 'ETB',
      resultCode: 'needs_manual_review',
      status: 'PENDING_REVIEW',
      decisionReason: 'Awaiting staff approval',
    },
  });

  const mockSimba = createSimbaClient({
    env: {
      SIMBATECH_API_BASE_URL: 'https://simba.test',
      SIMBATECH_API_KEY: 'sv_test_123',
      SIMBATECH_WEBHOOK_SECRET: webhookSecret,
    },
    fetchImpl: makeMockFetch(() => ({ status: 200, body: {} })),
  });

  const app = express();
  app.use(
    '/api/webhooks',
    express.raw({ type: '*/*' }),
    createWebhookRouter({ prismaClient: prisma, simbaClient: mockSimba, mailer: null })
  );

  const eventPayload = JSON.stringify({
    event: 'verification.completed',
    verification: {
      id: 'ver_async_99',
      result_code: 'verified',
      paid_amount: '750.00',
      payer_name: 'Tirunesh Dibaba',
      decision_reason: 'Approved by reviewer',
    },
  });

  // 1. Tampered signature -> 401
  const badResp = await dispatchExpress(app, {
    method: 'POST',
    url: '/api/webhooks/simbatech',
    headers: {
      'Content-Type': 'application/json',
      'X-Simbatech-Event': 'verification.completed',
      'X-Simbatech-Signature': 'sha256=' + 'a'.repeat(64),
    },
    body: eventPayload,
  });
  assert.equal(badResp.status, 401);

  // 2. Valid signature -> 200 and booking becomes PAID + APPROVED
  const validSig =
    'sha256=' +
    crypto.createHmac('sha256', webhookSecret).update(eventPayload, 'utf8').digest('hex');

  const okResp = await dispatchExpress(app, {
    method: 'POST',
    url: '/api/webhooks/simbatech',
    headers: {
      'Content-Type': 'application/json',
      'X-Simbatech-Event': 'verification.completed',
      'X-Simbatech-Signature': validSig,
    },
    body: eventPayload,
  });
  assert.equal(okResp.status, 200);
  assert.equal(okResp.json.success, true);
  assert.equal(okResp.json.verification.status, 'PAID');
  assert.equal(okResp.json.booking.paymentStatus, 'PAID');
  assert.equal(okResp.json.booking.status, 'APPROVED');
});

test('GET /api/payments/verifications merges Simba Verify API history even when local DB is empty or unavailable', async () => {
  const prevJwtSecret = process.env.JWT_SECRET;
  process.env.JWT_SECRET = 'test_admin_secret';

  try {
    const brokenPrisma = {
      paymentVerification: {
        findMany: async () => {
          throw new Error('Table public.PaymentVerification does not exist');
        },
      },
    };

    const mockSimba = createSimbaClient({
      env: {
        SIMBATECH_API_BASE_URL: 'https://simba.test',
        SIMBATECH_API_KEY: 'sv_test_123',
      },
      fetchImpl: makeMockFetch(() => ({
        status: 200,
        body: {
          success: true,
          data: {
            records: [
              {
                id: 'ver_remote_1',
                bank_id: 'awash',
                input: 'https://awash.test/qr/1',
                input_type: 'qr',
                expected_amount: '250.00',
                paid_amount: '250.00',
                result_code: 'verified',
                payer_name: 'Hanna Tesfaye',
                created_at: '2026-12-15T12:00:00Z',
              },
            ],
          },
        },
      })),
    });

    const app = express();
    app.use('/api/payments', createPaymentRouter({ prismaClient: brokenPrisma, simbaClient: mockSimba }));

    const adminToken = jwt.sign({ id: 1, email: 'admin@test.com', role: 'ADMIN' }, 'test_admin_secret');
    const resp = await dispatchExpress(app, {
      method: 'GET',
      url: '/api/payments/verifications?include_remote=true',
      headers: { Authorization: `Bearer ${adminToken}` },
    });

    assert.equal(resp.status, 200);
    assert.equal(resp.json.verifications.length, 1);
    assert.equal(resp.json.verifications[0].simbaVerificationId, 'ver_remote_1');
    assert.equal(resp.json.verifications[0].status, 'PAID');
    assert.equal(resp.json.verifications[0].payerName, 'Hanna Tesfaye');
    assert.ok(resp.json.dbWarning);
  } finally {
    process.env.JWT_SECRET = prevJwtSecret;
  }
});

test('POST /api/webhooks/simbatech handles webhook.test, verification.failed with order_id fallback, and missing signature', async () => {
  const prisma = createMockPrisma();
  const webhookSecret = 'whsec_test_live_987';
  prisma._state.bookings.get(10).paymentStatus = 'PENDING_REVIEW';
  prisma._state.bookings.get(10).status = 'PENDING';

  await prisma.paymentVerification.create({
    data: {
      simbaVerificationId: null,
      bookingId: 10,
      collectionId: null,
      orderReference: 'booking:10',
      bankId: 'boa',
      input: 'BOA_REF_77',
      inputType: 'reference',
      expectedAmount: '400.00',
      paidAmount: null,
      currency: 'ETB',
      resultCode: 'needs_manual_review',
      status: 'PENDING_REVIEW',
      decisionReason: 'Pending check',
    },
  });

  const mockSimba = createSimbaClient({
    env: {
      SIMBATECH_API_BASE_URL: 'https://simba.test',
      SIMBATECH_API_KEY: 'sv_test_123',
      SIMBATECH_WEBHOOK_SECRET: webhookSecret,
    },
    fetchImpl: makeMockFetch(() => ({ status: 200, body: {} })),
  });

  const app = express();
  app.use(
    '/api/webhooks',
    express.raw({ type: 'application/json' }),
    createWebhookRouter({ prismaClient: prisma, simbaClient: mockSimba, mailer: null })
  );

  // 1. webhook.test -> 200 { received: true, test: true }
  const testPayload = JSON.stringify({
    event: 'webhook.test',
    business_id: 'biz_1',
    sent_at_utc: '2026-12-17T08:00:00Z',
    data: {},
  });
  const testSig =
    'sha256=' + crypto.createHmac('sha256', webhookSecret).update(testPayload, 'utf8').digest('hex');

  const testResp = await dispatchExpress(app, {
    method: 'POST',
    url: '/api/webhooks/simbatech',
    headers: {
      'Content-Type': 'application/json',
      'X-Simbatech-Event': 'webhook.test',
      'X-Simbatech-Signature': testSig,
    },
    body: testPayload,
  });
  assert.equal(testResp.status, 200);
  assert.equal(testResp.json.received, true);
  assert.equal(testResp.json.test, true);

  // 2. Missing signature -> 401 without mutating DB
  const failPayload = JSON.stringify({
    event: 'verification.failed',
    verification: {
      id: 'ver_failed_55',
      order_id: 'booking:10',
      result_code: 'rejected_amount',
      receipt_amount: '150.00',
      paid_at_utc: '2026-12-17T08:05:00Z',
      decision_reason: 'Paid amount 150.00 does not match expected 400.00',
    },
  });
  const missingSigResp = await dispatchExpress(app, {
    method: 'POST',
    url: '/api/webhooks/simbatech',
    headers: {
      'Content-Type': 'application/json',
      'X-Simbatech-Event': 'verification.failed',
    },
    body: failPayload,
  });
  assert.equal(missingSigResp.status, 401);
  assert.equal(prisma._state.bookings.get(10).paymentStatus, 'PENDING_REVIEW');

  // 3. Valid signature verification.failed -> matches by order_id & updates booking to FAILED
  const failSig =
    'sha256=' + crypto.createHmac('sha256', webhookSecret).update(failPayload, 'utf8').digest('hex');
  const failResp = await dispatchExpress(app, {
    method: 'POST',
    url: '/api/webhooks/simbatech',
    headers: {
      'Content-Type': 'application/json',
      'X-Simbatech-Event': 'verification.failed',
      'X-Simbatech-Signature': failSig,
    },
    body: failPayload,
  });
  assert.equal(failResp.status, 200);
  assert.equal(failResp.json.received, true);
  assert.equal(failResp.json.verification.status, 'FAILED');
  assert.equal(failResp.json.verification.paidAmount, '150.00');
  assert.equal(failResp.json.verification.decisionReason, 'Paid amount 150.00 does not match expected 400.00');
  assert.equal(failResp.json.booking.paymentStatus, 'FAILED');
});

test('GET /health returns 200 OK on Express app', async () => {
  const app = require('../server');
  const resp = await dispatchExpress(app, {
    method: 'GET',
    url: '/health',
  });
  assert.equal(resp.status, 200);
  assert.equal(resp.json.status, 'ok');
});

test('verifyAndRecordPayment saves proof image resource to disk and falls back to bank_unavailable when provider is degraded', async () => {
  const prisma = createMockPrisma();
  const tempUploadsDir = fs.mkdtempSync(path.join(os.tmpdir(), 'photo-proof-test-'));

  try {
    const mockSimba = createSimbaClient({
      env: {
        SIMBATECH_API_BASE_URL: 'https://simba.test',
        SIMBATECH_API_KEY: 'sv_test_123',
      },
      fetchImpl: makeMockFetch(() => ({
        status: 503,
        body: {
          success: false,
          error: { code: 'PROVIDER_DEGRADED', message: 'Telebirr upstream temporarily unavailable' },
        },
      })),
    });

    const paymentService = createPaymentService({
      prisma,
      simbaClient: mockSimba,
      uploadsDir: tempUploadsDir,
    });

    const result = await paymentService.verifyAndRecordPayment({
      body: {
        booking_id: 10,
        bank_id: 'telebirr',
        expected_amount: '500.00',
        input: 'BGD4A12XYZ',
        input_type: 'screenshot_text',
        proof_file_name: 'telebirr_receipt.jpg',
        proof_mime_type: 'image/jpeg',
        proof_data_base64: Buffer.from('fake-jpeg-bytes').toString('base64'),
      },
    });

    assert.equal(result.verification.resultCode, 'bank_unavailable');
    assert.equal(result.verification.status, 'PENDING_REVIEW');
    assert.match(result.verification.decisionReason, /degraded or unavailable/i);
    assert.ok(result.verification.proofUrl);
    assert.match(result.verification.proofUrl, /^\/uploads\/receipts\/.*\.jpg$/);

    const savedFile = path.join(
      tempUploadsDir,
      result.verification.proofUrl.replace(/^\/uploads\//, '')
    );
    assert.equal(fs.existsSync(savedFile), true);
    assert.equal(result.booking.paymentStatus, 'PENDING_REVIEW');
  } finally {
    fs.rmSync(tempUploadsDir, { recursive: true, force: true });
  }
});
