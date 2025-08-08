import React from 'react';
import { Routes, Route } from 'react-router-dom';
import { AuthProvider } from './contexts/AuthContext';
import { SocketProvider } from './contexts/SocketContext';
import Layout from './components/Layout';
import Home from './pages/Home';
import Login from './pages/Login';
import Register from './pages/Register';
import Dashboard from './pages/Dashboard';
import Forums from './pages/Forums';
import ForumDetail from './pages/ForumDetail';
import PostDetail from './pages/PostDetail';
import MoodTracker from './pages/MoodTracker';
import Journal from './pages/Journal';
import TherapistSearch from './pages/TherapistSearch';
import Messages from './pages/Messages';
import CrisisResources from './pages/CrisisResources';
import Profile from './pages/Profile';
import ProtectedRoute from './components/ProtectedRoute';
import CrisisButton from './components/CrisisButton';

function App() {
  return (
    <AuthProvider>
      <SocketProvider>
        <div className="min-h-screen bg-gray-50">
          <Layout>
            <Routes>
              <Route path="/" element={<Home />} />
              <Route path="/login" element={<Login />} />
              <Route path="/register" element={<Register />} />
              <Route path="/crisis" element={<CrisisResources />} />
              
              <Route path="/dashboard" element={
                <ProtectedRoute>
                  <Dashboard />
                </ProtectedRoute>
              } />
              
              <Route path="/forums" element={<Forums />} />
              <Route path="/forums/:id" element={<ForumDetail />} />
              <Route path="/posts/:id" element={<PostDetail />} />
              
              <Route path="/mood-tracker" element={
                <ProtectedRoute>
                  <MoodTracker />
                </ProtectedRoute>
              } />
              
              <Route path="/journal" element={
                <ProtectedRoute>
                  <Journal />
                </ProtectedRoute>
              } />
              
              <Route path="/therapists" element={<TherapistSearch />} />
              
              <Route path="/messages" element={
                <ProtectedRoute>
                  <Messages />
                </ProtectedRoute>
              } />
              
              <Route path="/profile" element={
                <ProtectedRoute>
                  <Profile />
                </ProtectedRoute>
              } />
            </Routes>
          </Layout>
          
          {/* Crisis Resources Button */}
          <CrisisButton />
        </div>
      </SocketProvider>
    </AuthProvider>
  );
}

export default App; 