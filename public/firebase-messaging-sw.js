importScripts('https://www.gstatic.com/firebasejs/10.8.0/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/10.8.0/firebase-messaging-compat.js');

// Credenciales públicas reales (seguridad garantizada por Firestore Rules, no por ocultarlas)
firebase.initializeApp({
  apiKey: "AIzaSyD8lSjoGXYBRo8HDm8fQtmJWT9FQrEVtHg",
  authDomain: "cube-b5537.firebaseapp.com",
  databaseURL: "https://cube-b5537-default-rtdb.firebaseio.com",
  projectId: "cube-b5537",
  storageBucket: "cube-b5537.appspot.com",
  messagingSenderId: "746288096117",
  appId: "1:746288096117:web:4a121eea0fc0e72fb5e93c"
});

const messaging = firebase.messaging();

// Manejo de notificaciones en segundo plano
messaging.onBackgroundMessage((payload) => {
  console.log('[firebase-messaging-sw.js] Recibido mensaje en segundo plano: ', payload);
  const notificationTitle = payload.notification?.title || 'Portal Barrios';
  const notificationOptions = {
    body: payload.notification?.body || '',
    icon: '/favicon.ico'
  };

  self.registration.showNotification(notificationTitle, notificationOptions);
});
