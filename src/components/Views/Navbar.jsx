import React, { useContext, useEffect, useState, useCallback } from 'react';
import { Container, Button, Nav, Navbar, Badge, Offcanvas, ProgressBar } from 'react-bootstrap';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { UserContext } from '../Services/UserContext';
import { db } from '../../firebaseConfig/firebase';
import { collection, query, where, onSnapshot } from 'firebase/firestore';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faEnvelope, faHome, faUserFriends, faPhoneAlt, faShieldAlt,
  faUsersCog, faSignOutAlt, faCalendarAlt, faBullhorn, faLifeRing, faCrown
} from '@fortawesome/free-solid-svg-icons';
import { useMediaQuery } from 'react-responsive';

export const NavbarComponent = ({ startTutorial }) => {
  const { userData, logout, barrioConfig } = useContext(UserContext);
  const [newMessages, setNewMessages] = useState(0);
  const [showOffcanvas, setShowOffcanvas] = useState(false);
  const isMobile = useMediaQuery({ maxWidth: 991 });
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const playSound = useCallback((source) => {
    const audioSrc = source === 'alerta' ? '/Sound/siren.mp3' : '/Sound/mensaje.mp3';
    new Audio(audioSrc).play().catch(() => {});
  }, []);

  useEffect(() => {
    if (userData?.manzana && userData?.lote && userData?.barrioId) {
      const q = query(
        collection(db, 'mensajes'),
        where('barrioId', '==', userData.barrioId),
        where('receiver', '==', `${userData.manzana}-${userData.lote}`),
        where('read', '==', false)
      );
      return onSnapshot(
        q,
        (snapshot) => {
          setNewMessages(snapshot.size);
          if (!snapshot.empty) playSound('mensaje');
        },
        (err) => console.warn('Error escuchando mensajes no leídos:', err)
      );
    }
  }, [userData?.manzana, userData?.lote, userData?.barrioId, playSound]);

  const NavItem = ({ to, icon, text, badge, onClick, className = '' }) => (
    <Nav.Link
      as={Link}
      to={to}
      className={`d-flex align-items-center py-2 px-3 text-white ${className}`}
      onClick={() => {
        if (onClick) onClick();
        setShowOffcanvas(false);
      }}
    >
      <div className="position-relative me-2">
        <FontAwesomeIcon icon={icon} />
        {badge > 0 && (
          <Badge pill bg="danger" className="position-absolute top-0 start-100 translate-middle" style={{ fontSize: '0.6rem' }}>
            {badge}
          </Badge>
        )}
      </div>
      <span>{text}</span>
    </Nav.Link>
  );

  if (!userData || !userData.rol) return null;

  const { rol } = userData;
  const isGod = rol.god === true;

  return (
    <>
      <Navbar
        bg="primary"
        variant="dark"
        expand="lg"
        fixed="top"
        className="shadow-sm custom-navbar"
        style={{ backgroundColor: 'var(--navbar-bg)', borderBottom: '2px solid var(--secondary-color)' }}
      >
        <Container fluid>
          <Navbar.Brand as={Link} to="/" className="fw-bold d-flex align-items-center text-truncate" style={{ maxWidth: '75%' }}>
            <FontAwesomeIcon icon={isGod ? faCrown : faEnvelope} className={isGod ? 'text-warning me-2' : 'me-2'} />
            <span className="text-truncate">{barrioConfig?.nombre || 'Portal-Barrios'}</span>
            {!isMobile && <span className="ms-2 small fw-normal">| {userData.nombre}</span>}
          </Navbar.Brand>

          <Navbar.Toggle aria-controls="offcanvasNavbar" onClick={() => setShowOffcanvas(true)} />

          <Navbar.Offcanvas
            id="offcanvasNavbar"
            show={showOffcanvas}
            onHide={() => setShowOffcanvas(false)}
            placement="end"
            className="text-white"
            style={{ backgroundColor: 'var(--navbar-bg, #2c3e50)' }}
          >
            <Offcanvas.Header closeButton closeVariant="white" className="border-bottom border-secondary">
              <Offcanvas.Title className="fw-bold">
                {userData.nombre} {userData.apellido}
              </Offcanvas.Title>
            </Offcanvas.Header>
            <Offcanvas.Body>
              {(rol.administrador || isGod) && barrioConfig && (
                <div className="px-3 mb-3 d-lg-none">
                  <small className="text-white-50">
                    Cupo de Usuarios: {barrioConfig.usuariosActuales}/{barrioConfig.limiteUsuarios}
                  </small>
                  <ProgressBar
                    variant={barrioConfig.cupoAgotado ? 'danger' : 'success'}
                    now={(barrioConfig.usuariosActuales / barrioConfig.limiteUsuarios) * 100}
                    style={{ height: '5px' }}
                  />
                </div>
              )}

              <Nav className="justify-content-end align-items-lg-center flex-grow-1 pe-lg-2">
                <NavItem to="/novedades" icon={faHome} text="Inicio" />
                <NavItem to="/mensajeria" icon={faEnvelope} text="Mensajes" badge={newMessages} />
                <NavItem to="/invitados" icon={faUserFriends} text="Invitados" />
                <NavItem to="/contacto" icon={faPhoneAlt} text="Contacto" />

                {(rol.administrador || rol.propietario || isGod) && (
                  <NavItem to="/alquileres" icon={faCalendarAlt} text="Alquileres" />
                )}

                {(barrioConfig?.isSeguridad || isGod) && (
                  <NavItem to="/panico" icon={faBullhorn} text="Alertas" className="text-warning bg-warning fw-bold" />
                )}

                {(barrioConfig?.isAdminPack || isGod) && (rol.administrador || isGod) && (
                  <>
                    <NavItem to="/reservas" icon={faCalendarAlt} text="Reservas" />
                    <NavItem to="/campanas" icon={faBullhorn} text="Campañas" />
                  </>
                )}

                {(rol.seguridad || rol.administrador || isGod) && (
                  <NavItem to="/seguridad" icon={faShieldAlt} text="Guardia" />
                )}

                {isGod && (
                  <NavItem
                    to="/god-panel"
                    icon={faCrown}
                    text="Panel GOD"
                    className="text-warning fw-bold bg-dark rounded mt-2 mt-lg-0 ms-lg-2"
                  />
                )}

                {(rol.administrador || isGod) && (
                  <NavItem to="/administracion" icon={faUsersCog} text="Panel Admin" />
                )}

                <hr className="d-lg-none border-secondary my-2" />

                <div className="d-flex flex-column flex-lg-row gap-2 mt-2 mt-lg-0 ms-lg-3">
                  <Button
                    variant="outline-light"
                    size="sm"
                    onClick={() => {
                      startTutorial();
                      setShowOffcanvas(false);
                    }}
                    className="fw-bold text-nowrap btn-guia-ayuda"
                  >
                    <FontAwesomeIcon icon={faLifeRing} className="me-2" /> AYUDA
                  </Button>

                  <Button variant="outline-danger" size="sm" onClick={handleLogout} className="fw-bold text-nowrap">
                    <FontAwesomeIcon icon={faSignOutAlt} className="me-2" /> SALIR
                  </Button>
                </div>
              </Nav>
            </Offcanvas.Body>
          </Navbar.Offcanvas>
        </Container>
      </Navbar>

      {/* Barra de navegación inferior tipo app nativa (solo móvil/tablet) */}
      <nav className="mobile-bottom-nav d-lg-none" aria-label="Navegación móvil">
        <NavLink to="/novedades">
          <FontAwesomeIcon icon={faHome} size="lg" />
          <span>Inicio</span>
        </NavLink>
        <NavLink to="/mensajeria">
          <div className="position-relative">
            <FontAwesomeIcon icon={faEnvelope} size="lg" />
            {newMessages > 0 && (
              <Badge pill bg="danger" className="position-absolute top-0 start-100 translate-middle" style={{ fontSize: '0.55rem' }}>
                {newMessages}
              </Badge>
            )}
          </div>
          <span>Mensajes</span>
        </NavLink>
        <NavLink to="/invitados">
          <FontAwesomeIcon icon={faUserFriends} size="lg" />
          <span>Invitados</span>
        </NavLink>
        {(barrioConfig?.isSeguridad || isGod) ? (
          <NavLink to="/panico">
            <FontAwesomeIcon icon={faBullhorn} size="lg" className="text-warning" />
            <span>Alertas</span>
          </NavLink>
        ) : (
          <NavLink to="/contacto">
            <FontAwesomeIcon icon={faPhoneAlt} size="lg" />
            <span>Contacto</span>
          </NavLink>
        )}
      </nav>
    </>
  );
};
