import React, { useState, useEffect, useContext, useMemo } from 'react';
import { 
  Container, Row, Col, Button, Table, Card, Badge, Spinner, Alert, Stack, ProgressBar, Form, InputGroup, Tabs, Tab, ListGroup 
} from 'react-bootstrap';
import { Link, useNavigate } from 'react-router-dom';
import { 
  collection, getDocs, deleteDoc, doc, Timestamp, query, where, updateDoc, increment 
} from 'firebase/firestore';
import { db } from "../../firebaseConfig/firebase";
import { UserContext } from '../Services/UserContext';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { 
  faPenToSquare, faTrash, faUserPlus, faCalendarPlus, faUsers, faCalendarCheck,
  faCarSide, faBullhorn, faHome, faCommentDots, faSearch, faChartLine, faClock
} from '@fortawesome/free-solid-svg-icons';
import Swal from 'sweetalert2';
import withReactContent from 'sweetalert2-react-content';
import { useMediaQuery } from 'react-responsive';

const MySwal = withReactContent(Swal);

export const Administracion = () => {
  const { userData, barrioConfig } = useContext(UserContext);
  
  // Estados según colecciones de Firestore
  const [socios, setSocios] = useState([]);
  const [reservas, setReservas] = useState([]);
  const [invitados, setInvitados] = useState([]);
  const [novedades, setNovedades] = useState([]);
  const [mensajes, setMensajes] = useState([]);
  const [alquileres, setAlquileres] = useState([]);
  const [unidades, setUnidades] = useState([]);

  // Estados de UI
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [barrioIdSeguro, setBarrioIdSeguro] = useState(null);
  const [busquedaSocio, setBusquedaSocio] = useState('');
  
  const navigate = useNavigate();
  const isMobile = useMediaQuery({ maxWidth: 768 });

  // Helper para formatear fechas (Timestamp, ISO string o Date)
  const parsearFecha = (fechaRaw) => {
    if (!fechaRaw) return { texto: "Sin fecha", timestamp: 0 };
    const dateObj = fechaRaw instanceof Timestamp ? fechaRaw.toDate() : new Date(fechaRaw);
    if (isNaN(dateObj.getTime())) return { texto: String(fechaRaw), timestamp: 0 };
    return {
      texto: dateObj.toLocaleString('es-AR', { dateStyle: 'short', timeStyle: 'short' }),
      timestamp: dateObj.getTime()
    };
  };

  // 1. CARGA SEGURA DE SESIÓN Y DATOS DEL DASHBOARD
  useEffect(() => {
    const fetchData = async () => {
      const localData = localStorage.getItem('userData') || localStorage.getItem('user');
      let currentBarrioId = null;

      if (userData?.barrioId) {
        currentBarrioId = String(userData.barrioId).toLowerCase().trim();
      } else if (localData) {
        try {
          const parsed = JSON.parse(localData);
          if (parsed.barrioId) {
            currentBarrioId = String(parsed.barrioId).toLowerCase().trim();
          }
        } catch (e) {
          console.error("Error leyendo localStorage:", e);
        }
      }

      if (!currentBarrioId) {
        setError("No se detectó la comunidad. Por favor, vuelva a iniciar sesión.");
        setLoading(false);
        return;
      }

      setBarrioIdSeguro(currentBarrioId);

      try {
        setLoading(true);
        
        const qSocios = query(collection(db, "usuarios"), where("barrioId", "==", currentBarrioId));
        const qReservas = query(collection(db, "reservas"), where("barrioId", "==", currentBarrioId));
        const qInvitados = query(collection(db, "invitados"), where("barrioId", "==", currentBarrioId));
        const qNovedades = query(collection(db, "novedades"), where("barrioId", "==", currentBarrioId));
        const qMensajes = query(collection(db, "mensajes"), where("barrioId", "==", currentBarrioId));
        const qAlquileres = query(collection(db, "alquileres"), where("barrioId", "==", currentBarrioId));
        const qUnidades = query(collection(db, "unidades"), where("barrioId", "==", currentBarrioId));

        const [
          resSocios,
          resReservas,
          resInvitados,
          resNovedades,
          resMensajes,
          resAlquileres,
          resUnidades
        ] = await Promise.allSettled([
          getDocs(qSocios),
          getDocs(qReservas),
          getDocs(qInvitados),
          getDocs(qNovedades),
          getDocs(qMensajes),
          getDocs(qAlquileres),
          getDocs(qUnidades)
        ]);

        if (resSocios.status === 'fulfilled') {
          setSocios(resSocios.value.docs.map(d => ({ ...d.data(), id: d.id })));
        }
        if (resReservas.status === 'fulfilled') {
          setReservas(resReservas.value.docs.map(d => {
            const data = d.data();
            const f = parsearFecha(data.fecha);
            return { ...data, id: d.id, fechaFormateada: f.texto, ts: f.timestamp };
          }));
        }
        if (resInvitados.status === 'fulfilled') {
          setInvitados(resInvitados.value.docs.map(d => ({ ...d.data(), id: d.id })));
        }
        if (resNovedades.status === 'fulfilled') {
          setNovedades(resNovedades.value.docs.map(d => ({ ...d.data(), id: d.id })));
        }
        if (resMensajes.status === 'fulfilled') {
          setMensajes(resMensajes.value.docs.map(d => ({ ...d.data(), id: d.id })));
        }
        if (resAlquileres.status === 'fulfilled') {
          setAlquileres(resAlquileres.value.docs.map(d => ({ ...d.data(), id: d.id })));
        }
        if (resUnidades.status === 'fulfilled') {
          setUnidades(resUnidades.value.docs.map(d => ({ ...d.data(), id: d.id })));
        }

      } catch (err) {
        console.error("Error fetching data:", err);
        setError("Error al cargar los datos del barrio");
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, [userData]);

 // 2. MÉTRICAS ALINEADAS CON SEGURIDAD (CONTEO DIARIO)
  const metricas = useMemo(() => {
    const hoy = new Date();

    const esHoy = (valorFecha) => {
      if (!valorFecha) return false;
      const fecha = valorFecha?.toDate ? valorFecha.toDate() : new Date(valorFecha);
      if (isNaN(fecha.getTime())) return false;
      return (
        fecha.getDate() === hoy.getDate() &&
        fecha.getMonth() === hoy.getMonth() &&
        fecha.getFullYear() === hoy.getFullYear()
      );
    };

    const enEspera = invitados.filter(
      (i) => !i.ingresado && i.estado !== 'retirado' && i.estado !== 'ingresado'
    ).length;

    const adentroAhora = invitados.filter(
      (i) => i.estado === 'ingresado' || i.estado === 'adentro'
    ).length;

    const ingresaronHoy = invitados.filter((i) =>
      esHoy(i.fechaIngreso || i.FechaIngreso)
    ).length;

    const salieronHoy = invitados.filter((i) =>
      esHoy(i.fechaSalida || i.FechaSalida)
    ).length;

    const mensajesSinLeer = mensajes.filter(
      (m) => m.leido === false || m.estado === 'pendiente'
    ).length;

    return {
      enEspera,
      adentroAhora,
      ingresaronHoy,
      salieronHoy,
      mensajesSinLeer
    };
  }, [invitados, mensajes]);

  const actividadReciente = useMemo(() => {
    const eventos = [
      ...invitados.map(inv => {
        const f = parsearFecha(inv.FechaIngreso || inv.FechaCreacion || inv.Fecha);
        const estaAdentro = inv.estado === 'adentro' || inv.ingresado === true;
        return {
          id: `inv-${inv.id}`,
          titulo: `${estaAdentro ? 'Ingreso' : 'Registro'}: ${inv.nombre || 'Invitado'}`,
          detalle: `Lote ${inv.Lote || inv.lote || '-'} · Patente: ${inv.patente || 'S/D'}`,
          ts: f.timestamp,
          fechaTexto: f.texto,
          color: estaAdentro ? 'info' : 'secondary',
          icono: faCarSide
        };
      }),
      ...reservas.map(r => ({
        id: `res-${r.id}`,
        titulo: `Reserva: ${r.cancha || 'Amenity'}`,
        detalle: `Solicitada por ${r.apellido || 'Vecino'}`,
        ts: r.ts,
        fechaTexto: r.fechaFormateada,
        color: 'success',
        icono: faCalendarCheck
      })),
      ...novedades.map(n => {
        const f = parsearFecha(n.fecha || n.createdAt);
        return {
          id: `nov-${n.id}`,
          titulo: n.titulo || 'Nuevo anuncio comunitario',
          detalle: `Publicado por ${n.autor || 'Administración'}`,
          ts: f.timestamp,
          fechaTexto: f.texto,
          color: 'warning',
          icono: faBullhorn
        };
      }),
      ...mensajes.map(m => {
        const f = parsearFecha(m.fecha || m.createdAt);
        return {
          id: `msg-${m.id}`,
          titulo: m.asunto || 'Mensaje / Reclamo de vecino',
          detalle: m.remitente || m.nombre || 'Vecino',
          ts: f.timestamp,
          fechaTexto: f.texto,
          color: 'primary',
          icono: faCommentDots
        };
      })
    ];

    return eventos.sort((a, b) => b.ts - a.ts).slice(0, 6);
  }, [invitados, reservas, novedades, mensajes]);

  const sociosFiltrados = useMemo(() => {
    const term = busquedaSocio.toLowerCase().trim();
    if (!term) return socios;
    return socios.filter(s => 
      `${s.nombre || ''} ${s.apellido || ''}`.toLowerCase().includes(term) ||
      (s.email && s.email.toLowerCase().includes(term)) ||
      (s.lote && String(s.lote).toLowerCase().includes(term))
    );
  }, [socios, busquedaSocio]);

  // 3. ELIMINACIÓN SEGURA
  const confirmDelete = async (id, type) => {
    try {
      const result = await MySwal.fire({
        title: '¿Estás seguro?',
        text: type === 'socio' 
          ? "Se eliminará el acceso y se liberará un cupo en el barrio." 
          : "La reserva será eliminada permanentemente.",
        icon: 'warning',
        showCancelButton: true,
        confirmButtonColor: '#d33',
        cancelButtonColor: '#3085d6',
        confirmButtonText: 'Sí, eliminar',
        cancelButtonText: 'Cancelar'
      });

      if (result.isConfirmed) {
        await deleteDoc(doc(db, type === 'socio' ? "usuarios" : "reservas", id));
        
        if (type === 'socio') {
          if (barrioIdSeguro) {
             const barrioRef = doc(db, "configuracionBarrios", barrioIdSeguro);
             await updateDoc(barrioRef, {
               usuariosActuales: increment(-1)
             });
          }
          setSocios(socios.filter((socio) => socio.id !== id));
        } else {
          setReservas(reservas.filter((reserva) => reserva.id !== id));
        }

        await MySwal.fire(
          '¡Eliminado!',
          type === 'socio' ? 'Socio borrado y cupo liberado.' : 'Reserva eliminada.',
          'success'
        );
      }
    } catch (error) {
      console.error("Error deleting document:", error);
      MySwal.fire('Error', 'No se pudo completar la eliminación.', 'error');
    }
  };

  if (error) {
    return (
      <Container className="d-flex justify-content-center align-items-center" style={{ height: '70vh' }}>
        <Alert variant="danger" className="text-center shadow-sm">
          <h4>Acceso Denegado</h4>
          <p>{error}</p>
          <Button variant="outline-danger" onClick={() => navigate('/login')}>Ir al Login</Button>
        </Alert>
      </Container>
    );
  }

  if (loading) {
    return (
      <div className="d-flex flex-column justify-content-center align-items-center" style={{ height: '70vh' }}>
        <Spinner animation="border" variant="primary" />
        <span className="mt-3 text-muted fw-bold">Cargando Panel Administración...</span>
      </div>
    );
  }

  const limiteUsuarios = barrioConfig?.limiteUsuarios || 200;
  const usuariosActuales = barrioConfig?.usuariosActuales ?? socios.length;
  const porcentajeCupo = Math.min(Math.round((usuariosActuales / limiteUsuarios) * 100), 100);

  return (
    <Container fluid className="py-4 px-3 px-md-5 mt-4">
      
      {/* ENCABEZADO */}
      <div className="d-flex flex-column flex-md-row justify-content-between align-items-md-center mb-4 gap-3">
        <div>
          <Badge bg="primary" className="mb-1 text-uppercase">{barrioIdSeguro}</Badge>
          <h2 className="fw-bold mb-0">Panel Administración</h2>
          <small className="text-muted">Indicadores de usuarios, accesos, reservas, novedades y comunidad</small>
        </div>
        <Stack direction="horizontal" gap={2}>
          <Button as={Link} to="/socios/create" variant="primary" size="sm" className="fw-bold shadow-sm">
            <FontAwesomeIcon icon={faUserPlus} className="me-2" /> Alta Socio
          </Button>
          <Button as={Link} to="/reservas/create" variant="outline-primary" size="sm" className="fw-bold">
            <FontAwesomeIcon icon={faCalendarPlus} className="me-2" /> Nueva Reserva
          </Button>
        </Stack>
      </div>

      {/* KPIs */}
      <Row className="g-3 mb-4">
        <Col xs={12} sm={6} lg={4} xl={2}>
          <Card className="h-100 shadow-sm border-0 bg-dark text-white">
            <Card.Body>
              <div className="d-flex justify-content-between align-items-center mb-2">
                <small className="text-secondary text-uppercase fw-bold">Socios</small>
                <FontAwesomeIcon icon={faUsers} className="text-primary" />
              </div>
              <h3 className="fw-bold mb-1">{usuariosActuales} <small className="fs-6 text-secondary">/ {limiteUsuarios}</small></h3>
              <ProgressBar 
                variant={porcentajeCupo >= 90 ? "danger" : "primary"} 
                now={porcentajeCupo} 
                style={{ height: '5px' }} 
                className="mb-1"
              />
              <small className="text-secondary" style={{ fontSize: '0.75rem' }}>{porcentajeCupo}% del cupo</small>
            </Card.Body>
          </Card>
        </Col>

        {/* KPI 2: Visitas (Misma lógica que Guardia) */}
        <Col xs={12} sm={6} lg={4} xl={2}>
          <Card className="h-100 shadow-sm border-0 bg-dark text-white">
            <Card.Body>
              <div className="d-flex justify-content-between align-items-center mb-2">
                <small className="text-secondary text-uppercase fw-bold">En Predio</small>
                <FontAwesomeIcon icon={faCarSide} className="text-info" />
              </div>
              <h3 className="fw-bold mb-1">
                {metricas.adentroAhora}{' '}
                <small className="fs-6 text-secondary">/ {metricas.enEspera} esp.</small>
              </h3>
              <div className="d-flex justify-content-between" style={{ fontSize: '0.73rem' }}>
                <span className="text-success">↓ {metricas.ingresaronHoy} hoy</span>
                <span className="text-warning">↑ {metricas.salieronHoy} sal.</span>
              </div>
            </Card.Body>
          </Card>
        </Col>

        <Col xs={12} sm={6} lg={4} xl={2}>
          <Card className="h-100 shadow-sm border-0 bg-dark text-white">
            <Card.Body>
              <div className="d-flex justify-content-between align-items-center mb-2">
                <small className="text-secondary text-uppercase fw-bold">Reservas</small>
                <FontAwesomeIcon icon={faCalendarCheck} className="text-success" />
              </div>
              <h3 className="fw-bold mb-1">{reservas.length}</h3>
              <small className="text-success d-block" style={{ fontSize: '0.75rem' }}>
                Turnos registrados
              </small>
            </Card.Body>
          </Card>
        </Col>

        <Col xs={12} sm={6} lg={4} xl={2}>
          <Card className="h-100 shadow-sm border-0 bg-dark text-white">
            <Card.Body>
              <div className="d-flex justify-content-between align-items-center mb-2">
                <small className="text-secondary text-uppercase fw-bold">Novedades</small>
                <FontAwesomeIcon icon={faBullhorn} className="text-warning" />
              </div>
              <h3 className="fw-bold mb-1">{novedades.length}</h3>
              <small className="text-secondary d-block" style={{ fontSize: '0.75rem' }}>
                Anuncios activos
              </small>
            </Card.Body>
          </Card>
        </Col>

        <Col xs={12} sm={6} lg={4} xl={2}>
          <Card className="h-100 shadow-sm border-0 bg-dark text-white">
            <Card.Body>
              <div className="d-flex justify-content-between align-items-center mb-2">
                <small className="text-secondary text-uppercase fw-bold">Mensajes</small>
                <FontAwesomeIcon icon={faCommentDots} className="text-primary" />
              </div>
              <h3 className="fw-bold mb-1">{mensajes.length}</h3>
              <small className="text-warning d-block" style={{ fontSize: '0.75rem' }}>
                {metricas.mensajesSinLeer} sin leer / abiertos
              </small>
            </Card.Body>
          </Card>
        </Col>

        <Col xs={12} sm={6} lg={4} xl={2}>
          <Card className="h-100 shadow-sm border-0 bg-dark text-white">
            <Card.Body>
              <div className="d-flex justify-content-between align-items-center mb-2">
                <small className="text-secondary text-uppercase fw-bold">Alquileres</small>
                <FontAwesomeIcon icon={faHome} className="text-success" />
              </div>
              <h3 className="fw-bold mb-1">{alquileres.length}</h3>
              <small className="text-secondary d-block" style={{ fontSize: '0.75rem' }}>
                {unidades.length} unidades cargadas
              </small>
            </Card.Body>
          </Card>
        </Col>
      </Row>

      {/* ACTIVIDAD RECIENTE + TABLAS */}
      <Row className="g-4">
        <Col lg={4}>
          <Card className="shadow-sm border-0 h-100">
            <Card.Header className="bg-dark text-white py-3 d-flex align-items-center justify-content-between">
              <h6 className="mb-0 fw-bold">
                <FontAwesomeIcon icon={faChartLine} className="me-2 text-primary" />
                Actividad Reciente
              </h6>
              <Badge bg="secondary">Barrio</Badge>
            </Card.Header>
            <ListGroup variant="flush">
              {actividadReciente.length > 0 ? (
                actividadReciente.map((item) => (
                  <ListGroup.Item key={item.id} className="py-3">
                    <div className="d-flex align-items-start gap-3">
                      <div className={`rounded-circle p-2 bg-${item.color} bg-opacity-10 text-${item.color}`}>
                        <FontAwesomeIcon icon={item.icono} />
                      </div>
                      <div className="flex-grow-1">
                        <strong className="small d-block">{item.titulo}</strong>
                        <p className="mb-1 text-muted small">{item.detalle}</p>
                        <small className="text-secondary" style={{ fontSize: '0.72rem' }}>
                          <FontAwesomeIcon icon={faClock} className="me-1" />
                          {item.fechaTexto}
                        </small>
                      </div>
                    </div>
                  </ListGroup.Item>
                ))
              ) : (
                <ListGroup.Item className="text-center py-5 text-muted">
                  Sin actividad reciente para mostrar.
                </ListGroup.Item>
              )}
            </ListGroup>
          </Card>
        </Col>

        <Col lg={8}>
          <Card className="shadow-sm border-0 overflow-hidden">
            <Card.Body className="p-0">
              <Tabs defaultActiveKey="socios" className="px-3 pt-2 bg-light border-bottom fw-bold">
                <Tab eventKey="socios" title={`Socios (${socios.length})`}>
                  <div className="p-3 bg-dark border-bottom border-secondary">
                    <InputGroup size="sm">
                      <InputGroup.Text className="bg-secondary text-white border-0">
                        <FontAwesomeIcon icon={faSearch} />
                      </InputGroup.Text>
                      <Form.Control
                        type="text"
                        placeholder="Buscar socio por nombre, email o lote..."
                        value={busquedaSocio}
                        onChange={(e) => setBusquedaSocio(e.target.value)}
                        className="bg-dark text-white border-secondary"
                      />
                    </InputGroup>
                  </div>

                  <div className="table-responsive" style={{ maxHeight: '450px' }}>
                    <Table striped hover variant="dark" className="mb-0 align-middle">
                      <thead className="bg-secondary text-white sticky-top">
                        <tr>
                          <th>Socio</th>
                          <th>Email</th>
                          {!isMobile && <th>Rol</th>}
                          <th className="text-center">Acciones</th>
                        </tr>
                      </thead>
                      <tbody>
                        {sociosFiltrados.length > 0 ? (
                          sociosFiltrados.map((socio) => (
                            <tr key={socio.id}>
                              <td>
                                <div className="fw-semibold">{socio.nombre} {socio.apellido}</div>
                                {socio.lote && <small className="text-secondary">Unidad: {socio.lote}</small>}
                              </td>
                              <td className="small">{socio.email}</td>
                              {!isMobile && (
                                <td>
                                  {socio.rol?.administrador && <Badge bg="danger" className="me-1">Admin</Badge>}
                                  {socio.rol?.propietario && <Badge bg="info" className="me-1">Propietario</Badge>}
                                  {socio.rol?.inquilino && <Badge bg="secondary" className="me-1">Inquilino</Badge>}
                                  {socio.rol?.seguridad && <Badge bg="warning" text="dark" className="me-1">Seguridad</Badge>}
                                </td>
                              )}
                              <td className="text-center">
                                <Stack direction="horizontal" gap={2} className="justify-content-center">
                                  <Button as={Link} to={`/socios/edit/${socio.id}`} variant="outline-primary" size="sm">
                                    <FontAwesomeIcon icon={faPenToSquare} />
                                  </Button>
                                  <Button variant="outline-danger" size="sm" onClick={() => confirmDelete(socio.id, 'socio')}>
                                    <FontAwesomeIcon icon={faTrash} />
                                  </Button>
                                </Stack>
                              </td>
                            </tr>
                          ))
                        ) : (
                          <tr>
                            <td colSpan={isMobile ? 3 : 4} className="text-center py-4 text-muted">
                              No se encontraron socios.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </Table>
                  </div>
                </Tab>

                <Tab eventKey="reservas" title={`Reservas (${reservas.length})`}>
                  <div className="table-responsive" style={{ maxHeight: '450px' }}>
                    <Table striped hover variant="dark" className="mb-0 align-middle">
                      <thead className="bg-secondary text-white sticky-top">
                        <tr>
                          <th>Apellido</th>
                          <th>Fecha y Hora</th>
                          <th>Instalación</th>
                          <th className="text-center">Acciones</th>
                        </tr>
                      </thead>
                      <tbody>
                        {reservas.length > 0 ? (
                          reservas.map((reserva) => (
                            <tr key={reserva.id}>
                              <td>{reserva.apellido || 'Vecino'}</td>
                              <td className="text-nowrap small">{reserva.fechaFormateada}</td>
                              <td><Badge bg="success">{reserva.cancha}</Badge></td>
                              <td className="text-center">
                                <Stack direction="horizontal" gap={2} className="justify-content-center">
                                  <Button as={Link} to={`/reservas/edit/${reserva.id}`} variant="outline-primary" size="sm">
                                    <FontAwesomeIcon icon={faPenToSquare} />
                                  </Button>
                                  <Button variant="outline-danger" size="sm" onClick={() => confirmDelete(reserva.id, 'reserva')}>
                                    <FontAwesomeIcon icon={faTrash} />
                                  </Button>
                                </Stack>
                              </td>
                            </tr>
                          ))
                        ) : (
                          <tr>
                            <td colSpan={4} className="text-center py-4 text-muted">
                              No hay reservas activas.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </Table>
                  </div>
                </Tab>
              </Tabs>
            </Card.Body>
          </Card>
        </Col>
      </Row>
    </Container>
  );
};


/*import React, { useState, useEffect, useContext } from 'react';
import { 
  Container, Row, Col, Button, Table, Card, Badge, Spinner, Alert, Stack, ProgressBar 
} from 'react-bootstrap';
import { Link, useNavigate } from 'react-router-dom';
import { 
  collection, getDocs, deleteDoc, doc, Timestamp, query, where, updateDoc, increment 
} from 'firebase/firestore';
import { db } from "../../firebaseConfig/firebase";
import { UserContext } from '../Services/UserContext';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { 
  faPenToSquare, faTrash, faUserPlus, faCalendarPlus, faUsers, faCalendarCheck 
} from '@fortawesome/free-solid-svg-icons';
import Swal from 'sweetalert2';
import withReactContent from 'sweetalert2-react-content';
import { useMediaQuery } from 'react-responsive';

const MySwal = withReactContent(Swal);

export const Administracion = () => {
  const { userData, barrioConfig } = useContext(UserContext);
  const [socios, setSocios] = useState([]);
  const [reservas, setReservas] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  
  // Extraemos y normalizamos el barrioId de forma segura
  const [barrioIdSeguro, setBarrioIdSeguro] = useState(null);
  
  const navigate = useNavigate();
  const isMobile = useMediaQuery({ maxWidth: 768 });

  // 1. CARGA SEGURA DE SESIÓN Y DATOS
  useEffect(() => {
    const fetchData = async () => {
      // Intentamos sacar los datos del Context o del LocalStorage (anti-F5)
      const localData = localStorage.getItem('userData') || localStorage.getItem('user');
      let currentBarrioId = null;

      if (userData?.barrioId) {
        currentBarrioId = String(userData.barrioId).toLowerCase().trim();
      } else if (localData) {
        try {
          const parsed = JSON.parse(localData);
          if (parsed.barrioId) {
            currentBarrioId = String(parsed.barrioId).toLowerCase().trim();
          }
        } catch (e) {
          console.error("Error leyendo localStorage:", e);
        }
      }

      if (!currentBarrioId) {
        setError("No se detectó la comunidad. Por favor, vuelva a iniciar sesión.");
        setLoading(false);
        return;
      }

      setBarrioIdSeguro(currentBarrioId);

      try {
        setLoading(true);
        
        // Consultas estrictamente filtradas por el barrio normalizado
        const sociosQuery = query(collection(db, "usuarios"), where("barrioId", "==", currentBarrioId));
        const reservasQuery = query(collection(db, "reservas"), where("barrioId", "==", currentBarrioId));

        const [sociosSnapshot, reservasSnapshot] = await Promise.all([
          getDocs(sociosQuery),
          getDocs(reservasQuery)
        ]);

        setSocios(sociosSnapshot.docs.map(doc => ({ ...doc.data(), id: doc.id })));
        
        setReservas(reservasSnapshot.docs.map(doc => {
          const data = doc.data();
          // Manejo robusto de fechas por si vienen de un string viejo o un Timestamp nuevo
          let fechaFormateada = "Fecha no disponible";
          if (data.fecha) {
            fechaFormateada = data.fecha instanceof Timestamp
              ? data.fecha.toDate().toLocaleString()
              : new Date(data.fecha).toLocaleString();
          }

          return { ...data, id: doc.id, fechaFormateada };
        }));

      } catch (err) {
        console.error("Error fetching data:", err);
        setError("Error al cargar los datos del barrio");
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, [userData]);

  // 2. FUNCIÓN DE ELIMINACIÓN SEGURA
  const confirmDelete = async (id, type) => {
    try {
      const result = await MySwal.fire({
        title: '¿Estás seguro?',
        text: type === 'socio' 
          ? "Se eliminará el acceso y se liberará un cupo en el barrio." 
          : "La reserva será eliminada permanentemente.",
        icon: 'warning',
        showCancelButton: true,
        confirmButtonColor: '#d33',
        cancelButtonColor: '#3085d6',
        confirmButtonText: 'Sí, eliminar',
        cancelButtonText: 'Cancelar'
      });

      if (result.isConfirmed) {
        // Borrar de Firestore
        await deleteDoc(doc(db, type === 'socio' ? "usuarios" : "reservas", id));
        
        if (type === 'socio') {
          // RESTAR CUPO EN EL BARRIO asegurando usar el ID correcto
          if (barrioIdSeguro) {
             const barrioRef = doc(db, "configuracionBarrios", barrioIdSeguro);
             await updateDoc(barrioRef, {
               usuariosActuales: increment(-1)
             });
          }
          setSocios(socios.filter((socio) => socio.id !== id));
        } else {
          setReservas(reservas.filter((reserva) => reserva.id !== id));
        }

        await MySwal.fire(
          '¡Eliminado!',
          type === 'socio' ? 'Socio borrado y cupo liberado.' : 'Reserva eliminada.',
          'success'
        );
      }
    } catch (error) {
      console.error("Error deleting document:", error);
      MySwal.fire('Error', 'No se pudo completar la eliminación.', 'error');
    }
  };

  // 3. ESTADOS DE CARGA Y ERROR
  if (error) {
    return (
      <Container className="d-flex justify-content-center align-items-center" style={{ height: '70vh' }}>
        <Alert variant="danger" className="text-center">
          <h4>Acceso Denegado</h4>
          <p>{error}</p>
          <Button variant="outline-danger" onClick={() => navigate('/login')}>Ir al Login</Button>
        </Alert>
      </Container>
    );
  }

  if (loading) {
    return (
      <div className="d-flex flex-column justify-content-center align-items-center" style={{ height: '70vh' }}>
        <Spinner animation="border" variant="primary" />
        <span className="mt-3 text-muted fw-bold">Accediendo al Panel de Administración...</span>
      </div>
    );
  }

  return (
    <Container fluid className="py-5 px-3 px-md-5 mt-4">
      
      {/* Resumen de Estado del Barrio (Visual) }
      {barrioConfig && (
        <Row className="mb-4">
          <Col md={4}>
            <Card className="shadow-sm border-0 bg-dark text-white p-3">
              <small className="text-muted text-uppercase fw-bold">Estado del Cupo ({barrioIdSeguro?.toUpperCase()})</small>
              <h4 className="mb-2">{barrioConfig.usuariosActuales} / {barrioConfig.limiteUsuarios} <small className="fs-6">SOCIOS</small></h4>
              <ProgressBar 
                variant={barrioConfig.usuariosActuales >= barrioConfig.limiteUsuarios * 0.9 ? "danger" : "success"} 
                now={(barrioConfig.usuariosActuales / barrioConfig.limiteUsuarios) * 100} 
                style={{ height: '6px' }}
              />
            </Card>
          </Col>
        </Row>
      )}

      {/* SECCIÓN DE SOCIOS }
      <Card className="mb-5 shadow-sm border-0 overflow-hidden">
        <Card.Header className="bg-primary text-white d-flex justify-content-between align-items-center py-3">
          <h5 className="mb-0 fw-bold">
            <FontAwesomeIcon icon={faUsers} className="me-2" />
            Administración de Socios
          </h5>
          <Button as={Link} to="/socios/create" variant="light" size="sm" className="fw-bold">
            <FontAwesomeIcon icon={faUserPlus} className="me-2" /> Nuevo Socio
          </Button>
        </Card.Header>
        <Card.Body className="p-0">
          <div className="table-responsive">
            <Table striped hover variant="dark" className="mb-0">
              <thead className="bg-secondary text-white">
                <tr>
                  <th>Socio</th>
                  <th>Email</th>
                  {!isMobile && <th>Rol</th>}
                  <th className="text-center">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {socios.length > 0 ? (
                  socios.map((socio) => (
                    <tr key={socio.id}>
                      <td>{socio.nombre} {socio.apellido}</td>
                      <td>{socio.email}</td>
                      {!isMobile && (
                        <td>
                          {socio.rol?.administrador && <Badge bg="danger" className="me-1">Admin</Badge>}
                          {socio.rol?.propietario && <Badge bg="info" className="me-1">Propietario</Badge>}
                          {socio.rol?.inquilino && <Badge bg="secondary" className="me-1">Inquilino</Badge>}
                          {socio.rol?.seguridad && <Badge bg="warning" text="dark" className="me-1">Seguridad</Badge>}
                        </td>
                      )}
                      <td className="text-center">
                        <Stack direction="horizontal" gap={2} className="justify-content-center">
                          <Button as={Link} to={`/socios/edit/${socio.id}`} variant="outline-primary" size="sm">
                            <FontAwesomeIcon icon={faPenToSquare} />
                          </Button>
                          <Button variant="outline-danger" size="sm" onClick={() => confirmDelete(socio.id, 'socio')}>
                            <FontAwesomeIcon icon={faTrash} />
                          </Button>
                        </Stack>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr><td colSpan={isMobile ? 3 : 4} className="text-center py-4">No hay socios registrados en esta comunidad.</td></tr>
                )}
              </tbody>
            </Table>
          </div>
        </Card.Body>
      </Card>

      {/* SECCIÓN DE RESERVAS /}
      <Card className="shadow-sm border-0 overflow-hidden">
        <Card.Header className="bg-primary text-white d-flex justify-content-between align-items-center py-3">
          <h5 className="mb-0 fw-bold">
            <FontAwesomeIcon icon={faCalendarCheck} className="me-2" />
            Control de Reservas
          </h5>
          <Button as={Link} to="/reservas/create" variant="light" size="sm" className="fw-bold">
            <FontAwesomeIcon icon={faCalendarPlus} className="me-2" /> Nueva Reserva
          </Button>
        </Card.Header>
        <Card.Body className="p-0">
          <div className="table-responsive">
            <Table striped hover variant="dark" className="mb-0">
              <thead className="bg-secondary text-white">
                <tr>
                  <th>Apellido</th>
                  <th>Fecha y Hora</th>
                  <th>Instalación</th>
                  <th className="text-center">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {reservas.length > 0 ? (
                  reservas.map((reserva) => (
                    <tr key={reserva.id}>
                      <td>{reserva.apellido || 'Vecino'}</td>
                      <td className="text-nowrap">{reserva.fechaFormateada}</td>
                      <td><Badge bg="success">{reserva.cancha}</Badge></td>
                      <td className="text-center">
                        <Stack direction="horizontal" gap={2} className="justify-content-center">
                          <Button as={Link} to={`/reservas/edit/${reserva.id}`} variant="outline-primary" size="sm">
                            <FontAwesomeIcon icon={faPenToSquare} />
                          </Button>
                          <Button variant="outline-danger" size="sm" onClick={() => confirmDelete(reserva.id, 'reserva')}>
                            <FontAwesomeIcon icon={faTrash} />
                          </Button>
                        </Stack>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr><td colSpan={4} className="text-center py-4">No hay reservas activas en el sistema.</td></tr>
                )}
              </tbody>
            </Table>
          </div>
        </Card.Body>
      </Card>
    </Container>
  );
};*/