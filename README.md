# Men's Mental Health Support Platform

A safe, anonymous space for men to share mental health experiences, connect with peers, and access resources.

## Features

- **Anonymous User Accounts**: Pseudonymous sign-up with option to remain anonymous
- **Community Forums**: Topic-based discussion boards with threaded posts and direct messaging
- **Self-Help Tools**: Mood tracking, breathing exercises, meditation videos, and journaling prompts
- **Therapist Search**: Find licensed therapists by location with detailed provider information
- **Crisis Resources**: Persistent access to crisis hotlines and support resources
- **Real-time Chat**: WebSocket-powered messaging system
- **Moderation Tools**: Post flagging and reporting system

## Tech Stack

- **Frontend**: React with TypeScript
- **Backend**: Node.js with Express
- **Databases**: PostgreSQL (user data) + MongoDB (posts/messages)
- **Authentication**: JWT tokens
- **Real-time**: WebSockets
- **Deployment**: Docker containers
- **Security**: HTTPS, encrypted data at rest

## Project Structure

```
mental-health-app/
├── client/                 # React frontend
├── server/                 # Node.js backend
├── docker-compose.yml      # Docker orchestration
├── .env.example           # Environment variables template
└── README.md              # This file
```

## Quick Start

### Prerequisites

- Node.js (v18+)
- Docker and Docker Compose
- PostgreSQL
- MongoDB

### Local Development Setup

1. **Clone and setup environment**:
   ```bash
   git clone <repository-url>
   cd mental-health-app
   cp .env.example .env
   # Edit .env with your configuration
   ```

2. **Start with Docker** (recommended):
   ```bash
   docker-compose up --build
   ```

3. **Manual setup**:
   ```bash
   # Install dependencies
   cd client && npm install
   cd ../server && npm install
   
   # Start databases
   docker-compose up -d postgres mongodb
   
   # Start backend
   cd server && npm run dev
   
   # Start frontend (new terminal)
   cd client && npm start
   ```

### Environment Variables

Create a `.env` file in the root directory:

```env
# Database
POSTGRES_URI=postgresql://username:password@localhost:5432/mental_health
MONGODB_URI=mongodb://localhost:27017/mental_health

# JWT
JWT_SECRET=your-super-secret-jwt-key

# External APIs
THERAPIST_API_KEY=your-api-key
GOOGLE_CLIENT_ID=your-google-client-id
GOOGLE_CLIENT_SECRET=your-google-client-secret

# Server
PORT=5000
NODE_ENV=development
```

## API Endpoints

### Authentication
- `POST /api/auth/register` - User registration
- `POST /api/auth/login` - User login
- `POST /api/auth/logout` - User logout
- `GET /api/auth/me` - Get current user

### Forums
- `GET /api/forums` - Get all forums
- `POST /api/forums` - Create new forum
- `GET /api/forums/:id/posts` - Get forum posts
- `POST /api/forums/:id/posts` - Create new post
- `POST /api/posts/:id/comments` - Add comment to post

### Self-Help Tools
- `POST /api/mood-tracker` - Log mood entry
- `GET /api/mood-tracker` - Get mood history
- `POST /api/journal` - Create journal entry
- `GET /api/journal` - Get journal entries

### Therapist Search
- `GET /api/therapists` - Search therapists
- `GET /api/therapists/:id` - Get therapist details

### Messages
- `GET /api/messages` - Get user messages
- `POST /api/messages` - Send message
- `GET /api/messages/:id` - Get conversation

## Security Features

- JWT-based authentication
- Password hashing with bcrypt
- HTTPS enforcement
- Data encryption at rest
- Input validation and sanitization
- Rate limiting
- CORS configuration

## Privacy & Data Protection

- Anonymous user support
- Optional profile information
- Encrypted sensitive data
- Clear privacy policy
- User data control
- GDPR compliance considerations

## Deployment

### Docker Deployment

1. Build and push to container registry:
   ```bash
   docker-compose -f docker-compose.prod.yml build
   docker-compose -f docker-compose.prod.yml push
   ```

2. Deploy to cloud platform:
   ```bash
   # AWS ECS, Google Cloud Run, or Azure Container Instances
   ```

### Manual Deployment

1. Set up production environment variables
2. Configure reverse proxy (nginx)
3. Set up SSL certificates
4. Configure database connections
5. Start application with PM2 or similar

## Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Add tests
5. Submit a pull request

## License

This project is licensed under the MIT License.

## Crisis Resources

If you're experiencing a mental health crisis:

- **National Suicide Prevention Lifeline**: 988 or 1-800-273-8255
- **Crisis Text Line**: Text HOME to 741741
- **Emergency**: 911

## Support

For technical support or feature requests, please open an issue in the repository. 