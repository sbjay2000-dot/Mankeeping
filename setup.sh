#!/bin/bash

echo "🚀 Setting up Men's Mental Health Support Platform"
echo "=================================================="

# Check if Docker is installed
if ! command -v docker &> /dev/null; then
    echo "❌ Docker is not installed. Please install Docker first."
    exit 1
fi

# Check if Docker Compose is installed
if ! command -v docker-compose &> /dev/null; then
    echo "❌ Docker Compose is not installed. Please install Docker Compose first."
    exit 1
fi

# Create .env file if it doesn't exist
if [ ! -f .env ]; then
    echo "📝 Creating .env file..."
    cat > .env << EOF
# Database Configuration
POSTGRES_URI=postgresql://postgres:password@localhost:5432/mental_health
MONGODB_URI=mongodb://localhost:27017/mental_health
REDIS_URL=redis://localhost:6379

# JWT Configuration
JWT_SECRET=your-super-secret-jwt-key-change-this-in-production
JWT_EXPIRES_IN=7d

# Server Configuration
PORT=5000
NODE_ENV=development
CORS_ORIGIN=http://localhost:3000

# External APIs (optional)
THERAPIST_API_KEY=your-therapist-api-key
GOOGLE_CLIENT_ID=your-google-client-id
GOOGLE_CLIENT_SECRET=your-google-client-secret

# Security
BCRYPT_ROUNDS=12
RATE_LIMIT_WINDOW_MS=900000
RATE_LIMIT_MAX_REQUESTS=100
EOF
    echo "✅ .env file created. Please edit it with your configuration."
fi

# Create logs directory
mkdir -p server/logs

echo "🔧 Building and starting services..."
docker-compose up --build -d

echo "⏳ Waiting for services to start..."
sleep 30

# Check if services are running
echo "🔍 Checking service status..."
docker-compose ps

echo ""
echo "🎉 Setup complete!"
echo ""
echo "📱 Your application should now be running at:"
echo "   Frontend: http://localhost:3000"
echo "   Backend API: http://localhost:5000"
echo ""
echo "📋 Next steps:"
echo "   1. Visit http://localhost:3000 to access the application"
echo "   2. Create an account to get started"
echo "   3. Explore the forums and features"
echo ""
echo "🔧 To stop the application:"
echo "   docker-compose down"
echo ""
echo "🔧 To view logs:"
echo "   docker-compose logs -f"
echo ""
echo "⚠️  Important:"
echo "   - Change the JWT_SECRET in .env for production"
echo "   - Set up proper SSL certificates for production"
echo "   - Configure your domain and update CORS settings"
echo ""
echo "🆘 Crisis Resources:"
echo "   - National Suicide Prevention Lifeline: 988"
echo "   - Crisis Text Line: Text HOME to 741741"
echo "   - Emergency: 911" 