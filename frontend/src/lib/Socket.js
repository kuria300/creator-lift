const sockets = { chat: null, notifications: null };

// 0 connecting, 1 open, 2 closing, 3 closed
const isActive = (socket) => socket && socket.readyState <= 1;

// the browser attaches the HttpOnly access_token cookie to the handshake itself, so no token is read or sent here
const connect = (name, path) => {
    const baseUrl = import.meta.env.VITE_SERVER_URL
        .replace(/^http/, "ws")
        .replace(/\/$/, "");

    const socket = new WebSocket(`${baseUrl}${path}`);
    sockets[name] = socket;

    socket.onopen = () => console.log(`${name} socket connected`);
    socket.onerror = (e) => console.error(`${name} socket error`, e);
    socket.onclose = (e) => {
        console.log(`${name} socket disconnected`, e.code, e.reason);
        if (sockets[name] === socket) sockets[name] = null; // ignore stale sockets
    };
};

// call only once the user is known to be signed in (useAuthSocket waits for /api/me); a missing or expired
// cookie means the server closes the socket
export const singletonSockets = () => {
    if (!isActive(sockets.chat)) connect("chat", "/ws/chat/");
    if (!isActive(sockets.notifications)) connect("notifications", "/ws/notifications/");

    return { chatSocket: sockets.chat, notificationSocket: sockets.notifications };
};

export const closeSockets = () => {
    sockets.chat?.close(1000);
    sockets.notifications?.close(1000);
    sockets.chat = null;
    sockets.notifications = null;
};