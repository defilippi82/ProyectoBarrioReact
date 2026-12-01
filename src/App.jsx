import React, { useEffect, useContext, useState } from 'react';
import { HashRouter as Router, Routes, Route, Navigate } from "react-router-dom";
import { messagingReady, auth } from './firebaseConfig/firebase.js';
import { onMessage } from "firebase/messaging";
import { getFirestore, doc, setDoc } from "firebase/firestore";

// --- LIBRERÍA DE TUTORIAL ---
import Joyride, { STATUS } from 'react-joyride';
import { GodPanel } from './components/Admin/GodPanel.jsx';

// --- CONTEXTO ---
import { UserProvider, UserContext } from './components/Services/UserContext';

// --- COMPONENTES DE VISTA ---
import { NavbarComponent } from './components/Views/Navbar.jsx';
import { Footer } from './components/Views/Footer';
import { Login } from "./utils/Login";
import { Privacidad } from "./components/Views/Privacidad";
import { RiverNavbarBanner } from './components/Views/RiverNavbarBanner.jsx';

// --- COMPONENTES DE SOCIOS / INICIO ---
import { Panico } from './components/Socios/Panico';
import { Contacto } from "./components/Socios/Contacto";
import { Novedades } from "./components/Socios/Novedades.jsx";

// --- COMPONENTES DE SERVICIOS ---
import { Invitados } from "./components/Socios/Invitados.jsx";
import { Alquileres } from "./components/Socios/Alquileres.jsx";
import { EditarPublicacion } from "./components/Services/EditarPublicacion";
import { Mensajeria } from "./components/Services/Mensajeria";
import { RegistrarReserva } from "./components/Services/RegistrarReservas";
import { RegistrarSocio } from "./components/Admin/RegistrarSocios.jsx";

// --- COMPONENTES DE ADMINISTRACIÓN ---
import { Administracion } from "./components/Admin/Administracion";
import { AdminMensajeria } from "./components/Admin/AdminMensajeria.jsx";
import { Reservas } from "./components/Admin/Reservas";
import { EditarReserva } from "./components/Admin/EditarReserva";
import { EditarSocio } from "./components/Admin/EditarSocio";

// --- COMPONENTES DE SEGURIDAD ---
import { SeguridadDashboard } from "./components/Seguridad/SeguridadDashboard";

// --- ESTILOS ---
import './css/App.css';
import "react-day-picker/dist/style.css";
import Swal from 'sweetalert2'; // Para alertas visuales lindas

