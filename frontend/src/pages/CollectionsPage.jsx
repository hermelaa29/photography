import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import API from '../lib/api';
import { useAuth } from '../context/AuthContext';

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
    ? `http://localhost:5000${collection.coverImage}`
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
  const [activePhotoIndex, setActivePhotoIndex] = useState(null);
  const photos = collection.photos || [];
  const requiresUnlock = collection.isPaid && !isAdmin;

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
            <div className={`columns-1 sm:columns-2 lg:columns-3 gap-3 space-y-3 animate-slide-up ${requiresUnlock ? 'blur-xl select-none pointer-events-none opacity-40' : ''}`}>
              {photos.map((photo, index) => (
                <PhotoItem key={photo.id} photo={photo} onClick={() => setActivePhotoIndex(index)} />
              ))}
            </div>

            {requiresUnlock && (
              <div className="absolute inset-0 flex items-start justify-center pt-32 z-20">
                <div className="bg-card/90 backdrop-blur-md border border-border p-10 max-w-md text-center shadow-2xl">
                  <div className="w-16 h-16 rounded-full bg-primary/10 flex items-center justify-center mx-auto mb-6">
                    <svg xmlns="http://www.w3.org/2000/svg" className="h-8 w-8 text-primary" viewBox="0 0 20 20" fill="currentColor">
                      <path fillRule="evenodd" d="M5 9V7a5 5 0 0110 0v2a2 2 0 012 2v5a2 2 0 01-2 2H5a2 2 0 01-2-2v-5a2 2 0 012-2zm8-2v2H7V7a3 3 0 016 0z" clipRule="evenodd" />
                    </svg>
                  </div>
                  <h2 className="font-serif text-2xl font-light mb-4">Premium Content</h2>
                  <p className="text-sm font-sans text-muted-foreground tracking-wide mb-8">
                    This collection is reserved for the client. Please contact the studio to request access.
                  </p>
                  <Link to="/contact" className="inline-block px-8 py-3 bg-primary text-primary-foreground font-sans text-xs tracking-[0.2em] uppercase hover:bg-primary/90 transition-colors pointer-events-auto">
                    Contact Studio
                  </Link>
                </div>
              </div>
            )}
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

          <img
            src={`http://localhost:5000${photos[activePhotoIndex].url}`}
            alt={photos[activePhotoIndex].title || 'Photo'}
            className="max-h-[90vh] max-w-[80vw] object-contain shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          />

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
    </div>
  );
}

function PhotoItem({ photo, onClick }) {
  const url = `http://localhost:5000${photo.url}`;

  return (
    <div
      className="break-inside-avoid mb-3 group cursor-pointer overflow-hidden border border-border hover:border-primary transition-all duration-500"
      onClick={onClick}
    >
      <img
        src={url}
        alt={photo.title || 'Photo'}
        className="w-full object-cover group-hover:scale-105 transition-transform duration-700"
        loading="lazy"
      />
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
