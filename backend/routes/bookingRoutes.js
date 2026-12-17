const express = require('express');
const router = express.Router();
const prisma = require('../lib/prisma');
const { protect } = require('../middleware/authMiddleware');
const { sendApprovalEmail, sendRejectionEmail } = require('../lib/emailService');

// Client submit a new booking (public)
router.post('/', async (req, res) => {
    try {
        const { clientName, clientEmail, clientPhone, serviceId, date, notes } = req.body;

        const bookingDate = new Date(date);

        const booking = await prisma.booking.create({
            data: {
                clientName,
                clientEmail,
                clientPhone: clientPhone || null,
                serviceId: parseInt(serviceId),
                date: bookingDate,
                notes,
                status: 'PENDING',
            },
        });

        res.status(201).json({ message: 'Booking submitted successfully. Pending admin approval.', booking });
    } catch (error) {
        console.error('SERVER ERROR IN BOOKING CREATION:', error);
        res.status(500).json({ message: 'Error submitting booking.', error: error.message });
    }
});

// Admin get all bookings
router.get('/', protect, async (req, res) => {
    try {
        const bookings = await prisma.booking.findMany({
            include: {
                service: true,
            },
            orderBy: { createdAt: 'desc' },
        });
        res.json(bookings);
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Error fetching bookings.' });
    }
});

// Admin get single booking details
router.get('/:id', protect, async (req, res) => {
    try {
        const booking = await prisma.booking.findUnique({
            where: { id: parseInt(req.params.id) },
            include: {
                service: true,
                verifications: {
                    orderBy: { createdAt: 'desc' },
                },
            },
        });
        if (!booking) {
            return res.status(404).json({ message: 'Booking not found.' });
        }
        res.json(booking);
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Error fetching booking details.' });
    }
});

// Admin check specific date status
router.get('/check', async (req, res) => {
    try {
        const { date } = req.query;
        if (!date) {
            return res.status(400).json({ message: 'Date is required.' });
        }
        const checkDate = new Date(date);

        const bookings = await prisma.booking.findMany({
            where: {
                date: checkDate,
                status: 'APPROVED'
            },
        });

        res.json({ isOccupied: bookings.length > 0 });
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Error checking date.' });
    }
});

// Admin update booking status (approve/reject)
router.put('/:id', protect, async (req, res) => {
    try {
        const { status, rejectionReason } = req.body;
        const { id } = req.params;

        const updatedBooking = await prisma.booking.update({
            where: { id: parseInt(id) },
            data: {
                status,
                rejectionReason: rejectionReason || null,
            },
            include: { service: true },
        });

        // Send email notification
        try {
            if (status === 'APPROVED') {
                await sendApprovalEmail(updatedBooking);
            } else if (status === 'REJECTED') {
                await sendRejectionEmail(updatedBooking, rejectionReason || 'No reason provided.');
            }
        } catch (emailErr) {
            console.error('Email sending failed (non-fatal):', emailErr.message);
        }

        res.json({ message: `Booking ${status.toLowerCase()} successfully.`, booking: updatedBooking });
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Error updating booking.' });
    }
});

module.exports = router;
