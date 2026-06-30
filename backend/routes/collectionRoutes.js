const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const prisma = require('../lib/prisma');
const { protect, adminOnly } = require('../middleware/authMiddleware');

const router = express.Router();

// --- Multer Config ---
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const uploadPath = path.join(__dirname, '..', 'uploads');
    if (!fs.existsSync(uploadPath)) fs.mkdirSync(uploadPath, { recursive: true });
    cb(null, uploadPath);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e9);
    cb(null, uniqueSuffix + path.extname(file.originalname));
  },
});

const upload = multer({
  storage,
  fileFilter: (req, file, cb) => {
    const allowed = /jpeg|jpg|png|gif|webp/;
    const ext = allowed.test(path.extname(file.originalname).toLowerCase());
    const mime = allowed.test(file.mimetype);
    if (ext && mime) cb(null, true);
    else cb(new Error('Only image files are allowed'));
  },
  limits: { fileSize: 20 * 1024 * 1024 }, // 20MB limit
});

// --- Routes ---

// GET /api/collections - public
router.get('/', async (req, res) => {
  try {
    const collections = await prisma.collection.findMany({
      include: {
        photos: { orderBy: { createdAt: 'asc' } },
        _count: { select: { photos: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
    return res.json(collections);
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: 'Internal server error' });
  }
});

// GET /api/collections/:id - public
router.get('/:id', async (req, res) => {
  try {
    const collection = await prisma.collection.findUnique({
      where: { id: parseInt(req.params.id) },
      include: { photos: { orderBy: { createdAt: 'asc' } } },
    });
    if (!collection) return res.status(404).json({ message: 'Collection not found' });
    return res.json(collection);
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: 'Internal server error' });
  }
});

// POST /api/collections - Admin only: create a folder
router.post('/', protect, adminOnly, upload.single('coverImage'), async (req, res) => {
  const { name, description, isPaid } = req.body;
  if (!name) return res.status(400).json({ message: 'Collection name is required' });

  const coverImage = req.file ? `/uploads/${req.file.filename}` : null;

  try {
    const collection = await prisma.collection.create({
      data: { name, description, coverImage, isPaid: isPaid === 'true' || isPaid === true },
    });
    return res.status(201).json(collection);
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: 'Internal server error' });
  }
});

// PUT /api/collections/:id - Admin only: update a folder
router.put('/:id', protect, adminOnly, upload.single('coverImage'), async (req, res) => {
  const { name, description, isPaid } = req.body;
  const coverImage = req.file ? `/uploads/${req.file.filename}` : undefined;

  try {
    const updated = await prisma.collection.update({
      where: { id: parseInt(req.params.id) },
      data: {
        ...(name && { name }),
        ...(description && { description }),
        ...(coverImage && { coverImage }),
        ...(isPaid !== undefined && { isPaid: isPaid === 'true' || isPaid === true }),
      },
    });
    return res.json(updated);
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: 'Internal server error' });
  }
});

// DELETE /api/collections/:id - Admin only
router.delete('/:id', protect, adminOnly, async (req, res) => {
  try {
    await prisma.collection.delete({ where: { id: parseInt(req.params.id) } });
    return res.json({ message: 'Collection deleted successfully' });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: 'Internal server error' });
  }
});

// POST /api/collections/:id/photos - Admin only: upload photo to folder
router.post('/:id/photos', protect, adminOnly, upload.array('photos', 50), async (req, res) => {
  const collectionId = parseInt(req.params.id);
  if (!req.files || req.files.length === 0) {
    return res.status(400).json({ message: 'No files uploaded' });
  }

  try {
    const collection = await prisma.collection.findUnique({ where: { id: collectionId } });
    if (!collection) return res.status(404).json({ message: 'Collection not found' });

    const photos = await prisma.$transaction(
      req.files.map((file) =>
        prisma.photo.create({
          data: {
            title: req.body.title || file.originalname,
            url: `/uploads/${file.filename}`,
            collectionId,
          },
        })
      )
    );
    return res.status(201).json(photos);
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: 'Internal server error' });
  }
});

// DELETE /api/collections/:collectionId/photos/:photoId - Admin only
router.delete('/:collectionId/photos/:photoId', protect, adminOnly, async (req, res) => {
  try {
    const photo = await prisma.photo.findUnique({ where: { id: parseInt(req.params.photoId) } });
    if (!photo) return res.status(404).json({ message: 'Photo not found' });

    // Delete the file from disk
    const filePath = path.join(__dirname, '..', photo.url);
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);

    await prisma.photo.delete({ where: { id: parseInt(req.params.photoId) } });
    return res.json({ message: 'Photo deleted successfully' });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: 'Internal server error' });
  }
});

module.exports = router;
