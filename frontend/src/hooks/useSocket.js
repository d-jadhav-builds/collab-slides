import { useEffect, useRef, useCallback } from 'react';
import { io } from 'socket.io-client';
import { useAuth } from '../contexts/AuthContext';

const useSocket = () => {
  const { token } = useAuth();
  const socketRef = useRef(null);
  const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || 'http://localhost:5000';

  useEffect(() => {
    if (!token) return;
    const socket = io(SOCKET_URL, {
      auth: { token },
      transports: ['websocket', 'polling']
    });
    socket.on('connect', () => console.log('Socket connected:', socket.id));
    socket.on('connect_error', (error) => console.error('Socket connection error:', error.message));
    socket.on('disconnect', (reason) => console.log('Socket disconnected:', reason));
    socketRef.current = socket;
    return () => { if (socket) socket.disconnect(); };
  }, [token]);

  const joinPresentation = useCallback((presentationId) => {
    if (socketRef.current) socketRef.current.emit('join-presentation', presentationId);
  }, []);

  const leavePresentation = useCallback((presentationId) => {
    if (socketRef.current) socketRef.current.emit('leave-presentation', presentationId);
  }, []);

  const emitSlideUpdate = useCallback((presentationId, slideId, canvasData) => {
    if (socketRef.current) socketRef.current.emit('slide-update', { presentationId, slideId, canvasData });
  }, []);

  const emitLockSlide = useCallback((presentationId, slideId) => {
    if (socketRef.current) socketRef.current.emit('lock-slide', { presentationId, slideId });
  }, []);

  const emitUnlockSlide = useCallback((presentationId, slideId) => {
    if (socketRef.current) socketRef.current.emit('unlock-slide', { presentationId, slideId });
  }, []);

  // NEW: emit slide added
  const emitSlideAdded = useCallback((presentationId, slide) => {
    if (socketRef.current) socketRef.current.emit('slide-added', { presentationId, slide });
  }, []);

  const onSlideUpdated = useCallback((callback) => {
    if (socketRef.current) socketRef.current.on('slide-updated', callback);
    return () => { if (socketRef.current) socketRef.current.off('slide-updated', callback); };
  }, []);

  const onSlideLocked = useCallback((callback) => {
    if (socketRef.current) socketRef.current.on('slide-locked', callback);
    return () => { if (socketRef.current) socketRef.current.off('slide-locked', callback); };
  }, []);

  const onSlideUnlocked = useCallback((callback) => {
    if (socketRef.current) socketRef.current.on('slide-unlocked', callback);
    return () => { if (socketRef.current) socketRef.current.off('slide-unlocked', callback); };
  }, []);

  const onError = useCallback((callback) => {
    if (socketRef.current) socketRef.current.on('error', callback);
    return () => { if (socketRef.current) socketRef.current.off('error', callback); };
  }, []);

  // NEW: listen for slide added
  const onSlideAdded = useCallback((callback) => {
    if (socketRef.current) socketRef.current.on('slide-added', callback);
    return () => { if (socketRef.current) socketRef.current.off('slide-added', callback); };
  }, []);

  return {
    socket: socketRef.current,
    joinPresentation,
    leavePresentation,
    emitSlideUpdate,
    emitLockSlide,
    emitUnlockSlide,
    emitSlideAdded,          // NEW
    onSlideUpdated,
    onSlideLocked,
    onSlideUnlocked,
    onSlideAdded,            // NEW
    onError
  };
};

export { useSocket };