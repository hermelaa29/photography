const express = require('express');
const router = express.Router();
const prisma = require('../lib/prisma');
const { protect } = require('../middleware/authMiddleware');

// Get all services for booking page
router.get('/', async (req, res) => {
    try {
        const services = await prisma.service.findMany({
            orderBy: { id: 'asc' },
        });
        res.json(services);
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Server error fetching services.' });
    }
});

// Create a new service (Admin only)
router.post('/', protect, async (req, res) => {
    try {
        const { name, description, options } = req.body;
        let parsedOptions = null;
        if (options) {
            if (Array.isArray(options)) {
                parsedOptions = JSON.stringify(options);
            } else {
                parsedOptions = options;
            }
        }

        const service = await prisma.service.create({
            data: {
                name,
                description,
                options: parsedOptions,
            },
        });

        res.status(201).json({ message: 'Service created successfully.', service });
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Error creating service.' });
    }
});

// Update a service (Admin only)
router.put('/:id', protect, async (req, res) => {
    try {
        const { id } = req.params;
        const { name, description, options } = req.body;
        let parsedOptions = null;
        if (options) {
            if (Array.isArray(options)) {
                parsedOptions = JSON.stringify(options);
            } else {
                parsedOptions = options;
            }
        }

        const service = await prisma.service.update({
            where: { id: parseInt(id) },
            data: { name, description, options: parsedOptions },
        });

        res.json({ message: 'Service updated successfully.', service });
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Error updating service.' });
    }
});

// Delete a service (Admin only)
router.delete('/:id', protect, async (req, res) => {
    try {
        const { id } = req.params;
        await prisma.service.delete({
            where: { id: parseInt(id) },
        });

        res.json({ message: 'Service deleted successfully.' });
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Error deleting service.' });
    }
});

module.exports = router;
