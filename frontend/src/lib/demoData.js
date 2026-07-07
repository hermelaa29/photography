// Demo data for showcase purposes (used when backend is not available)

export const demoServices = [
  {
    id: 1,
    name: "Photo Shoot",
    description: "Professional photography for all occasions.",
    options: ["Wedding", "Portrait", "Graduation", "Event"]
  },
  {
    id: 2,
    name: "Videography",
    description: "High-quality video recording and editing.",
    options: ["Music Video", "Commercial", "Wedding", "Documentary"]
  }
];

export const demoCollections = [
  {
    id: 1,
    name: "Wedding Dreams",
    description: "Capturing the most beautiful moments of your special day with elegance and emotion.",
    coverImage: "/images/featured-1.jpg",
    isPaid: false,
    createdAt: "2024-01-15T00:00:00Z",
    photos: [
      { id: 1, title: "Bride Portrait", url: "/images/featured-1.jpg" },
      { id: 2, title: "Groom Preparation", url: "/images/featured-2.jpg" },
      { id: 3, title: "First Dance", url: "/images/featured-3.jpg" },
      { id: 4, title: "Ceremony", url: "/images/featured-4.jpg" },
      { id: 5, title: "Reception", url: "/images/featured-5.jpg" },
      { id: 6, title: "Bouquet Toss", url: "/images/featured-6.jpg" }
    ]
  },
  {
    id: 2,
    name: "Portrait Sessions",
    description: "Professional portraits that capture your personality and style.",
    coverImage: "/images/featured-2.jpg",
    isPaid: false,
    createdAt: "2024-02-20T00:00:00Z",
    photos: [
      { id: 1, title: "Studio Portrait", url: "/images/featured-2.jpg" },
      { id: 2, title: "Outdoor Session", url: "/images/featured-3.jpg" },
      { id: 3, title: "Corporate Headshot", url: "/images/featured-4.jpg" },
      { id: 4, title: "Family Portrait", url: "/images/featured-5.jpg" }
    ]
  },
  {
    id: 3,
    name: "Nature & Landscapes",
    description: "Stunning landscape photography from around the world.",
    coverImage: "/images/featured-3.jpg",
    isPaid: true,
    createdAt: "2024-03-10T00:00:00Z",
    photos: [
      { id: 1, title: "Mountain Sunrise", url: "/images/featured-3.jpg" },
      { id: 2, title: "Ocean Sunset", url: "/images/featured-4.jpg" },
      { id: 3, title: "Forest Path", url: "/images/featured-5.jpg" },
      { id: 4, title: "Desert Dunes", url: "/images/featured-6.jpg" },
      { id: 5, title: "Northern Lights", url: "/images/imagehero-1.jpg" },
      { id: 6, title: "Waterfall", url: "/images/imagehero-2.jpg" }
    ]
  },
  {
    id: 4,
    name: "Urban Photography",
    description: "City life and architectural photography.",
    coverImage: "/images/featured-4.jpg",
    isPaid: false,
    createdAt: "2024-04-05T00:00:00Z",
    photos: [
      { id: 1, title: "City Skyline", url: "/images/featured-4.jpg" },
      { id: 2, title: "Street Photography", url: "/images/featured-5.jpg" },
      { id: 3, title: "Architecture", url: "/images/featured-6.jpg" }
    ]
  }
];

export const demoAdmin = {
  id: 1,
  name: "fasika",
  email: "fasica@gmail.com",
  role: "ADMIN",
  token: "demo-token-123456"
};

export const demoBookings = [
  {
    id: 1,
    clientName: "John Doe",
    clientEmail: "john@example.com",
    clientPhone: "+1234567890",
    serviceName: "Photo Shoot",
    serviceOption: "Wedding",
    date: "2024-12-15T10:00:00Z",
    notes: "Looking for a photographer for winter wedding",
    status: "PENDING",
    createdAt: "2024-11-01T00:00:00Z"
  },
  {
    id: 2,
    clientName: "Jane Smith",
    clientEmail: "jane@example.com",
    clientPhone: "+0987654321",
    serviceName: "Videography",
    serviceOption: "Music Video",
    date: "2024-11-20T14:00:00Z",
    notes: "Need music video for upcoming single",
    status: "APPROVED",
    createdAt: "2024-10-15T00:00:00Z"
  }
];
