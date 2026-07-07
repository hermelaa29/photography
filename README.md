# Photography Portfolio

A full-stack photography portfolio application with booking system, collections management, and admin dashboard.

## Tech Stack

### Frontend
- React 19
- Vite
- TailwindCSS
- React Router
- GSAP for animations
- Radix UI components

### Backend
- Node.js
- Express
- PostgreSQL with Prisma
- JWT Authentication
- Multer for file uploads
- Nodemailer for emails

## Deployment (Vercel)

Both frontend and backend are deployed to Vercel.

### Step 1: Deploy Backend to Vercel

1. **Push to GitHub**
   - Ensure your code is pushed to a GitHub repository

2. **Deploy Backend to Vercel**
   - Go to [vercel.com](https://vercel.com)
   - Click "Add New Project"
   - Import your GitHub repository
   - Select the `backend` directory as the root directory
   - Configure environment variables:
     - `DATABASE_URL`: Your PostgreSQL connection string (use external database like Supabase, Neon, or Railway)
     - `JWT_SECRET`: Generate a secure random string
     - `EMAIL_HOST`: Your SMTP host (e.g., `smtp.gmail.com`)
     - `EMAIL_PORT`: `587`
     - `EMAIL_USER`: Your email address
     - `EMAIL_PASSWORD`: Your email password or app password
     - `ALLOWED_ORIGINS`: Your frontend URLs (e.g., `http://localhost:5173,https://your-frontend.vercel.app`)
   - Click "Deploy"

3. **Set up PostgreSQL Database**
   - Vercel doesn't include PostgreSQL, so use an external provider:
     - **Supabase**: [supabase.com](https://supabase.com) - Free tier available
     - **Neon**: [neon.tech](https://neon.tech) - Free tier available
     - **Railway**: [railway.app](https://railway.app) - Can use just for database
   - Get your `DATABASE_URL` from the provider and add it to Vercel environment variables

4. **Run Database Migrations**
   - After deployment, you'll need to run migrations:
     - Use your database provider's console or connect locally
     - Run: `npx prisma migrate deploy`
     - Run: `npx prisma db seed` (if you have seed data)

5. **Get Backend URL**
   - Copy your Vercel backend URL (e.g., `https://your-backend.vercel.app`)

### Step 2: Deploy Frontend to Vercel

1. **Deploy Frontend to Vercel**
   - Go to [vercel.com](https://vercel.com)
   - Click "Add New Project"
   - Import your GitHub repository
   - Select the `frontend` directory as the root directory
   - Configure environment variables:
     - `VITE_API_URL`: Your Vercel backend URL (e.g., `https://your-backend.vercel.app`)
   - Click "Deploy"

2. **Update Backend CORS**
   - After frontend deployment, go back to your Vercel backend project
   - Update the `ALLOWED_ORIGINS` environment variable to include your frontend URL
   - Redeploy the backend

## Environment Variables

### Frontend (.env)
```env
VITE_API_URL=http://localhost:5000
```

### Backend (.env)
```env
DATABASE_URL=postgresql://user:password@localhost:5432/photography_db
JWT_SECRET=your_jwt_secret_key_here
EMAIL_HOST=smtp.gmail.com
EMAIL_PORT=587
EMAIL_USER=your_email@gmail.com
EMAIL_PASSWORD=your_email_password
ALLOWED_ORIGINS=http://localhost:5173,http://localhost:3000,https://your-frontend-domain.vercel.app
```

## Local Development

### Frontend
```bash
cd frontend
npm install
npm run dev
```

### Backend
```bash
cd backend
npm install
npx prisma migrate dev
npx prisma db seed
npm run dev
```

## Important Notes

- Both frontend and backend use `vercel.json` for Vercel configuration
- You need an external PostgreSQL database (Supabase, Neon, or Railway)
- Uploads directory is gitignored but will be created on deployment
- Make sure to update CORS origins after deploying both services
- Use app-specific passwords for email services (not your regular password)
- Backend is configured as a serverless function for Vercel
