import { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import API from '../lib/api';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTrigger, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';

export default function BookingDetailPage() {
    const { id } = useParams();
    const navigate = useNavigate();
    const { isAdmin } = useAuth();

    const [booking, setBooking] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);

    // Reject dialog states
    const [isRejectDialogOpen, setIsRejectDialogOpen] = useState(false);
    const [rejectionReason, setRejectionReason] = useState('');
    const [submittingAction, setSubmittingAction] = useState(false);

    useEffect(() => {
        if (!isAdmin) {
            navigate('/');
            return;
        }
        fetchBookingDetail();
    }, [id, isAdmin]);

    const fetchBookingDetail = async () => {
        setLoading(true);
        try {
            const res = await API.get(`/bookings/${id}`);
            setBooking(res.data);
            setError(null);
        } catch (err) {
            setError(err.response?.data?.message || 'Failed to load booking details.');
        } finally {
            setLoading(false);
        }
    };

    const handleApprove = async () => {
        setSubmittingAction(true);
        try {
            await API.put(`/bookings/${id}`, { status: 'APPROVED' });
            await fetchBookingDetail();
        } catch (err) {
            alert('Failed to approve booking.');
        } finally {
            setSubmittingAction(false);
        }
    };

    const handleReject = async (e) => {
        e.preventDefault();
        if (!rejectionReason.trim()) return;
        setSubmittingAction(true);
        try {
            await API.put(`/bookings/${id}`, {
                status: 'REJECTED',
                rejectionReason: rejectionReason.trim(),
            });
            setIsRejectDialogOpen(false);
            setRejectionReason('');
            await fetchBookingDetail();
        } catch (err) {
            alert('Failed to reject booking.');
        } finally {
            setSubmittingAction(false);
        }
    };

    if (loading) {
        return (
            <div className="min-h-screen pt-28 flex items-center justify-center">
                <div className="text-center">
                    <div className="w-8 h-8 border border-primary rotate-45 mx-auto animate-spin mb-4" />
                    <p className="text-xs text-muted-foreground tracking-widest uppercase font-sans">Loading Booking Details</p>
                </div>
            </div>
        );
    }

    if (error || !booking) {
        return (
            <div className="min-h-screen pt-28 flex items-center justify-center">
                <div className="text-center max-w-md px-6">
                    <p className="font-serif text-2xl text-muted-foreground mb-4">Error Loading Detail</p>
                    <p className="text-sm font-sans text-muted-foreground mb-8">{error || 'Booking not found'}</p>
                    <Link to="/admin" className="px-8 py-3 bg-secondary text-foreground border border-border hover:bg-muted font-sans text-xs tracking-wider uppercase transition-colors">
                        Back to Dashboard
                    </Link>
                </div>
            </div>
        );
    }

    const bookingDate = new Date(booking.date);

    return (
        <div className="min-h-screen pt-28 pb-20 px-6 bg-background text-foreground">
            <div className="max-w-3xl mx-auto animate-fade-in">
                {/* Back Link */}
                <Link
                    to="/admin"
                    className="inline-flex items-center gap-2 text-xs tracking-[0.2em] uppercase font-sans text-muted-foreground hover:text-primary transition-colors mb-10"
                >
                    ← Back to Dashboard
                </Link>

                {/* Title / Header */}
                <div className="mb-10">
                    <div className="flex items-center justify-between gap-4 flex-wrap">
                        <div>
                            <p className="text-xs tracking-[0.4em] uppercase font-sans text-primary mb-2">Request Details</p>
                            <h1 className="font-serif text-4xl md:text-5xl font-light text-foreground">{booking.clientName}</h1>
                        </div>
                        <div className="flex items-center gap-2 flex-wrap">
                            <div className={`px-4 py-1.5 font-sans text-xs tracking-widest uppercase border rounded-sm ${booking.status === 'APPROVED' ? 'bg-green-500/10 text-green-500 border-green-500/30' :
                                    booking.status === 'REJECTED' ? 'bg-red-500/10 text-red-400 border-red-500/30' :
                                        'bg-amber-500/10 text-amber-500 border-amber-500/30'
                                }`}>
                                {booking.status}
                            </div>
                            <div className={`px-3 py-1.5 font-sans text-xs tracking-widest uppercase border rounded-sm ${
                                booking.paymentStatus === 'PAID' ? 'bg-emerald-500/10 text-emerald-500 border-emerald-500/30' :
                                booking.paymentStatus === 'PENDING_REVIEW' ? 'bg-amber-500/10 text-amber-500 border-amber-500/30' :
                                booking.paymentStatus === 'FAILED' ? 'bg-red-500/10 text-red-400 border-red-500/30' :
                                'bg-muted/40 text-muted-foreground border-border'
                            }`}>
                                Payment: {booking.paymentStatus || 'UNPAID'}
                            </div>
                        </div>
                    </div>
                    <div className="w-12 h-px bg-primary mt-6" />
                </div>

                {/* Details Card */}
                <div className="bg-card/40 backdrop-blur-md border border-border p-6 md:p-8 rounded-sm shadow-md flex flex-col gap-6">

                    {/* Metadata Grid */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pb-6 border-b border-border/60">
                        <div>
                            <span className="block text-[10px] uppercase tracking-widest text-muted-foreground font-sans mb-1">Contact Email</span>
                            <a href={`mailto:${booking.clientEmail}`} className="text-sm font-sans hover:text-primary hover:underline transition-all">
                                {booking.clientEmail}
                            </a>
                        </div>
                        <div>
                            <span className="block text-[10px] uppercase tracking-widest text-muted-foreground font-sans mb-1">Contact Phone</span>
                            <a href={`tel:${booking.clientPhone}`} className="text-sm font-sans hover:text-primary hover:underline transition-all font-medium">
                                {booking.clientPhone || 'No phone number provided'}
                            </a>
                        </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pb-6 border-b border-border/60">
                        <div>
                            <span className="block text-[10px] uppercase tracking-widest text-muted-foreground font-sans mb-1">Requested Service</span>
                            <span className="text-sm font-sans font-medium text-foreground">
                                {booking.service?.name || '—'}
                            </span>
                        </div>
                        <div>
                            <span className="block text-[10px] uppercase tracking-widest text-muted-foreground font-sans mb-1">Requested Date</span>
                            <span className="text-sm font-sans font-medium text-foreground">
                                {bookingDate.toLocaleDateString('en-US', {
                                    weekday: 'long',
                                    year: 'numeric',
                                    month: 'long',
                                    day: 'numeric',
                                    timeZone: 'UTC'
                                })}
                            </span>
                        </div>
                    </div>

                    {/* Notes Paragraph */}
                    <div>
                        <span className="block text-[10px] uppercase tracking-widest text-muted-foreground font-sans mb-2">Client Notes & Expectations</span>
                        <div className="bg-background/40 border border-border/40 p-4 font-sans text-sm text-foreground/90 whitespace-pre-wrap leading-relaxed rounded-xs min-h-[100px]">
                            {booking.notes || 'No message provided by client.'}
                        </div>
                    </div>

                    {/* Rejection reason showing if present */}
                    {booking.rejectionReason && (
                        <div className="bg-red-500/5 border border-red-500/10 p-4 rounded-sm">
                            <span className="block text-[10px] uppercase tracking-widest text-red-400 font-sans mb-1 font-bold">Reason for Rejection</span>
                            <p className="text-sm font-sans text-red-400/90">{booking.rejectionReason}</p>
                        </div>
                    )}

                    {/* Linked Payment Verifications */}
                    <div className="pt-4 border-t border-border/60 flex flex-col gap-3">
                        <div className="flex items-center justify-between gap-4 flex-wrap">
                            <div>
                                <span className="block text-[10px] uppercase tracking-widest text-muted-foreground font-sans">Payment Verification</span>
                                <p className="text-xs font-sans text-muted-foreground mt-0.5">
                                    Verify bank or mobile-money transfer receipts for this booking via Simba Verify.
                                </p>
                            </div>
                            <Link
                                to={`/verify-payment?bookingId=${booking.id}`}
                                className="px-4 py-2 border border-primary text-primary hover:bg-primary hover:text-primary-foreground transition-colors font-sans text-xs tracking-wider uppercase rounded-sm"
                            >
                                Verify Payment
                            </Link>
                        </div>

                        {booking.verifications && booking.verifications.length > 0 && (
                            <div className="space-y-2 mt-2">
                                {booking.verifications.map((v) => (
                                    <div key={v.id} className="p-3 bg-background/50 border border-border/60 rounded-sm flex flex-wrap items-center justify-between gap-2 text-xs font-sans">
                                        <div>
                                            <span className="uppercase font-medium text-foreground">{v.bankId}</span>
                                            <span className="text-muted-foreground mx-2">·</span>
                                            <span className="text-foreground/90">{v.input}</span>
                                        </div>
                                        <div className="flex items-center gap-3">
                                            <span>{Number(v.expectedAmount).toFixed(2)} {v.currency}</span>
                                            <span className={`px-2 py-0.5 text-[10px] uppercase border rounded-sm ${
                                                v.status === 'PAID' ? 'bg-emerald-500/10 text-emerald-500 border-emerald-500/30' :
                                                v.status === 'FAILED' ? 'bg-red-500/10 text-red-400 border-red-500/30' :
                                                'bg-amber-500/10 text-amber-500 border-amber-500/30'
                                            }`}>
                                                {v.resultCode}
                                            </span>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>

                    {/* Admin Control Actions */}
                    {booking.status === 'PENDING' && (
                        <div className="flex items-center gap-4 mt-4 pt-6 border-t border-border/60 justify-end">
                            <Dialog open={isRejectDialogOpen} onOpenChange={setIsRejectDialogOpen}>
                                <DialogTrigger asChild>
                                    <Button
                                        variant="outline"
                                        className="border-red-500 text-red-500 hover:bg-red-600 hover:text-white transition-colors tracking-wider uppercase font-sans text-xs px-6 py-4"
                                    >
                                        Reject Request
                                    </Button>
                                </DialogTrigger>
                                <DialogContent className="sm:max-w-[425px]">
                                    <form onSubmit={handleReject}>
                                        <DialogHeader>
                                            <DialogTitle>Reject Booking Request</DialogTitle>
                                            <DialogDescription>
                                                Explain the reason for rejecting {booking.clientName}'s request. This will be sent as an email notification.
                                            </DialogDescription>
                                        </DialogHeader>
                                        <div className="grid gap-4 py-4">
                                            <Label htmlFor="detail-rejection-reason" className="text-xs">Rejection Reason *</Label>
                                            <textarea
                                                id="detail-rejection-reason"
                                                rows="4"
                                                required
                                                value={rejectionReason}
                                                onChange={(e) => setRejectionReason(e.target.value)}
                                                placeholder="e.g. Schedule conflict. Please select another date."
                                                className="flex w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring resize-none"
                                            />
                                        </div>
                                        <DialogFooter>
                                            <Button type="button" variant="outline" onClick={() => setIsRejectDialogOpen(false)}>Cancel</Button>
                                            <Button
                                                type="submit"
                                                variant="destructive"
                                                disabled={!rejectionReason.trim() || submittingAction}
                                            >
                                                {submittingAction ? 'Rejecting...' : 'Confirm Rejection'}
                                            </Button>
                                        </DialogFooter>
                                    </form>
                                </DialogContent>
                            </Dialog>

                            <Button
                                disabled={submittingAction}
                                onClick={handleApprove}
                                className="bg-green-600 text-white hover:bg-green-700 transition-colors tracking-wider uppercase font-sans text-xs px-6 py-4"
                            >
                                {submittingAction ? 'Approving...' : 'Approve Request'}
                            </Button>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}
