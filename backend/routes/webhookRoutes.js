const express = require('express');
const prisma = require('../lib/prisma');
const emailService = require('../lib/emailService');
const { createSimbaClient, SimbaVerifyError } = require('../lib/simbaVerifyService');
const { createPaymentService } = require('../lib/paymentRecordService');

function createWebhookRouter({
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

  // POST /api/webhooks/simbatech
  // Expects req.body to be raw Buffer (via express.raw) so HMAC-SHA256 matches exact bytes.
  router.post('/simbatech', async (req, res) => {
    try {
      const signatureHeader = req.get('X-Simbatech-Signature');
      const eventHeader = req.get('X-Simbatech-Event');

      const result = await paymentService.processWebhookEvent({
        rawBody: req.body,
        signatureHeader,
        eventHeader,
      });

      return res.status(200).json({
        success: true,
        ...result,
      });
    } catch (err) {
      if (err instanceof SimbaVerifyError) {
        return res.status(err.status || 400).json({
          success: false,
          error: { code: err.code, message: err.message },
        });
      }
      console.error('Simba webhook processing error:', err);
      return res.status(500).json({
        success: false,
        error: { code: 'WEBHOOK_ERROR', message: 'Internal server error' },
      });
    }
  });

  return router;
}

module.exports = createWebhookRouter();
module.exports.createWebhookRouter = createWebhookRouter;
