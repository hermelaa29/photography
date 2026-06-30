import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import API from '../lib/api';

export default function AccountPage() {
    const { user, isAdmin, logout } = useAuth();
    const navigate = useNavigate();

    const [activeTab, setActiveTab] = useState('profile');
    const [loading, setLoading] = useState(false);
    const [successMsg, setSuccessMsg] = useState('');
    const [errorMsg, setErrorMsg] = useState('');

    // Profile Edit
    const [profile, setProfile] = useState({ name: '', email: '', password: '' });

    // Users Management
    const [users, setUsers] = useState([]);

    // Site Overview Stats
    const [stats, setStats] = useState({ users: 0, collections: 0, photos: 0 });

    useEffect(() => {
        if (!isAdmin) {
            navigate('/');
            return;
        }
        fetchProfile();
        // Default data load based on tab will be handled via useEffect below, 
        // but just load all for simplicity since admin dashboard isn't massive.
        fetchUsers();
        fetchStats();
    }, [isAdmin, navigate]);

    const fetchProfile = async () => {
        try {
            const res = await API.get('/auth/me');
            setProfile({ name: res.data.name || '', email: res.data.email, password: '' });
        } catch {
            setErrorMsg('Failed to load profile');
        }
    };

    const fetchUsers = async () => {
        try {
            const res = await API.get('/auth/users');
            setUsers(res.data);
            setStats((s) => ({ ...s, users: res.data.length }));
        } catch {
            console.error('Failed to load users');
        }
    };

    const fetchStats = async () => {
        try {
            const res = await API.get('/collections');
            const collections = res.data;
            const photosCount = collections.reduce((acc, c) => acc + (c._count?.photos || 0), 0);
            setStats((s) => ({ ...s, collections: collections.length, photos: photosCount }));
        } catch {
            console.error('Failed to load stats');
        }
    };

    const handleUpdateProfile = async (e) => {
        e.preventDefault();
        setLoading(true);
        setSuccessMsg('');
        setErrorMsg('');
        try {
            const payload = { name: profile.name, email: profile.email };
            if (profile.password) payload.password = profile.password;

            const res = await API.put('/auth/me', payload);
            setSuccessMsg('Profile updated successfully! Next time you login, use the new credentials if changed.');
            setProfile({ ...profile, password: '' });
        } catch (err) {
            setErrorMsg(err.response?.data?.message || 'Failed to update profile');
        } finally {
            setLoading(false);
        }
    };

    const handleDeleteUser = async (targetId) => {
        if (!confirm('Are you sure you want to delete this user?')) return;
        try {
            await API.delete(`/auth/users/${targetId}`);
            fetchUsers();
        } catch (err) {
            alert(err.response?.data?.message || 'Failed to delete user');
        }
    };

    if (!isAdmin) return null;

    return (
        <div className="min-h-screen pt-28 pb-20 px-6 bg-background text-foreground transition-colors duration-500">
            <div className="max-w-6xl mx-auto">
                <div className="mb-10 animate-fade-in">
                    <p className="text-xs tracking-[0.4em] uppercase font-sans text-primary mb-2">Settings</p>
                    <h1 className="font-serif text-5xl font-light">Account</h1>
                    <div className="w-12 h-px bg-primary mt-5" />
                </div>

                <div className="flex gap-0 mb-10 border-b border-border">
                    {['profile', 'users', 'overview'].map((tab) => (
                        <button
                            key={tab}
                            onClick={() => { setActiveTab(tab); setSuccessMsg(''); setErrorMsg(''); }}
                            className={`px-6 py-3 text-xs tracking-[0.2em] uppercase font-sans transition-all border-b-2 -mb-px ${activeTab === tab
                                    ? 'border-primary text-primary'
                                    : 'border-transparent text-muted-foreground hover:text-foreground'
                                }`}
                        >
                            {tab === 'profile' ? 'Profile' : tab === 'users' ? 'Login Users' : 'Site Overview'}
                        </button>
                    ))}
                </div>

                {/* PROFILE TAB */}
                {activeTab === 'profile' && (
                    <div className="max-w-xl animate-fade-in">
                        <h2 className="font-serif text-2xl font-light mb-6">Edit Credentials</h2>

                        {successMsg && <div className="mb-6 px-4 py-3 border border-green-900/50 bg-green-950/30 text-xs text-green-400 font-sans tracking-wide">{successMsg}</div>}
                        {errorMsg && <div className="mb-6 px-4 py-3 border border-red-900/50 bg-red-950/30 text-xs text-red-400 font-sans tracking-wide">{errorMsg}</div>}

                        <form onSubmit={handleUpdateProfile} className="flex flex-col gap-5">
                            <div>
                                <label className="block text-xs tracking-[0.2em] uppercase font-sans text-muted-foreground mb-2">Name</label>
                                <input
                                    type="text"
                                    value={profile.name}
                                    onChange={(e) => setProfile({ ...profile, name: e.target.value })}
                                    required
                                    className="w-full bg-background border border-border px-4 py-3 text-sm font-sans text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-primary transition-colors"
                                />
                            </div>
                            <div>
                                <label className="block text-xs tracking-[0.2em] uppercase font-sans text-muted-foreground mb-2">Email</label>
                                <input
                                    type="email"
                                    value={profile.email}
                                    onChange={(e) => setProfile({ ...profile, email: e.target.value })}
                                    required
                                    className="w-full bg-background border border-border px-4 py-3 text-sm font-sans text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-primary transition-colors"
                                />
                            </div>
                            <div>
                                <label className="block text-xs tracking-[0.2em] uppercase font-sans text-muted-foreground mb-2">New Password (leave blank to keep current)</label>
                                <input
                                    type="password"
                                    value={profile.password}
                                    onChange={(e) => setProfile({ ...profile, password: e.target.value })}
                                    className="w-full bg-background border border-border px-4 py-3 text-sm font-sans text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-primary transition-colors"
                                    placeholder="••••••••"
                                />
                            </div>

                            <button
                                type="submit"
                                disabled={loading}
                                className="mt-2 w-full py-3.5 bg-primary text-primary-foreground font-sans text-xs tracking-[0.2em] uppercase hover:bg-primary/90 transition-all duration-300 disabled:opacity-50"
                            >
                                {loading ? 'Saving...' : 'Save Profile'}
                            </button>
                        </form>
                    </div>
                )}

                {/* USERS TAB */}
                {activeTab === 'users' && (
                    <div className="animate-fade-in">
                        <h2 className="font-serif text-2xl font-light mb-6">Manage Login Users</h2>
                        <div className="flex flex-col gap-3">
                            {users.map((u) => (
                                <div key={u.id} className="flex items-center justify-between p-5 bg-card border border-border">
                                    <div>
                                        <p className="font-sans font-medium text-foreground">{u.name} <span className="text-xs text-primary uppercase ml-2 px-2 py-0.5 border border-primary/30 rounded">{u.role}</span></p>
                                        <p className="text-xs text-muted-foreground font-sans tracking-wide mt-1">
                                            {u.email} · Joined {new Date(u.createdAt).toLocaleDateString()}
                                        </p>
                                    </div>
                                    {u.id !== user.id && (
                                        <button
                                            onClick={() => handleDeleteUser(u.id)}
                                            className="text-xs tracking-[0.2em] uppercase font-sans text-red-500 hover:text-red-400 transition-colors"
                                        >
                                            Delete
                                        </button>
                                    )}
                                </div>
                            ))}
                        </div>
                    </div>
                )}

                {/* OVERVIEW TAB */}
                {activeTab === 'overview' && (
                    <div className="animate-fade-in">
                        <h2 className="font-serif text-2xl font-light mb-6">Site Overview</h2>
                        <div className="grid md:grid-cols-3 gap-6">
                            <div className="p-8 bg-card border border-border text-center">
                                <p className="text-xs tracking-[0.2em] uppercase font-sans text-muted-foreground mb-4">Total Users</p>
                                <p className="font-serif text-5xl text-primary font-light">{stats.users}</p>
                            </div>
                            <div className="p-8 bg-card border border-border text-center">
                                <p className="text-xs tracking-[0.2em] uppercase font-sans text-muted-foreground mb-4">Collections</p>
                                <p className="font-serif text-5xl text-primary font-light">{stats.collections}</p>
                            </div>
                            <div className="p-8 bg-card border border-border text-center">
                                <p className="text-xs tracking-[0.2em] uppercase font-sans text-muted-foreground mb-4">Total Photos</p>
                                <p className="font-serif text-5xl text-primary font-light">{stats.photos}</p>
                            </div>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}
