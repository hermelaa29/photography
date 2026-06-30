const express = require('express');
const prisma = require('../lib/prisma');
const { protect, adminOnly } = require('../middleware/authMiddleware');

const router = express.Router();

// GET /api/settings/:key — public
router.get('/:key', async (req, res) => {
    try {
        const setting = await prisma.siteSettings.findUnique({ where: { key: req.params.key } });
        if (!setting) return res.json({ value: null });
        return res.json({ value: JSON.parse(setting.value) });
    } catch (error) {
        console.error(error);
        return res.status(500).json({ message: 'Internal server error' });
    }
});

// PUT /api/settings/:key — admin only
router.put('/:key', protect, adminOnly, async (req, res) => {
    const { value } = req.body;
    if (value === undefined) return res.status(400).json({ message: 'value is required' });
    try {
        const setting = await prisma.siteSettings.upsert({
            where: { key: req.params.key },
            update: { value: JSON.stringify(value) },
            create: { key: req.params.key, value: JSON.stringify(value) },
        });
        return res.json({ key: setting.key, value: JSON.parse(setting.value) });
    } catch (error) {
        console.error(error);
        return res.status(500).json({ message: 'Internal server error' });
    }
});

module.exports = router;
