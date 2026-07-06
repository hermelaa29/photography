import { useRef, useState, useEffect } from 'react';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';
import { useAuth } from '../context/AuthContext';
import API from '../lib/api';
import { Dialog, DialogContent, DialogTrigger, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

export default function ContactPage() {
  const container = useRef(null);
  const { isAdmin } = useAuth();

  const [contactInfo, setContactInfo] = useState({
    location: "123 Creative Studio Ave, Suite 100\nNew York, NY 10001",
    email: "contact@lense.studio",
    phone: "+1 (555) 123-4567",
    instagram: "https://instagram.com",
    twitter: "https://twitter.com",
    facebook: "https://facebook.com"
  });

  const [loading, setLoading] = useState(true);
  const [isEditing, setIsEditing] = useState(false);
  const [editForm, setEditForm] = useState(contactInfo);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    API.get('/settings/contact')
      .then(res => {
        if (res.data.value) {
          setContactInfo(res.data.value);
          setEditForm(res.data.value);
        }
      })
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  useGSAP(() => {
    if (!loading) {
      gsap.from('.contact-content > *', {
        y: 30,
        opacity: 0,
        duration: 0.8,
        stagger: 0.15,
        ease: 'power3.out',
      });
    }
  }, { scope: container, dependencies: [loading] });

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await API.put('/settings/contact', { value: editForm });
      setContactInfo(editForm);
      setIsEditing(false);
    } catch (err) {
      alert('Failed to save contact info');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen pt-28 flex items-center justify-center">
        <div className="w-8 h-8 border border-primary rotate-45 mx-auto animate-spin" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background text-foreground pt-32 pb-24" ref={container}>
      <div className="max-w-5xl mx-auto px-6 contact-content">
        <div className="text-center mb-16 relative">
          <p className="text-xs tracking-[0.4em] uppercase font-sans text-primary mb-4">Get In Touch</p>
          <h1 className="font-serif text-5xl md:text-7xl font-light mb-6">Contact Us</h1>
          <p className="font-sans text-muted-foreground max-w-2xl mx-auto tracking-wide">
            Whether you are looking to book a session, purchase a print, or simply say hello, we'd love to hear from you.
          </p>
        </div>

        <div className="grid md:grid-cols-2 gap-16">
          {/* Contact Info */}
          <div className="relative">
            <div className="flex items-center justify-between mb-6">
              <h2 className="font-serif text-3xl font-light">Studio Information</h2>
              {isAdmin && (
                <Dialog open={isEditing} onOpenChange={setIsEditing}>
                  <DialogTrigger asChild>
                    <Button variant="outline" size="sm" className="font-sans text-xs tracking-widest uppercase">
                      Edit Info
                    </Button>
                  </DialogTrigger>
                  <DialogContent className="sm:max-w-[425px]">
                    <form onSubmit={handleSave}>
                      <DialogHeader>
                        <DialogTitle>Edit Contact Information</DialogTitle>
                        <DialogDescription>Update the studio details shown on the contact page.</DialogDescription>
                      </DialogHeader>
                      <div className="grid gap-4 py-4">
                        <div className="grid gap-2">
                          <Label htmlFor="loc" className="text-xs uppercase tracking-widest text-muted-foreground">Location</Label>
                          <textarea
                            id="loc"
                            rows={2}
                            value={editForm.location}
                            onChange={e => setEditForm({ ...editForm, location: e.target.value })}
                            className="w-full bg-background border border-border px-3 py-2 text-sm focus:outline-none focus:border-primary resize-none"
                          />
                        </div>
                        <div className="grid gap-2">
                          <Label htmlFor="email" className="text-xs uppercase tracking-widest text-muted-foreground">Email</Label>
                          <Input id="email" value={editForm.email} onChange={e => setEditForm({ ...editForm, email: e.target.value })} />
                        </div>
                        <div className="grid gap-2">
                          <Label htmlFor="phone" className="text-xs uppercase tracking-widest text-muted-foreground">Phone</Label>
                          <Input id="phone" value={editForm.phone} onChange={e => setEditForm({ ...editForm, phone: e.target.value })} />
                        </div>
                        <div className="grid gap-2">
                          <Label htmlFor="ig" className="text-xs uppercase tracking-widest text-muted-foreground">Instagram URL</Label>
                          <Input id="ig" value={editForm.instagram} onChange={e => setEditForm({ ...editForm, instagram: e.target.value })} />
                        </div>
                        <div className="grid gap-2">
                          <Label htmlFor="tw" className="text-xs uppercase tracking-widest text-muted-foreground">Twitter URL</Label>
                          <Input id="tw" value={editForm.twitter} onChange={e => setEditForm({ ...editForm, twitter: e.target.value })} />
                        </div>
                        <div className="grid gap-2">
                          <Label htmlFor="fb" className="text-xs uppercase tracking-widest text-muted-foreground">Facebook URL</Label>
                          <Input id="fb" value={editForm.facebook} onChange={e => setEditForm({ ...editForm, facebook: e.target.value })} />
                        </div>
                      </div>
                      <DialogFooter>
                        <Button type="button" variant="outline" onClick={() => setIsEditing(false)}>Cancel</Button>
                        <Button type="submit" disabled={saving}>{saving ? 'Saving...' : 'Save Changes'}</Button>
                      </DialogFooter>
                    </form>
                  </DialogContent>
                </Dialog>
              )}
            </div>

            <div className="space-y-8">
              <div>
                <h3 className="text-xs tracking-[0.2em] uppercase font-sans text-muted-foreground mb-2">Location</h3>
                <p className="font-sans text-sm whitespace-pre-wrap">{contactInfo.location}</p>
              </div>
              <div>
                <h3 className="text-xs tracking-[0.2em] uppercase font-sans text-muted-foreground mb-2">Email</h3>
                <p className="font-sans text-sm">{contactInfo.email}</p>
              </div>
              <div>
                <h3 className="text-xs tracking-[0.2em] uppercase font-sans text-muted-foreground mb-2">Phone</h3>
                <p className="font-sans text-sm">{contactInfo.phone}</p>
              </div>
              <div>
                <h3 className="text-xs tracking-[0.2em] uppercase font-sans text-muted-foreground mb-2">Socials</h3>
                <div className="flex gap-4">
                  <a href={contactInfo.instagram} target="_blank" rel="noreferrer" className="text-foreground hover:text-primary transition-colors text-sm">Instagram</a>
                  <a href={contactInfo.twitter} target="_blank" rel="noreferrer" className="text-foreground hover:text-primary transition-colors text-sm">Twitter</a>
                  <a href={contactInfo.facebook} target="_blank" rel="noreferrer" className="text-foreground hover:text-primary transition-colors text-sm">Facebook</a>
                </div>
              </div>
            </div>
          </div>

          {/* Contact Form Placeholder */}
          <div className="bg-card border border-border p-8">
            <h2 className="font-serif text-3xl font-light mb-6">Send a Message</h2>
            <form className="space-y-6">
              <div>
                <label className="block text-xs tracking-[0.1em] uppercase font-sans text-muted-foreground mb-2">Name</label>
                <input type="text" className="w-full bg-background border border-border px-4 py-3 text-sm focus:outline-none focus:border-primary transition-colors" placeholder="Your Name" />
              </div>
              <div>
                <label className="block text-xs tracking-[0.1em] uppercase font-sans text-muted-foreground mb-2">Email</label>
                <input type="email" className="w-full bg-background border border-border px-4 py-3 text-sm focus:outline-none focus:border-primary transition-colors" placeholder="your@email.com" />
              </div>
              <div>
                <label className="block text-xs tracking-[0.1em] uppercase font-sans text-muted-foreground mb-2">Message</label>
                <textarea rows={4} className="w-full bg-background border border-border px-4 py-3 text-sm focus:outline-none focus:border-primary transition-colors resize-none" placeholder="How can we help you?"></textarea>
              </div>
              <button type="button" className="w-full py-4 bg-primary text-primary-foreground font-sans text-xs tracking-[0.2em] uppercase hover:bg-primary/90 transition-all duration-300">
                Send Message
              </button>
            </form>
          </div>
        </div>

      </div>
    </div>
  );
}
