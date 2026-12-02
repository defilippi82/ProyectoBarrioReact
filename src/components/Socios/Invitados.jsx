import React, { useState, useEffect, useContext, useCallback } from 'react';
import { collection, addDoc, serverTimestamp, query, where, onSnapshot, deleteDoc, doc, updateDoc, setDoc } from 'firebase/firestore';
import { db } from '../../firebaseConfig/firebase';
import { UserContext } from '../Services/UserContext';
import Swal from 'sweetalert2';
import { Table, Button, Form, Modal, Row, Col, Card, Spinner, ListGroup, Badge } from 'react-bootstrap';
import { FaWhatsapp, FaCopy, FaList, FaQrcode, FaTrash, FaEdit } from 'react-icons/fa';
import QRCode from 'qrcode';

const TELEFONO_GUARDIA = '5491149924327';
const COLECCIONES_VALIDAS = new Set(['invitados', 'listasInvitados']);

export const Invitados = () => {
  const { userData } = useContext(UserContext) || {};
  const etiquetas = userData?.etiquetas || { distribucion: 'Isla', unidad: 'Lote', bloque: 'Manzana' };

  const [formData, setFormData] = useState({ nombre: '', dni: '', patente: '', email: '', telefono: '' });
  const [invitados, setInvitados] = useState([]);
  const [listas, setListas] = useState([]);
  const [loading, setLoading] = useState(true);
  const [verTodos, setVerTodos] = useState(false);

  const [showListModal, setShowListModal] = useState(false);
  const [isEditingList, setIsEditingList] = useState(false);
  const [editingListId, setEditingListId] = useState(null);
  const [nuevaLista, setNuevaLista] = useState({ nombre: '', invitados: [] });

  const [showQRModal, setShowQRModal] = useState(false);
  const [currentQR, setCurrentQR] = useState(null);
  const [qrImageUrl, setQrImageUrl] = useState('');

  const getLoteCompleto = useCallback((user) => {
    if (!user?.manzana || !user?.lote) return 'N/A';
    return `${user.manzana}-${user.lote}`;
  }, []);

  useEffect(() => {
    if (!userData?.barrioId) {
      setLoading(false);
      return;
    }

    const userId = userData?.uid || userData?.id;
    const bId = userData.barrioId;

    if (userData.idPublico) {
      setDoc(
        doc(db, 'linksInvitacion', userData.idPublico),
        {
          barrioId: bId,
          apellido: userData.apellido || '',
          manzana: userData.manzana || '',
          lote: userData.lote || '',
          etiquetas: userData.etiquetas || { distribucion: 'Isla', unidad: 'Lote', bloque: 'Manzana' },
          numerotelefono: userData.numerotelefono || '',
          activo: true
        },
        { merge: true }
      ).catch((err) => console.error('Error sincronizando link público:', err));
    }

    const qInv = query(
      collection(db, 'invitados'),
      where('registradoPor', '==', userId),
      where('barrioId', '==', bId)
    );
    const unsubInv = onSnapshot(qInv, (snap) => {
      setInvitados(
        snap.docs
          .map((d) => ({ id: d.id, ...d.data() }))
          .sort((a, b) => (a.nombre || '').localeCompare(b.nombre || ''))
      );
    });

    const qList = query(
      collection(db, 'listasInvitados'),
      where('registradoPor', '==', userId),
      where('barrioId', '==', bId)
    );
    const unsubList = onSnapshot(qList, (snap) => {
      setListas(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
    });

    setLoading(false);
    return () => {
      unsubInv();
      unsubList();
    };
  }, [userData]);

  const agregarInvitado = async (e) => {
    e.preventDefault();
    try {
      await addDoc(collection(db, 'invitados'), {
        ...formData,
        fechaCreacion: serverTimestamp(),
        lote: getLoteCompleto(userData),
        invitador: `${userData.nombre || ''} ${userData.apellido || ''}`.trim(),
        registradoPor: userData.uid || userData.id,
        barrioId: userData.barrioId,
        ingresado: false
      });
      setFormData({ nombre: '', dni: '', patente: '', email: '', telefono: '' });
      Swal.fire({ title: 'Invitado Agregado', icon: 'success', timer: 1500 });
    } catch (error) {
      Swal.fire('Error', 'No se pudo procesar el registro', 'error');
    }
  };

  const eliminarDoc = async (id, coleccion) => {
    if (!COLECCIONES_VALIDAS.has(coleccion)) return;
    const res = await Swal.fire({ title: '¿Confirmar eliminación?', icon: 'warning', showCancelButton: true });
    if (res.isConfirmed) {
      await deleteDoc(doc(db, coleccion, id));
    }
  };

  const enviarInvitadoAGuardia = (inv) => {
    const msg = `*AVISO DE INGRESO*\n\n*Invitado:* ${inv.nombre}\n*DNI:* ${inv.dni}\n*${etiquetas.bloque}:* ${userData.manzana}\n*${etiquetas.unidad}:* ${userData.lote}\n\nAutoriza: ${userData.apellido}`;
    window.open(`https://wa.me/${TELEFONO_GUARDIA}?text=${encodeURIComponent(msg)}`);
  };

  const enviarListaAGuardia = (lista) => {
    const detalle = (lista.invitados || [])
      .map((inv, idx) => `${idx + 1}. ${inv.nombre} - DNI: ${inv.dni}${inv.patente ? ` - Patente: ${inv.patente}` : ''}`)
      .join('\n');
    const msg = `*LISTA DE INVITADOS: ${lista.nombre}*\n*${etiquetas.bloque}:* ${userData.manzana} | *${etiquetas.unidad}:* ${userData.lote}\n\n${detalle}\n\nAutoriza: ${userData.apellido}`;
    window.open(`https://wa.me/${TELEFONO_GUARDIA}?text=${encodeURIComponent(msg)}`);
  };

  const mostrarQR = async (inv) => {
    try {
      const url = await QRCode.toDataURL(inv.id);
      setCurrentQR(inv);
      setQrImageUrl(url);
      setShowQRModal(true);
    } catch {
      Swal.fire('Error', 'No se pudo generar QR', 'error');
    }
  };

  const abrirNuevaLista = () => {
    setIsEditingList(false);
    setEditingListId(null);
    setNuevaLista({ nombre: '', invitados: [] });
    setShowListModal(true);
  };

  const abrirEditarLista = (lista) => {
    setIsEditingList(true);
    setEditingListId(lista.id);
    setNuevaLista({
      nombre: lista.nombre || '',
      invitados: lista.invitados || []
    });
    setShowListModal(true);
  };

  const guardarLista = async () => {
    if (!nuevaLista.nombre.trim()) return;
    try {
      const data = {
        nombre: nuevaLista.nombre.trim(),
        invitados: nuevaLista.invitados,
        registradoPor: userData.uid || userData.id,
        barrioId: userData.barrioId,
        lote: getLoteCompleto(userData),
        ultimaModificacion: serverTimestamp()
      };

      if (isEditingList && editingListId) {
        await updateDoc(doc(db, 'listasInvitados', editingListId), data);
      } else {
        await addDoc(collection(db, 'listasInvitados'), {
          ...data,
          fechaCreacion: serverTimestamp()
        });
      }

      setShowListModal(false);
      Swal.fire('Guardado', 'Lista actualizada', 'success');
    } catch (error) {
      console.error('Error guardando lista:', error);
      Swal.fire('Error', 'No se pudo guardar la lista', 'error');
    }
  };

  const linkInvitacion = `${window.location.origin}/pages/invitacion.html?barrioId=${userData?.barrioId}&invitador=${userData?.apellido}&lote=${getLoteCompleto(userData)}&idPublico=${userData?.idPublico}`;

  if (loading) {
    return (
      <div className="text-center mt-5">
        <Spinner animation="border" variant="primary" />
      </div>
    );
  }

  return (
    <div className="container mt-4 pb-5">
      {/* 1. LINK DE INVITACIÓN */}
      <Card className="mb-4 border-0 shadow-sm">
        <Card.Body className="text-center py-4">
          <h5 className="mb-3 fw-bold">Solicitar datos al invitado</h5>
          <Button
            variant="outline-primary"
            className="me-2"
            onClick={() => {
              navigator.clipboard.writeText(linkInvitacion);
              Swal.fire('Copiado', '', 'success');
            }}
          >
            <FaCopy className="me-2" />
            Copiar Link
          </Button>
          <Button
            variant="success"
            onClick={() =>
              window.open(`https://wa.me/?text=${encodeURIComponent('Hola! Registrate aquí: ' + linkInvitacion)}`)
            }
          >
            <FaWhatsapp className="me-2" />
            WhatsApp
          </Button>
        </Card.Body>
      </Card>

      {/* 2. FORMULARIO */}
      <Card className="mb-4 border-0 shadow-sm">
        <Card.Body>
          <Form onSubmit={agregarInvitado}>
            <Row className="g-2">
              <Col md={4}>
                <Form.Control
                  placeholder="Nombre"
                  name="nombre"
                  value={formData.nombre}
                  onChange={(e) => setFormData({ ...formData, nombre: e.target.value })}
                  required
                />
              </Col>
              <Col md={3}>
                <Form.Control
                  placeholder="DNI"
                  name="dni"
                  value={formData.dni}
                  onChange={(e) => setFormData({ ...formData, dni: e.target.value })}
                  required
                />
              </Col>
              <Col md={3}>
                <Form.Control
                  placeholder="Patente"
                  name="patente"
                  value={formData.patente}
                  onChange={(e) => setFormData({ ...formData, patente: e.target.value })}
                />
              </Col>
              <Col md={2}>
                <Button variant="primary" type="submit" className="w-100">
                  Agregar
                </Button>
              </Col>
            </Row>
          </Form>
        </Card.Body>
      </Card>

      {/* 3. TABLA DE INVITADOS FRECUENTES */}
      <Card className="mb-4 border-0 shadow-sm">
        <Card.Header className="bg-white d-flex justify-content-between align-items-center py-3">
          <h5 className="mb-0 fw-bold">Invitados Frecuentes</h5>
          <div className="d-flex gap-2">
            {invitados.length > 5 && (
              <Button variant="outline-secondary" size="sm" onClick={() => setVerTodos(!verTodos)}>
                {verTodos ? 'Ver menos' : `Ver todos (${invitados.length})`}
              </Button>
            )}
            <Button variant="info" size="sm" onClick={abrirNuevaLista}>
              <FaList className="me-2" />
              Crear Lista
            </Button>
          </div>
        </Card.Header>
        <Table responsive hover className="mb-0">
          <thead>
            <tr>
              <th>Nombre</th>
              <th>DNI</th>
              <th>Patente</th>
              <th className="text-end">Acciones</th>
            </tr>
          </thead>
          <tbody>
            {(verTodos ? invitados : invitados.slice(0, 5)).map((inv) => (
              <tr key={inv.id}>
                <td>{inv.nombre}</td>
                <td>{inv.dni}</td>
                <td>{inv.patente}</td>
                <td className="text-end">
                  <Button variant="link" className="text-success p-1" onClick={() => enviarInvitadoAGuardia(inv)}>
                    <FaWhatsapp size={20} />
                  </Button>
                  <Button variant="link" className="text-primary p-1" onClick={() => mostrarQR(inv)}>
                    <FaQrcode size={18} />
                  </Button>
                  <Button variant="link" className="text-danger p-1" onClick={() => eliminarDoc(inv.id, 'invitados')}>
                    <FaTrash size={18} />
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </Table>
      </Card>

      {/* 4. LISTAS DE INVITADOS */}
      <Card className="mb-4 border-0 shadow-sm">
        <Card.Header className="bg-white py-3">
          <h5 className="mb-0 fw-bold">Mis Listas ({listas.length})</h5>
        </Card.Header>
        <ListGroup variant="flush">
          {listas.map((lista) => (
            <ListGroup.Item
              key={lista.id}
              className="d-flex justify-content-between align-items-center"
            >
              <div>
                <strong>{lista.nombre}</strong>{' '}
                <Badge bg="secondary">{lista.invitados?.length || 0} invitados</Badge>
              </div>
              <div className="d-flex gap-1">
                <Button
                  variant="outline-success"
                  size="sm"
                  onClick={() => enviarListaAGuardia(lista)}
                  title="Enviar lista por WhatsApp"
                >
                  <FaWhatsapp />
                </Button>
                <Button
                  variant="outline-primary"
                  size="sm"
                  onClick={() => abrirEditarLista(lista)}
                  title="Editar lista"
                >
                  <FaEdit />
                </Button>
                <Button
                  variant="outline-danger"
                  size="sm"
                  onClick={() => eliminarDoc(lista.id, 'listasInvitados')}
                  title="Eliminar lista"
                >
                  <FaTrash />
                </Button>
              </div>
            </ListGroup.Item>
          ))}
          {listas.length === 0 && (
            <ListGroup.Item className="text-muted">
              Todavía no creaste ninguna lista.
            </ListGroup.Item>
          )}
        </ListGroup>
      </Card>

      {/* MODAL CREAR / EDITAR LISTA */}
      <Modal show={showListModal} onHide={() => setShowListModal(false)} centered>
        <Modal.Header closeButton>
          <Modal.Title>{isEditingList ? 'Editar Lista' : 'Nueva Lista de Invitados'}</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          <Form.Group className="mb-3">
            <Form.Label>Nombre de la lista</Form.Label>
            <Form.Control
              type="text"
              placeholder="Ej: Cumpleaños, Asado domingo..."
              value={nuevaLista.nombre}
              onChange={(e) => setNuevaLista({ ...nuevaLista, nombre: e.target.value })}
            />
          </Form.Group>

          <Form.Label>Seleccionar invitados</Form.Label>
          <div style={{ maxHeight: '220px', overflowY: 'auto' }}>
            {invitados.map((inv) => {
              const seleccionada = nuevaLista.invitados.some((item) => item.id === inv.id);
              return (
                <Form.Check
                  key={inv.id}
                  type="checkbox"
                  id={`inv-${inv.id}`}
                  label={`${inv.nombre} (DNI: ${inv.dni})`}
                  checked={seleccionada}
                  onChange={(e) => {
                    const actualizados = e.target.checked
                      ? [
                          ...nuevaLista.invitados,
                          { id: inv.id, nombre: inv.nombre, dni: inv.dni, patente: inv.patente || '' }
                        ]
                      : nuevaLista.invitados.filter((item) => item.id !== inv.id);
                    setNuevaLista({ ...nuevaLista, invitados: actualizados });
                  }}
                />
              );
            })}
            {invitados.length === 0 && (
              <p className="text-muted small mb-0">Primero agregá invitados frecuentes para incluirlos en una lista.</p>
            )}
          </div>
        </Modal.Body>
        <Modal.Footer>
          <Button variant="secondary" onClick={() => setShowListModal(false)}>
            Cancelar
          </Button>
          <Button
            variant="primary"
            disabled={!nuevaLista.nombre.trim()}
            onClick={guardarLista}
          >
            Guardar Lista
          </Button>
        </Modal.Footer>
      </Modal>

      {/* MODAL QR */}
      <Modal show={showQRModal} onHide={() => setShowQRModal(false)} centered>
        <Modal.Header closeButton>
          <Modal.Title>QR de Acceso — {currentQR?.nombre}</Modal.Title>
        </Modal.Header>
        <Modal.Body className="text-center">
          {qrImageUrl && <img src={qrImageUrl} alt="Código QR" style={{ width: '220px' }} />}
          <p className="text-muted mt-2 mb-0">DNI: {currentQR?.dni}</p>
        </Modal.Body>
      </Modal>
    </div>
  );
};