import { useState, useEffect } from 'react';
import { Link, useNavigate } from "react-router-dom";
import {
  signInWithEmailAndPassword,
  sendPasswordResetEmail,
  signOut
} from "firebase/auth";
import {
  collection,
  getDocs,
  getDoc,
  doc,
  query,
  where,
  orderBy,
  setDoc,
  deleteDoc
} from "firebase/firestore";
import { httpsCallable } from "firebase/functions";
import { db, auth, functions } from "../firebaseConfig/firebase";
import Swal from "sweetalert2";
import withReactContent from "sweetalert2-react-content";

const MySwal = withReactContent(Swal);
const GOD_EMAIL = 'f.defilippi@gmail.com';

const obtenerErrorAuth = (code) => {
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Correo electrónico o contraseña incorrectos.';
    case 'auth/invalid-email':
      return 'El formato del correo electrónico no es válido.';
    case 'auth/user-disabled':
      return 'Esta cuenta fue deshabilitada por la administración.';
    case 'auth/too-many-requests':
      return 'Demasiados intentos fallidos. Espera unos minutos e intenta nuevamente.';
    case 'auth/network-request-failed':
      return 'Error de red. Verifica tu conexión a internet.';
    default:
      return 'No se pudo iniciar sesión. Verifica tus datos e intenta nuevamente.';
  }
};

