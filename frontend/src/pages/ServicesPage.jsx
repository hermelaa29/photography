import { useRef, useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useGSAP } from '@gsap/react';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

gsap.registerPlugin(ScrollTrigger);

export default function ServicesPage() {
  const container = useRef(null);
  const { isAdmin } = useAuth();

  const [services, setServices] = useState([]);
  const [loading, setLoading] = useState(true);

  // Admin form state
  const [newService, setNewService] = useState({ name: '', description: '', optionsStr: '' });
  const [editingId, setEditingId] = useState(null);
  const [editingService, setEditingService] = useState({ name: '', description: '', optionsStr: '' });

  const fetchServices = () => {
    api.getServices()
      .then((res) => setServices(res.data))
      .catch((err) => console.error(err))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchServices();
  }, []);

  useGSAP(() => {
    if (loading) return;

    // Ensure everything is visible first (prevents stuck-invisible bug on SPA navigation)
    gsap.set('.services-hero > *', { opacity: 1, y: 0 });
    gsap.set('.service-card', { opacity: 1, y: 0 });

    // Hero animation
    gsap.fromTo('.services-hero > *',
      { y: 30, opacity: 0 },
      { y: 0, opacity: 1, duration: 0.8, stagger: 0.2, ease: 'power3.out' }
    );

    // Services card animation
    const cards = gsap.utils.toArray('.service-card');
    cards.forEach((card, i) => {
      gsap.fromTo(card,
        { y: 50, opacity: 0 },
        {
          scrollTrigger: {
            trigger: card,
            start: 'top 85%',
            toggleActions: 'play none none none',
          },
          y: 0,
          opacity: 1,
          duration: 0.8,
          delay: i * 0.1,
          ease: 'power3.out',
        }
      );
    });

    return () => {
      ScrollTrigger.getAll().forEach(st => st.kill());
    };
  }, { scope: container, dependencies: [loading, services] });

  const getFeatures = (optionsStr) => {
    if (!optionsStr) return [];
    try {
      const opts = JSON.parse(optionsStr);
      return Array.isArray(opts) ? opts : [];
    } catch {
      return [];
    }
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    try {
      let optionsArray = [];
      if (newService.optionsStr) {
        optionsArray = newService.optionsStr.split(',').map(s => s.trim()).filter(s => s);
      }
      await API.post('/services', {
        name: newService.name,
        description: newService.description,
        options: optionsArray.length > 0 ? optionsArray : null
      });
      setNewService({ name: '', description: '', optionsStr: '' });
      fetchServices();
    } catch (err) {
      alert('Failed to create service');
    }
  };

  const handleUpdate = async (e, id) => {
    e.preventDefault();
    try {
      let optionsArray = [];
      if (editingService.optionsStr) {
        optionsArray = editingService.optionsStr.split(',').map(s => s.trim()).filter(s => s);
      }
      await API.put(`/services/${id}`, {
        name: editingService.name,
        description: editingService.description,
        options: optionsArray.length > 0 ? optionsArray : null
      });
      setEditingId(null);
      fetchServices();
    } catch (err) {
      alert('Failed to update service');
    }
  };

  const handleDelete = async (id) => {
    if (!confirm('Are you sure you want to delete this service?')) return;
    try {
      await API.delete(`/services/${id}`);
      fetchServices();
    } catch (err) {
      alert('Failed to delete service');
    }
  };

  const startEditing = (svc) => {
    let optsStr = '';
    if (svc.options) {
      try {
        const parsed = JSON.parse(svc.options);
        optsStr = Array.isArray(parsed) ? parsed.join(', ') : '';
      } catch { }
    }
    setEditingService({
      name: svc.name,
      description: svc.description || '',
      optionsStr: optsStr
    });
    setEditingId(svc.id);
  };

  return (
    <div className="min-h-screen bg-background text-foreground pt-32 pb-24" ref={container}>
      <div className="max-w-6xl mx-auto px-6">

        {/* Hero Section */}
        <div className="text-center mb-24 services-hero">
          <p className="text-xs tracking-[0.4em] uppercase font-sans text-primary mb-4">What We Do</p>
          <h1 className="font-serif text-5xl md:text-7xl font-light mb-6">Our Services</h1>
          <p className="font-sans text-muted-foreground max-w-2xl mx-auto tracking-wide">
            Explore our comprehensive range of creative services tailored to capture your most important moments in stunning detail.
          </p>
        </div>

        {loading ? (
          <p className="text-center text-muted-foreground text-xs uppercase tracking-widest my-20">Loading Services...</p>
        ) : (
          <div className="space-y-16 mb-24">
            {services.map((svc) => {
              const features = getFeatures(svc.options);
              const isEditing = editingId === svc.id;

              if (isEditing && isAdmin) {
                return (
                  <div key={svc.id} className="service-card bg-card border border-primary/50 p-8 md:p-12 shadow-lg">
                    <h2 className="font-serif text-3xl font-light mb-6">Edit Service</h2>
                    <form onSubmit={(e) => handleUpdate(e, svc.id)} className="flex flex-col gap-4">
                      <div>
                        <Label>Service Name</Label>
                        <Input required value={editingService.name} onChange={e => setEditingService({ ...editingService, name: e.target.value })} className="mt-1" />
                      </div>
                      <div>
                        <Label>Includes / Options (comma separated)</Label>
                        <Input value={editingService.optionsStr} onChange={e => setEditingService({ ...editingService, optionsStr: e.target.value })} placeholder="e.g. 1-3 Hour Sessions, Multiple Locations" className="mt-1" />
                      </div>
                      <div>
                        <Label>Description</Label>
                        <textarea
                          required
                          rows="4"
                          value={editingService.description}
                          onChange={e => setEditingService({ ...editingService, description: e.target.value })}
                          className="flex w-full mt-1 rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary h-32 resize-none"
                        />
                      </div>
                      <div className="flex gap-4 mt-4">
                        <Button type="submit">Save Changes</Button>
                        <Button type="button" variant="outline" onClick={() => setEditingId(null)}>Cancel</Button>
                      </div>
                    </form>
                  </div>
                );
              }

              return (
                <div key={svc.id} className="service-card flex flex-col md:flex-row gap-8 bg-card border border-border p-8 md:p-12 relative group">
                  {isAdmin && (
                    <div className="absolute top-4 right-4 flex gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                      <Button variant="outline" size="sm" onClick={() => startEditing(svc)}>Edit</Button>
                      <Button variant="destructive" size="sm" onClick={() => handleDelete(svc.id)}>Delete</Button>
                    </div>
                  )}

                  <div className="flex-1">
                    <h2 className="font-serif text-3xl md:text-4xl font-light mb-4 text-foreground">{svc.name}</h2>
                    <p className="font-sans text-muted-foreground leading-relaxed mb-6 whitespace-pre-line">
                      {svc.description}
                    </p>
                    <div className="text-primary font-serif text-xl mb-6">Price Based on Request</div>
                  </div>

                  <div className="flex-1 md:border-l md:border-border md:pl-8">
                    <h3 className="text-xs tracking-[0.2em] uppercase font-sans text-muted-foreground mb-4">Includes</h3>
                    <ul className="space-y-3">
                      {features.length > 0 ? features.map((feature, fIdx) => (
                        <li key={fIdx} className="flex items-center gap-3 font-sans text-sm text-foreground">
                          <div className="w-1.5 h-1.5 bg-primary rotate-45" />
                          {feature}
                        </li>
                      )) : (
                        <li className="flex items-center gap-3 font-sans text-sm text-foreground text-muted-foreground">
                          Standard comprehensive session.
                        </li>
                      )}
                    </ul>
                    <div className="mt-8">
                      <Link
                        to="/booking"
                        className="inline-block px-8 py-3 bg-primary text-primary-foreground font-sans text-xs tracking-[0.2em] uppercase hover:bg-primary/90 transition-all duration-300 hover:scale-105"
                      >
                        Book This Service
                      </Link>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Add New Service (Admin Only) */}
        {isAdmin && !loading && (
          <div className="mb-24 bg-card/50 backdrop-blur-md border border-primary/20 p-8 md:p-12 service-card">
            <h2 className="font-serif text-3xl font-light mb-6">Add New Service Flow (Admin)</h2>
            <form onSubmit={handleCreate} className="flex flex-col gap-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div>
                  <Label>Service Name</Label>
                  <Input required value={newService.name} onChange={e => setNewService({ ...newService, name: e.target.value })} placeholder="e.g. Fine Art Shoot" className="mt-1" />
                </div>
                <div>
                  <Label>Includes / Options (comma separated)</Label>
                  <Input value={newService.optionsStr} onChange={e => setNewService({ ...newService, optionsStr: e.target.value })} placeholder="e.g. Private Gallery, 3 Outfits" className="mt-1" />
                </div>
              </div>
              <div>
                <Label>Description</Label>
                <textarea
                  required
                  rows="3"
                  value={newService.description}
                  onChange={e => setNewService({ ...newService, description: e.target.value })}
                  className="flex w-full mt-1 rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary h-24 resize-none"
                />
              </div>
              <Button type="submit" className="w-fit mt-2">Create Service</Button>
            </form>
          </div>
        )}

        {/* Bottom CTA */}
        <div className="text-center service-card bg-[hsl(var(--primary)_/_0.03)] dark:bg-[hsl(var(--primary)_/_0.08)] py-16 px-6 border border-border">
          <h2 className="font-serif text-3xl font-light mb-4">Not Sure What You Need?</h2>
          <p className="font-sans text-muted-foreground mb-8">
            Reach out to us and we'll help you craft a custom package perfectly suited for your vision.
          </p>
          <Link
            to="/contact"
            className="inline-block px-10 py-3.5 border border-primary text-primary font-sans text-xs tracking-[0.2em] uppercase hover:bg-primary hover:text-primary-foreground transition-all duration-300"
          >
            Contact Us
          </Link>
        </div>

      </div>
    </div>
  );
}
