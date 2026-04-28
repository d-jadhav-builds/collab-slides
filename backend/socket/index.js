import { verifySocketToken } from '../middleware/auth.js';
import Slide from '../models/Slide.js';
import Presentation from '../models/Presentation.js';

export const setupSocket = (io) => {
  // Authentication middleware for socket
  io.use(async (socket, next) => {
    const token = socket.handshake.auth.token;
    
    if (!token) {
      return next(new Error('Authentication error: No token provided'));
    }

    const user = await verifySocketToken(token);
    
    if (!user) {
      return next(new Error('Authentication error: Invalid token'));
    }

    socket.user = user;
    next();
  });

  io.on('connection', (socket) => {
    console.log(`User connected: ${socket.user.name} (${socket.user._id})`);

    // Join a presentation room
    socket.on('join-presentation', async (presentationId) => {
      try {
        const presentation = await Presentation.findById(presentationId);
        
        if (!presentation) {
          socket.emit('error', { message: 'Presentation not found' });
          return;
        }

        const hasAccess = 
          presentation.creator.toString() === socket.user._id.toString() ||
          presentation.collaborators.some(c => c.toString() === socket.user._id.toString());

        if (!hasAccess) {
          socket.emit('error', { message: 'Access denied' });
          return;
        }

        socket.join(presentationId);
        console.log(`${socket.user.name} joined presentation ${presentationId}`);
        
        // Notify others that a user joined
        socket.to(presentationId).emit('user-joined', {
          userId: socket.user._id,
          userName: socket.user.name
        });
      } catch (error) {
        socket.emit('error', { message: error.message });
      }
    });

    // Leave a presentation room
    socket.on('leave-presentation', (presentationId) => {
      socket.leave(presentationId);
      console.log(`${socket.user.name} left presentation ${presentationId}`);
      
      socket.to(presentationId).emit('user-left', {
        userId: socket.user._id,
        userName: socket.user.name
      });
    });

    // Handle slide update
    socket.on('slide-update', async (data) => {
      try {
        const { presentationId, slideId, canvasData } = data;

        const slide = await Slide.findById(slideId);

        if (!slide) {
          socket.emit('error', { message: 'Slide not found' });
          return;
        }

        // Check if slide is locked
        if (slide.lockedBy && slide.lockedBy.toString() !== socket.user._id.toString()) {
          socket.emit('error', { message: 'Slide is locked by another user' });
          return;
        }

        // Update slide in database
        slide.canvasData = canvasData;
        await slide.save();

        // Broadcast to all OTHER users in the presentation room
        socket.to(presentationId).emit('slide-updated', {
          slideId,
          canvasData,
          updatedBy: {
            userId: socket.user._id,
            userName: socket.user.name
          }
        });
      } catch (error) {
        socket.emit('error', { message: error.message });
      }
    });

    // Lock a slide
    socket.on('lock-slide', async (data) => {
      try {
        const { presentationId, slideId } = data;

        const slide = await Slide.findById(slideId);

        if (!slide) {
          socket.emit('error', { message: 'Slide not found' });
          return;
        }

        // Check if already locked by someone else
        if (slide.lockedBy && slide.lockedBy.toString() !== socket.user._id.toString()) {
          socket.emit('error', { message: 'Slide is already locked by another user' });
          return;
        }

        // Lock the slide
        slide.lockedBy = socket.user._id;
        slide.lockedAt = new Date();
        await slide.save();

        // Notify everyone in the room
        io.to(presentationId).emit('slide-locked', {
          slideId,
          lockedBy: {
            userId: socket.user._id,
            userName: socket.user.name
          }
        });

        console.log(`${socket.user.name} locked slide ${slideId}`);
      } catch (error) {
        socket.emit('error', { message: error.message });
      }
    });

    // Unlock a slide
    socket.on('unlock-slide', async (data) => {
      try {
        const { presentationId, slideId } = data;

        const slide = await Slide.findById(slideId);

        if (!slide) {
          socket.emit('error', { message: 'Slide not found' });
          return;
        }

        // Only the locker can unlock
        if (slide.lockedBy && slide.lockedBy.toString() !== socket.user._id.toString()) {
          socket.emit('error', { message: 'Only the locker can unlock this slide' });
          return;
        }

        // Unlock the slide
        slide.lockedBy = null;
        slide.lockedAt = null;
        await slide.save();

        // Notify everyone in the room
        io.to(presentationId).emit('slide-unlocked', {
          slideId,
          unlockedBy: {
            userId: socket.user._id,
            userName: socket.user.name
          }
        });

        console.log(`${socket.user.name} unlocked slide ${slideId}`);
      } catch (error) {
        socket.emit('error', { message: error.message });
      }
    });

    // Handle disconnect
    socket.on('disconnect', () => {
      console.log(`User disconnected: ${socket.user.name} (${socket.user._id})`);
      
      // Note: We don't auto-unlock slides on disconnect
      // This is by design - the locking user must explicitly unlock
      // Future enhancement: Add a timeout mechanism
    });
  });
};