const AppContent = () => {
  const { userData, setUserData, loading } = useContext(UserContext);
  
  // --- ESTADO Y PASOS DEL TUTORIAL ---
  const [runTutorial, setRunTutorial] = useState(false);

  // --- PROTECTED ROUTE ---
  const ProtectedRoute = ({ children, rol }) => {
    if (loading) return null;
    if (!userData) return <Navigate to="/login" />;
    if (rol === 'god' && !userData.rol?.god) return <Navigate to="/novedades" />;
    if (rol === 'admin' && !userData.rol?.administrador && !userData.rol?.god) return <Navigate to="/novedades" />;
    if (rol === 'guardia' && !userData.rol?.seguridad && !userData.rol?.administrador && !userData.rol?.god) return <Navigate to="/novedades" />;
    return children;
  };

  const [steps] = useState([
  {
    target: '.navbar', // Clase CSS del elemento
    content: 'Bienvenido a Portal-Barrios. Esta es tu barra principal.',
    placement: 'bottom',
    disableBeacon: true,
  },
  {
    target: '.titulo-novedades', // Clase de la pestaña Novedades
    content: 'Aquí verás los anuncios importantes del barrio.',
  },
  {
      target: '.btn-agregar-novedad', // La clase del botón verde
      content: 'Usa este botón para publicar una nueva noticia o contacto.',
    },
  {
    target: 'a[href*="mensajeria"]', // Clase de la pestaña Teléfonos
    content: 'En esta sección puedes enviar mensajes a sus vecinos del barrio.',
  },
  {
    target: 'a[href*="alquileres"]', // Clase de la pestaña Teléfonos
    content: 'En esta sección puedes crear avisos para alquileres en el barrio.',
  },
  {
    target: 'a[href*="invitados"]', // Clase de la pestaña Teléfonos
    content: 'En esta sección puedes enviar invitaciones o crear listas para luego autorizar el ingreso a sus invitados.',
  },
  {
    target: 'a[href*="panico"]', // Clase de la pestaña Teléfonos
    content: 'En esta sección puedes enviar Alertas de ayuda por emergencias a vecinos y/o guardia(todavia sin habilitar).',
  },
  {
    target: '.btn-guia-ayuda', // Clase que pusimos en el Navbar
    content: 'Usa este botón si quieres repetir esta guía más tarde.',
  }
]);

  // Lógica para mostrar el tutorial la primera vez
  useEffect(() => {
    const hasSeen = localStorage.getItem('cube_tutorial_visto');
    if (!hasSeen && userData) {
      setRunTutorial(true);
    }
  }, [userData]);

  const handleJoyrideCallback = (data) => {
    const { status } = data;
    if ([STATUS.FINISHED, STATUS.SKIPPED].includes(status)) {
      localStorage.setItem('cube_tutorial_visto', 'true');
      setRunTutorial(false);
    }
  };

  // --- LÓGICA DE FIREBASE MESSAGING (guard para iOS Safari / no-PWA) ---
  useEffect(() => {
    if (!userData) return;
    let cleanupFn = null;

    const solicitarYEscucharNotificaciones = async () => {
      try {
        const msgInstance = await messagingReady;
        if (!msgInstance) return; // iOS Safari / contexto sin soporte

        const permission = await Notification.requestPermission();
        if (permission === 'granted') {
          const { getToken: getTokenFCM } = await import('firebase/messaging');
          const currentToken = await getTokenFCM(msgInstance, {
            vapidKey: 'BC1dFTH3QJeInZ8LL-2ZrBj6EXE8iWmDu7PDfDGhx7LiADYJ_KjzZdK-izhIaPOpmI2qQ0cveH_fl5orZ1znFTw'
          });
          if (currentToken && auth.currentUser) {
            const db = getFirestore();
            const usuarioRef = doc(db, 'usuarios', auth.currentUser.uid);
            await setDoc(usuarioRef, { fcmToken: currentToken }, { merge: true });
          }
        }

        cleanupFn = onMessage(msgInstance, (payload) => {
          Swal.fire({
            title: payload.notification?.title || 'Nuevo Mensaje',
            text: payload.notification?.body || '',
            icon: 'info',
            toast: true,
            position: 'top-end',
            showConfirmButton: false,
            timer: 5000,
            timerProgressBar: true
          });
        });
      } catch (error) {
        console.error('Error al registrar notificaciones push:', error);
      }
    };

    solicitarYEscucharNotificaciones();
    return () => { if (cleanupFn) cleanupFn(); };
  }, [userData]);

  const handleLogout = () => {
    localStorage.removeItem('userData');
    setUserData(null);
  };

  if (loading) return null;

  return (
    <Router>
    <div className="App container" style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', padding: '0rem auto' }}>
      {/* COMPONENTE JOYRIDE PARA EL TUTORIAL */}
      <Joyride
        steps={steps}
        run={runTutorial}
        continuous={true}
        showSkipButton={true}
        showProgress={true}
        callback={handleJoyrideCallback}
        locale={{
          back: 'Atrás',
          close: 'Cerrar',
          last: 'Finalizar',
          next: 'Siguiente',
          skip: 'Saltar guía'
        }}
        styles={{
          options: {
            primaryColor: '#0d6efd',
            zIndex: 10000,
          }
        }}
      />

      {/* Navbar con la función para reiniciar el tutorial */}
      <NavbarComponent 
        handleLogout={handleLogout} 
        startTutorial={() => setRunTutorial(true)} 
      />
      {/* --- BANNER DE RÍOS VISIBLE SOLO SI HAY USUARIO LOGUEADO --- */}
      {userData && <RiverNavbarBanner />}

      <main style={{ marginBottom: '24px', marginTop: userData ? '16px' : '80px', padding: '0rem auto' }}>
        <Routes>
          <Route path="/" element={userData ? <Navigate to="/novedades" /> : <Login />} />
          <Route path="/login" element={!userData ? <Login /> : <Navigate to="/novedades" />} />

          {/* Rutas Protegidas — solo autenticado */}
          <Route path="/panico" element={userData ? <Panico /> : <Navigate to="/login" />} />
          <Route path="/invitados" element={userData ? <Invitados /> : <Navigate to="/login" />} />
          <Route path="/novedades" element={userData ? <Novedades /> : <Navigate to="/login" />} />
          <Route path="/alquileres" element={userData ? <Alquileres /> : <Navigate to="/login" />} />
          <Route path="/editar-publicacion/:id" element={userData ? <EditarPublicacion /> : <Navigate to="/login" />} />
          <Route path="/mensajeria" element={userData ? <Mensajeria /> : <Navigate to="/login" />} />
          <Route path="/privacidad" element={userData ? <Privacidad /> : <Navigate to="/login" />} />
          <Route path="/contacto" element={userData ? <Contacto /> : <Navigate to="/login" />} />

          {/* Rutas Protegidas — requieren rol administrador o god */}
          <Route path="/administracion" element={<ProtectedRoute rol="admin"><Administracion /></ProtectedRoute>} />
          <Route path="/campanas" element={<ProtectedRoute rol="admin"><AdminMensajeria /></ProtectedRoute>} />
          <Route path="/reservas" element={<ProtectedRoute rol="admin"><Reservas /></ProtectedRoute>} />
          <Route path="/reservas/create" element={<ProtectedRoute rol="admin"><RegistrarReserva /></ProtectedRoute>} />
          <Route path="/reservas/edit/:id" element={<ProtectedRoute rol="admin"><EditarReserva /></ProtectedRoute>} />
          <Route path="/socios/edit/:id" element={<ProtectedRoute rol="admin"><EditarSocio /></ProtectedRoute>} />

          {/* Rutas Protegidas — requieren rol guardia, administrador o god */}
          <Route path="/seguridad" element={<ProtectedRoute rol="guardia"><SeguridadDashboard /></ProtectedRoute>} />

          {/* Rutas Protegidas — solo god */}
          <Route path="/god-panel" element={<ProtectedRoute rol="god"><GodPanel /></ProtectedRoute>} />

          {/* Ruta pública de registro */}
          <Route path="/socios/create" element={<RegistrarSocio />} />
          <Route path="*" element={<Navigate to="/" />} />
        </Routes>
      </main>
      <Footer />
    </div>
    </Router>
  );
};

export const App = () => {
  return (
    <UserProvider>
      
        <AppContent />
      
    </UserProvider>
  );
};