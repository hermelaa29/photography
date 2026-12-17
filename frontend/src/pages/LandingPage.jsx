import { Link } from 'react-router-dom';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useGSAP } from '@gsap/react';
import { useRef, useEffect, useState } from 'react';
import API, { BACKEND_URL } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';

gsap.registerPlugin(ScrollTrigger);

const splitText = (text, className) => {
  return text.split('').map((char, index) => (
    <span key={index} className={`${className} inline-block whitespace-pre`}>
      {char}
    </span>
  ));
};

function AnimatedBackground() {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    let animId;
    let W = canvas.width = canvas.offsetWidth;
    let H = canvas.height = canvas.offsetHeight;

    const resize = () => {
      W = canvas.width = canvas.offsetWidth;
      H = canvas.height = canvas.offsetHeight;
    };
    window.addEventListener('resize', resize);

    // Create floating rectangles
    const rects = Array.from({ length: 15 }, (_, i) => ({
      x: Math.random() * W,
      y: Math.random() * H,
      w: 100 + Math.random() * 200,
      h: 80 + Math.random() * 150,
      vx: (Math.random() - 0.5) * 0.5,
      vy: (Math.random() - 0.5) * 0.5,
      rotation: Math.random() * Math.PI * 2,
      rotSpeed: (Math.random() - 0.5) * 0.008,
      alpha: 0.06 + Math.random() * 0.08, // Reduced visibility
    }));

    const draw = () => {
      ctx.clearRect(0, 0, W, H);

      // Check theme every frame to ensure it updates if toggled
      const isDark = document.documentElement.classList.contains('dark');
      // Use the exact HSL values for the primary color (Fasika Photography text color)
      const lineColor = isDark ? '38, 60%, 65%' : '38, 60%, 50%';

      rects.forEach((r) => {
        ctx.save();
        ctx.translate(r.x, r.y);
        ctx.rotate(r.rotation);

        // Outer rect
        ctx.strokeStyle = `hsla(${lineColor}, ${r.alpha})`;
        ctx.lineWidth = 1;
        ctx.strokeRect(-r.w / 2, -r.h / 2, r.w, r.h);

        // Inner rect (3D effect)
        const inset = 15;
        ctx.strokeStyle = `hsla(${lineColor}, ${r.alpha * 0.7})`;
        ctx.strokeRect(-r.w / 2 + inset, -r.h / 2 + inset, r.w - inset * 2, r.h - inset * 2);

        // Corner lines (3D depth lines)
        ctx.strokeStyle = `hsla(${lineColor}, ${r.alpha * 0.6})`;
        ctx.beginPath();
        ctx.moveTo(-r.w / 2, -r.h / 2); ctx.lineTo(-r.w / 2 + inset, -r.h / 2 + inset);
        ctx.moveTo(r.w / 2, -r.h / 2); ctx.lineTo(r.w / 2 - inset, -r.h / 2 + inset);
        ctx.moveTo(r.w / 2, r.h / 2); ctx.lineTo(r.w / 2 - inset, r.h / 2 - inset);
        ctx.moveTo(-r.w / 2, r.h / 2); ctx.lineTo(-r.w / 2 + inset, r.h / 2 - inset);
        ctx.stroke();

        ctx.restore();

        // Move
        r.x += r.vx;
        r.y += r.vy;
        r.rotation += r.rotSpeed;

        // Wrap around
        if (r.x < -r.w) r.x = W + r.w;
        if (r.x > W + r.w) r.x = -r.w;
        if (r.y < -r.h) r.y = H + r.h;
        if (r.y > H + r.h) r.y = -r.h;
      });

      animId = requestAnimationFrame(draw);
    };

    draw();
    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener('resize', resize);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      className="absolute inset-0 w-full h-full pointer-events-none"
      style={{ zIndex: 1 }}
    />
  );
}

