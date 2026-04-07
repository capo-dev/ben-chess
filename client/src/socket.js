import { io } from 'socket.io-client';

/**
 * In production (Docker + nginx proxy), VITE_SERVER_URL is empty so we connect
 * to the same origin — nginx routes /socket.io/ to the backend.
 * In local dev, set VITE_SERVER_URL=http://localhost:3001 (or vite's proxy handles it).
 */
const SERVER_URL = import.meta.env.VITE_SERVER_URL ?? '';

const socket = io(SERVER_URL, {
  path: '/socket.io',
  autoConnect: true,
  reconnection: true,
  reconnectionAttempts: 10,
  reconnectionDelay: 1000,
  reconnectionDelayMax: 5000,
});

export default socket;
