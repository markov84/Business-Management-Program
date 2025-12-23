import { Server } from 'socket.io';
import jwt from 'jsonwebtoken';
import logger from '../utils/logger.js';
import { redis } from '../config/database.js';

let io = null;
const connectedUsers = new Map(); // Store active connections
const roomStats = new Map(); // Store room statistics

// Initialize Socket.IO server
export const initializeSocket = (server) => {
  io = new Server(server, {
    cors: {
      origin: process.env.NODE_ENV === 'production' 
        ? process.env.CLIENT_URL 
        : ["http://localhost:3000", "http://localhost:3001"],
      methods: ["GET", "POST"],
      credentials: true
    },
    pingTimeout: 60000,
    pingInterval: 25000,
    transports: ['websocket', 'polling'],
    allowEIO3: true
  });

  // Authentication middleware for Socket.IO
  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth.token || socket.handshake.headers.authorization?.split(' ')[1];
      
      if (!token) {
        return next(new Error('Authentication error: No token provided'));
      }

      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      const user = decoded; // In production, fetch full user from database
      
      socket.userId = user.userId;
      socket.userRole = user.role;
      socket.storeId = user.storeId;
      
      logger.logSocket('User authenticated', {
        userId: user.userId,
        role: user.role,
        storeId: user.storeId,
        socketId: socket.id
      });
      
      next();
    } catch (error) {
      logger.logError('Socket authentication error', error);
      next(new Error('Authentication error: Invalid token'));
    }
  });

  // Connection handling
  io.on('connection', (socket) => {
    handleConnection(socket);
  });

  logger.info('✅ Socket.IO initialized successfully');
  return io;
};

// Handle new socket connection
const handleConnection = (socket) => {
  const { userId, userRole, storeId } = socket;
  
  // Store connection info
  connectedUsers.set(userId, {
    socketId: socket.id,
    role: userRole,
    storeId,
    connectedAt: new Date(),
    lastActivity: new Date()
  });

  logger.logSocket('User connected', {
    userId,
    role: userRole,
    storeId,
    socketId: socket.id,
    totalConnected: connectedUsers.size
  });

  // Join role-based rooms
  socket.join(`role:${userRole}`);
  
  // Join store-specific rooms if applicable
  if (storeId) {
    socket.join(`store:${storeId}`);
  }
  
  // Join user-specific room
  socket.join(`user:${userId}`);

  // Emit connection success
  socket.emit('connected', {
    message: 'Successfully connected to real-time updates',
    userId,
    role: userRole,
    timestamp: new Date()
  });

  // Broadcast user online status to relevant rooms
  broadcastUserStatus(userId, 'online', userRole, storeId);

  // Handle various socket events
  setupSocketEvents(socket);

  // Handle disconnection
  socket.on('disconnect', () => handleDisconnection(socket));
};

