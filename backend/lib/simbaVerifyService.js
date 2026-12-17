const crypto = require('crypto');

const ALLOWED_INPUT_TYPES = new Set(['reference', 'url', 'qr', 'pdf', 'image', 'screenshot_text']);

/**
 * Checks whether a decoded QR string is a usable payment payload rather than
 * an app-only encrypted token (e.g. superappreceipt_... or binary Base64 like BOA QR).
 */
function isUsableQrPayload(qr) {
  if (!qr || typeof qr !== 'string') return false;
  const trimmed = qr.trim();
  if (!trimmed) return false;
  if (/^superappreceipt_/i.test(trimmed)) return false;
  // Reject non-ASCII or control characters
  if (/[^\x20-\x7E]/.test(trimmed)) return false;

  // Detect opaque Base64 strings encoding binary bytes (e.g. BOA binary QR)
  const looksLikeBase64 =
    !trimmed.includes('://') &&
    !trimmed.startsWith('{') &&
    /^[A-Za-z0-9+/]+={0,2}$/.test(trimmed) &&
    trimmed.length >= 24 &&
    (trimmed.includes('+') || trimmed.includes('/') || trimmed.endsWith('=') || trimmed.length > 24);

  if (looksLikeBase64) {
    try {
      const decoded = Buffer.from(trimmed, 'base64');
      // If decoded buffer contains non-printable ASCII or high-bit bytes, it is binary
      for (const byte of decoded) {
        if ((byte < 0x20 && byte !== 0x09 && byte !== 0x0a && byte !== 0x0d) || byte > 0x7e) {
          return false;
        }
      }
    } catch {
      return false;
    }
  }

  return true;
}

class SimbaVerifyError extends Error {
  constructor(message, { status = 500, code = 'SIMBA_ERROR', details = null } = {}) {
    super(message);
    this.name = 'SimbaVerifyError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

/**
 * Validates and normalizes expected_amount to a positive 2-decimal string (e.g., "250.00").
 */
function validateExpectedAmount(rawAmount) {
  if (rawAmount === undefined || rawAmount === null || String(rawAmount).trim() === '') {
    throw new SimbaVerifyError('expected_amount is required and must be greater than 0.00', {
      status: 400,
      code: 'INVALID_EXPECTED_AMOUNT',
    });
  }

  const parsed = Number(rawAmount);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    throw new SimbaVerifyError('expected_amount must be a valid number greater than 0.00', {
      status: 400,
      code: 'INVALID_EXPECTED_AMOUNT',
    });
  }

  // Round to 2 decimals and ensure strictly > 0.00 after rounding
  const fixed = parsed.toFixed(2);
  if (Number(fixed) <= 0) {
    throw new SimbaVerifyError('expected_amount must be greater than 0.00', {
      status: 400,
      code: 'INVALID_EXPECTED_AMOUNT',
    });
  }

  return fixed;
}

/**
 * Maps Simba Verify result_code values to local payment status values.
 * - verified -> PAID
 * - needs_manual_review | bank_unavailable -> PENDING_REVIEW
 * - rejected_* -> FAILED
 */
function mapResultCodeToStatus(resultCode) {
  const code = String(resultCode || '').trim().toLowerCase();

  if (code === 'verified') {
    return 'PAID';
  }
  if (code === 'needs_manual_review' || code === 'bank_unavailable' || code === 'pending_review') {
    return 'PENDING_REVIEW';
  }
  if (code.startsWith('rejected_') || code === 'failed' || code === 'rejected') {
    return 'FAILED';
  }

  return 'PENDING_REVIEW';
}

/**
 * Verifies X-Simbatech-Signature header ("sha256=<hex>") against raw request body bytes
 * using constant-time comparison.
 */
function verifyWebhookSignature(rawBody, signatureHeader, secret) {
  if (!secret || typeof secret !== 'string') {
    return false;
  }
  if (!signatureHeader || typeof signatureHeader !== 'string') {
    return false;
  }

  const trimmedHeader = signatureHeader.trim();
  const prefix = 'sha256=';
  if (!trimmedHeader.startsWith(prefix)) {
    return false;
  }

  const providedHex = trimmedHeader.slice(prefix.length).toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(providedHex)) {
    return false;
  }

  const bodyBuffer = Buffer.isBuffer(rawBody)
    ? rawBody
    : Buffer.from(typeof rawBody === 'string' ? rawBody : JSON.stringify(rawBody || {}), 'utf8');

