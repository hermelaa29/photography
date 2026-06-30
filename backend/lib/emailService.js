const nodemailer = require('nodemailer');

const transporter = nodemailer.createTransport({
    service: process.env.EMAIL_SERVICE || 'gmail',
    auth: {
        user: process.env.EMAIL_USER,
        pass: process.env.EMAIL_PASS,
    },
});

async function sendApprovalEmail(booking) {
    const { clientName, clientEmail, date, service } = booking;
    const formattedDate = new Date(date).toLocaleDateString('en-US', {
        weekday: 'long', year: 'numeric', month: 'long', day: 'numeric',
    });

    const mailOptions = {
        from: `"${process.env.EMAIL_FROM_NAME || 'Photography Studio'}" <${process.env.EMAIL_USER}>`,
        to: clientEmail,
        subject: '✅ Your Booking is Confirmed!',
        html: `
        <div style="font-family: Georgia, serif; max-width: 600px; margin: 0 auto; color: #1a1a1a; padding: 40px 20px;">
          <h1 style="font-weight: 300; font-size: 2rem; border-bottom: 1px solid #ccc; padding-bottom: 16px;">Booking Confirmed</h1>
          <p style="font-size: 1rem; line-height: 1.6; margin-top: 24px;">
            Dear <strong>${clientName}</strong>,
          </p>
          <p style="font-size: 1rem; line-height: 1.6;">
            We are thrilled to confirm your photography session! Here are your booking details:
          </p>
          <div style="background: #f9f9f9; border-left: 3px solid #888; padding: 20px; margin: 24px 0;">
            <p style="margin: 8px 0;"><strong>Service:</strong> ${service?.name || 'Photography Session'}</p>
            <p style="margin: 8px 0;"><strong>Date:</strong> ${formattedDate}</p>
            <p style="margin: 8px 0;"><strong>Status:</strong> <span style="color: green;">Approved ✓</span></p>
          </div>
          <p style="font-size: 1rem; line-height: 1.6;">
            Please arrive 10 minutes before your scheduled session. If you have any questions or need to make changes, feel free to contact us.
          </p>
          <p style="margin-top: 32px; color: #666; font-size: 0.9rem;">Warm regards,<br><strong>The Photography Studio Team</strong></p>
        </div>
        `,
    };

    return transporter.sendMail(mailOptions);
}

async function sendRejectionEmail(booking, rejectionReason) {
    const { clientName, clientEmail, date, service } = booking;
    const formattedDate = new Date(date).toLocaleDateString('en-US', {
        weekday: 'long', year: 'numeric', month: 'long', day: 'numeric',
    });

    const mailOptions = {
        from: `"${process.env.EMAIL_FROM_NAME || 'Photography Studio'}" <${process.env.EMAIL_USER}>`,
        to: clientEmail,
        subject: 'Update on Your Booking Request',
        html: `
        <div style="font-family: Georgia, serif; max-width: 600px; margin: 0 auto; color: #1a1a1a; padding: 40px 20px;">
          <h1 style="font-weight: 300; font-size: 2rem; border-bottom: 1px solid #ccc; padding-bottom: 16px;">Booking Update</h1>
          <p style="font-size: 1rem; line-height: 1.6; margin-top: 24px;">
            Dear <strong>${clientName}</strong>,
          </p>
          <p style="font-size: 1rem; line-height: 1.6;">
            Thank you for your booking request. Unfortunately, we were unable to accommodate your session for the following reason:
          </p>
          <div style="background: #f9f9f9; border-left: 3px solid #cc4444; padding: 20px; margin: 24px 0;">
            <p style="margin: 8px 0;"><strong>Requested Service:</strong> ${service?.name || 'Photography Session'}</p>
            <p style="margin: 8px 0;"><strong>Requested Date:</strong> ${formattedDate}</p>
            <p style="margin: 16px 0 8px;"><strong>Reason:</strong></p>
            <p style="margin: 0; font-style: italic; color: #555;">${rejectionReason}</p>
          </div>
          <p style="font-size: 1rem; line-height: 1.6;">
            We encourage you to book a new session on a different date. We would love to work with you!
          </p>
          <p style="margin-top: 32px; color: #666; font-size: 0.9rem;">Warm regards,<br><strong>The Photography Studio Team</strong></p>
        </div>
        `,
    };

    return transporter.sendMail(mailOptions);
}

module.exports = { sendApprovalEmail, sendRejectionEmail };
