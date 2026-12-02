import React, { useContext } from 'react';
import { Link } from 'react-router-dom';
import { UserContext } from '../Services/UserContext';
import { FaInstagram } from 'react-icons/fa';

export const Footer = () => {
  const { barrioConfig } = useContext(UserContext);
  const year = new Date().getFullYear();

  return (
    <footer className="footer text-light text-center py-4 px-3">
      <div className="container">
        <img
          className="rodapie mb-2"
          src="/img/logo-grisSin-fondo.png"
          width="60"
          height="60"
          alt="Logo Portal-Barrios"
        />
        <p className="fw-semibold mb-1">
          {barrioConfig?.nombre ? `${barrioConfig.nombre} · Portal-Barrios` : 'Portal-Barrios'}
        </p>
        <p className="eslogan mb-2">Gestión inteligente para comunidades y barrios cerrados</p>
        <p className="small opacity-75 mb-1">
          © {year} Portal-Barrios · Todos los derechos reservados
        </p>
        <p className="small opacity-75 mb-2">
          Contacto:{' '}
            <a
            href="mailto:info@portalbarrios.com.ar"
            target="_blank"
            rel="noopener noreferrer"
            className="text-light text-decoration-underline"
          >
            info@portalbarrios.com.ar
          </a> || <a
            href="https://www.instagram.com/portal.barrios/"
            target="_blank"
            rel="noopener noreferrer"
            className="text-light text-decoration-underline"
          >
            <FaInstagram className="me-1" /> </a>
        </p>
        <Link to="/privacidad" className="privacidad-link text-light small text-decoration-underline">
          Política de Privacidad
        </Link>
      </div>
    </footer>
  );
};
