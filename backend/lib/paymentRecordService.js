const fs = require('fs');
const path = require('path');
const jwt = require('jsonwebtoken');
const {
  SimbaVerifyError,
  validateExpectedAmount,
  normalizeVerificationData,
  verifyWebhookSignature,
} = require('./simbaVerifyService');

const MIME_TO_EXT = {
  'image/jpeg': '.jpg',
  'image/jpg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/gif': '.gif',
  'application/pdf': '.pdf',
};

/**
 * Persists a base64 receipt proof image or PDF to disk and returns its public /uploads/receipts/... URL.
 */
function saveProofFileToDisk({
  proof_data_base64,
  proof_file_name,
  proof_mime_type,
  uploadsDir = path.join(__dirname, '..', 'uploads'),
} = {}) {
  if (!proof_data_base64 || typeof proof_data_base64 !== 'string') {
    return null;
  }

  try {
    const cleanedBase64 = proof_data_base64.includes(',')
      ? proof_data_base64.split(',').pop()
      : proof_data_base64;
    const buffer = Buffer.from(cleanedBase64, 'base64');
    if (!buffer || buffer.length === 0) return null;

    const receiptsDir = path.join(uploadsDir, 'receipts');
    if (!fs.existsSync(receiptsDir)) {
      fs.mkdirSync(receiptsDir, { recursive: true });
    }

    const rawExt = proof_file_name ? path.extname(proof_file_name).toLowerCase() : '';
    const safeExt =
      /^\.[a-z0-9]{2,5}$/.test(rawExt)
        ? rawExt
        : MIME_TO_EXT[String(proof_mime_type || '').toLowerCase()] || '.jpg';

    const fileName = `${Date.now()}-${Math.round(Math.random() * 1e9)}${safeExt}`;
    const fullPath = path.join(receiptsDir, fileName);
    fs.writeFileSync(fullPath, buffer);
    return `/uploads/receipts/${fileName}`;
  } catch (err) {
    console.warn('Failed to save proof resource to disk:', err.message);
    return null;
  }
}

function isTransientBankUnavailableError(err) {
  if (!err || err.code === 'SIMBA_NOT_CONFIGURED') return false;
  if (err.status === 502 || err.status === 503 || err.status === 504) return true;
  const msg = String(err.message || '');
  return /unavailable|degraded|timeout|timed out|circuit|down|unreachable|temporarily/i.test(msg);
}

/**
 * Parses order/booking/collection identifiers from request input.
 */
function parseOrderTarget({ order_id, booking_id, collection_id } = {}) {
  let bookingId = booking_id !== undefined && booking_id !== null && String(booking_id).trim() !== ''
    ? parseInt(booking_id, 10)
    : null;
  let collectionId = collection_id !== undefined && collection_id !== null && String(collection_id).trim() !== ''
    ? parseInt(collection_id, 10)
    : null;
  let orderReference = null;

  if (Number.isNaN(bookingId)) bookingId = null;
  if (Number.isNaN(collectionId)) collectionId = null;

  if (order_id !== undefined && order_id !== null && String(order_id).trim() !== '') {
    const raw = String(order_id).trim();
    orderReference = raw;

    const bookingMatch = raw.match(/^(?:booking:|bk-)(\d+)$/i);
    const collectionMatch = raw.match(/^(?:collection:|col-)(\d+)$/i);
    const numericMatch = raw.match(/^(\d+)$/);

    if (bookingMatch && !bookingId) {
      bookingId = parseInt(bookingMatch[1], 10);
    } else if (collectionMatch && !collectionId) {
      collectionId = parseInt(collectionMatch[1], 10);
    } else if (numericMatch && !bookingId && !collectionId) {
      bookingId = parseInt(numericMatch[1], 10);
    }
  }

  return { bookingId, collectionId, orderReference };
}

function signCollectionUnlockToken(collectionId, verificationId, secret) {
  if (!secret || !collectionId) return null;
  return jwt.sign(
    {
      type: 'collection_unlock',
      collectionId: Number(collectionId),
      verificationId: Number(verificationId),
    },
    secret,
    { expiresIn: '30d' }
  );
}

