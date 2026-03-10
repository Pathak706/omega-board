# ProjectHub - Monday.com Style Project Management App

A modern, fast, and responsive project management application built with React, TypeScript, Node.js, and PostgreSQL.

## Tech Stack

### Frontend
- **React 18** with TypeScript
- **Vite** for fast development and builds
- **TailwindCSS** for styling
- **React Query** for data fetching
- **Zustand** for state management
- **React Router** for navigation

### Backend
- **Node.js** with Express
- **TypeScript** for type safety
- **Prisma ORM** for database operations
- **PostgreSQL** database
- **JWT** authentication with refresh tokens
- **Zod** for validation

### Shared
- Shared TypeScript types between frontend and backend

## Project Structure

```
project-manager/
├── package.json          # Root workspace config
├── turbo.json           # Turborepo configuration
├── backend/
│   ├── prisma/          # Database schema
│   └── src/
│       ├── config/      # Configuration
│       ├── middleware/  # Express middleware
│       ├── modules/     # Feature modules (auth, users, etc.)
│       └── utils/       # Utilities
├── frontend/
│   └── src/
│       ├── components/  # React components
│       ├── pages/       # Page components
│       ├── services/    # API services
│       ├── store/       # State management
│       └── styles/      # CSS styles
└── shared/
    └── src/types/       # Shared TypeScript types
```

## Prerequisites

- Node.js 18+
- PostgreSQL 14+
- npm 10+

## Getting Started

### 1. Clone and Install

```bash
cd project-manager
npm install
```

### 2. Configure Environment

Copy environment files:

```bash
# Backend
cp backend/.env.example backend/.env

# Frontend
cp frontend/.env.example frontend/.env
```

Edit `backend/.env` with your database credentials:

```env
DATABASE_URL="postgresql://postgres:password@localhost:5432/project_manager?schema=public"
JWT_ACCESS_SECRET=your-super-secret-access-key-min-32-chars
JWT_REFRESH_SECRET=your-super-secret-refresh-key-min-32-chars
```

### 3. Setup Database

```bash
# Generate Prisma client
npm run db:generate

# Run migrations
npm run db:migrate

# Or push schema directly (development)
npm run db:push
```

### 4. Start Development

```bash
# Start both frontend and backend
npm run dev
```

- Frontend: http://localhost:5173
- Backend: http://localhost:3001
- Health check: http://localhost:3001/health

## Available Scripts

### Root Level

| Command | Description |
|---------|-------------|
| `npm run dev` | Start all services in development mode |
| `npm run build` | Build all packages |
| `npm run lint` | Run linting across all packages |
| `npm run test` | Run tests across all packages |
| `npm run format` | Format code with Prettier |
| `npm run db:generate` | Generate Prisma client |
| `npm run db:migrate` | Run database migrations |
| `npm run db:push` | Push schema to database |

### Backend

| Command | Description |
|---------|-------------|
| `npm run dev` | Start with hot reload |
| `npm run build` | Compile TypeScript |
| `npm run start` | Start production server |
| `npm run db:studio` | Open Prisma Studio |

### Frontend

| Command | Description |
|---------|-------------|
| `npm run dev` | Start Vite dev server |
| `npm run build` | Build for production |
| `npm run preview` | Preview production build |

## API Endpoints

### Authentication
- `POST /api/v1/auth/register` - Register new user
- `POST /api/v1/auth/login` - Login
- `POST /api/v1/auth/refresh` - Refresh access token
- `POST /api/v1/auth/logout` - Logout
- `GET /api/v1/auth/me` - Get current user

### Users
- `GET /api/v1/users` - List users
- `GET /api/v1/users/:id` - Get user by ID
- `PATCH /api/v1/users/me` - Update current user

### Workspaces
- `GET /api/v1/workspaces` - List workspaces
- `POST /api/v1/workspaces` - Create workspace
- `GET /api/v1/workspaces/:id` - Get workspace
- `PATCH /api/v1/workspaces/:id` - Update workspace
- `DELETE /api/v1/workspaces/:id` - Delete workspace
- `POST /api/v1/workspaces/:id/members` - Add member
- `DELETE /api/v1/workspaces/:id/members/:userId` - Remove member

### Projects
- `GET /api/v1/projects/workspace/:workspaceId` - List projects
- `POST /api/v1/projects` - Create project
- `GET /api/v1/projects/:id` - Get project with groups/tasks
- `PATCH /api/v1/projects/:id` - Update project
- `DELETE /api/v1/projects/:id` - Delete project

### Tasks
- `GET /api/v1/tasks/group/:groupId` - List tasks in group
- `POST /api/v1/tasks` - Create task
- `GET /api/v1/tasks/:id` - Get task details
- `PATCH /api/v1/tasks/:id` - Update task
- `DELETE /api/v1/tasks/:id` - Delete task
- `PATCH /api/v1/tasks/:id/move` - Move task to different group/position

## Quick Steps - Development & Deployment

### Quick Start (Git Commands)

```bash
# Clone the repository
git clone https://gitlab.com/mayur.beldar/omega-board.git
cd omega-board

# Install dependencies
npm install

# Setup environment files
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env

# Generate Prisma client and push schema
npm run db:generate
npm run db:push

# Start development server
npm run dev
```

### Quick Deploy to Heroku

```bash
# Login to Heroku (if not already logged in)
heroku login

# Add Heroku remote (first time only)
heroku git:remote -a monday-backend

# Deploy to Heroku
git add -A
git commit -m "Your commit message"
git push origin main      # Push to GitLab
git push heroku main      # Deploy to Heroku

# View logs
heroku logs --tail

# Open the app
heroku open
```

### Common Git Commands

```bash
# Check status
git status

# Pull latest changes
git pull origin main

# Create a new branch
git checkout -b feature/your-feature-name

# Merge branch to main
git checkout main
git merge feature/your-feature-name

# Push changes
git push origin main
```

## Deployment

### Environment Variables

**Backend (Production)**:
```env
NODE_ENV=production
PORT=3001
DATABASE_URL=postgresql://...
JWT_ACCESS_SECRET=...
JWT_REFRESH_SECRET=...
CORS_ORIGIN=https://your-frontend-domain.com
```

**Frontend (Production)**:
```env
VITE_API_URL=https://your-backend-domain.com/api/v1
```

### Deploy to Render/Railway

1. Create PostgreSQL database
2. Deploy backend as Node.js service
3. Deploy frontend as static site
4. Set environment variables

### Docker (Optional)

```dockerfile
# Backend Dockerfile
FROM node:18-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --only=production
COPY . .
RUN npm run build
EXPOSE 3001
CMD ["npm", "start"]
```

## Features

- [x] JWT authentication with refresh tokens
- [x] Workspace management
- [x] Project boards with task groups
- [x] Task management with priorities and due dates
- [x] User assignment
- [x] Role-based access control
- [ ] Real-time updates (WebSocket)
- [ ] File attachments
- [ ] Activity timeline
- [ ] Notifications
- [ ] GraphQL API

## License

MIT
