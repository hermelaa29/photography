import { useRef } from 'react';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';

export default function ContactPage() {
  const container = useRef(null);

  useGSAP(() => {
    gsap.from('.contact-content > *', {
      y: 30,
      opacity: 0,
      duration: 0.8,
      stagger: 0.15,
      ease: 'power3.out',
    });
  }, { scope: container });

  return (
    <div className="min-h-screen bg-background text-foreground pt-32 pb-24" ref={container}>
      <div className="max-w-5xl mx-auto px-6 contact-content">
        <div className="text-center mb-16">
          <p className="text-xs tracking-[0.4em] uppercase font-sans text-primary mb-4">Get In Touch</p>
          <h1 className="font-serif text-5xl md:text-7xl font-light mb-6">Contact Us</h1>
          <p className="font-sans text-muted-foreground max-w-2xl mx-auto tracking-wide">
            Whether you are looking to book a session, purchase a print, or simply say hello, we'd love to hear from you.
          </p>
        </div>

        <div className="grid md:grid-cols-2 gap-16">
          {/* Contact Info */}
          <div>
            <h2 className="font-serif text-3xl font-light mb-6">Studio Information</h2>
            <div className="space-y-8">
              <div>
                <h3 className="text-xs tracking-[0.2em] uppercase font-sans text-muted-foreground mb-2">Location</h3>
                <p className="font-sans text-sm">123 Creative Studio Ave, Suite 100<br/>New York, NY 10001</p>
              </div>
              <div>
                <h3 className="text-xs tracking-[0.2em] uppercase font-sans text-muted-foreground mb-2">Email</h3>
                <p className="font-sans text-sm">contact@lense.studio</p>
              </div>
              <div>
                <h3 className="text-xs tracking-[0.2em] uppercase font-sans text-muted-foreground mb-2">Phone</h3>
                <p className="font-sans text-sm">+1 (555) 123-4567</p>
              </div>
              <div>
                <h3 className="text-xs tracking-[0.2em] uppercase font-sans text-muted-foreground mb-2">Socials</h3>
                <div className="flex gap-4">
                  <a href="#" className="text-foreground hover:text-primary transition-colors">Instagram</a>
                  <a href="#" className="text-foreground hover:text-primary transition-colors">Twitter</a>
                  <a href="#" className="text-foreground hover:text-primary transition-colors">Facebook</a>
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