export const Login = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [barrios, setBarrios] = useState([]);
  const [barrioSeleccionado, setBarrioSeleccionado] = useState('');
  const [enviando, setEnviando] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    const obtenerBarrios = async () => {
      try {
        const q = query(collection(db, "configuracionBarrios"), orderBy("nombre"));
        const snap = await getDocs(q);
        setBarrios(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
      } catch (error) {
        console.error("Error al obtener barrios:", error);
      }
    };
    obtenerBarrios();
  }, []);

  const obtenerOMigrarPerfil = async (user) => {
    const userRef = doc(db, "usuarios", user.uid);
    const snap = await getDoc(userRef);
    if (snap.exists()) {
      return snap.data();
    }

    // Intento de migración vía Cloud Function para cuentas legacy
    try {
      const vincular = httpsCallable(functions, 'vincularPerfilLegacy');
      const res = await vincular();
      if (res?.data?.ok) {
        const snapNuevo = await getDoc(userRef);
        if (snapNuevo.exists()) return snapNuevo.data();
      }
    } catch {
      // Si la Cloud Function aún no está desplegada, seguimos con el fallback GOD
    }

    if (user.email?.toLowerCase() === GOD_EMAIL) {
      const q = query(collection(db, "usuarios"), where("email", "==", user.email));
      const legacySnap = await getDocs(q);
      if (!legacySnap.empty) {
        const legacyDoc = legacySnap.docs[0];
        const legacyData = { ...legacyDoc.data() };
        delete legacyData.contrasena;

        const nuevoPerfil = {
          ...legacyData,
          uid: user.uid,
          email: user.email,
          rol: { ...(legacyData.rol || {}), god: true, administrador: true }
        };
        await setDoc(userRef, nuevoPerfil);
        if (legacyDoc.id !== user.uid) {
          await deleteDoc(doc(db, "usuarios", legacyDoc.id));
        }
        return nuevoPerfil;
      }
    }

    return null;
  };

  const login = async (e) => {
    e.preventDefault();

    if (!barrioSeleccionado) {
      MySwal.fire("Atención", "Selecciona un barrio para continuar", "warning");
      return;
    }

    setEnviando(true);
    try {
      const credencial = await signInWithEmailAndPassword(auth, email.trim(), password);
      const perfil = await obtenerOMigrarPerfil(credencial.user);

      if (!perfil) {
        await signOut(auth);
        MySwal.fire(
          "Perfil incompleto",
          "Tu cuenta existe en Auth pero no tiene perfil de vecino asignado. Contacta al administrador.",
          "error"
        );
        return;
      }

      const esGod = perfil.rol?.god === true || credencial.user.email?.toLowerCase() === GOD_EMAIL;

      if (!esGod && perfil.barrioId !== barrioSeleccionado) {
        await signOut(auth);
        MySwal.fire("Acceso denegado", "No tenés permisos para acceder a este barrio.", "error");
        return;
      }

      if (esGod) {
        localStorage.setItem('godBarrioId', barrioSeleccionado);
      } else {
        localStorage.removeItem('godBarrioId');
      }

      await MySwal.fire({
        title: 'Ingreso exitoso',
        text: `Bienvenido, ${perfil.nombre || credencial.user.email}`,
        icon: 'success',
        timer: 1300,
        showConfirmButton: false,
      });

      if (perfil.rol?.seguridad && !perfil.rol?.administrador && !esGod) {
        navigate('/seguridad');
      } else {
        navigate('/novedades');
      }
    } catch (error) {
      console.error("Login Error:", error);
      MySwal.fire("Error", obtenerErrorAuth(error.code), "error");
    } finally {
      setEnviando(false);
    }
  };

  const recuperarContrasena = async () => {
    const { value: correo } = await MySwal.fire({
      title: 'Recuperar contraseña',
      input: 'email',
      inputLabel: 'Ingresa el correo con el que te registraste',
      inputValue: email,
      inputPlaceholder: 'ejemplo@correo.com',
      showCancelButton: true,
      confirmButtonText: 'Enviar enlace',
      cancelButtonText: 'Cancelar',
    });

    if (!correo) return;
    try {
      await sendPasswordResetEmail(auth, correo.trim());
      MySwal.fire(
        'Correo enviado',
        'Si el correo está registrado, recibirás un enlace para restablecer tu contraseña.',
        'success'
      );
    } catch (error) {
      MySwal.fire('Error', obtenerErrorAuth(error.code), 'error');
    }
  };

  return (
    <>
      <style>{`
        .login-master-wrapper {
          min-height: 100vh;
          display: flex;
          align-items: center;
          justify-content: center;
          background: linear-gradient(135deg, #375DDB 0%, #308CA4 50%, #F7FEFF 100%);
          padding: 20px;
        }
        .login-card {
          background: rgba(255, 255, 255, 0.95);
          border-radius: 15px;
          padding: 20px;
          width: 100%;
          max-width: 450px;
          box-shadow: 0 10px 25px rgba(0,0,0,0.3);
        }
        .login-icon {
          color: #1e3a8a;
          margin-bottom: 20px;
        }
        .no-outline:focus {
          box-shadow: none;
          border-color: #1e3a8a;
        }
        .btn-ingresar {
          background-color: #1e3a8a;
          border: none;
          padding: 12px;
          font-weight: bold;
          transition: 0.3s;
        }
        .btn-ingresar:hover {
          background-color: #1e40af;
          transform: translateY(-1px);
        }
      `}</style>

      <div className="login-master-wrapper">
        <div className="login-card text-center">
          <div className="login-icon">
            <i className="fa fa-user-circle fa-5x" aria-hidden="true"></i>
          </div>

          <h2 className="fw-bold mb-4" style={{ color: '#1e293b' }}>Bienvenido</h2>

          <form onSubmit={login} className="text-start">
            <div className="mb-3">
              <label className="form-label fw-bold small text-muted">BARRIO O COMUNIDAD</label>
              <select
                className="form-select no-outline"
                value={barrioSeleccionado}
                onChange={(e) => setBarrioSeleccionado(e.target.value)}
                required
              >
                <option value="">Seleccione un barrio...</option>
                {barrios.map(b => (
                  <option key={b.id} value={b.id}>{b.nombre}</option>
                ))}
              </select>
            </div>

            <div className="mb-3">
              <label className="form-label fw-bold small text-muted">CORREO ELECTRÓNICO</label>
              <input
                className='form-control no-outline'
                type="email"
                placeholder="ejemplo@correo.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>

            <div className="mb-3">
              <label className="form-label fw-bold small text-muted">CONTRASEÑA</label>
              <input
                className='form-control no-outline'
                type="password"
                placeholder="********"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </div>

            <div className="text-end mb-3">
              <button
                type="button"
                className="btn btn-link p-0 text-decoration-none small"
                onClick={recuperarContrasena}
              >
                ¿Olvidaste tu contraseña?
              </button>
            </div>

            <div className="d-grid gap-2">
              <button
                type="submit"
                disabled={enviando}
                className="btn btn-primary btn-ingresar text-white shadow-sm"
              >
                {enviando ? 'INGRESANDO...' : 'INGRESAR AL SISTEMA'}
              </button>
              <Link to="/socios/create" className="btn btn-link text-muted text-decoration-none small mt-2">
                ¿Sos nuevo? Registrate acá
              </Link>
            </div>
          </form>
        </div>
      </div>
    </>
  );
};
