import { createContext, useState, useEffect, useCallback } from 'react';
import PropTypes from 'prop-types';
import {
  doc, onSnapshot, collection, query, where, getDocs, setDoc, deleteDoc
} from 'firebase/firestore';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import { httpsCallable } from 'firebase/functions';
import { db, auth, functions } from '../../firebaseConfig/firebase';

export const UserContext = createContext();

const GOD_EMAIL = 'f.defilippi@gmail.com';
const GOD_BARRIO_KEY = 'godBarrioId';

const CSS_DEFAULTS = {
  '--primary-color':   '#2c3e50',
  '--secondary-color': '#18bc9c',
  '--navbar-bg':       '#343a40',
  '--bg-image':        'linear-gradient(135deg, #375DDB 0%, #308CA4 50%, #F7FEFF 100%)',
  '--bg-footer':       'linear-gradient(135deg, #375DDB 0%, #308CA4 50%, #F7FEFF 100%)',
};

const aplicarCSSDefaults = () => {
  const root = document.documentElement;
  Object.entries(CSS_DEFAULTS).forEach(([prop, val]) => root.style.setProperty(prop, val));
};

const sanitizarPerfil = (data, uid, email) => {
  const copia = { ...data };
  delete copia.contrasena;

  const isGod = copia.rol?.god === true || email?.toLowerCase() === GOD_EMAIL;
  const godBarrio = isGod ? localStorage.getItem(GOD_BARRIO_KEY) : null;

  return {
    uid,
    id: uid,
    email: email || copia.email || '',
    ...copia,
    barrioId: godBarrio || copia.barrioId || '',
  };
};

