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

## Deployment

### Frontend (Vercel)

1. **Push to GitHub**
   - Ensure your code is pushed to a GitHub repository

2. **Deploy to Vercel**
   - Go to [vercel.com](https://vercel.com)
   - Click "Add New Project"
   - Import your GitHub repository
   - Select the `frontend` directory as the root directory
   - Configure environment variables:
     - `VITE_API_URL`: Your Railway backend URL (e.g., `https://your-backend.railway.app`)
   - Click "Deploy"

3. **Update Backend CORS**
   - After deployment, update your Railway backend's `ALLOWED_ORIGINS` environment variable to include your Vercel frontend URL

### Backend (Railway)

1. **Push to GitHub**
   - Ensure your code is pushed to a GitHub repository

2. **Deploy to Railway**
   - Go to [railway.app](https://railway.app)
   - Click "New Project"
   - Select "Deploy from GitHub repo"
   - Choose your repository
   - Select the `backend` directory as the root directory
   - Railway will detect it as a Node.js project

3. **Configure PostgreSQL**
   - Railway will prompt to add a PostgreSQL database
   - Add the database and Railway will provide the `DATABASE_URL`

4. **Set Environment Variables**
   - Go to your project settings → Variables
   - Add the following variables:
     - `PORT`: `5000` (or Railway's default)
     - `DATABASE_URL`: (provided by Railway)
     - `JWT_SECRET`: Generate a secure random string
     - `EMAIL_HOST`: Your SMTP host (e.g., `smtp.gmail.com`)
     - `EMAIL_PORT`: `587`
     - `EMAIL_USER`: Your email address
     - `EMAIL_PASSWORD`: Your email password or app password
     - `ALLOWED_ORIGINS`: Your frontend URLs (e.g., `http://localhost:5173,https://your-frontend.vercel.app`)

5. **Run Database Migrations**
   - Railway will automatically run `npx prisma migrate deploy` on deployment
   - Or manually run in Railway console:
     ```bash
     npx prisma migrate deploy
     npx prisma db seed
     ```

6. **Deploy**
   - Railway will automatically deploy on push to GitHub
   - Monitor deployment in the Railway dashboard

## Environment Variables

### Frontend (.env)
```env
VITE_API_URL=http://localhost:5000
```

### Backend (.env)
```env
PORT=5000
DATABASE_URL=postgresql://user:password@localhost:5432/photography_db
JWT_SECRET=your_jwt_secret_key_here
EMAIL_HOST=smtp.gmail.com
EMAIL_PORT=587
EMAIL_USER=your_email@gmail.com
EMAIL_PASSWORD=your_email_password
ALLOWED_ORIGINS=http://localhost:5173,http://localhost:3000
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

- The backend uses a `Procfile` for Railway deployment
- The frontend uses `vercel.json` for Vercel configuration
- Uploads directory is gitignored but will be created on deployment
- Make sure to update CORS origins after deploying both services
- Use app-specific passwords for email services (not your regular password)
