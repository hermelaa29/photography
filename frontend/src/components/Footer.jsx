export default function Footer() {
  return (
    <footer className="border-t border-border mt-24 py-12 px-6">
      <div className="max-w-7xl mx-auto flex flex-col md:flex-row items-center justify-between gap-6">
        <div>
          <p className="font-serif text-2xl font-light tracking-widest text-primary">LENSE</p>
          <p className="text-xs text-muted-foreground tracking-widest mt-1 font-sans uppercase">Photography Portfolio</p>
        </div>
        <p className="text-xs text-muted-foreground font-sans tracking-wider">
          &copy; {new Date().getFullYear()} All rights reserved.
        </p>
      </div>
    </footer>
  );
}