function HeroSlideshow() {
  const [current, setCurrent] = useState(1);

  useEffect(() => {
    // 5000ms = 5 seconds. (If you meant literally 0.5s, let me know!)
    const timer = setInterval(() => {
      setCurrent((c) => (c >= 4 ? 1 : c + 1));
    }, 5000);
    return () => clearInterval(timer);
  }, []);

  return (
    <div className="absolute inset-0 pointer-events-none" style={{ zIndex: 1 }}>
      {[1, 2, 3, 4].map((id) => (
        <div
          key={id}
          className={`absolute inset-0 transition-opacity duration-1000 bg-cover bg-center ${current === id ? 'opacity-100' : 'opacity-0'
            }`}
          style={{
            backgroundImage: `url('/images/imagehero-${id}.jpg')`,
          }}
        />
      ))}
      <div className="absolute inset-0 bg-background/80 dark:bg-background/60 transition-colors duration-500" />
    </div>
  );
}

export default function LandingPage() {
  const container = useRef(null);
  const heroTitleRef = useRef(null);
  const heroSubRef = useRef(null);
  const heroCaptionRef = useRef(null);
  const heroNameRef = useRef(null);
  const heroBtnsRef = useRef(null);
  const { isAdmin } = useAuth();

  const defaultServices = [
    { title: 'Photo Shoot', desc: 'Professional portrait and lifestyle sessions', price: 'From $300' },
    { title: 'Editing', desc: 'High-end retouching and color grading', price: 'From $100' },
    { title: 'Video Production', desc: 'Cinematic video shooting and editing', price: 'From $800' },
  ];

  const defaultPhotos = [
    '/images/featured-1.jpg',
    '/images/featured-2.jpg',
    '/images/featured-3.jpg',
    '/images/featured-4.jpg',
    '/images/featured-5.jpg',
  ];

  const [landingServices, setLandingServices] = useState(defaultServices);
  const [featuredPhotos, setFeaturedPhotos] = useState(defaultPhotos);

  // Modals
  const [editingPhotoIdx, setEditingPhotoIdx] = useState(null);
  const [photoFile, setPhotoFile] = useState(null);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [editingServiceIdx, setEditingServiceIdx] = useState(null);
  const [editServiceForm, setEditServiceForm] = useState(null);

  useEffect(() => {
    API.get('/settings/landingServices').then((res) => {
      if (res.data?.value?.length > 0) setLandingServices(res.data.value);
    }).catch(console.error);

    API.get('/settings/featuredPhotos').then((res) => {
      if (res.data?.value?.length > 0) setFeaturedPhotos(res.data.value);
    }).catch(console.error);
  }, []);

  const uploadAndSavePhoto = async () => {
    if (!photoFile || editingPhotoIdx === null) return;
    setUploadingPhoto(true);
    try {
      const formData = new FormData();
      formData.append('image', photoFile);
      const res = await API.post('/upload/image', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      const newPhotos = [...featuredPhotos];
      newPhotos[editingPhotoIdx] = `${BACKEND_URL}${res.data.url}`;
      await API.put('/settings/featuredPhotos', { value: newPhotos });
      setFeaturedPhotos(newPhotos);
      setEditingPhotoIdx(null);
      setPhotoFile(null);
    } catch (err) {
      alert('Failed to upload photo');
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleSaveService = async () => {
    const newServices = [...landingServices];
    newServices[editingServiceIdx] = editServiceForm;
    try {
      await API.put('/settings/landingServices', { value: newServices });
      setLandingServices(newServices);
      setEditingServiceIdx(null);
    } catch {
      alert('Failed to save service');
    }
  };

  // Hero entrance animation
  useGSAP(() => {
    const tl = gsap.timeline({ delay: 0.2 });

    tl.from(heroNameRef.current, {
      y: 30, opacity: 0, duration: 0.7, ease: 'power3.out',
    })
      .from(heroCaptionRef.current, {
        y: 20, opacity: 0, duration: 0.6, ease: 'power3.out',
      }, '-=0.3')
      .fromTo('.hero-char', {
        y: 100,
        opacity: 0,
        rotateX: -90,
      }, {
        y: 0,
        opacity: 1,
        rotateX: 0,
        duration: 1.2,
        ease: 'back.out(1.7)',
        stagger: 0.05,
        repeat: -1,
        yoyo: true,
        repeatDelay: 3,
      }, '-=0.2')
      .from(heroSubRef.current, {
        y: 20, opacity: 0, duration: 0.6, ease: 'power3.out',
      }, '-=0.4')
      .from(heroBtnsRef.current, {
        y: 20, opacity: 0, duration: 0.6, ease: 'power3.out',
      }, '-=0.3');
  }, { scope: container });

  // Scroll animations
  useGSAP(() => {
    const elements = gsap.utils.toArray(
      '#featured h2, #featured p, #featured .bg-card, #about h2, #about p, #about a, #services h2, #services p, #services .bg-background, #book-now h2, #book-now p, section.border-t h2, section.border-t p, section.border-t a'
    );

    elements.forEach((el) => {
      gsap.from(el, {
        scrollTrigger: {
          trigger: el,
          start: 'top 85%',
          toggleActions: 'play reverse play reverse',
        },
        y: 40,
        opacity: 0,
        duration: 0.8,
        ease: 'power3.out',
      });
    });

    // About Photo entrance animation
    gsap.from('.about-photo-container', {
      scrollTrigger: {
        trigger: '.about-photo-container',
        start: 'top 85%',
        toggleActions: 'play reverse play reverse',
      },
      scale: 0.85,
      rotation: 3,
      opacity: 0,
      duration: 1.2,
      ease: 'back.out(1.5)',
    });
  }, { scope: container });

  return (
    <div className="min-h-screen" ref={container}>
      {/* Hero Section */}
      <section
        id="hero"
        className="dark text-foreground bg-background relative min-h-screen flex items-center justify-center overflow-hidden"
        style={{
          background: 'radial-gradient(ellipse at center, hsl(var(--card)) 0%, hsl(var(--background)) 70%)',
        }}
      >
        {/* Slideshow Background */}
        <HeroSlideshow />

        {/* Static grid lines */}
        <div className="absolute inset-0 pointer-events-none" style={{ zIndex: 2 }}>
          <div className="absolute top-1/4 left-0 right-0 h-px bg-gradient-to-r from-transparent via-border to-transparent opacity-40" />
          <div className="absolute bottom-1/4 left-0 right-0 h-px bg-gradient-to-r from-transparent via-border to-transparent opacity-40" />
          <div className="absolute top-0 bottom-0 left-1/4 w-px bg-gradient-to-b from-transparent via-border to-transparent opacity-20" />
          <div className="absolute top-0 bottom-0 right-1/4 w-px bg-gradient-to-b from-transparent via-border to-transparent opacity-20" />
        </div>

        <div className="relative text-center px-6 pt-32 pb-24" style={{ zIndex: 3 }}>
          {/* Photographer name */}
          <p ref={heroNameRef} className="font-serif text-lg md:text-2xl font-light tracking-[0.25em] text-primary mb-2">
            Fasika Photography
          </p>

          {/* Subtitle label */}
          <p ref={heroCaptionRef} className="text-xs tracking-[0.4em] uppercase font-sans text-muted-foreground mb-8">
            Portfolio &amp; Collections
          </p>

          {/* Main heading with per-character GSAP */}
          <h1 className="font-serif text-6xl md:text-8xl font-light text-foreground leading-none mb-6">
            <span className="inline-block overflow-hidden pb-2" style={{ perspective: '400px' }}>
              {splitText('Capturing', 'hero-char')}
            </span>
            <br />
            <span className="italic text-primary inline-block overflow-hidden pb-2" style={{ perspective: '400px' }}>
              {splitText('Eternity', 'hero-char')}
            </span>
          </h1>

          <p ref={heroSubRef} className="font-sans text-sm text-muted-foreground max-w-md mx-auto leading-relaxed tracking-wider mb-10">
            A curated collection of moments frozen in time. Fine art photography that transcends the ordinary.
          </p>

          <div ref={heroBtnsRef} className="flex flex-col sm:flex-row gap-4 justify-center items-center">
            <Link
              to="/collections"
              id="view-collections-btn"
              className="px-10 py-3.5 bg-primary text-primary-foreground font-sans text-xs tracking-[0.2em] uppercase hover:bg-primary/90 transition-all duration-300 hover:scale-105 hover:shadow-lg hover:shadow-primary/20"
            >
              View Collections
            </Link>
            <a
              href="#about"
              className="px-10 py-3.5 border border-border text-muted-foreground font-sans text-xs tracking-[0.2em] uppercase hover:border-primary hover:text-primary transition-all duration-300 hover:scale-105 hover:shadow-lg"
            >
              About
            </a>
            <Link
              to="/booking"
              id="book-now-btn"
              className="px-10 py-3.5 bg-primary text-primary-foreground font-sans text-xs tracking-[0.2em] uppercase hover:bg-primary/90 transition-all duration-300 hover:scale-105 hover:shadow-lg hover:shadow-primary/20"
            >
              Book Now
            </Link>
          </div>
        </div>

        {/* No scroll indicator */}
      </section>

      {/* Featured Work Section */}
      <section id="featured" className="py-28 px-6 bg-[hsl(var(--primary)_/_0.03)] dark:bg-[hsl(var(--primary)_/_0.08)]">
        <div className="max-w-5xl mx-auto">
          <div className="text-center mb-16">
            <p className="text-xs tracking-[0.4em] uppercase font-sans text-primary mb-4">Selected Works</p>
            <h2 className="font-serif text-5xl md:text-6xl font-light text-foreground">Featured</h2>
          </div>

          {/* Featured Cohesive Rectangle Grid */}
          <div className="grid grid-cols-1 md:grid-cols-4 md:grid-rows-2 gap-3">
            {[
              { id: 1, classes: 'md:col-span-2 md:row-span-2 aspect-[4/3] md:aspect-auto' },
              { id: 2, classes: 'md:col-span-1 md:row-span-1 aspect-square md:aspect-auto' },
              { id: 3, classes: 'md:col-span-1 md:row-span-1 aspect-square md:aspect-auto' },
              { id: 4, classes: 'md:col-span-1 md:row-span-1 aspect-square md:aspect-auto' },
              { id: 5, classes: 'md:col-span-1 md:row-span-1 aspect-square md:aspect-auto' },
            ].map((item, idx) => (
              <div
                key={item.id}
                className={`${item.classes} w-full h-full bg-card border border-border overflow-hidden group relative min-h-[250px]`}
              >
                {isAdmin && (
                  <button
                    onClick={() => { setEditingPhotoIdx(idx); setPhotoFile(null); }}
                    className="absolute top-4 right-4 z-30 bg-background/90 text-primary p-2 text-xs font-sans uppercase tracking-widest border border-border hover:bg-primary/20 backdrop-blur"
                  >
                    Edit
                  </button>
                )}
                <img
                  src={featuredPhotos[idx]}
                  alt={`Selected Work ${item.id}`}
                  className="absolute inset-0 w-full h-full object-cover transition-transform duration-700 group-hover:scale-105 block z-10"
                  onError={(e) => {
                    e.currentTarget.style.display = 'none';
                    e.currentTarget.parentElement.querySelector('.fallback').style.display = 'flex';
                  }}
                />
                {/* Fallback pattern if image is missing */}
                <div className="fallback absolute inset-0 hidden flex-col items-center justify-center bg-gradient-to-br from-muted to-secondary" style={{ display: 'none' }}>
                  <div className="w-8 h-px bg-border mb-4" />
                  <div className="text-muted-foreground text-xs font-sans tracking-widest uppercase">Photo {item.id}</div>
                </div>
                <div className="absolute inset-0 bg-background/0 group-hover:bg-background/20 transition-all duration-500 pointer-events-none z-20" />
              </div>
            ))}
          </div>

          {/* Featured Photo Upload Dialog */}
          <Dialog open={editingPhotoIdx !== null} onOpenChange={(open) => { if (!open) { setEditingPhotoIdx(null); setPhotoFile(null); } }}>
            <DialogContent className="sm:max-w-[425px]">
              <DialogHeader>
                <DialogTitle>Change Featured Photo</DialogTitle>
                <DialogDescription>
                  Upload a new image from your device to replace featured photo #{editingPhotoIdx !== null ? editingPhotoIdx + 1 : ''}.
                </DialogDescription>
              </DialogHeader>
              <div className="py-4 space-y-4">
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => setPhotoFile(e.target.files[0])}
                  className="w-full text-sm font-sans text-muted-foreground file:mr-4 file:py-2 file:px-4 file:border file:border-border file:bg-secondary file:text-foreground file:text-xs file:cursor-pointer file:tracking-wider file:uppercase hover:file:bg-muted transition-all"
                />
                {photoFile && (
                  <p className="text-xs text-primary font-sans">{photoFile.name} selected</p>
                )}
              </div>
              <DialogFooter>
                <Button variant="outline" onClick={() => { setEditingPhotoIdx(null); setPhotoFile(null); }}>Cancel</Button>
                <Button onClick={uploadAndSavePhoto} disabled={!photoFile || uploadingPhoto}>
                  {uploadingPhoto ? 'Uploading...' : 'Upload & Save'}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>

          <div className="text-center mt-12">
            <Link
              to="/collections"
              className="inline-block text-xs tracking-[0.3em] uppercase font-sans text-primary border-b border-primary/40 pb-1 hover:border-primary transition-colors"
            >
              View All Collections →
            </Link>
          </div>
        </div>
      </section>

      {/* About Section */}
      <section id="about" className="py-28 px-6 bg-card border-y border-border relative overflow-hidden">
        {/* Animated 3D Background moved from Hero */}
        <div className="absolute inset-0 z-0 opacity-50 pointer-events-none">
          <AnimatedBackground />
        </div>

        <div className="max-w-5xl mx-auto grid md:grid-cols-2 gap-16 items-center relative z-10">
          <div>
            <p className="text-xs tracking-[0.4em] uppercase font-sans text-primary mb-6">The Photographer</p>
            <h2 className="font-serif text-5xl font-light text-foreground mb-6 leading-tight">
              Art Through
              <br />
              <span className="italic">The Lens</span>
            </h2>
            <p className="font-sans text-sm text-muted-foreground leading-relaxed tracking-wide mb-4">
              With over a decade of experience capturing the world's most fleeting moments, every frame tells a story that words cannot express.
            </p>
            <p className="font-sans text-sm text-muted-foreground leading-relaxed tracking-wide mb-8">
              Specializing in portrait, landscape, and fine art photography — each collection is a journey through light, shadow, and emotion.
            </p>
            <Link
              to="/about"
              className="inline-block text-xs tracking-[0.3em] uppercase font-sans text-primary border-b border-primary/40 pb-1 hover:border-primary transition-colors"
            >
              Read More →
            </Link>
          </div>
          <div className="flex justify-center md:justify-end about-photo-container">
            <div className="w-full max-w-sm aspect-[3/4] relative group overflow-hidden border border-border bg-muted">
              <img
                src="/images/featured-6.jpg"
                alt="Fasika Photography"
                className="w-full h-full object-cover grayscale group-hover:grayscale-0 transition-all duration-700 block absolute inset-0 z-10"
                onError={(e) => {
                  e.currentTarget.style.display = 'none';
                  e.currentTarget.parentElement.querySelector('.fallback').style.display = 'flex';
                }}
              />
              {/* Fallback if image is missing */}
              <div className="fallback absolute inset-0 hidden items-center justify-center bg-muted" style={{ display: 'none' }}>
                <div className="text-center">
                  <div className="w-12 h-12 border border-border rotate-45 mx-auto mb-4 flex items-center justify-center">
                    <div className="w-4 h-4 bg-primary/30 rotate-45" />
                  </div>
                  <p className="text-xs text-muted-foreground tracking-widest uppercase font-sans">Photographer</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Services Section */}
      <section
        id="services"
        className="py-16 px-6 relative bg-cover bg-center bg-no-repeat bg-fixed"
        style={{ backgroundImage: "url('/images/service1.jpg')" }}
      >
        {/* Subtle overlay to guarantee text legibility while keeping image visible */}
        <div className="absolute inset-0 bg-black/40 z-0" />
        <div className="max-w-7xl mx-auto relative z-10 flex flex-col items-center">
          <div className="text-center mb-16 max-w-2xl">
            <p className="text-xs tracking-[0.4em] uppercase font-sans text-primary mb-4 drop-shadow-[0_2px_4px_rgba(0,0,0,0.8)]">Services Available</p>
            <h2 className="font-serif text-5xl md:text-6xl font-light text-white drop-shadow-[0_2px_4px_rgba(0,0,0,0.8)]">What We Do</h2>
            <p className="font-sans text-sm text-white/90 max-w-md mx-auto mt-4 tracking-wide drop-shadow-[0_2px_4px_rgba(0,0,0,0.8)]">
              Professional photography and videography services tailored to your needs.
            </p>
          </div>

          <div className="grid md:grid-cols-3 gap-6 w-full">
            {landingServices.map((item, i) => (
              <div key={i} className="p-10 text-center transition-transform duration-300 hover:scale-105 relative group">
                {isAdmin && editingServiceIdx !== i && (
                  <button
                    onClick={() => { setEditingServiceIdx(i); setEditServiceForm({ ...item }); }}
                    className="absolute top-2 right-2 bg-background/90 text-primary p-1 px-2 text-[10px] font-sans uppercase tracking-widest border border-border opacity-0 group-hover:opacity-100 transition-opacity"
                  >
                    Edit
                  </button>
                )}
                {isAdmin && editingServiceIdx === i ? (
                  <div className="bg-background/95 p-4 border border-border flex flex-col gap-2 relative z-50">
                    <input type="text" value={editServiceForm.title} onChange={e => setEditServiceForm({ ...editServiceForm, title: e.target.value })} className="bg-transparent border-b border-border text-foreground px-2 py-1 font-serif text-center" placeholder="Title" />
                    <textarea value={editServiceForm.desc} onChange={e => setEditServiceForm({ ...editServiceForm, desc: e.target.value })} className="bg-transparent border border-border text-foreground px-2 py-1 font-sans text-xs text-center min-h-[60px]" placeholder="Description" />
                    <input type="text" value={editServiceForm.price} onChange={e => setEditServiceForm({ ...editServiceForm, price: e.target.value })} className="bg-transparent border-b border-border text-primary px-2 py-1 font-serif text-center" placeholder="Price" />
                    <div className="flex gap-2 justify-center mt-2">
                      <button onClick={() => setEditingServiceIdx(null)} className="text-[10px] uppercase tracking-widest px-2 py-1 border border-border hover:bg-muted text-foreground">Cancel</button>
                      <button onClick={handleSaveService} className="text-[10px] uppercase tracking-widest px-2 py-1 bg-primary text-primary-foreground hover:bg-primary/90">Save</button>
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="w-8 h-px bg-primary mx-auto mb-6 shadow-[0_2px_4px_rgba(0,0,0,0.8)]" />
                    <h3 className="font-serif text-2xl font-light text-white mb-3 drop-shadow-[0_2px_4px_rgba(0,0,0,0.8)]">{item.title}</h3>
                    <p className="text-xs font-sans text-white/90 tracking-wider mb-6 drop-shadow-[0_2px_4px_rgba(0,0,0,0.8)]">{item.desc}</p>
                    <p className="font-serif text-lg text-primary drop-shadow-[0_2px_4px_rgba(0,0,0,0.8)]">{item.price}</p>
                  </>
                )}
              </div>
            ))}
          </div>
        </div>
      </section>



      {/* Book Now & Contact Section */}
      <section className="py-24 px-6 text-center border-t border-border bg-card">
        <p className="text-xs tracking-[0.4em] uppercase font-sans text-primary mb-4">Explore Social Medias</p>
        <h2 className="font-serif text-5xl md:text-6xl font-light text-foreground mb-6">
          Connect & Book
        </h2>
        <p className="font-sans text-sm text-muted-foreground max-w-md mx-auto tracking-wide mb-10">
          Ready to commission a session or purchase a print? Follow our journey and let's create something timeless together.
        </p>

        <div className="flex justify-center gap-6 mb-10 relative z-20">
          <a href="#" className="text-muted-foreground hover:text-primary transition-colors">
            <svg className="w-6 h-6" fill="currentColor" viewBox="0 0 24 24"><path d="M24 4.557c-.883.392-1.832.656-2.828.775 1.017-.609 1.798-1.574 2.165-2.724-.951.564-2.005.974-3.127 1.195-.897-.957-2.178-1.555-3.594-1.555-3.179 0-5.515 2.966-4.797 6.045-4.091-.205-7.719-2.165-10.148-5.144-1.29 2.213-.669 5.108 1.523 6.574-.806-.026-1.566-.247-2.229-.616-.054 2.281 1.581 4.415 3.949 4.89-.693.188-1.452.232-2.224.084.626 1.956 2.444 3.379 4.6 3.419-2.07 1.623-4.678 2.348-7.29 2.04 2.179 1.397 4.768 2.212 7.548 2.212 9.142 0 14.307-7.721 13.995-14.646.962-.695 1.797-1.562 2.457-2.549z" /></svg>
          </a>
          <a href="#" className="text-muted-foreground hover:text-primary transition-colors">
            <svg className="w-6 h-6" fill="currentColor" viewBox="0 0 24 24"><path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163c0-3.403-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441.645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.44s-.644-1.44-1.439-1.44z" /></svg>
          </a>
          <a href="#" className="text-muted-foreground hover:text-primary transition-colors">
            <svg className="w-6 h-6" fill="currentColor" viewBox="0 0 24 24"><path d="M19.615 3.184c-3.604-.246-11.631-.245-15.23 0-3.897.266-4.356 2.62-4.385 8.816.029 6.185.484 8.549 4.385 8.816 3.6.245 11.626.246 15.23 0 3.897-.266 4.356-2.62 4.385-8.816-.029-6.185-.484-8.549-4.385-8.816zm-10.615 12.816v-8l8 3.993-8 4.007z" /></svg>
          </a>
        </div>

        <div className="flex flex-col sm:flex-row justify-center gap-6">
          <Link
            to="/booking"
            className="inline-block px-12 py-4 bg-primary text-primary-foreground font-sans text-xs tracking-[0.2em] uppercase hover:bg-primary/90 transition-all duration-300 hover:scale-105"
          >
            Book Now
          </Link>
          <Link
            to="/contact"
            className="inline-block px-12 py-4 border border-border text-foreground font-sans text-xs tracking-[0.2em] uppercase hover:border-primary hover:text-primary transition-all duration-300 hover:scale-105"
          >
            Contact the Studio
          </Link>
        </div>
      </section>
    </div>
  );
}
