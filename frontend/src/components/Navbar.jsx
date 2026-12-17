import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useState, useEffect, useRef } from 'react';
import { ThemeToggle } from './theme-toggle';
import API from '../lib/api';

export default function Navbar() {
  const { user, logout, isAdmin } = useAuth();
  const location = useLocation();
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [pendingCount, setPendingCount] = useState(0);
  const profileMenuRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (profileMenuRef.current && !profileMenuRef.current.contains(e.target)) {
        setProfileOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    const handleScroll = () => setScrolled(window.scrollY > 50);
    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  useEffect(() => {
    if (isAdmin && user) {
      const fetchPendingCount = async () => {
        try {
          const res = await API.get('/bookings');
          const pending = res.data.filter((b) => b.status === 'PENDING').length;
          setPendingCount(pending);
        } catch (err) {
          console.error('Navbar failed to fetch pending bookings count', err);
        }
      };

      fetchPendingCount();
      // Poll every 15 seconds to fetch new requests in background
      const interval = setInterval(fetchPendingCount, 15000);
      return () => clearInterval(interval);
    } else {
      setPendingCount(0);
    }
  }, [isAdmin, user]);

  const navLinks = [
    { label: 'Home', path: '/' },
    { label: 'Collections', path: '/collections' },
    { label: 'Services', path: '/services' },
  ];

  const isHome = location.pathname === '/';
  const logoClass = !scrolled && isHome
    ? 'text-white drop-shadow-[0_2px_4px_rgba(0,0,0,0.8)] hover:text-white/80'
    : 'text-primary hover:text-foreground';

  const linkClass = !scrolled && isHome
    ? 'text-white/90 drop-shadow-[0_2px_4px_rgba(0,0,0,0.8)] hover:text-white'
    : 'text-muted-foreground hover:text-foreground';

  const activeLinkClass = !scrolled && isHome
    ? 'text-primary font-bold drop-shadow-[0_2px_4px_rgba(0,0,0,0.8)]'
    : 'text-primary';

  const btnClass = !scrolled && isHome
    ? 'text-white drop-shadow-[0_2px_4px_rgba(0,0,0,0.8)] hover:text-white/80'
    : 'text-muted-foreground hover:text-primary';

  const menuIconClass = !scrolled && isHome
    ? 'bg-white shadow-[0_2px_4px_rgba(0,0,0,0.8)]'
    : 'bg-foreground';

  return (
    <nav
      className={`fixed top-0 left-0 right-0 z-50 transition-all duration-500 ${scrolled
        ? 'bg-background/95 backdrop-blur-md border-b border-border shadow-lg'
        : 'bg-transparent'
        }`}
    >
      <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between gap-8">
        {/* Logo */}
        <Link
          to="/"
          className={`font-serif text-2xl font-light tracking-widest transition-colors ${logoClass}`}
        >
          LENSE
        </Link>

        {/* Desktop Links */}
        <div className="hidden md:flex items-center gap-10">
          {navLinks.map((link) => (
            <Link
              key={link.path}
              to={link.path}
              className={`relative py-1 text-xs tracking-[0.2em] uppercase font-sans transition-colors ${location.pathname === link.path ? activeLinkClass : linkClass
                } after:absolute after:bottom-0 after:left-0 after:h-[1px] after:w-full after:origin-bottom-right after:scale-x-0 hover:after:origin-bottom-left hover:after:scale-x-100 after:transition-transform after:duration-300 after:ease-out after:bg-primary`}
            >
              {link.label}
            </Link>
          ))}
          {isAdmin && (
            <>
              <Link
                to="/admin"
                className={`relative py-1 text-xs tracking-[0.2em] uppercase font-sans transition-colors ${linkClass} after:absolute after:bottom-0 after:left-0 after:h-[1px] after:w-full after:origin-bottom-right after:scale-x-0 hover:after:origin-bottom-left hover:after:scale-x-100 after:transition-transform after:duration-300 after:ease-out after:bg-primary flex items-center gap-1`}
              >
                <span>Dashboard</span>
                {pendingCount > 0 && (
                  <span className="absolute -top-1.5 -right-3.5 flex h-4 w-4 items-center justify-center rounded-full bg-red-500 text-[9px] font-bold text-white shadow-xs">
                    {pendingCount}
                  </span>
                )}
              </Link>
              <Link
                to="/verify-payment"
                className={`relative py-1 text-xs tracking-[0.2em] uppercase font-sans transition-colors ${location.pathname === '/verify-payment' || location.pathname === '/admin/payments' ? activeLinkClass : linkClass} after:absolute after:bottom-0 after:left-0 after:h-[1px] after:w-full after:origin-bottom-right after:scale-x-0 hover:after:origin-bottom-left hover:after:scale-x-100 after:transition-transform after:duration-300 after:ease-out after:bg-primary`}
              >
                Payments
              </Link>
            </>
          )}
        </div>

        {/* Auth Buttons */}
        <div className="hidden md:flex items-center gap-4">
          <ThemeToggle className={btnClass} />
          {user ? (
            <div className="flex items-center gap-3">
              {/* Avatar circle */}
              <div ref={profileMenuRef} className="group relative">
                <button
                  type="button"
                  onClick={() => setProfileOpen((prev) => !prev)}
                  aria-expanded={profileOpen}
                  aria-label="Open profile menu"
                  className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-semibold uppercase cursor-pointer ring-2 transition-all duration-300 ${!scrolled && isHome
                    ? 'bg-white/20 text-white ring-white/60 hover:ring-white'
                    : 'bg-primary/10 text-primary ring-primary/40 hover:ring-primary'
                    }`}
                  title={user.name || user.email}
                >
                  {(user.name || user.email || 'U').charAt(0).toUpperCase()}
                </button>
                {/* Dropdown on click or hover (pt-2 bridges gap so hover doesn't drop) */}
                <div
                  className={`absolute right-0 top-full pt-2 w-48 z-50 transition-all duration-200 ${
                    profileOpen
                      ? 'opacity-100 pointer-events-auto translate-y-0'
                      : 'opacity-0 pointer-events-none translate-y-1 group-hover:opacity-100 group-hover:pointer-events-auto group-hover:translate-y-0'
                  }`}
                >
                  <div className="bg-card border border-border shadow-xl">
                    <div className="px-4 py-3 border-b border-border">
                      <p className="text-xs font-medium text-foreground truncate">{user.name || 'User'}</p>
                      <p className="text-[10px] text-muted-foreground truncate">{user.email}</p>
                    </div>
                    {isAdmin && (
                      <Link
                        to="/account"
                        onClick={() => setProfileOpen(false)}
                        className="block w-full text-left px-4 py-2.5 text-xs tracking-[0.15em] uppercase font-sans text-muted-foreground hover:text-primary hover:bg-primary/5 transition-colors border-b border-border"
                      >
                        Account
                      </Link>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setProfileOpen(false);
                        logout();
                      }}
                      id="logout-btn"
                      className="w-full text-left px-4 py-2.5 text-xs tracking-[0.15em] uppercase font-sans text-muted-foreground hover:text-primary hover:bg-primary/5 transition-colors"
                    >
                      Sign Out
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <Link
              to="/login"
              id="login-nav-btn"
              className="text-xs tracking-[0.2em] uppercase font-sans px-5 py-2 border border-primary text-primary hover:bg-primary hover:text-primary-foreground transition-all duration-300 hover:shadow-lg hover:shadow-primary/20 hover:-translate-y-0.5"
            >
              Login
            </Link>
          )}
        </div>

        {/* Mobile Menu Toggle */}
        <button
          id="mobile-menu-btn"
          className={`md:hidden ${!scrolled && isHome ? 'text-white' : 'text-foreground'}`}
          onClick={() => setMenuOpen(!menuOpen)}
        >
          <div className="flex flex-col gap-1.5">
            <span className={`block h-px w-6 transition-all ${menuIconClass} ${menuOpen ? 'rotate-45 translate-y-2' : ''}`} />
            <span className={`block h-px w-6 transition-all ${menuIconClass} ${menuOpen ? 'opacity-0' : ''}`} />
            <span className={`block h-px w-6 transition-all ${menuIconClass} ${menuOpen ? '-rotate-45 -translate-y-2' : ''}`} />
          </div>
        </button>
      </div>

      {/* Mobile Menu */}
      {menuOpen && (
        <div className="md:hidden bg-background/98 border-b border-border px-6 pb-6 flex flex-col gap-5 animate-fade-in">
          {navLinks.map((link) => (
            <Link
              key={link.path}
              to={link.path}
              onClick={() => setMenuOpen(false)}
              className="text-xs tracking-[0.2em] uppercase font-sans text-muted-foreground hover:text-primary transition-colors"
            >
              {link.label}
            </Link>
          ))}
          {isAdmin && (
            <>
              <Link
                to="/admin"
                onClick={() => setMenuOpen(false)}
                className="relative text-xs tracking-[0.2em] uppercase font-sans text-muted-foreground hover:text-primary transition-colors flex items-center gap-1.5"
              >
                <span>Dashboard</span>
                {pendingCount > 0 && (
                  <span className="flex h-4 w-4 items-center justify-center rounded-full bg-red-500 text-[9px] font-bold text-white shadow-xs">
                    {pendingCount}
                  </span>
                )}
              </Link>
              <Link
                to="/verify-payment"
                onClick={() => setMenuOpen(false)}
                className="text-xs tracking-[0.2em] uppercase font-sans text-muted-foreground hover:text-primary transition-colors"
              >
                Payments
              </Link>
            </>
          )}
          {user ? (
            <div className="flex items-center gap-3">
              <div className="w-7 h-7 rounded-full bg-primary/10 text-primary ring-1 ring-primary/40 flex items-center justify-center text-xs font-semibold uppercase">
                {(user.name || user.email).charAt(0).toUpperCase()}
              </div>
              <div>
                <p className="text-xs font-medium text-foreground">{user.name || user.email}</p>
                <div className="flex gap-3">
                  {isAdmin && (
                    <Link to="/account" onClick={() => setMenuOpen(false)} className="text-[10px] tracking-[0.15em] uppercase font-sans text-primary hover:text-primary/70 transition-colors">
                      Account
                    </Link>
                  )}
                  <button onClick={() => { logout(); setMenuOpen(false); }} className="text-[10px] tracking-[0.15em] uppercase font-sans text-muted-foreground hover:text-primary transition-colors">
                    Sign Out
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <Link to="/login" onClick={() => setMenuOpen(false)} className="text-xs tracking-[0.2em] uppercase font-sans text-primary">
              Login
            </Link>
          )}
          <div className="pt-2 border-t border-border flex items-center justify-between">
            <span className="text-xs tracking-[0.2em] uppercase font-sans text-muted-foreground">Theme</span>
            <ThemeToggle />
          </div>
        </div>
      )}
    </nav>
  );
}