// Setup socket event listeners
const setupSocketEvents = (socket) => {
  const { userId, userRole, storeId } = socket;

  // Update user activity
  socket.on('activity', () => {
    updateUserActivity(userId);
  });

  // Join specific rooms
  socket.on('joinRoom', (room) => {
    if (canJoinRoom(userRole, room)) {
      socket.join(room);
      socket.emit('roomJoined', { room });
      updateRoomStats(room, 'join');
    } else {
      socket.emit('error', { message: 'Access denied to room' });
    }
  });

  // Leave specific rooms
  socket.on('leaveRoom', (room) => {
    socket.leave(room);
    socket.emit('roomLeft', { room });
    updateRoomStats(room, 'leave');
  });

  // Handle real-time messaging
  socket.on('sendMessage', async (data) => {
    await handleMessage(socket, data);
  });

  // Handle typing indicators
  socket.on('typing', (data) => {
    socket.to(data.room).emit('userTyping', {
      userId,
      room: data.room,
      timestamp: new Date()
    });
  });

  socket.on('stopTyping', (data) => {
    socket.to(data.room).emit('userStoppedTyping', {
      userId,
      room: data.room
    });
  });

  // Handle order updates (for managers/employees)
  socket.on('subscribeToOrders', () => {
    if (userRole === 'admin' || userRole === 'manager' || userRole === 'employee') {
      const room = storeId ? `orders:${storeId}` : 'orders:all';
      socket.join(room);
      socket.emit('subscribedToOrders', { room });
    }
  });

  // Handle inventory updates
  socket.on('subscribeToInventory', () => {
    if (userRole === 'admin' || userRole === 'manager' || userRole === 'employee') {
      const room = storeId ? `inventory:${storeId}` : 'inventory:all';
      socket.join(room);
      socket.emit('subscribedToInventory', { room });
    }
  });

  // Handle customer notifications
  socket.on('subscribeToNotifications', () => {
    socket.join(`notifications:${userId}`);
    socket.emit('subscribedToNotifications');
  });

  // Handle analytics updates (admin/managers only)
  socket.on('subscribeToAnalytics', () => {
    if (userRole === 'admin' || userRole === 'manager') {
      socket.join('analytics');
      socket.emit('subscribedToAnalytics');
    }
  });
};

// Handle disconnection
const handleDisconnection = (socket) => {
  const { userId, userRole, storeId } = socket;
  
  connectedUsers.delete(userId);
  
  logger.logSocket('User disconnected', {
    userId,
    role: userRole,
    storeId,
    socketId: socket.id,
    totalConnected: connectedUsers.size
  });

  // Broadcast user offline status
  broadcastUserStatus(userId, 'offline', userRole, storeId);
};

// Handle real-time messages
const handleMessage = async (socket, data) => {
  try {
    const { room, message, type = 'text' } = data;
    const { userId, userRole } = socket;

    // Validate message
    if (!message || !room) {
      socket.emit('error', { message: 'Message and room are required' });
      return;
    }

    // Check if user can send to this room
    if (!canSendToRoom(userRole, room)) {
      socket.emit('error', { message: 'Access denied to send messages to this room' });
      return;
    }

    const messageData = {
      id: generateMessageId(),
      userId,
      room,
      message,
      type,
      timestamp: new Date(),
      read: false
    };

    // Store message in Redis for persistence
    await storeMessage(messageData);

    // Emit to room
    socket.to(room).emit('newMessage', messageData);
    socket.emit('messageSent', { id: messageData.id });

    logger.logSocket('Message sent', {
      messageId: messageData.id,
      userId,
      room,
      type
    });

  } catch (error) {
    logger.logError('Error handling message', error);
    socket.emit('error', { message: 'Failed to send message' });
  }
};

// Utility functions
const canJoinRoom = (role, room) => {
  // Define room access permissions
  const roomPermissions = {
    admin: /^(role:|store:|user:|orders:|inventory:|analytics|notifications:)/,
    manager: /^(role:manager|role:employee|store:|user:|orders:|inventory:|notifications:)/,
    employee: /^(role:employee|store:|user:|orders:|inventory:|notifications:)/,
    customer: /^(user:|notifications:)/
  };

  return roomPermissions[role]?.test(room) || false;
};

const canSendToRoom = (role, room) => {
  // Similar to canJoinRoom but more restrictive for sending messages
  return canJoinRoom(role, room) && !room.startsWith('analytics');
};

const updateUserActivity = (userId) => {
  const user = connectedUsers.get(userId);
  if (user) {
    user.lastActivity = new Date();
  }
};

const updateRoomStats = (room, action) => {
  const stats = roomStats.get(room) || { users: 0, messages: 0 };
  if (action === 'join') {
    stats.users++;
  } else if (action === 'leave') {
    stats.users = Math.max(0, stats.users - 1);
  } else if (action === 'message') {
    stats.messages++;
  }
  roomStats.set(room, stats);
};

