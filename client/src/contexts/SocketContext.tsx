import React, { createContext, useContext, useEffect, useState, ReactNode } from 'react';
import { io, Socket } from 'socket.io-client';
import { useAuth } from './AuthContext';
import toast from 'react-hot-toast';

interface SocketContextType {
  socket: Socket | null;
  isConnected: boolean;
  sendMessage: (recipientId: string, content: string) => void;
  joinForum: (forumId: string) => void;
  leaveForum: (forumId: string) => void;
  setTyping: (recipientId: string, isTyping: boolean) => void;
  markAsRead: (senderId: string) => void;
}

const SocketContext = createContext<SocketContextType | undefined>(undefined);

export const useSocket = () => {
  const context = useContext(SocketContext);
  if (context === undefined) {
    throw new Error('useSocket must be used within a SocketProvider');
  }
  return context;
};

interface SocketProviderProps {
  children: ReactNode;
}

export const SocketProvider: React.FC<SocketProviderProps> = ({ children }) => {
  const { token, user } = useAuth();
  const [socket, setSocket] = useState<Socket | null>(null);
  const [isConnected, setIsConnected] = useState(false);

  useEffect(() => {
    if (!token || !user) {
      if (socket) {
        socket.disconnect();
        setSocket(null);
        setIsConnected(false);
      }
      return;
    }

    // Create socket connection
    const newSocket = io(process.env.REACT_APP_WS_URL || 'ws://localhost:5000', {
      auth: {
        token,
      },
      transports: ['websocket', 'polling'],
    });

    newSocket.on('connect', () => {
      console.log('Socket connected');
      setIsConnected(true);
    });

    newSocket.on('disconnect', () => {
      console.log('Socket disconnected');
      setIsConnected(false);
    });

    newSocket.on('connect_error', (error) => {
      console.error('Socket connection error:', error);
      toast.error('Connection error. Please refresh the page.');
    });

    // Handle new messages
    newSocket.on('new_message', (data) => {
      console.log('New message received:', data);
      toast.success(`New message from ${data.data.sender_username}`, {
        duration: 4000,
      });
    });

    // Handle message sent confirmation
    newSocket.on('message_sent', (data) => {
      console.log('Message sent successfully:', data);
    });

    // Handle typing indicators
    newSocket.on('user_typing', (data) => {
      console.log('User typing:', data);
    });

    newSocket.on('user_stopped_typing', (data) => {
      console.log('User stopped typing:', data);
    });

    // Handle read receipts
    newSocket.on('messages_read', (data) => {
      console.log('Messages read by:', data);
    });

    // Handle user status changes
    newSocket.on('user_status_changed', (data) => {
      console.log('User status changed:', data);
    });

    // Handle notifications
    newSocket.on('notification', (data) => {
      console.log('Notification received:', data);
      toast(data.message, {
        icon: data.type === 'success' ? '✅' : data.type === 'error' ? '❌' : 'ℹ️',
      });
    });

    setSocket(newSocket);

    return () => {
      newSocket.disconnect();
    };
  }, [token, user]);

  const sendMessage = (recipientId: string, content: string) => {
    if (socket && isConnected) {
      socket.emit('send_message', { recipientId, content });
    } else {
      toast.error('Not connected. Please refresh the page.');
    }
  };

  const joinForum = (forumId: string) => {
    if (socket && isConnected) {
      socket.emit('join_forum', { forumId });
    }
  };

  const leaveForum = (forumId: string) => {
    if (socket && isConnected) {
      socket.emit('leave_forum', { forumId });
    }
  };

  const setTyping = (recipientId: string, isTyping: boolean) => {
    if (socket && isConnected) {
      if (isTyping) {
        socket.emit('typing_start', { recipientId });
      } else {
        socket.emit('typing_stop', { recipientId });
      }
    }
  };

  const markAsRead = (senderId: string) => {
    if (socket && isConnected) {
      socket.emit('mark_read', { senderId });
    }
  };

  const value: SocketContextType = {
    socket,
    isConnected,
    sendMessage,
    joinForum,
    leaveForum,
    setTyping,
    markAsRead,
  };

  return (
    <SocketContext.Provider value={value}>
      {children}
    </SocketContext.Provider>
  );
}; 