function verifyCollectionUnlockToken(token, collectionId, secret) {
  if (!token || !secret || !collectionId) return false;
  try {
    const decoded = jwt.verify(token, secret);
    return (
      decoded &&
      decoded.type === 'collection_unlock' &&
      Number(decoded.collectionId) === Number(collectionId)
    );
  } catch {
    return false;
  }
}

function createPaymentService({
  prisma,
  simbaClient,
  emailService = null,
  getJwtSecret = () => process.env.JWT_SECRET,
  uploadsDir = path.join(__dirname, '..', 'uploads'),
} = {}) {
  async function reconcileBookingStatus(bookingId, mappedStatus) {
    if (!bookingId || !prisma?.booking) return null;

    const existingBooking = await prisma.booking.findUnique({
      where: { id: bookingId },
      include: { service: true },
    });

    if (!existingBooking) return null;

    const updateData = {
      paymentStatus: mappedStatus,
    };

    let autoApproved = false;
    if (mappedStatus === 'PAID' && existingBooking.status === 'PENDING') {
      updateData.status = 'APPROVED';
      autoApproved = true;
    }

    const updatedBooking = await prisma.booking.update({
      where: { id: bookingId },
      data: updateData,
      include: { service: true },
    });

    if (autoApproved && emailService?.sendApprovalEmail) {
      try {
        await emailService.sendApprovalEmail(updatedBooking);
      } catch (err) {
        console.error('Approval email failed after payment verification (non-fatal):', err.message);
      }
    }

    return updatedBooking;
  }

  async function verifyAndRecordPayment({ body = {}, user = null } = {}) {
    const {
      order_id,
      booking_id,
      collection_id,
      expected_amount,
      bank_id,
      input,
      input_type = 'reference',
      extra,
      proof_file_name,
      proof_mime_type,
      proof_data_base64,
    } = body;

    const normalizedAmount = validateExpectedAmount(expected_amount);
    const { bookingId, collectionId, orderReference } = parseOrderTarget({
      order_id,
      booking_id,
      collection_id,
    });

    let resolvedBookingId = bookingId;
    let resolvedCollectionId = collectionId;

    if (booking_id && resolvedBookingId && prisma?.booking) {
      const bookingExists = await prisma.booking.findUnique({ where: { id: resolvedBookingId } });
      if (!bookingExists) {
        throw new SimbaVerifyError(`Booking #${resolvedBookingId} not found.`, {
          status: 404,
          code: 'BOOKING_NOT_FOUND',
        });
      }
    } else if (resolvedBookingId && !booking_id && prisma?.booking) {
      // Pure numeric order_id matched; only link if booking exists
      const bookingExists = await prisma.booking.findUnique({ where: { id: resolvedBookingId } });
      if (!bookingExists) {
        resolvedBookingId = null;
      }
    }

    if (collection_id && resolvedCollectionId && prisma?.collection) {
      const collectionExists = await prisma.collection.findUnique({ where: { id: resolvedCollectionId } });
      if (!collectionExists) {
        throw new SimbaVerifyError(`Collection #${resolvedCollectionId} not found.`, {
          status: 404,
          code: 'COLLECTION_NOT_FOUND',
        });
      }
    } else if (resolvedCollectionId && !collection_id && prisma?.collection) {
      const collectionExists = await prisma.collection.findUnique({ where: { id: resolvedCollectionId } });
      if (!collectionExists) {
        resolvedCollectionId = null;
      }
    }

    const simbaOrderId =
      orderReference ||
      (resolvedBookingId ? `booking:${resolvedBookingId}` : resolvedCollectionId ? `collection:${resolvedCollectionId}` : undefined);

    // Save uploaded/captured/QR receipt resource so it is always kept locally
    const savedProofUrl = saveProofFileToDisk({
      proof_data_base64,
      proof_file_name,
      proof_mime_type,
      uploadsDir,
    });

    let simbaData;
    try {
      simbaData = await simbaClient.createVerification({
        bank_id,
        expected_amount: normalizedAmount,
        input,
        input_type,
        extra,
        order_id: simbaOrderId,
        proof_file_name,
        proof_mime_type,
        proof_data_base64,
      });
    } catch (simbaErr) {
      if (isTransientBankUnavailableError(simbaErr)) {
        simbaData = {
          id: null,
          result_code: 'bank_unavailable',
          decision_reason:
            'Saved in the system — the bank/provider is currently degraded or unavailable. We will let you know the final result once verification completes.',
          raw_error: simbaErr.message,
        };
      } else {
        throw simbaErr;
      }
    }

    const normalized = normalizeVerificationData(simbaData);
    if (
      normalized.resultCode === 'bank_unavailable' &&
      !normalized.decisionReason
    ) {
      normalized.decisionReason =
        'Saved in the system — the bank/provider is currently degraded or unavailable. We will let you know the final result once verification completes.';
    }

    let verificationRecord = null;
    let dbWarning = null;
    try {
      verificationRecord = await prisma.paymentVerification.create({
        data: {
          simbaVerificationId: normalized.simbaVerificationId,
          bookingId: resolvedBookingId,
          collectionId: resolvedCollectionId,
          orderReference,
          bankId: String(bank_id).trim(),
          input: (input && String(input).trim()) || proof_file_name || 'uploaded-proof',
          inputType: String(input_type || 'reference').trim().toLowerCase(),
          extra: extra !== undefined && extra !== null && String(extra).trim() !== '' ? String(extra).trim() : null,
          expectedAmount: normalizedAmount,
          paidAmount: normalized.paidAmount,
          currency: normalized.currency,
          resultCode: normalized.resultCode,
          status: normalized.status,
          decisionReason: normalized.decisionReason,
          payerName: normalized.payerName,
          receiverName: normalized.receiverName,
          paymentTime: normalized.paymentTime,
          proofFileName: proof_file_name || null,
          proofUrl: savedProofUrl,
          rawResponse: simbaData || {},
          createdByUserId: user?.id || null,
        },
        include: {
          booking: { include: { service: true } },
          collection: true,
        },
      });
    } catch (dbErr) {
      console.error('Failed to persist PaymentVerification locally (returning live Simba result):', dbErr.message);
      dbWarning = 'Verified via Simba Verify, but local database save failed (run `npx prisma db push` in backend).';
      verificationRecord = {
        id: normalized.simbaVerificationId || Date.now(),
        simbaVerificationId: normalized.simbaVerificationId,
        bookingId: resolvedBookingId,
        collectionId: resolvedCollectionId,
        orderReference,
        bankId: String(bank_id).trim(),
        input: (input && String(input).trim()) || proof_file_name || 'uploaded-proof',
        inputType: String(input_type || 'reference').trim().toLowerCase(),
        extra: extra !== undefined && extra !== null && String(extra).trim() !== '' ? String(extra).trim() : null,
        expectedAmount: normalizedAmount,
        paidAmount: normalized.paidAmount,
        currency: normalized.currency,
        resultCode: normalized.resultCode,
        status: normalized.status,
        decisionReason: normalized.decisionReason,
        payerName: normalized.payerName,
        receiverName: normalized.receiverName,
        paymentTime: normalized.paymentTime,
        proofFileName: proof_file_name || null,
        proofUrl: savedProofUrl,
        rawResponse: simbaData || {},
        createdAt: new Date().toISOString(),
        booking: null,
        collection: null,
      };
    }

    let updatedBooking = verificationRecord.booking || null;
    if (resolvedBookingId && !dbWarning) {
      updatedBooking = await reconcileBookingStatus(resolvedBookingId, normalized.status);
    }

    let unlockToken = null;
    if (resolvedCollectionId && normalized.status === 'PAID') {
      unlockToken = signCollectionUnlockToken(resolvedCollectionId, verificationRecord.id, getJwtSecret());
    }

    return {
      verification: verificationRecord,
      booking: updatedBooking,
      collection: verificationRecord.collection || null,
      unlockToken,
      ...(dbWarning ? { dbWarning } : {}),
    };
  }

  async function processWebhookEvent({ rawBody, signatureHeader, eventHeader } = {}) {
    const webhookSecret = simbaClient.getConfig().webhookSecret;
    if (!webhookSecret) {
      throw new SimbaVerifyError('Webhook signing secret is not configured on the server.', {
        status: 503,
        code: 'WEBHOOK_SECRET_NOT_CONFIGURED',
      });
    }

    const isValid = verifyWebhookSignature(rawBody, signatureHeader, webhookSecret);
    if (!isValid) {
      throw new SimbaVerifyError('Invalid webhook signature.', {
        status: 401,
        code: 'INVALID_WEBHOOK_SIGNATURE',
      });
    }

    let payload;
    try {
      const rawStr = Buffer.isBuffer(rawBody) ? rawBody.toString('utf8') : String(rawBody || '{}');
      payload = JSON.parse(rawStr);
    } catch {
      throw new SimbaVerifyError('Invalid JSON webhook payload.', {
        status: 400,
        code: 'INVALID_WEBHOOK_PAYLOAD',
      });
    }

    const eventType = eventHeader || payload?.event || 'unknown';
    if (eventType === 'webhook.test') {
      console.info('Received Simba Verify webhook.test event:', payload?.business_id || '');
      return {
        received: true,
        test: true,
        event: 'webhook.test',
        verification: null,
        booking: null,
      };
    }

    const verificationPayload = payload?.verification || payload?.data || payload;
    const normalized = normalizeVerificationData(verificationPayload);
    const orderIdRaw = verificationPayload?.order_id || verificationPayload?.orderId || null;
    const { bookingId, collectionId, orderReference } = parseOrderTarget({ order_id: orderIdRaw });

    if (!normalized.simbaVerificationId && !orderIdRaw) {
      throw new SimbaVerifyError('Webhook verification payload is missing verification id and order_id.', {
        status: 400,
        code: 'MISSING_VERIFICATION_ID',
      });
    }

    let existing = null;
    if (normalized.simbaVerificationId) {
      existing = await prisma.paymentVerification.findUnique({
        where: { simbaVerificationId: normalized.simbaVerificationId },
      });
    }

    if (!existing && (bookingId || collectionId || orderReference) && prisma.paymentVerification.findFirst) {
      const orConditions = [];
      if (bookingId) orConditions.push({ bookingId });
      if (collectionId) orConditions.push({ collectionId });
      if (orderReference) orConditions.push({ orderReference });

      if (orConditions.length > 0) {
        existing = await prisma.paymentVerification.findFirst({
          where: { OR: orConditions },
          orderBy: { createdAt: 'desc' },
        });
      }
    }

    if (!existing) {
      // Even if no local PaymentVerification exists, still reconcile matching Booking by order_id
      let reconciledBooking = null;
      if (bookingId) {
        reconciledBooking = await reconcileBookingStatus(bookingId, normalized.status);
      }

      return {
        received: true,
        event: eventType,
        matched: Boolean(reconciledBooking),
        verification: null,
        booking: reconciledBooking,
      };
    }

    const updatedVerification = await prisma.paymentVerification.update({
      where: { id: existing.id },
      data: {
        simbaVerificationId: existing.simbaVerificationId || normalized.simbaVerificationId,
        resultCode: normalized.resultCode,
        status: normalized.status,
        paidAmount: normalized.paidAmount ?? existing.paidAmount,
        decisionReason: normalized.decisionReason ?? existing.decisionReason,
        payerName: normalized.payerName ?? existing.payerName,
        receiverName: normalized.receiverName ?? existing.receiverName,
        paymentTime: normalized.paymentTime ?? existing.paymentTime,
        rawResponse: verificationPayload,
      },
      include: {
        booking: { include: { service: true } },
        collection: true,
      },
    });

    let updatedBooking = updatedVerification.booking || null;
    const targetBookingId = updatedVerification.bookingId || bookingId;
    if (targetBookingId) {
      updatedBooking = await reconcileBookingStatus(targetBookingId, normalized.status);
    }

    return {
      received: true,
      event: eventType,
      matched: true,
      verification: updatedVerification,
      booking: updatedBooking,
    };
  }

  return {
    reconcileBookingStatus,
    verifyAndRecordPayment,
    processWebhookEvent,
  };
}

module.exports = {
  parseOrderTarget,
  saveProofFileToDisk,
  signCollectionUnlockToken,
  verifyCollectionUnlockToken,
  createPaymentService,
};