const broadcastUserStatus = (userId, status, role, storeId) => {
  const statusData = {
    userId,
    status,
    timestamp: new Date()
  };

  // Broadcast to role rooms
  io.to(`role:${role}`).emit('userStatusChange', statusData);
  
  // Broadcast to store room if applicable
  if (storeId) {
    io.to(`store:${storeId}`).emit('userStatusChange', statusData);
  }
};

const generateMessageId = () => {
  return `msg_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
};

const storeMessage = async (messageData) => {
  try {
    const key = `message:${messageData.room}:${messageData.id}`;
    await redis.set(key, messageData, 86400); // Store for 24 hours
    
    // Add to room message list
    const listKey = `messages:${messageData.room}`;
    await redis.increment(listKey); // Simple counter for now
    
  } catch (error) {
    logger.logError('Error storing message', error);
  }
};

// Public functions for emitting events from other parts of the application

export const emitToUser = (userId, event, data) => {
  if (io) {
    io.to(`user:${userId}`).emit(event, data);
    logger.logSocket(`Event emitted to user ${userId}`, { event, data });
  }
};

export const emitToStore = (storeId, event, data) => {
  if (io) {
    io.to(`store:${storeId}`).emit(event, data);
    logger.logSocket(`Event emitted to store ${storeId}`, { event, data });
  }
};

export const emitToRole = (role, event, data) => {
  if (io) {
    io.to(`role:${role}`).emit(event, data);
    logger.logSocket(`Event emitted to role ${role}`, { event, data });
  }
};

export const emitToAll = (event, data) => {
  if (io) {
    io.emit(event, data);
    logger.logSocket('Event emitted to all users', { event, data });
  }
};

// Order-related real-time events
export const notifyOrderUpdate = (order, action = 'updated') => {
  const data = { order, action, timestamp: new Date() };
  
  // Notify customer
  emitToUser(order.customer, 'orderUpdate', data);
  
  // Notify store staff
  emitToStore(order.store, 'orderUpdate', data);
  
  // Notify all managers and admins
  emitToRole('manager', 'orderUpdate', data);
  emitToRole('admin', 'orderUpdate', data);
};

// Inventory-related real-time events
export const notifyInventoryUpdate = (storeId, product, change) => {
  const data = { 
    product, 
    change, 
    storeId, 
    timestamp: new Date() 
  };
  
  // Notify specific store
  emitToStore(storeId, 'inventoryUpdate', data);
  
  // Notify managers and admins
  emitToRole('manager', 'inventoryUpdate', data);
  emitToRole('admin', 'inventoryUpdate', data);
};

// Analytics-related real-time events
export const notifyAnalyticsUpdate = (data) => {
  if (io) {
    io.to('analytics').emit('analyticsUpdate', {
      ...data,
      timestamp: new Date()
    });
  }
};

// System notifications
export const broadcastSystemNotification = (notification) => {
  emitToAll('systemNotification', {
    ...notification,
    timestamp: new Date()
  });
};

// Get connection statistics
export const getConnectionStats = () => {
  return {
    totalConnections: connectedUsers.size,
    usersByRole: Array.from(connectedUsers.values()).reduce((acc, user) => {
      acc[user.role] = (acc[user.role] || 0) + 1;
      return acc;
    }, {}),
    roomStats: Object.fromEntries(roomStats),
    uptime: process.uptime()
  };
};

// Get online users
export const getOnlineUsers = () => {
  return Array.from(connectedUsers.entries()).map(([userId, info]) => ({
    userId,
    role: info.role,
    storeId: info.storeId,
    connectedAt: info.connectedAt,
    lastActivity: info.lastActivity
  }));
};

export default {
  initializeSocket,
  emitToUser,
  emitToStore,
  emitToRole,
  emitToAll,
  notifyOrderUpdate,
  notifyInventoryUpdate,
  notifyAnalyticsUpdate,
  broadcastSystemNotification,
  getConnectionStats,
  getOnlineUsers
};