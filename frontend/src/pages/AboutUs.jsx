import { useEffect, useRef } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useGSAP } from '@gsap/react';

gsap.registerPlugin(ScrollTrigger);

export default function AboutUs() {
  const container = useRef(null);

  useGSAP(() => {
    // Hero text fade in
    gsap.from('.about-hero-title', {
      y: 50,
      opacity: 0,
      duration: 1,
      ease: 'power3.out',
      delay: 0.2
    });

    // Content sections slide in from right to left
    const sections = gsap.utils.toArray('.about-section');
    sections.forEach((section) => {
      gsap.from(section, {
        scrollTrigger: {
          trigger: section,
          start: 'top 95%',
          toggleActions: 'play reverse play reverse'
        },
        x: 100,
        opacity: 0,
        duration: 1,
        ease: 'power3.out'
      });
    });

    // Images fade in and scale up slightly
    const images = gsap.utils.toArray('.about-image');
    images.forEach((img) => {
      gsap.from(img, {
        scrollTrigger: {
          trigger: img,
          start: 'top 95%',
          toggleActions: 'play reverse play reverse'
        },
        scale: 0.9,
        opacity: 0,
        rotation: -2,
        duration: 1.2,
        ease: 'power2.out'
      });
    });
  }, { scope: container });

  return (
    <div className="min-h-screen bg-background text-foreground pt-32 pb-24" ref={container}>
      <div className="max-w-4xl mx-auto px-6">
        <div className="text-center mb-20 about-hero-title">
          <p className="text-xs tracking-[0.4em] uppercase font-sans text-primary mb-4">Our Story</p>
          <h1 className="font-serif text-5xl md:text-7xl font-light mb-6">About Us</h1>
        </div>

        <div className="space-y-24">
          <div className="about-section flex flex-col md:flex-row gap-10 items-center">
            <div className="flex-1">
              <h2 className="font-serif text-3xl mb-4 text-primary">The Beginning</h2>
              <p className="font-sans text-muted-foreground leading-relaxed tracking-wide text-sm">
                Photography has always been more than just a profession for us; it is a profound passion. 
                Our journey began with a simple desire to capture the world's hidden beauty. Over the years, 
                we have honed our skills, turning fleeting moments into timeless pieces of art.
              </p>
            </div>
            <div className="flex-1">
              <img src="/images/about1.jpg" alt="About 1" className="about-image w-full h-auto object-cover rounded-sm shadow-xl" />
            </div>
          </div>

          <div className="about-section flex flex-col md:flex-row-reverse gap-10 items-center">
            <div className="flex-1">
              <h2 className="font-serif text-3xl mb-4 text-primary">Our Philosophy</h2>
              <p className="font-sans text-muted-foreground leading-relaxed tracking-wide text-sm">
                We believe that every picture tells a unique story. It is our goal to capture the essence of 
                our subjects, highlighting their genuine emotions and connections. We strive for authenticity, 
                eschewing staged perfection for raw, beautiful reality.
              </p>
            </div>
            <div className="flex-1">
              <img src="/images/about2.jpg" alt="About 2" className="about-image w-full h-auto object-cover rounded-sm shadow-xl" />
            </div>
          </div>

          <div className="about-section flex flex-col md:flex-row gap-10 items-center">
            <div className="flex-1">
              <h2 className="font-serif text-3xl mb-4 text-primary">The Experience</h2>
              <p className="font-sans text-muted-foreground leading-relaxed tracking-wide text-sm">
                When you work with us, you are not just getting a photographer; you are gaining a dedicated 
                partner who is invested in your vision. We collaborate closely with our clients to ensure that 
                their stories are told authentically and beautifully. Let us help you capture your eternity.
              </p>
            </div>
            <div className="flex-1">
              <img src="/images/about3.jpg" alt="About 3" className="about-image w-full h-auto object-cover rounded-sm shadow-xl" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
