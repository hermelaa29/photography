import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { format } from 'date-fns';
import { CalendarIcon } from 'lucide-react';
import API from '../lib/api';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Calendar } from '@/components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { cn } from '@/lib/utils';

export default function BookingPage() {
  const [services, setServices] = useState([]);
  const [selectedServiceId, setSelectedServiceId] = useState('');
  const [date, setDate] = useState(null);
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [clientName, setClientName] = useState('');
  const [clientEmail, setClientEmail] = useState('');
  const [clientPhone, setClientPhone] = useState('');
  const [notes, setNotes] = useState('');
  const [statusMsg, setStatusMsg] = useState({ text: '', type: '', bookingId: null });
  const [submitting, setSubmitting] = useState(false);
  const [isOccupied, setIsOccupied] = useState(null);

  useEffect(() => {
    API.get('/services')
      .then((res) => setServices(res.data))
      .catch((err) => console.error(err));
  }, []);

  const handleDateSelect = async (selectedDate) => {
    setDate(selectedDate);
    setCalendarOpen(false);
    setIsOccupied(null);
    if (!selectedDate) return;

    try {
      const formatted = format(selectedDate, 'yyyy-MM-dd');
      const res = await API.get(`/bookings/check?date=${formatted}`);
      setIsOccupied(res.data.isOccupied);
    } catch {
      console.error('Failed to check date availability');
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!date) {
      setStatusMsg({ text: 'Please select a date.', type: 'error' });
      return;
    }
    setSubmitting(true);
    setStatusMsg({ text: '', type: '' });

    try {
      const res = await API.post('/bookings', {
        clientName,
        clientEmail,
        clientPhone,
        serviceId: selectedServiceId,
        date: format(date, 'yyyy-MM-dd'),
        notes,
      });
      const createdId = res.data?.booking?.id || null;
      setStatusMsg({
        text: `Booking ${createdId ? `#${createdId} ` : ''}requested successfully! Your session is currently pending. You can verify your payment receipt now to confirm faster, or wait for admin approval.`,
        type: 'success',
        bookingId: createdId,
      });

      setClientName('');
      setClientEmail('');
      setClientPhone('');
      setSelectedServiceId('');
      setDate(null);
      setNotes('');
      setIsOccupied(null);
    } catch (err) {
      const errorMsg = err.response?.data?.error ? `Backend Error: ${err.response.data.error}` : err.response?.data?.message || 'Error submitting booking.';
      setStatusMsg({
        text: errorMsg,
        type: 'error',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-background text-foreground pt-32 pb-24 flex items-center justify-center relative">

      {/* Decorative Blur Backgrounds */}
      <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-primary/10 rounded-full blur-3xl -z-10 pointer-events-none" />
      <div className="absolute bottom-1/4 right-1/4 w-96 h-96 bg-primary/5 rounded-full blur-3xl -z-10 pointer-events-none" />

      <div className="max-w-2xl w-full mx-auto px-6 z-10">
        <div className="text-center mb-12 animate-fade-in">
          <p className="text-xs tracking-[0.4em] uppercase font-sans text-primary mb-4">Book a Session</p>
          <h1 className="font-serif text-5xl md:text-6xl font-light mb-6">Booking</h1>
          <div className="w-12 h-px bg-primary mx-auto mb-6" />
          <p className="font-sans text-muted-foreground tracking-wide">
            Select a service, choose a date, and let us know your preferences.
          </p>
        </div>

        <div className="bg-card/40 backdrop-blur-xl border border-border/50 p-8 shadow-2xl rounded-sm animate-slide-up">
          {statusMsg.text ? (
            <div className={`p-6 border mb-8 text-center backdrop-blur-md rounded-sm ${statusMsg.type === 'success' ? 'border-primary/50 text-foreground bg-primary/10' : 'border-red-500/50 text-red-500 bg-red-500/10'}`}>
              <p className="font-sans text-sm tracking-wide leading-relaxed">{statusMsg.text}</p>
              <div className="mt-6 flex flex-wrap items-center justify-center gap-4">
                {statusMsg.type === 'success' && statusMsg.bookingId && (
                  <Link
                    to={`/verify-payment?bookingId=${statusMsg.bookingId}`}
                    className="px-5 py-2.5 bg-primary text-primary-foreground font-sans text-xs tracking-[0.2em] uppercase hover:bg-primary/90 transition-colors rounded-sm"
                  >
                    Verify Payment Now →
                  </Link>
                )}
                <button
                  onClick={() => setStatusMsg({ text: '', type: '', bookingId: null })}
                  className="text-xs text-muted-foreground uppercase tracking-widest hover:text-foreground transition-colors"
                >
                  Book another session
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="flex flex-col gap-6">

              {/* Name & Email */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div>
                  <label className="block text-xs tracking-[0.2em] uppercase font-sans text-muted-foreground mb-3">Name *</label>
                  <Input
                    type="text"
                    required
                    value={clientName}
                    onChange={(e) => setClientName(e.target.value)}
                    className="w-full bg-background/50 backdrop-blur-md border border-border/50 px-4 py-6 text-sm font-sans focus-visible:ring-1 focus-visible:ring-primary transition-all rounded-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs tracking-[0.2em] uppercase font-sans text-muted-foreground mb-3">Email *</label>
                  <Input
                    type="email"
                    required
                    value={clientEmail}
                    onChange={(e) => setClientEmail(e.target.value)}
                    className="w-full bg-background/50 backdrop-blur-md border border-border/50 px-4 py-6 text-sm font-sans focus-visible:ring-1 focus-visible:ring-primary transition-all rounded-sm"
                  />
                </div>
              </div>

              {/* Phone */}
              <div>
                <label className="block text-xs tracking-[0.2em] uppercase font-sans text-muted-foreground mb-3">Phone Number</label>
                <Input
                  type="tel"
                  value={clientPhone}
                  onChange={(e) => setClientPhone(e.target.value)}
                  placeholder="+1 (555) 000-0000"
                  className="w-full bg-background/50 backdrop-blur-md border border-border/50 px-4 py-6 text-sm font-sans focus-visible:ring-1 focus-visible:ring-primary transition-all rounded-sm"
                />
              </div>

              {/* Service */}
              <div>
                <label className="block text-xs tracking-[0.2em] uppercase font-sans text-muted-foreground mb-3">Service *</label>
                <Select required value={selectedServiceId} onValueChange={setSelectedServiceId}>
                  <SelectTrigger className="w-full bg-background/50 backdrop-blur-md border border-border/50 px-4 py-6 text-sm font-sans focus:ring-1 focus:ring-primary transition-all rounded-sm h-[48px]">
                    <SelectValue placeholder="-- Choose a Service --" />
                  </SelectTrigger>
                  <SelectContent className="bg-popover/80 backdrop-blur-xl border border-border/50">
                    {services.map(s => (
                      <SelectItem key={s.id} value={s.id.toString()}>{s.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {/* Date — shadcn Calendar Popover */}
              <div>
                <label className="block text-xs tracking-[0.2em] uppercase font-sans text-muted-foreground mb-3">Date *</label>
                <Popover open={calendarOpen} onOpenChange={setCalendarOpen}>
                  <PopoverTrigger asChild>
                    <Button
                      type="button"
                      variant="outline"
                      className={cn(
                        'w-full justify-start text-left font-normal bg-background/50 backdrop-blur-md border border-border/50 px-4 py-6 text-sm font-sans rounded-sm h-[48px]',
                        !date && 'text-muted-foreground'
                      )}
                    >
                      <CalendarIcon className="mr-2 h-4 w-4 opacity-70" />
                      {date ? format(date, 'PPP') : 'Pick a date'}
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-0 bg-popover/90 backdrop-blur-xl border border-border/50" align="start">
                    <Calendar
                      mode="single"
                      selected={date}
                      onSelect={handleDateSelect}
                      disabled={(d) => d < new Date(new Date().setHours(0, 0, 0, 0))}
                      initialFocus
                    />
                  </PopoverContent>
                </Popover>

                {isOccupied !== null && (
                  <p className={`mt-2 font-sans text-xs tracking-wide animate-fade-in ${isOccupied ? 'text-amber-500' : 'text-green-500'}`}>
                    {isOccupied
                      ? 'Warning: This date already has an approved session. Admin approval may take longer.'
                      : '✓ Date looks available!'}
                  </p>
                )}
              </div>

              {/* Notes */}
              <div>
                <label className="block text-xs tracking-[0.2em] uppercase font-sans text-muted-foreground mb-3">Additional Details</label>
                <textarea
                  rows="4"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Tell us about your expectations, specific locations, etc."
                  className="w-full bg-background/50 backdrop-blur-md border border-border/50 px-4 py-3 text-sm font-sans text-foreground focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-all resize-none rounded-sm"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-4 mt-2 bg-primary text-primary-foreground font-sans text-xs tracking-[0.2em] uppercase hover:bg-primary/90 transition-all disabled:opacity-50 hover:shadow-lg hover:shadow-primary/20 rounded-sm"
              >
                {submitting ? 'Submitting...' : 'Request Booking'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
