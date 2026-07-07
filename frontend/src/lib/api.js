import axios from 'axios';
import { demoServices, demoCollections, demoAdmin, demoBookings } from './demoData';

const API = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:5000/api',
});

// Attach JWT token to every request
API.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Demo mode flag - set to true to use demo data when backend is unavailable
export const isDemoMode = () => {
  return localStorage.getItem('demoMode') === 'true';
};

export const setDemoMode = (enabled) => {
  localStorage.setItem('demoMode', enabled);
};

// API functions with demo fallback
export const api = {
  // Auth
  login: async (email, password) => {
    if (isDemoMode() && email === 'fasica@gmail.com' && password === 'fasicaAdmin123@') {
      return { data: demoAdmin };
    }
    return API.post('/auth/login', { email, password });
  },

  register: async (userData) => {
    return API.post('/auth/register', userData);
  },

  // Collections
  getCollections: async () => {
    if (isDemoMode()) {
      return { data: demoCollections };
    }
    return API.get('/collections');
  },

  getCollectionById: async (id) => {
    if (isDemoMode()) {
      return { data: demoCollections.find(c => c.id === id) };
    }
    return API.get(`/collections/${id}`);
  },

  // Services
  getServices: async () => {
    if (isDemoMode()) {
      return { data: demoServices };
    }
    return API.get('/services');
  },

  // Bookings
  getBookings: async () => {
    if (isDemoMode()) {
      return { data: demoBookings };
    }
    return API.get('/bookings');
  },

  createBooking: async (bookingData) => {
    return API.post('/bookings', bookingData);
  },

  updateBookingStatus: async (id, status, rejectionReason) => {
    return API.patch(`/bookings/${id}`, { status, rejectionReason });
  }
};

export default API;