  const expectedHex = crypto
    .createHmac('sha256', secret)
    .update(bodyBuffer)
    .digest('hex')
    .toLowerCase();

  const providedBuf = Buffer.from(providedHex, 'hex');
  const expectedBuf = Buffer.from(expectedHex, 'hex');

  if (providedBuf.length !== expectedBuf.length) {
    return false;
  }

  return crypto.timingSafeEqual(providedBuf, expectedBuf);
}

/**
 * Normalizes a Simba Verify verification payload into local persistence fields.
 */
function normalizeVerificationData(data = {}, fallback = {}) {
  const resultCode = data.result_code || data.resultCode || fallback.resultCode || 'needs_manual_review';
  const status = mapResultCodeToStatus(resultCode);

  const rawPaidAmount = data.paid_amount ?? data.receipt_amount ?? data.amount ?? data.paidAmount ?? null;
  const parsedPaidAmount = rawPaidAmount !== null && rawPaidAmount !== undefined && rawPaidAmount !== ''
    ? Number(rawPaidAmount)
    : null;

  const rawPaymentTime = data.payment_time ?? data.paid_at_utc ?? data.paid_at ?? data.paymentTime ?? null;
  const parsedPaymentTime = rawPaymentTime ? new Date(rawPaymentTime) : null;

  return {
    simbaVerificationId: data.id || data.verification_id || fallback.simbaVerificationId || null,
    resultCode,
    status,
    paidAmount: Number.isFinite(parsedPaidAmount) ? parsedPaidAmount.toFixed(2) : null,
    currency: data.currency || fallback.currency || 'ETB',
    decisionReason: data.decision_reason ?? data.reason ?? fallback.decisionReason ?? null,
    payerName: data.payer_name ?? data.sender_name ?? fallback.payerName ?? null,
    receiverName: data.receiver_name ?? fallback.receiverName ?? null,
    paymentTime: parsedPaymentTime && !Number.isNaN(parsedPaymentTime.getTime()) ? parsedPaymentTime : null,
  };
}

/**
 * Creates a Simba Verify API client.
 */
