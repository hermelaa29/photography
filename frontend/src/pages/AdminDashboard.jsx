import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import API, { BACKEND_URL } from '../lib/api';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, DropdownMenuLabel, DropdownMenuSeparator } from '@/components/ui/dropdown-menu';
import { Dialog, DialogContent, DialogTrigger, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

export default function AdminDashboard() {
  const { isAdmin, user } = useAuth();
  const navigate = useNavigate();

  const [collections, setCollections] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [verifications, setVerifications] = useState([]);
  const [verificationsWarning, setVerificationsWarning] = useState('');
  const [services, setServices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('collections');

  // Create collection form
  const [newCollection, setNewCollection] = useState({ name: '', description: '', isPaid: false, price: '' });
  const [coverFile, setCoverFile] = useState(null);
  const [creating, setCreating] = useState(false);

  // Upload photos form
  const [selectedCollectionId, setSelectedCollectionId] = useState('');
  const [photoFiles, setPhotoFiles] = useState([]);
  const [uploading, setUploading] = useState(false);
  const [uploadMsg, setUploadMsg] = useState('');

  // Edit Collection Form
  const [editingCollection, setEditingCollection] = useState(null);
  const [editCoverFile, setEditCoverFile] = useState(null);
  const [savingEdit, setSavingEdit] = useState(false);
  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false);

  // Rejection reason dialog
  const [rejectingBookingId, setRejectingBookingId] = useState(null);
  const [rejectionReason, setRejectionReason] = useState('');

  // Pagination states
  const [currentPage, setCurrentPage] = useState(1);
  const bookingsPerPage = 10;

  useEffect(() => {
    if (!isAdmin) {
      navigate('/');
      return;
    }
    fetchCollections();
  }, [isAdmin]);

  const fetchCollections = () => {
    setLoading(true);
    Promise.all([
      API.get('/collections').then((res) => setCollections(res.data)),
      API.get('/bookings').then((res) => setBookings(res.data)).catch(() => { }),
      API.get('/payments/verifications?include_remote=true&limit=50')
        .then((res) => {
          setVerifications(res.data.verifications || []);
          setVerificationsWarning(res.data.remoteWarning || res.data.dbWarning || '');
        })
        .catch(() => { }),
    ]).finally(() => setLoading(false));
  };

  const handleCreateCollection = async (e) => {
    e.preventDefault();
    setCreating(true);
    try {
      const formData = new FormData();
      formData.append('name', newCollection.name);
      formData.append('description', newCollection.description);
      formData.append('isPaid', newCollection.isPaid);
      if (newCollection.isPaid && newCollection.price) {
        formData.append('price', newCollection.price);
      }
      if (coverFile) formData.append('coverImage', coverFile);

      await API.post('/collections', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setNewCollection({ name: '', description: '', isPaid: false, price: '' });
      setCoverFile(null);
      fetchCollections();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to create collection');
    } finally {
      setCreating(false);
    }
  };

  const handleUploadPhotos = async (e) => {
    e.preventDefault();
    if (!selectedCollectionId || photoFiles.length === 0) return;
    setUploading(true);
    setUploadMsg('');
    try {
      const formData = new FormData();
      for (const file of photoFiles) {
        formData.append('photos', file);
      }
      await API.post(`/collections/${selectedCollectionId}/photos`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setUploadMsg(`Successfully uploaded ${photoFiles.length} photo(s)!`);
      setPhotoFiles([]);
      fetchCollections();
    } catch (err) {
      setUploadMsg(err.response?.data?.message || 'Upload failed');
    } finally {
      setUploading(false);
    }
  };

  const handleDeleteCollection = async (id) => {
    if (!confirm('Delete this collection and all its photos?')) return;
    try {
      await API.delete(`/collections/${id}`);
      fetchCollections();
    } catch {
      alert('Failed to delete collection');
    }
  };

  const handleUpdateCollection = async (e) => {
    e.preventDefault();
    if (!editingCollection) return;
    setSavingEdit(true);
    try {
      const formData = new FormData();
      formData.append('name', editingCollection.name);
      formData.append('description', editingCollection.description);
      formData.append('isPaid', editingCollection.isPaid);
      if (editingCollection.isPaid && editingCollection.price !== undefined && editingCollection.price !== null) {
        formData.append('price', editingCollection.price);
      }
      if (editCoverFile) formData.append('coverImage', editCoverFile);

      await API.put(`/collections/${editingCollection.id}`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      fetchCollections();
      setIsEditDialogOpen(false);
      setEditingCollection(null);
      setEditCoverFile(null);
    } catch (err) {
      alert('Failed to update collection');
    } finally {
      setSavingEdit(false);
    }
  };

  return (
    <div className="min-h-screen pt-28 pb-20 px-6">
      <div className="max-w-6xl mx-auto">
        {/* Header */}
        <div className="mb-10 animate-fade-in flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <p className="text-xs tracking-[0.4em] uppercase font-sans text-primary mb-2">Admin</p>
            <h1 className="font-serif text-5xl font-light text-foreground">Dashboard</h1>
            <p className="text-xs text-muted-foreground font-sans tracking-wide mt-2">Welcome, {user?.email}</p>
            <div className="w-12 h-px bg-primary mt-5" />
          </div>
          <Button
            variant="outline"
            onClick={() => navigate('/verify-payment')}
            className="border-primary text-primary hover:bg-primary hover:text-primary-foreground text-xs tracking-[0.2em] uppercase font-sans"
          >
            Payment Verification →
          </Button>
        </div>

        {/* Tabs */}
        <div className="flex gap-0 mb-10 border-b border-border overflow-x-auto">
          {['collections', 'upload', 'manage', 'bookings', 'verifications'].map((tab) => {
            const pendingBookingsCount = bookings.filter((b) => b.status === 'PENDING').length;
            return (
              <button
                key={tab}
                id={`admin-tab-${tab}`}
                onClick={() => setActiveTab(tab)}
                className={`px-6 py-3 text-xs tracking-[0.2em] uppercase font-sans transition-all border-b-2 -mb-px whitespace-nowrap ${activeTab === tab
                  ? 'border-primary text-primary'
                  : 'border-transparent text-muted-foreground hover:text-foreground'
                  }`}
              >
                {tab === 'collections' ? (
                  'New Collection'
                ) : tab === 'upload' ? (
                  'Upload Photos'
                ) : tab === 'manage' ? (
                  'Manage Collections'
                ) : tab === 'verifications' ? (
                  `Verifications (${verifications.length})`
                ) : (
                  <span className="flex items-center gap-1.5">
                    Bookings
                    {pendingBookingsCount > 0 && (
                      <span className="inline-flex items-center justify-center px-1.5 py-0.5 text-[9px] font-sans font-bold leading-none text-white bg-red-500 rounded-full">
                        {pendingBookingsCount}
                      </span>
                    )}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Tab: Create Collection */}
        {activeTab === 'collections' && (
          <div className="max-w-xl animate-fade-in">
            <h2 className="font-serif text-2xl font-light text-foreground mb-6">Create a New Collection</h2>
            <form onSubmit={handleCreateCollection} className="flex flex-col gap-5">
              <div>
                <label className="block text-xs tracking-[0.2em] uppercase font-sans text-muted-foreground mb-2">
                  Collection Name *
                </label>
                <input
                  id="admin-collection-name"
                  type="text"
                  value={newCollection.name}
                  onChange={(e) => setNewCollection({ ...newCollection, name: e.target.value })}
                  required
                  className="w-full bg-background border border-border px-4 py-3 text-sm font-sans text-foreground focus:outline-none focus:border-primary transition-colors"
                  placeholder="e.g. Golden Hour Series"
                />
              </div>
              <div>
                <label className="block text-xs tracking-[0.2em] uppercase font-sans text-muted-foreground mb-2">
                  Description
                </label>
                <textarea
                  id="admin-collection-desc"
                  value={newCollection.description}
                  onChange={(e) => setNewCollection({ ...newCollection, description: e.target.value })}
                  rows={3}
                  className="w-full bg-background border border-border px-4 py-3 text-sm font-sans text-foreground focus:outline-none focus:border-primary transition-colors resize-none"
                  placeholder="Describe this collection..."
                />
              </div>
              <div>
                <label className="block text-xs tracking-[0.2em] uppercase font-sans text-muted-foreground mb-2">
                  Cover Image
                </label>
                <input
                  id="admin-collection-cover"
                  type="file"
                  accept="image/*"
                  onChange={(e) => setCoverFile(e.target.files[0])}
                  className="w-full text-xs font-sans text-muted-foreground file:mr-4 file:py-2 file:px-4 file:border file:border-border file:bg-secondary file:text-foreground file:text-xs file:cursor-pointer file:tracking-wider file:uppercase hover:file:bg-muted transition-all"
                />
              </div>
              <div className="flex items-center gap-3 mt-2">
                <input
                  id="admin-collection-paid"
                  type="checkbox"
                  checked={newCollection.isPaid}
                  onChange={(e) => setNewCollection({ ...newCollection, isPaid: e.target.checked })}
                  className="w-4 h-4 accent-primary bg-background border-border"
                />
                <label htmlFor="admin-collection-paid" className="text-sm font-sans text-foreground">
                  Mark as Paid Collection (Premium)
                </label>
              </div>
              {newCollection.isPaid && (
                <div>
                  <label className="block text-xs tracking-[0.2em] uppercase font-sans text-muted-foreground mb-2">
                    Collection Price (ETB)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    value={newCollection.price}
                    onChange={(e) => setNewCollection({ ...newCollection, price: e.target.value })}
                    className="w-full bg-background border border-border px-4 py-3 text-sm font-sans text-foreground focus:outline-none focus:border-primary transition-colors"
                    placeholder="e.g. 500.00"
                  />
                </div>
              )}
              <button
                id="admin-create-collection-btn"
                type="submit"
                disabled={creating}
                className="py-3.5 bg-primary text-primary-foreground font-sans text-xs tracking-[0.2em] uppercase hover:bg-primary/90 transition-all disabled:opacity-50"
              >
                {creating ? 'Creating...' : 'Create Collection'}
              </button>
            </form>
          </div>
        )}

        {/* Tab: Upload Photos */}
        {activeTab === 'upload' && (
          <div className="max-w-xl animate-fade-in">
            <h2 className="font-serif text-2xl font-light text-foreground mb-6">Upload Photos</h2>
            <form onSubmit={handleUploadPhotos} className="flex flex-col gap-5">
              <div>
                <label className="block text-xs tracking-[0.2em] uppercase font-sans text-muted-foreground mb-2">
                  Select Collection *
                </label>
                <Select value={selectedCollectionId} onValueChange={setSelectedCollectionId} required>
                  <SelectTrigger id="admin-select-collection" className="w-full bg-background border border-border px-4 py-6 text-sm font-sans text-foreground focus:outline-none focus:ring-1 ring-primary transition-colors">
                    <SelectValue placeholder="-- Choose a collection --" />
                  </SelectTrigger>
                  <SelectContent className="bg-popover/80 backdrop-blur-xl border border-border/50 shadow-xl">
                    {collections.map((c) => (
                      <SelectItem key={c.id} value={c.id.toString()}>{c.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <label className="block text-xs tracking-[0.2em] uppercase font-sans text-muted-foreground mb-2">
                  Photos (multiple allowed)
                </label>
                <input
                  id="admin-photo-upload"
                  type="file"
                  accept="image/*"
                  multiple
                  onChange={(e) => setPhotoFiles(Array.from(e.target.files))}
                  className="w-full text-xs font-sans text-muted-foreground file:mr-4 file:py-2 file:px-4 file:border file:border-border file:bg-secondary file:text-foreground file:text-xs file:cursor-pointer file:tracking-wider file:uppercase hover:file:bg-muted transition-all"
                />
                {photoFiles.length > 0 && (
                  <p className="text-xs text-primary font-sans mt-2">{photoFiles.length} file(s) selected</p>
                )}
              </div>

              {uploadMsg && (
                <p className={`text-xs font-sans tracking-wide ${uploadMsg.includes('Success') ? 'text-green-400' : 'text-red-400'}`}>
                  {uploadMsg}
                </p>
              )}

              <button
                id="admin-upload-btn"
                type="submit"
                disabled={uploading}
                className="py-3.5 bg-primary text-primary-foreground font-sans text-xs tracking-[0.2em] uppercase hover:bg-primary/90 transition-all disabled:opacity-50"
              >
                {uploading ? 'Uploading...' : 'Upload Photos'}
              </button>
            </form>
          </div>
        )}

        {/* Tab: Manage */}
        {activeTab === 'manage' && (
          <div className="animate-fade-in">
            <h2 className="font-serif text-2xl font-light text-foreground mb-6">Manage Collections</h2>
            {loading ? (
              <p className="text-xs text-muted-foreground font-sans tracking-widest uppercase">Loading...</p>
            ) : collections.length === 0 ? (
              <p className="text-xs text-muted-foreground font-sans tracking-wide">No collections found.</p>
            ) : (
              <div className="flex flex-col gap-3">
                {collections.map((c) => (
                  <div
                    key={c.id}
                    className="flex items-center justify-between p-5 bg-card border border-border hover:border-primary transition-all rounded-md"
                  >
                    <div>
                      <p className="font-serif text-lg text-foreground flex items-center gap-2">
                        {c.name}
                        {c.isPaid && <span className="text-[10px] bg-primary/20 text-primary border border-primary/30 px-1.5 py-0.5 rounded font-sans uppercase tracking-widest">Paid</span>}
                      </p>
                      <p className="text-xs text-muted-foreground font-sans tracking-wide mt-0.5">
                        {c._count?.photos ?? c.photos?.length ?? 0} photos · {new Date(c.createdAt).toLocaleDateString()}
                      </p>
                    </div>

                    <Dialog open={isEditDialogOpen && editingCollection?.id === c.id} onOpenChange={(open) => {
                      if (open) {
                        setEditingCollection({ ...c });
                        setEditCoverFile(null);
                      }
                      setIsEditDialogOpen(open);
                    }}>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="outline" size="sm">Actions</Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-40 z-50 bg-popover/80 backdrop-blur-md">
                          <DropdownMenuLabel>Collection</DropdownMenuLabel>
                          <DropdownMenuSeparator />
                          <DialogTrigger asChild>
                            <DropdownMenuItem className="cursor-pointer">Edit Settings</DropdownMenuItem>
                          </DialogTrigger>
                          <DropdownMenuItem
                            className="cursor-pointer text-red-500 focus:bg-red-500/10 focus:text-red-500"
                            onClick={() => handleDeleteCollection(c.id)}
                          >
                            Delete
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>

                      {editingCollection && editingCollection.id === c.id && (
                        <DialogContent className="sm:max-w-[425px]">
                          <DialogHeader>
                            <DialogTitle>Edit Collection</DialogTitle>
                            <DialogDescription>
                              Make changes to the collection settings here. Click save when you're done.
                            </DialogDescription>
                          </DialogHeader>
                          <form onSubmit={handleUpdateCollection} className="grid py-4 gap-4">
                            <div className="grid gap-2">
                              <Label htmlFor="edit-name">Name</Label>
                              <Input
                                id="edit-name"
                                value={editingCollection.name}
                                onChange={(e) => setEditingCollection({ ...editingCollection, name: e.target.value })}
                                required
                              />
                            </div>
                            <div className="grid gap-2">
                              <Label htmlFor="edit-desc">Description</Label>
                              <textarea
                                id="edit-desc"
                                value={editingCollection.description || ''}
                                onChange={(e) => setEditingCollection({ ...editingCollection, description: e.target.value })}
                                className="flex min-h-[80px] w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
                              />
                            </div>
                            <div className="grid gap-2">
                              <Label htmlFor="edit-cover">New Cover Image (Optional)</Label>
                              <Input
                                id="edit-cover"
                                type="file"
                                accept="image/*"
                                onChange={(e) => setEditCoverFile(e.target.files[0])}
                              />
                            </div>
                            <div className="flex items-center gap-2 mt-2">
                              <input
                                id="edit-paid"
                                type="checkbox"
                                checked={editingCollection.isPaid}
                                onChange={(e) => setEditingCollection({ ...editingCollection, isPaid: e.target.checked })}
                                className="w-4 h-4 accent-primary"
                              />
                              <Label htmlFor="edit-paid">Mark as Paid Collection (Premium)</Label>
                            </div>
                            {editingCollection.isPaid && (
                              <div className="grid gap-2">
                                <Label htmlFor="edit-price">Price (ETB)</Label>
                                <Input
                                  id="edit-price"
                                  type="number"
                                  step="0.01"
                                  min="0.01"
                                  value={editingCollection.price || ''}
                                  onChange={(e) => setEditingCollection({ ...editingCollection, price: e.target.value })}
                                  placeholder="e.g. 500.00"
                                />
                              </div>
                            )}
                            <DialogFooter className="mt-4">
                              <Button type="submit" disabled={savingEdit}>
                                {savingEdit ? 'Saving...' : 'Save changes'}
                              </Button>
                            </DialogFooter>
                          </form>
                        </DialogContent>
                      )}
                    </Dialog>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Tab: Bookings */}
        {activeTab === 'bookings' && (() => {
          const indexOfLastBooking = currentPage * bookingsPerPage;
          const indexOfFirstBooking = indexOfLastBooking - bookingsPerPage;
          const currentBookings = bookings.slice(indexOfFirstBooking, indexOfLastBooking);
          const totalPages = Math.ceil(bookings.length / bookingsPerPage);

          return (
            <div className="animate-fade-in">
              <div className="flex justify-between items-center mb-6">
                <h2 className="font-serif text-2xl font-light text-foreground">Manage Bookings</h2>
                <div className="text-xs text-muted-foreground font-sans tracking-wide">
                  Total: {bookings.length} bookings
                </div>
              </div>

              {loading ? (
                <p className="text-xs text-muted-foreground font-sans tracking-widest uppercase">Loading...</p>
              ) : bookings.length === 0 ? (
                <p className="text-xs text-muted-foreground font-sans tracking-wide">No bookings found.</p>
              ) : (
                <div className="flex flex-col gap-4">
                  {/* Top Pagination Row */}
                  {totalPages > 1 && (
                    <div className="flex items-center justify-between border border-border/60 py-2.5 px-4 bg-muted/20 rounded-sm">
                      <span className="text-xs text-muted-foreground font-sans tracking-wide">Showing 10 bookings per page</span>
                      <div className="flex items-center gap-3">
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={currentPage === 1}
                          onClick={() => setCurrentPage((p) => Math.max(p - 1, 1))}
                          className="font-sans text-[11px] tracking-wider uppercase h-7 px-3 rounded-sm border-border"
                        >
                          ← Prev
                        </Button>
                        <span className="font-sans text-xs text-muted-foreground tracking-widest">
                          Page {currentPage} of {totalPages}
                        </span>
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={currentPage === totalPages}
                          onClick={() => setCurrentPage((p) => Math.min(p + 1, totalPages))}
                          className="font-sans text-[11px] tracking-wider uppercase h-7 px-3 rounded-sm border-border"
                        >
                          Next →
                        </Button>
                      </div>
                    </div>
                  )}

                  <div className="flex flex-col gap-2.5">
                    {currentBookings.map((b) => (
                      <div key={b.id} className="p-3.5 bg-card/40 backdrop-blur-md border border-border/80 shadow-xs flex flex-col gap-2.5 rounded-sm transition hover:border-primary/45">
                        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                          {/* Info Fields Row */}
                          <div className="min-w-0 flex-1 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4 items-center text-xs font-sans">
                            <div className="min-w-0">
                              <h3 className="font-serif text-sm font-medium text-foreground truncate">{b.clientName}</h3>
                              <p className="text-[11px] text-muted-foreground truncate">{b.clientEmail}</p>
                            </div>
                            <div>
                              <span className="text-[9px] uppercase tracking-wider block opacity-75">Service</span>
                              <span className="text-foreground font-medium block truncate max-w-[150px]">{b.service?.name || '—'}</span>
                            </div>
                            <div>
                              <span className="text-[9px] uppercase tracking-wider block opacity-75">Date & Phone</span>
                              <span className="text-foreground font-medium block">
                                {new Date(b.date).toLocaleDateString('en-US', { timeZone: 'UTC' })}
                              </span>
                              <span className="text-[10px] text-muted-foreground block truncate">{b.clientPhone || '—'}</span>
                            </div>
                            <div className="min-w-0">
                              <span className="text-[9px] uppercase tracking-wider block opacity-75">Notes</span>
                              <span className="text-foreground block truncate max-w-[180px]" title={b.notes || ''}>
                                {b.notes || 'None'}
                              </span>
                            </div>
                          </div>

                          {/* Actions & Status */}
                          <div className="flex items-center gap-3 shrink-0 self-end md:self-center flex-wrap">
                            <div className={`px-2 py-0.5 font-sans text-[10px] tracking-widest uppercase border rounded-sm ${
                              b.paymentStatus === 'PAID' ? 'bg-emerald-500/10 text-emerald-500 border-emerald-500/30' :
                              b.paymentStatus === 'PENDING_REVIEW' ? 'bg-amber-500/10 text-amber-500 border-amber-500/30' :
                              b.paymentStatus === 'FAILED' ? 'bg-red-500/10 text-red-400 border-red-500/30' :
                              'bg-muted/40 text-muted-foreground border-border'
                            }`}>
                              {b.paymentStatus || 'UNPAID'}
                            </div>

                            <div className={`px-2 py-0.5 font-sans text-[10px] tracking-widest uppercase border rounded-sm ${b.status === 'APPROVED' ? 'bg-green-500/10 text-green-500 border-green-500/30' :
                              b.status === 'REJECTED' ? 'bg-red-500/10 text-red-400 border-red-500/30' :
                                'bg-amber-500/10 text-amber-500 border-amber-500/30'
                              }`}>
                              {b.status}
                            </div>

                            <Button
                              variant="outline"
                              size="sm"
                              className="border-primary/50 text-primary hover:bg-primary hover:text-primary-foreground text-xs py-1 h-7 px-2.5 rounded-sm font-sans uppercase tracking-wider"
                              onClick={() => navigate(`/verify-payment?bookingId=${b.id}`)}
                            >
                              Verify Pay
                            </Button>

                            <Button
                              variant="outline"
                              size="sm"
                              className="border-border/60 hover:bg-accent/40 text-xs py-1 h-7 px-2.5 rounded-sm font-sans uppercase tracking-wider"
                              onClick={() => navigate(`/admin/booking/${b.id}`)}
                            >
                              More
                            </Button>

                            {b.status === 'PENDING' && (
                              <div className="flex items-center gap-2 border-l border-border/40 pl-3">
                                <Button
                                  variant="outline"
                                  size="sm"
                                  className="border-green-500 text-green-500 hover:bg-green-600 hover:text-white transition-colors text-xs py-1 h-7 px-2.5 rounded-sm"
                                  onClick={async () => {
                                    try {
                                      await API.put(`/bookings/${b.id}`, { status: 'APPROVED' });
                                      fetchCollections();
                                    } catch (err) {
                                      alert('Failed to approve');
                                    }
                                  }}
                                >
                                  Approve
                                </Button>

                                {/* Rejection Dialog */}
                                <Dialog open={rejectingBookingId === b.id} onOpenChange={(open) => {
                                  if (!open) { setRejectingBookingId(null); setRejectionReason(''); }
                                }}>
                                  <DialogTrigger asChild>
                                    <Button
                                      variant="outline"
                                      size="sm"
                                      className="border-red-500 text-red-500 hover:bg-red-600 hover:text-white transition-colors text-xs py-1 h-7 px-2.5 rounded-sm"
                                      onClick={() => setRejectingBookingId(b.id)}
                                    >
                                      Reject
                                    </Button>
                                  </DialogTrigger>
                                  <DialogContent className="sm:max-w-[425px]">
                                    <DialogHeader>
                                      <DialogTitle>Reject Booking</DialogTitle>
                                      <DialogDescription>Please provide a reason for rejecting this booking. This will be sent to the client via email.</DialogDescription>
                                    </DialogHeader>
                                    <div className="grid gap-4 py-4">
                                      <Label htmlFor="rejection-reason">Rejection Reason *</Label>
                                      <textarea
                                        id="rejection-reason"
                                        rows="4"
                                        required
                                        value={rejectionReason}
                                        onChange={(e) => setRejectionReason(e.target.value)}
                                        placeholder="e.g. The date is already booked. Please choose another date."
                                        className="flex w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring resize-none"
                                      />
                                    </div>
                                    <DialogFooter>
                                      <Button variant="outline" onClick={() => { setRejectingBookingId(null); setRejectionReason(''); }}>Cancel</Button>
                                      <Button
                                        variant="destructive"
                                        disabled={!rejectionReason.trim()}
                                        onClick={async () => {
                                          try {
                                            await API.put(`/bookings/${b.id}`, { status: 'REJECTED', rejectionReason: rejectionReason.trim() });
                                            setRejectingBookingId(null);
                                            setRejectionReason('');
                                            fetchCollections();
                                          } catch (err) {
                                            alert('Failed to reject');
                                          }
                                        }}
                                      >
                                        Confirm Rejection
                                      </Button>
                                    </DialogFooter>
                                  </DialogContent>
                                </Dialog>
                              </div>
                            )}
                          </div>
                        </div>

                        {b.rejectionReason && (
                          <div className="bg-red-500/5 border border-red-500/10 px-3 py-1.5 text-[11px] rounded-sm flex gap-2">
                            <span className="text-red-400 font-bold shrink-0">Rejection Reason:</span>
                            <span className="text-red-450/90">{b.rejectionReason}</span>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>

                  {/* Pagination Controls */}
                  {totalPages > 1 && (
                    <div className="flex items-center justify-between border-t border-border/50 pt-5 mt-2">
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={currentPage === 1}
                        onClick={() => setCurrentPage((p) => Math.max(p - 1, 1))}
                        className="font-sans text-xs tracking-wider uppercase rounded-sm border-border"
                      >
                        ← Prev
                      </Button>
                      <span className="font-sans text-xs text-muted-foreground tracking-widest">
                        Page {currentPage} of {totalPages}
                      </span>
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={currentPage === totalPages}
                        onClick={() => setCurrentPage((p) => Math.min(p + 1, totalPages))}
                        className="font-sans text-xs tracking-wider uppercase rounded-sm border-border"
                      >
                        Next →
                      </Button>
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })()}

        {/* Tab: Verification History */}
        {activeTab === 'verifications' && (
          <div className="animate-fade-in">
            <div className="flex flex-wrap justify-between items-center gap-4 mb-6">
              <div>
                <h2 className="font-serif text-2xl font-light text-foreground">Verification History</h2>
                <p className="text-xs text-muted-foreground font-sans mt-1">
                  All payment verifications synced from Simba Verify and local bookings.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Button variant="outline" size="sm" onClick={fetchCollections} className="text-xs">
                  Refresh History
                </Button>
                <Button
                  size="sm"
                  onClick={() => navigate('/verify-payment')}
                  className="bg-primary text-primary-foreground text-xs"
                >
                  + Verify Payment
                </Button>
              </div>
            </div>

            {verificationsWarning && (
              <div className="mb-4 p-3 border border-amber-500/30 bg-amber-500/10 text-amber-500 text-xs font-sans rounded-sm">
                {verificationsWarning}
              </div>
            )}

            {loading ? (
              <p className="text-xs text-muted-foreground font-sans tracking-widest uppercase">Loading...</p>
            ) : verifications.length === 0 ? (
              <p className="text-xs text-muted-foreground font-sans tracking-wide">
                No payment verifications found.
              </p>
            ) : (
              <div className="overflow-x-auto border border-border rounded-sm bg-card/40 p-4">
                <table className="w-full text-left border-collapse text-xs font-sans">
                  <thead>
                    <tr className="border-b border-border text-[10px] uppercase tracking-wider text-muted-foreground">
                      <th className="py-2.5 pr-4">Date</th>
                      <th className="py-2.5 pr-4">Target</th>
                      <th className="py-2.5 pr-4">Bank</th>
                      <th className="py-2.5 pr-4">Reference / Input</th>
                      <th className="py-2.5 pr-4">Expected / Paid</th>
                      <th className="py-2.5 pr-4">Payer</th>
                      <th className="py-2.5 pr-4">Outcome</th>
                      <th className="py-2.5 pr-4">Proof</th>
                      <th className="py-2.5">Reason</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/50">
                    {verifications.map((item) => (
                      <tr key={`${item.source || 'local'}-${item.id}`} className="hover:bg-background/40">
                        <td className="py-3 pr-4 whitespace-nowrap text-muted-foreground">
                          {new Date(item.createdAt).toLocaleString()}
                        </td>
                        <td className="py-3 pr-4 whitespace-nowrap">
                          {item.booking ? (
                            <button
                              type="button"
                              onClick={() => navigate(`/admin/booking/${item.booking.id}`)}
                              className="text-primary hover:underline"
                            >
                              Booking #{item.booking.id}
                            </button>
                          ) : item.collection ? (
                            <span>Collection #{item.collection.id}</span>
                          ) : (
                            <span>{item.orderReference || '—'}</span>
                          )}
                        </td>
                        <td className="py-3 pr-4 uppercase font-medium">{item.bankId}</td>
                        <td className="py-3 pr-4 max-w-[180px] truncate" title={item.input}>
                          <span className="text-[10px] uppercase text-muted-foreground mr-1">
                            [{item.inputType}]
                          </span>
                          {item.input}
                        </td>
                        <td className="py-3 pr-4 whitespace-nowrap">
                          {Number(item.expectedAmount).toFixed(2)} /{' '}
                          {item.paidAmount !== null && item.paidAmount !== undefined
                            ? Number(item.paidAmount).toFixed(2)
                            : '—'}{' '}
                          {item.currency || 'ETB'}
                        </td>
                        <td className="py-3 pr-4">{item.payerName || '—'}</td>
                        <td className="py-3 pr-4 whitespace-nowrap">
                          <span
                            className={`px-2 py-0.5 text-[10px] uppercase tracking-wider border rounded-sm ${
                              item.status === 'PAID'
                                ? 'bg-emerald-500/10 text-emerald-500 border-emerald-500/30'
                                : item.status === 'FAILED'
                                ? 'bg-red-500/10 text-red-400 border-red-500/30'
                                : 'bg-amber-500/10 text-amber-500 border-amber-500/30'
                            }`}
                          >
                            {item.resultCode === 'bank_unavailable'
                              ? 'Bank Unavailable'
                              : item.resultCode === 'needs_manual_review'
                              ? 'Manual Review'
                              : item.resultCode}
                          </span>
                        </td>
                        <td className="py-3 pr-4 whitespace-nowrap">
                          {item.proofUrl ? (
                            <a
                              href={`${BACKEND_URL}${item.proofUrl}`}
                              target="_blank"
                              rel="noreferrer"
                              className="text-primary hover:underline"
                            >
                              View
                            </a>
                          ) : (
                            <span className="text-muted-foreground">—</span>
                          )}
                        </td>
                        <td className="py-3 max-w-[220px] truncate text-muted-foreground" title={item.decisionReason || ''}>
                          {item.decisionReason || '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