export const UserProvider = ({ children }) => {
  const [userData, setUserData]         = useState(null);
  const [barrioConfig, setBarrioConfig] = useState(null);
  const [loading, setLoading]           = useState(true);

  const migrarPerfilLegacy = useCallback(async (user) => {
    try {
      // 1. Intento vía Cloud Function (funciona para cualquier usuario legacy tras deploy)
      const vincular = httpsCallable(functions, 'vincularPerfilLegacy');
      const res = await vincular();
      if (res?.data?.ok) return true;
    } catch {
      // Si la función aún no está desplegada, fallback directo solo para la cuenta GOD
    }

    if (user.email?.toLowerCase() === GOD_EMAIL) {
      try {
        const q = query(collection(db, 'usuarios'), where('email', '==', user.email));
        const snap = await getDocs(q);
        if (!snap.empty) {
          const legacyDoc = snap.docs[0];
          const legacyData = { ...legacyDoc.data() };
          delete legacyData.contrasena;

          await setDoc(doc(db, 'usuarios', user.uid), {
            ...legacyData,
            uid: user.uid,
            email: user.email,
            rol: { ...(legacyData.rol || {}), god: true, administrador: true },
          });

          if (legacyDoc.id !== user.uid) {
            await deleteDoc(doc(db, 'usuarios', legacyDoc.id));
          }
          return true;
        }
      } catch (err) {
        console.error('Error en fallback de migración GOD:', err);
      }
    }
    return false;
  }, []);

  // ── 1. Autenticación + perfil de usuario ─────────────────────────────────
  useEffect(() => {
    let unsubUser = null;

    const unsubscribeAuth = onAuthStateChanged(auth, async (user) => {
      if (unsubUser) {
        unsubUser();
        unsubUser = null;
      }

      if (user) {
        const userRef = doc(db, 'usuarios', user.uid);
        let intentoMigracion = false;

        unsubUser = onSnapshot(
          userRef,
          async (docSnap) => {
            if (docSnap.exists()) {
              const perfil = sanitizarPerfil(docSnap.data(), user.uid, user.email);
              setUserData(perfil);
              localStorage.setItem('userData', JSON.stringify(perfil));
              setLoading(false);
            } else if (!intentoMigracion) {
              intentoMigracion = true;
              const migrado = await migrarPerfilLegacy(user);
              if (!migrado) {
                console.warn('Documento de usuario no encontrado en Firestore para UID:', user.uid);
                setUserData(null);
                localStorage.removeItem('userData');
                setLoading(false);
              }
            } else {
              setLoading(false);
            }
          },
          (error) => {
            console.error('Error al leer perfil:', error);
            setLoading(false);
          }
        );
      } else {
        setUserData(null);
        setBarrioConfig(null);
        localStorage.removeItem('userData');
        aplicarCSSDefaults();
        setLoading(false);
      }
    });

    return () => {
      unsubscribeAuth();
      if (unsubUser) unsubUser();
    };
  }, [migrarPerfilLegacy]);

  // ── 2. Configuración del barrio (estética + feature flags) ───────────────
  useEffect(() => {
    if (!userData?.barrioId) {
      setBarrioConfig(null);
      return;
    }

    const barrioRef = doc(db, 'configuracionBarrios', userData.barrioId);

    const unsubBarrio = onSnapshot(
      barrioRef,
      (snapshot) => {
        if (snapshot.exists()) {
          const data = snapshot.data();

          const etiquetasConfig = {
            distribucion: data.etiquetas?.distribucion || 'Isla',
            bloque:       data.etiquetas?.bloque       || 'Manzana',
            unidad:       data.etiquetas?.unidad       || 'Lote',
            documento:    data.etiquetas?.documento    || 'DNI',
          };

          setBarrioConfig({
            id: snapshot.id,
            ...data,
            isStandard:   data.plan === 'standard' || data.plan === 'full',
            isSeguridad:  data.plan === 'seguridad' || data.plan === 'full',
            isAdminPack:  data.plan === 'admin'     || data.plan === 'full',
            cupoAgotado:  (data.usuariosActuales || 0) >= (data.limiteUsuarios || 100),
            etiquetas:    etiquetasConfig,
            modulos: {
              invitados: {
                activo:          data.modulos?.invitados?.activo !== false,
                requierePatente: data.modulos?.invitados?.requierePatente || false,
              },
              panico: {
                activo:     data.modulos?.panico?.activo || false,
                tipoAlerta: data.modulos?.panico?.tipoAlerta || 'guardia',
              },
              mensajeria: {
                activo:                data.modulos?.mensajeria?.activo !== false,
                permitirVecinoAVecino: data.modulos?.mensajeria?.permitirVecinoAVecino || false,
              },
            },
          });

          setUserData((prev) =>
            prev
              ? {
                  ...prev,
                  nombreBarrio: data.nombre || prev.nombreBarrio,
                  etiquetas: etiquetasConfig,
                }
              : prev
          );

          const root = document.documentElement;
          root.style.setProperty('--primary-color',   data.colorPrincipal  || CSS_DEFAULTS['--primary-color']);
          root.style.setProperty('--secondary-color', data.colorSecundario || CSS_DEFAULTS['--secondary-color']);
          root.style.setProperty('--navbar-bg',       data.colorNavbar     || CSS_DEFAULTS['--navbar-bg']);
          root.style.setProperty(
            '--bg-image',
            data.fondoUrl ? `url(${data.fondoUrl})` : CSS_DEFAULTS['--bg-image']
          );
          root.style.setProperty(
            '--bg-footer',
            data.fondoUrl ? 'transparent' : CSS_DEFAULTS['--bg-footer']
          );
        }
        setLoading(false);
      },
      (error) => {
        console.warn('Error al cargar configuración de barrio:', error);
        setLoading(false);
      }
    );

    return () => unsubBarrio();
  }, [userData?.barrioId]);

  // ── 3. Cambio de barrio para GOD ─────────────────────────────────────────
  const cambiarBarrioGod = (nuevoBarrioId) => {
    if (!userData?.rol?.god || !nuevoBarrioId) return;
    localStorage.setItem(GOD_BARRIO_KEY, nuevoBarrioId);
    setUserData((prev) => (prev ? { ...prev, barrioId: nuevoBarrioId } : prev));
  };

  // ── 4. Cierre de sesión ──────────────────────────────────────────────────
  const logout = async () => {
    try {
      await signOut(auth);
    } catch (error) {
      console.error('Error al cerrar sesión:', error);
    } finally {
      localStorage.removeItem('userData');
      localStorage.removeItem(GOD_BARRIO_KEY);
      setUserData(null);
      setBarrioConfig(null);
      aplicarCSSDefaults();
    }
  };

  return (
    <UserContext.Provider value={{ userData, setUserData, barrioConfig, loading, logout, cambiarBarrioGod }}>
      {children}
    </UserContext.Provider>
  );
};

UserProvider.propTypes = {
  children: PropTypes.node.isRequired,
};