function createSimbaClient({ fetchImpl = global.fetch, env = process.env } = {}) {
  function getConfig() {
    const baseUrl = (env.SIMBATECH_API_BASE_URL || 'https://simbatech-verify-backend.onrender.com').replace(/\/+$/, '');
    const apiKey = (env.SIMBATECH_API_KEY || '').trim();
    const webhookSecret = (env.SIMBATECH_WEBHOOK_SECRET || '').trim();
    return { baseUrl, apiKey, webhookSecret };
  }

  function assertApiKey() {
    const { apiKey } = getConfig();
    if (!apiKey) {
      throw new SimbaVerifyError(
        'Simba Verify API key is not configured on the server (SIMBATECH_API_KEY missing).',
        { status: 503, code: 'SIMBA_NOT_CONFIGURED' }
      );
    }
    return apiKey;
  }

  async function request(path, { method = 'GET', headers = {}, body } = {}) {
    const { baseUrl } = getConfig();
    const apiKey = assertApiKey();
    const url = `${baseUrl}${path}`;

    let response;
    try {
      response = await fetchImpl(url, {
        method,
        headers: {
          'X-API-Key': apiKey,
          ...headers,
        },
        body,
      });
    } catch (networkErr) {
      throw new SimbaVerifyError(
        `Unable to reach Simba Verify service: ${networkErr.message}`,
        { status: 502, code: 'SIMBA_UNREACHABLE' }
      );
    }

    const contentType = response.headers.get('content-type') || '';
    let payload = null;
    if (contentType.includes('application/json')) {
      payload = await response.json().catch(() => null);
    } else {
      const text = await response.text().catch(() => '');
      try {
        payload = text ? JSON.parse(text) : null;
      } catch {
        payload = text ? { raw: text } : null;
      }
    }

    if (!response.ok || (payload && payload.success === false)) {
      const errorObj = payload?.error || {};
      const message =
        errorObj.message ||
        payload?.message ||
        `Simba Verify request failed with status ${response.status}`;
      const code = errorObj.code || `SIMBA_HTTP_${response.status}`;
      throw new SimbaVerifyError(message, {
        status: response.status >= 400 ? response.status : 502,
        code,
        details: errorObj,
      });
    }

    return payload?.data !== undefined ? payload.data : payload;
  }

  async function getProviders() {
    const data = await request('/v1/providers', { method: 'GET' });
    const providers = Array.isArray(data?.providers) ? data.providers : Array.isArray(data) ? data : [];
    return providers;
  }

  async function extractProof({ fileBuffer, fileName, mimeType, text } = {}) {
    if (fileBuffer) {
      const formData = new FormData();
      const blob = new Blob([fileBuffer], { type: mimeType || 'application/pdf' });
      formData.append('file', blob, fileName || 'receipt.pdf');
      return request('/v1/verifications/extract-proof', {
        method: 'POST',
        body: formData,
      });
    }

    if (text && String(text).trim()) {
      return request('/v1/verifications/extract-proof', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: String(text) }),
      });
    }

    throw new SimbaVerifyError('Provide either a PDF file or receipt text to extract proof.', {
      status: 400,
      code: 'INVALID_EXTRACT_INPUT',
    });
  }

  async function createVerification({
    bank_id,
    expected_amount,
    input,
    input_type = 'reference',
    extra,
    order_id,
    proof_file_name,
    proof_mime_type,
    proof_data_base64,
  }) {
    if (!bank_id || !String(bank_id).trim()) {
      throw new SimbaVerifyError('bank_id is required.', {
        status: 400,
        code: 'MISSING_BANK_ID',
      });
    }

    const normalizedAmount = validateExpectedAmount(expected_amount);

    const normalizedInputType = String(input_type || 'reference').trim().toLowerCase();
    if (!ALLOWED_INPUT_TYPES.has(normalizedInputType)) {
      throw new SimbaVerifyError(
        `Invalid input_type "${input_type}". Must be one of: reference, url, qr, pdf, image, screenshot_text.`,
        { status: 400, code: 'INVALID_INPUT_TYPE' }
      );
    }

    const hasProofData = Boolean(proof_data_base64);
    const trimmedInput = input !== undefined && input !== null ? String(input).trim() : '';

    if (normalizedInputType === 'qr' && trimmedInput && !isUsableQrPayload(trimmedInput)) {
      throw new SimbaVerifyError(
        'This QR code is an app-only encrypted payload and cannot be verified directly. Try screenshot OCR or receipt PDF instead.',
        { status: 400, code: 'UNUSABLE_QR_PAYLOAD' }
      );
    }

    if (!trimmedInput && !hasProofData) {
      throw new SimbaVerifyError('Either payment input (reference/URL/QR) or proof file is required.', {
        status: 400,
        code: 'MISSING_INPUT',
      });
    }

    const body = {
      bank_id: String(bank_id).trim(),
      expected_amount: normalizedAmount,
      expected_currency: 'ETB',
      input: trimmedInput,
      input_type: normalizedInputType,
    };

    if (extra !== undefined && extra !== null && String(extra).trim() !== '') {
      body.extra = String(extra).trim();
    }
    if (order_id !== undefined && order_id !== null && String(order_id).trim() !== '') {
      body.order_id = String(order_id).trim();
    }
    if (hasProofData) {
      body.proof_file_name = proof_file_name || 'receipt';
      body.proof_mime_type = proof_mime_type || 'application/octet-stream';
      body.proof_data_base64 = proof_data_base64;
    }

    return request('/v1/verifications', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  }

  async function listVerifications({ limit = 20 } = {}) {
    const safeLimit = Math.min(Math.max(parseInt(limit, 10) || 20, 1), 100);
    return request(`/v1/verifications?limit=${safeLimit}`, { method: 'GET' });
  }

  async function getVerification(id) {
    if (!id) {
      throw new SimbaVerifyError('Verification ID is required.', {
        status: 400,
        code: 'MISSING_VERIFICATION_ID',
      });
    }
    return request(`/v1/verifications/${encodeURIComponent(id)}`, { method: 'GET' });
  }

  return {
    getConfig,
    isConfigured: () => Boolean(getConfig().apiKey),
    getProviders,
    extractProof,
    createVerification,
    listVerifications,
    getVerification,
  };
}

module.exports = {
  ALLOWED_INPUT_TYPES,
  SimbaVerifyError,
  isUsableQrPayload,
  validateExpectedAmount,
  mapResultCodeToStatus,
  verifyWebhookSignature,
  normalizeVerificationData,
  createSimbaClient,
};
