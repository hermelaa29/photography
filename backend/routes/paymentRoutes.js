const express = require('express');
const multer = require('multer');
const jwt = require('jsonwebtoken');
const prisma = require('../lib/prisma');
const emailService = require('../lib/emailService');
const { createSimbaClient, SimbaVerifyError, normalizeVerificationData } = require('../lib/simbaVerifyService');
const { createPaymentService, verifyCollectionUnlockToken } = require('../lib/paymentRecordService');
const { protect, adminOnly } = require('../middleware/authMiddleware');

function createPaymentRouter({
  prismaClient = prisma,
  simbaClient = createSimbaClient(),
  mailer = emailService,
} = {}) {
  const router = express.Router();
  const paymentService = createPaymentService({
    prisma: prismaClient,
    simbaClient,
    emailService: mailer,
  });

  // Memory storage for PDF proof extraction (max 5 MB) and optional multipart receipt upload
  const uploadPdf = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 5 * 1024 * 1024 },
    fileFilter: (req, file, cb) => {
      if (file.mimetype === 'application/pdf' || file.originalname.toLowerCase().endsWith('.pdf')) {
        cb(null, true);
      } else {
        cb(new SimbaVerifyError('Only PDF files up to 5 MB are supported for proof extraction.', {
          status: 400,
          code: 'INVALID_PDF_FILE',
        }));
      }
    },
  });

  const uploadProof = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 8 * 1024 * 1024 },
  });

  // Optional auth parser so logged-in user ID is recorded without blocking checkout flows
  function optionalAuth(req, res, next) {
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      try {
        req.user = jwt.verify(authHeader.split(' ')[1], process.env.JWT_SECRET);
      } catch {
        // Ignore invalid optional token
      }
    }
    next();
  }

  function handleError(res, err) {
    if (err instanceof SimbaVerifyError) {
      return res.status(err.status || 400).json({
        success: false,
        error: {
          code: err.code,
          message: err.message,
          details: err.details || undefined,
        },
        message: err.message,
      });
    }
    if (err instanceof multer.MulterError) {
      return res.status(400).json({
        success: false,
        error: { code: err.code, message: err.message },
        message: err.message,
      });
    }
    console.error('Payment route error:', err);
    return res.status(500).json({
      success: false,
      error: { code: 'INTERNAL_ERROR', message: 'Internal server error' },
      message: 'Internal server error',
    });
  }

  // GET /api/payments/providers
  router.get('/providers', async (req, res) => {
    try {
      if (!simbaClient.isConfigured()) {
        return res.json({
          configured: false,
          providers: [],
          message: 'SIMBATECH_API_KEY is not configured in backend .env yet.',
        });
      }

      const providers = await simbaClient.getProviders();
      return res.json({
        configured: true,
        providers,
      });
    } catch (err) {
      return handleError(res, err);
    }
  });

  // POST /api/payments/extract-proof
  router.post('/extract-proof', uploadPdf.single('file'), async (req, res) => {
    try {
      const raw = await simbaClient.extractProof({
        fileBuffer: req.file?.buffer,
        fileName: req.file?.originalname,
        mimeType: req.file?.mimetype,
        text: req.body?.text,
      });
      const normalized = {
        bank_id: raw?.bank_id || raw?.provider || raw?.bank || null,
        reference: raw?.reference || raw?.ref || raw?.input || raw?.transaction_id || null,
        extra: raw?.extra ?? null,
        amount: raw?.amount ?? raw?.expected_amount ?? null,
      };
      return res.json({ success: true, data: normalized });
    } catch (err) {
      return handleError(res, err);
    }
  });

  // POST /api/payments/verify
  router.post('/verify', optionalAuth, uploadProof.single('file'), async (req, res) => {
    try {
      const body = { ...req.body };

      // Support multipart upload as well as JSON base64 payload
      if (req.file && !body.proof_data_base64) {
        body.proof_file_name = body.proof_file_name || req.file.originalname;
        body.proof_mime_type = body.proof_mime_type || req.file.mimetype;
        body.proof_data_base64 = req.file.buffer.toString('base64');
      }

      const result = await paymentService.verifyAndRecordPayment({
        body,
        user: req.user || null,
      });

      return res.status(200).json({
        success: true,
        ...result,
      });
    } catch (err) {
      return handleError(res, err);
    }
  });

  // GET /api/payments/unlock-check?collectionId=1&token=...
  router.get('/unlock-check', (req, res) => {
    const { collectionId, token } = req.query;
    const unlocked = verifyCollectionUnlockToken(token, collectionId, process.env.JWT_SECRET);
    return res.json({ unlocked });
  });

  // GET /api/payments/verifications (Admin only)
  router.get('/verifications', protect, adminOnly, async (req, res) => {
    try {
      const { bookingId, collectionId, status, limit = 50, include_remote = 'true' } = req.query;
      const where = {};

      if (bookingId) where.bookingId = parseInt(bookingId, 10);
      if (collectionId) where.collectionId = parseInt(collectionId, 10);
      if (status) where.status = String(status).toUpperCase();

      let localVerifications = [];
      let dbWarning = null;
      try {
        localVerifications = await prismaClient.paymentVerification.findMany({
          where,
          include: {
            booking: { include: { service: true } },
            collection: { select: { id: true, name: true, isPaid: true, price: true } },
          },
          orderBy: { createdAt: 'desc' },
          take: Math.min(Math.max(parseInt(limit, 10) || 50, 1), 100),
        });
      } catch (dbErr) {
        console.warn('Local PaymentVerification query failed:', dbErr.message);
        dbWarning = 'Local database table not ready (run `npx prisma db push` in backend). Showing live Simba Verify records.';
      }

      let remoteVerifications = [];
      let remoteWarning = null;
      if (include_remote !== 'false' && simbaClient.isConfigured()) {
        try {
          const requestedLimit = Math.min(Math.max(parseInt(limit, 10) || 20, 1), 100);
          const remoteData = await simbaClient.listVerifications({ limit: requestedLimit });
          const rawList = Array.isArray(remoteData)
            ? remoteData
            : Array.isArray(remoteData?.verifications)
            ? remoteData.verifications
            : Array.isArray(remoteData?.items)
            ? remoteData.items
            : Array.isArray(remoteData?.records)
            ? remoteData.records
            : Array.isArray(remoteData?.results)
            ? remoteData.results
            : Array.isArray(remoteData?.rows)
            ? remoteData.rows
            : Array.isArray(remoteData?.data)
            ? remoteData.data
            : (remoteData && typeof remoteData === 'object'
                ? Object.values(remoteData).find(Array.isArray)
                : null) || [];

          remoteVerifications = rawList.map((rv) => {
            const norm = normalizeVerificationData(rv);
            const remoteId = norm.simbaVerificationId || rv.id || rv.verification_id;
            return {
              id: remoteId,
              simbaVerificationId: remoteId,
              bookingId: null,
              collectionId: null,
              orderReference: rv.order_id || rv.orderReference || null,
              bankId: rv.bank_id || rv.bankId || rv.provider || rv.bank || 'unknown',
              input: rv.input || rv.reference || rv.receipt_url || rv.qr_payload || '—',
              inputType: rv.input_type || rv.inputType || 'reference',
              expectedAmount: rv.expected_amount ?? rv.expectedAmount ?? rv.amount ?? 0,
              paidAmount: norm.paidAmount,
              currency: norm.currency,
              resultCode: norm.resultCode,
              status: norm.status,
              decisionReason: norm.decisionReason,
              payerName: norm.payerName,
              receiverName: norm.receiverName,
              paymentTime: norm.paymentTime,
              createdAt: rv.created_at || rv.createdAt || rv.verified_at || rv.updated_at || new Date().toISOString(),
              source: 'simba_api',
              rawResponse: rv,
            };
          });
        } catch (remoteErr) {
          console.warn('Could not fetch remote verifications:', remoteErr.message);
          remoteWarning = `Could not fetch history from Simba Verify API (${remoteErr.message}). Check that your API key includes the verification.read scope.`;
        }
      }

      // Merge local DB records with live Simba records not already stored locally
      const seenSimbaIds = new Set(
        localVerifications.map((v) => v.simbaVerificationId).filter(Boolean)
      );
      const filteredRemote = remoteVerifications.filter((rv) => {
        if (rv.simbaVerificationId && seenSimbaIds.has(rv.simbaVerificationId)) return false;
        if (status && rv.status !== String(status).toUpperCase()) return false;
        return !bookingId && !collectionId;
      });

      const merged = [...localVerifications, ...filteredRemote].sort(
        (a, b) => new Date(b.createdAt) - new Date(a.createdAt)
      );

      return res.json({
        verifications: merged,
        remoteVerifications,
        ...(dbWarning ? { dbWarning } : {}),
        ...(remoteWarning ? { remoteWarning } : {}),
      });
    } catch (err) {
      return handleError(res, err);
    }
  });

  // GET /api/payments/verifications/:id (Admin only)
  router.get('/verifications/:id', protect, adminOnly, async (req, res) => {
    try {
      const rawId = req.params.id;
      const isPureInt = /^\d+$/.test(rawId);
      let record = null;

      try {
        record = isPureInt
          ? await prismaClient.paymentVerification.findUnique({
              where: { id: parseInt(rawId, 10) },
              include: { booking: { include: { service: true } }, collection: true },
            })
          : await prismaClient.paymentVerification.findUnique({
              where: { simbaVerificationId: rawId },
              include: { booking: { include: { service: true } }, collection: true },
            });
      } catch {
        record = null;
      }

      if (!record && simbaClient.isConfigured()) {
        const remote = await simbaClient.getVerification(rawId);
        const norm = normalizeVerificationData(remote);
        return res.json({
          verification: {
            id: norm.simbaVerificationId || remote.id || rawId,
            simbaVerificationId: norm.simbaVerificationId || remote.id || rawId,
            bankId: remote.bank_id || remote.provider || 'unknown',
            input: remote.input || remote.reference || '—',
            inputType: remote.input_type || 'reference',
            expectedAmount: remote.expected_amount ?? remote.amount ?? 0,
            paidAmount: norm.paidAmount,
            currency: norm.currency,
            resultCode: norm.resultCode,
            status: norm.status,
            decisionReason: norm.decisionReason,
            payerName: norm.payerName,
            receiverName: norm.receiverName,
            paymentTime: norm.paymentTime,
            createdAt: remote.created_at || new Date().toISOString(),
            rawResponse: remote,
            source: 'simba_api',
          },
          remote,
        });
      }

      if (!record) {
        return res.status(404).json({ message: 'Verification record not found' });
      }

      if (req.query.refresh === 'true' && record.simbaVerificationId && simbaClient.isConfigured()) {
        const remote = await simbaClient.getVerification(record.simbaVerificationId);
        return res.json({ verification: record, remote });
      }

      return res.json({ verification: record });
    } catch (err) {
      return handleError(res, err);
    }
  });

  return router;
}

module.exports = createPaymentRouter();
module.exports.createPaymentRouter = createPaymentRouter;
