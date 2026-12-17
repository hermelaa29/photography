import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import API, { BACKEND_URL } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';

export default function CollectionsPage() {
  const { isAdmin } = useAuth();
  const [collections, setCollections] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [selectedCollection, setSelectedCollection] = useState(null);

  useEffect(() => {
    API.get('/collections')
      .then((res) => setCollections(res.data))
      .catch(() => setError('Failed to load collections.'))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <LoadingState />;
  if (error) return <ErrorState message={error} />;

  if (selectedCollection) {
    return (
      <CollectionDetail
        collection={selectedCollection}
        isAdmin={isAdmin}
        onBack={() => setSelectedCollection(null)}
      />
    );
  }

  return (
    <div className="min-h-screen pt-28 pb-20 px-6">
      <div className="max-w-7xl mx-auto">
        {/* Header */}
        <div className="text-center mb-16 animate-fade-in">
          <p className="text-xs tracking-[0.4em] uppercase font-sans text-primary mb-4">Browse</p>
          <h1 className="font-serif text-6xl md:text-7xl font-light text-foreground">Collections</h1>
          <div className="w-12 h-px bg-primary mx-auto mt-6" />
        </div>

        {collections.length === 0 ? (
          <div className="text-center py-24">
            <div className="w-12 h-12 border border-border rotate-45 mx-auto mb-6 flex items-center justify-center">
              <div className="w-4 h-4 bg-muted rotate-45" />
            </div>
            <p className="font-serif text-2xl text-muted-foreground">No collections yet</p>
            <p className="text-xs text-muted-foreground font-sans tracking-wider mt-2">Check back soon</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 animate-slide-up">
            {collections.map((collection) => (
              <CollectionCard
                key={collection.id}
                collection={collection}
                onClick={() => {
                  console.log("Collection clicked:", collection.name);
                  setSelectedCollection(collection);
                }}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function CollectionCard({ collection, onClick }) {
  const coverUrl = collection.coverImage
    ? `${BACKEND_URL}${collection.coverImage}`
    : null;

  return (
    <button
      type="button"
      id={`collection-card-${collection.id}`}
      onClick={onClick}
      className="group text-left w-full bg-card border border-border hover:border-primary transition-all duration-500 overflow-hidden"
    >
      {/* Cover Image */}
      <div className="aspect-[4/3] overflow-hidden relative bg-muted">
        {coverUrl ? (
          <img
            src={coverUrl}
            alt={collection.name}
            className={`w-full h-full object-cover transition-transform duration-700 ${collection.isPaid ? 'blur-md hover:scale-105' : 'group-hover:scale-105'}`}
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-muted to-secondary">
            <div className="text-center">
              <div className="w-8 h-8 border border-border rotate-45 mx-auto mb-3 flex items-center justify-center">
                <div className="w-2.5 h-2.5 bg-primary/40 rotate-45" />
              </div>
              <p className="text-xs text-muted-foreground font-sans tracking-widest uppercase">No Cover</p>
            </div>
          </div>
        )}
        {/* Overlay */}
        <div className="absolute inset-0 bg-background/0 group-hover:bg-background/20 transition-all duration-500" />

        {collection.isPaid && (
          <div className="absolute inset-0 flex flex-col items-center justify-center z-20">
            <div className="w-10 h-10 rounded-full bg-background/80 backdrop-blur border border-border flex items-center justify-center mb-2">
              <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 text-primary" viewBox="0 0 20 20" fill="currentColor">
                <path fillRule="evenodd" d="M5 9V7a5 5 0 0110 0v2a2 2 0 012 2v5a2 2 0 01-2 2H5a2 2 0 01-2-2v-5a2 2 0 012-2zm8-2v2H7V7a3 3 0 016 0z" clipRule="evenodd" />
              </svg>
            </div>
          </div>
        )}

        <div className="absolute bottom-3 right-3 px-2 py-1 bg-background/80 backdrop-blur-sm text-xs font-sans text-muted-foreground tracking-wider opacity-0 group-hover:opacity-100 transition-all duration-300">
          {collection._count?.photos ?? collection.photos?.length ?? 0} photos
        </div>
      </div>

      {/* Info */}
      <div className="p-5">
        <h3 className="flex items-center gap-2 font-serif text-xl font-light text-foreground group-hover:text-primary transition-colors">
          {collection.name}
          {collection.isPaid && <span className="text-[10px] bg-primary/10 text-primary border border-primary/20 px-1.5 py-0.5 rounded font-sans uppercase tracking-widest leading-none">Premium</span>}
        </h3>
        {collection.description && (
          <p className="text-xs text-muted-foreground font-sans tracking-wide mt-1.5 line-clamp-2">
            {collection.description}
          </p>
        )}
        <div className="flex items-center justify-between mt-4">
          <span className="text-xs text-muted-foreground font-sans tracking-widest uppercase">
            View Gallery →
          </span>
          <span className="text-xs text-muted-foreground font-sans">
            {new Date(collection.createdAt).toLocaleDateString('en-US', { month: 'short', year: 'numeric' })}
          </span>
        </div>
      </div>
    </button>
  );
}

function CollectionDetail({ collection, isAdmin, onBack }) {
  const navigate = useNavigate();
  const [activePhotoIndex, setActivePhotoIndex] = useState(null);
  const [showPaymentDialog, setShowPaymentDialog] = useState(false);
  const [isUnlocked, setIsUnlocked] = useState(false);
  const photos = collection.photos || [];
  const requiresUnlock = collection.isPaid && !isAdmin && !isUnlocked;

  useEffect(() => {
    if (!collection.isPaid || isAdmin) {
      return;
    }
    const token = localStorage.getItem(`unlocked_collection_${collection.id}`);
    if (!token) {
      return;
    }
    let active = true;
    API.get(`/payments/unlock-check?collectionId=${collection.id}&token=${encodeURIComponent(token)}`)
      .then((res) => {
        if (active) setIsUnlocked(Boolean(res.data?.unlocked));
      })
      .catch(() => {
        if (active) setIsUnlocked(false);
      });
    return () => {
      active = false;
    };
  }, [collection.id, collection.isPaid, isAdmin]);

  const handlePremiumDownloadClick = (e) => {
    e.preventDefault();
    if (requiresUnlock) {
      setShowPaymentDialog(true);
    } else {
      window.open(`${BACKEND_URL}/api/collections/${collection.id}/download`, '_blank');
    }
  };

  return (
    <div className="min-h-screen pt-28 pb-20 px-6">
      <div className="max-w-7xl mx-auto">
        {/* Back Button */}
        <button
          id="back-to-collections"
          onClick={onBack}
          className="flex items-center gap-2 text-xs tracking-[0.2em] uppercase font-sans text-muted-foreground hover:text-primary transition-colors mb-12"
        >
          ← Back to Collections
        </button>

        {/* Header */}
        <div className="mb-12 animate-fade-in relative z-10">
          <div className="flex items-center justify-between flex-wrap gap-4">
            <div>
              <p className="text-xs tracking-[0.4em] uppercase font-sans text-primary mb-3">
                {collection.isPaid ? 'Premium Collection' : 'Collection'}
              </p>
              <h1 className="font-serif text-5xl md:text-6xl font-light text-foreground flex items-center gap-4">
                {collection.name}
                {collection.isPaid && (
                  <svg xmlns="http://www.w3.org/2000/svg" className="h-8 w-8 text-primary opacity-60" viewBox="0 0 20 20" fill="currentColor">
                    <path fillRule="evenodd" d="M5 9V7a5 5 0 0110 0v2a2 2 0 012 2v5a2 2 0 01-2 2H5a2 2 0 01-2-2v-5a2 2 0 012-2zm8-2v2H7V7a3 3 0 016 0z" clipRule="evenodd" />
                  </svg>
                )}
              </h1>
            </div>
            {photos.length > 0 && (
              <button
                onClick={handlePremiumDownloadClick}
                className="bg-primary hover:bg-primary/90 text-primary-foreground px-6 py-3 font-sans text-xs tracking-widest uppercase transition-colors inline-flex items-center gap-2"
              >
                <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                </svg>
                Download Folder
              </button>
            )}
          </div>
          {collection.description && (
            <p className="font-sans text-sm text-muted-foreground mt-4 max-w-xl tracking-wide leading-relaxed">
              {collection.description}
            </p>
          )}
          <div className="w-12 h-px bg-primary mt-6" />
        </div>

        {/* Photo Grid */}
        {photos.length === 0 ? (
          <div className="text-center py-24">
            <p className="font-serif text-2xl text-muted-foreground">No photos in this collection yet</p>
          </div>
        ) : (
          <div className="relative">
            <div className="columns-1 sm:columns-2 lg:columns-3 gap-3 space-y-3 animate-slide-up">
              {photos.map((photo, index) => (
                <PhotoItem
                  key={photo.id}
                  photo={photo}
                  onClick={() => setActivePhotoIndex(index)}
                  requiresUnlock={requiresUnlock}
                  onPaymentClick={handlePremiumDownloadClick}
                />
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Lightbox */}
      {activePhotoIndex !== null && (
        <div
          className="fixed inset-0 z-50 bg-background/95 backdrop-blur-lg flex items-center justify-between px-6"
          onClick={() => setActivePhotoIndex(null)}
        >
          <button
            className="text-muted-foreground hover:text-foreground p-4 bg-background/50 rounded-full z-10 backdrop-blur-md transition"
            onClick={(e) => {
              e.stopPropagation();
              setActivePhotoIndex((prev) => (prev - 1 + photos.length) % photos.length);
            }}
          >
            <svg xmlns="http://www.w3.org/2000/svg" className="h-8 w-8" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M15 19l-7-7 7-7" />
            </svg>
          </button>

          <div className="relative">
            <img
              key={activePhotoIndex}
              src={`${BACKEND_URL}${photos[activePhotoIndex].url}`}
              alt={photos[activePhotoIndex].title || 'Photo'}
              className={`max-h-[90vh] max-w-[80vw] object-contain shadow-2xl animate-classic-slide-fade ${requiresUnlock ? 'select-none pointer-events-none' : ''}`}
              onClick={(e) => e.stopPropagation()}
              onContextMenu={(e) => { if (requiresUnlock) e.preventDefault(); }}
              draggable={!requiresUnlock}
            />

            {requiresUnlock && (
              <div className="absolute inset-0 pointer-events-none flex items-center justify-center z-10" onClick={(e) => e.stopPropagation()}>
                <p className="text-white/30 font-serif font-black tracking-[0.4em] uppercase text-4xl sm:text-6xl md:text-8xl transform -rotate-45" style={{ textShadow: '2px 2px 8px rgba(0,0,0,0.8)' }}>
                  PREMIUM
                </p>
              </div>
            )}
          </div>

          <button
            className="text-muted-foreground hover:text-foreground p-4 bg-background/50 rounded-full z-10 backdrop-blur-md transition"
            onClick={(e) => {
              e.stopPropagation();
              setActivePhotoIndex((prev) => (prev + 1) % photos.length);
            }}
          >
            <svg xmlns="http://www.w3.org/2000/svg" className="h-8 w-8" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 5l7 7-7 7" />
            </svg>
          </button>

          <button
            className="absolute top-6 right-24 text-muted-foreground hover:text-foreground text-xs uppercase font-sans z-10 flex items-center gap-1 bg-background/50 backdrop-blur-md px-3 py-1.5 rounded-sm"
            onClick={(e) => {
              e.stopPropagation();
              if (requiresUnlock) {
                setActivePhotoIndex(null);
                setShowPaymentDialog(true);
                return;
              }
              const url = `${BACKEND_URL}${photos[activePhotoIndex].url}`;
              fetch(url)
                .then(res => res.blob())
                .then(blob => {
                  const link = document.createElement("a");
                  link.href = URL.createObjectURL(blob);
                  link.download = photos[activePhotoIndex].title || url.split('/').pop() || 'photo.jpg';
                  link.click();
                })
                .catch(console.error);
            }}
            title="Download"
          >
            <svg xmlns="http://www.w3.org/2000/svg" className="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
            </svg>
            Download
          </button>

          <button
            className="absolute top-6 right-6 text-muted-foreground hover:text-foreground text-xs tracking-widest uppercase font-sans z-10"
            onClick={(e) => {
              e.stopPropagation();
              setActivePhotoIndex(null);
            }}
          >
            Close ✕
          </button>
        </div>
      )}

      {/* Payment Dialog */}
      <Dialog open={showPaymentDialog} onOpenChange={setShowPaymentDialog}>
        <DialogContent className="sm:max-w-[425px]">
          <DialogHeader>
            <DialogTitle className="font-serif text-2xl font-light">Premium Collection</DialogTitle>
            <DialogDescription className="font-sans">
              First pay to download or view the high-quality files from this collection.
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col items-center justify-center py-6 gap-4">
            <svg xmlns="http://www.w3.org/2000/svg" className="h-12 w-12 text-primary opacity-80" viewBox="0 0 20 20" fill="currentColor">
              <path fillRule="evenodd" d="M5 9V7a5 5 0 0110 0v2a2 2 0 012 2v5a2 2 0 01-2 2H5a2 2 0 01-2-2v-5a2 2 0 012-2zm8-2v2H7V7a3 3 0 016 0z" clipRule="evenodd" />
            </svg>
            <p className="text-sm text-foreground/80 text-center px-4">
              Unlock access to the entire <strong>{collection.name}</strong> gallery instantly
              {collection.price ? ` (${Number(collection.price).toFixed(2)} ETB)` : ''}.
            </p>
          </div>
          <DialogFooter className="sm:justify-center">
            <Button
              type="button"
              className="w-full bg-primary hover:bg-primary/90 text-primary-foreground font-sans uppercase tracking-[0.2em] text-xs py-5"
              onClick={() => {
                setShowPaymentDialog(false);
                const amountParam = collection.price ? `&amount=${encodeURIComponent(collection.price)}` : '';
                navigate(`/verify-payment?collectionId=${collection.id}${amountParam}`);
              }}
            >
              Verify Payment via Bank / Mobile Money
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function PhotoItem({ photo, onClick, requiresUnlock, onPaymentClick }) {
  const url = `${BACKEND_URL}${photo.url}`;

  const handleDownload = (e) => {
    e.stopPropagation();
    if (requiresUnlock && onPaymentClick) {
      onPaymentClick(e);
      return;
    }
    fetch(url)
      .then(response => response.blob())
      .then(blob => {
        const link = document.createElement("a");
        link.href = URL.createObjectURL(blob);
        link.download = photo.title || photo.url.split('/').pop() || 'photo.jpg';
        link.click();
      })
      .catch(console.error);
  };

  return (
    <div
      className="break-inside-avoid mb-3 group cursor-pointer overflow-hidden relative border border-border hover:border-primary transition-all duration-500"
      onClick={onClick}
      onContextMenu={(e) => { if (requiresUnlock) e.preventDefault(); }}
    >
      <img
        src={url}
        alt={photo.title || 'Photo'}
        className={`w-full object-cover group-hover:scale-105 transition-transform duration-700 ${requiresUnlock ? 'select-none pointer-events-none' : ''}`}
        loading="lazy"
        onContextMenu={(e) => { if (requiresUnlock) e.preventDefault(); }}
        draggable={!requiresUnlock}
      />
      {requiresUnlock && (
        <div className="absolute inset-0 pointer-events-none flex items-center justify-center bg-background/10 z-0">
          <p className="text-foreground/40 font-serif font-black tracking-[0.3em] uppercase text-xl sm:text-2xl transform -rotate-45" style={{ textShadow: '1px 1px 3px rgba(0,0,0,0.5)' }}>
            PREMIUM
          </p>
        </div>
      )}
      <button
        onClick={handleDownload}
        className="absolute bottom-3 right-3 bg-background/80 backdrop-blur-sm p-2 rounded-full opacity-0 group-hover:opacity-100 transition-opacity text-foreground hover:bg-background z-10"
        title="Download Photo"
      >
        <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
        </svg>
      </button>
    </div>
  );
}

function LoadingState() {
  return (
    <div className="min-h-screen pt-28 flex items-center justify-center">
      <div className="text-center">
        <div className="w-8 h-8 border border-primary rotate-45 mx-auto animate-spin mb-4" />
        <p className="text-xs text-muted-foreground tracking-widest uppercase font-sans">Loading</p>
      </div>
    </div>
  );
}

function ErrorState({ message }) {
  return (
    <div className="min-h-screen pt-28 flex items-center justify-center">
      <div className="text-center">
        <p className="font-serif text-2xl text-muted-foreground mb-2">Something went wrong</p>
        <p className="text-xs text-muted-foreground font-sans tracking-wider">{message}</p>
      </div>
    </div>
  );
}
