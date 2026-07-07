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

// API functions - always use demo data for showcase
export const api = {
  // Auth
  login: async (email, password) => {
    if (email === 'fasica@gmail.com' && password === 'fasicaAdmin123@') {
      return { data: demoAdmin };
    }
    return API.post('/auth/login', { email, password });
  },

  register: async (userData) => {
    return API.post('/auth/register', userData);
  },

  // Collections
  getCollections: async () => {
    return { data: demoCollections };
  },

  getCollectionById: async (id) => {
    return { data: demoCollections.find(c => c.id === id) };
  },

  // Services
  getServices: async () => {
    return { data: demoServices };
  },

  // Bookings
  getBookings: async () => {
    return { data: demoBookings };
  },

  createBooking: async (bookingData) => {
    return API.post('/bookings', bookingData);
  },

  updateBookingStatus: async (id, status, rejectionReason) => {
    return API.patch(`/bookings/${id}`, { status, rejectionReason });
  }
};

export default API;
