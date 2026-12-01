/* eslint-disable max-len */
"use strict";

const { onDocumentCreated } = require("firebase-functions/v2/firestore");
const { onCall, HttpsError } = require("firebase-functions/v2/https");
const admin = require("firebase-admin");
admin.initializeApp();

// ─────────────────────────────────────────────────────────────────────────────
// 1. Notificación push cuando un vecino envía un mensaje directo (Mensajería)
//    CORREGIDO: escucha "mensajes/{mensajeId}" (antes era "mensajeria/...")
// ─────────────────────────────────────────────────────────────────────────────
exports.enviarNotificacionMensaje = onDocumentCreated("mensajes/{mensajeId}", async (event) => {
  const snapshot = event.data;
  if (!snapshot) return;
  const mensaje = snapshot.data();

  try {
    const usuariosRef = admin.firestore().collection("usuarios");
    const querySnapshot = await usuariosRef
      .where("barrioId", "==", mensaje.barrioId)
      .get();

    let fcmToken = null;
    querySnapshot.forEach((docSnap) => {
      const data = docSnap.data();
      const socioActual = `${data.manzana}-${data.lote}`;
      if (socioActual === mensaje.receiver && data.fcmToken) {
        fcmToken = data.fcmToken;
      }
    });

    if (!fcmToken) {
      console.log("El destinatario no tiene un token FCM registrado.");
      return;
    }

    const payload = {
      token: fcmToken,
      notification: {
        title: `Nuevo mensaje de ${mensaje.senderName || "un vecino"}`,
        body: mensaje.content.substring(0, 100),
      },
      data: {
        remitente: mensaje.sender,
      },
    };

    await admin.messaging().send(payload);
    console.log("Notificación de mensaje enviada con éxito.");
  } catch (error) {
    console.error("Error al enviar notificación push:", error);
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// 2. Notificación push masiva cuando la administración crea una Campaña
// ─────────────────────────────────────────────────────────────────────────────
exports.enviarNotificacionCampana = onDocumentCreated("campanas/{campanaId}", async (event) => {
  const snapshot = event.data;
  if (!snapshot) return;
  const campana = snapshot.data();

  try {
    const usuariosRef = admin.firestore().collection("usuarios");
    const querySnapshot = await usuariosRef
      .where("barrioId", "==", campana.barrioId)
      .get();

    const tokens = [];
    querySnapshot.forEach((docSnap) => {
      const data = docSnap.data();
      if (data.fcmToken) {
        tokens.push(data.fcmToken);
      }
    });

    if (tokens.length === 0) {
      console.log("No hay tokens registrados para esta campaña.");
      return;
    }

    const message = {
      notification: {
        title: campana.title,
        body: campana.body,
      },
      tokens: tokens,
    };

    const response = await admin.messaging().sendEachForMulticast(message);
    console.log(`Campañas enviadas: ${response.successCount} notificaciones.`);
  } catch (error) {
    console.error("Error al enviar campañas masivas:", error);
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// 3. Callable: vincular/migrar perfil legacy cuando un usuario hace login
//    por primera vez con Firebase Auth y su doc Firestore tiene otro ID.
// ─────────────────────────────────────────────────────────────────────────────
exports.vincularPerfilLegacy = onCall(async (request) => {
  const user = request.auth;
  if (!user) {
    throw new HttpsError("unauthenticated", "Usuario no autenticado.");
  }

  const uid = user.uid;
  const email = user.token.email;

  // Si ya existe el doc con el UID correcto, no hay nada que migrar
  const correctRef = admin.firestore().doc(`usuarios/${uid}`);
  const correctSnap = await correctRef.get();
  if (correctSnap.exists) {
    return { ok: true, migrated: false };
  }

  // Buscar doc legacy por email
  const legacySnap = await admin
    .firestore()
    .collection("usuarios")
    .where("email", "==", email)
    .limit(1)
    .get();

  if (legacySnap.empty) {
    return { ok: false, reason: "no_profile" };
  }

  const legacyDoc = legacySnap.docs[0];
  const legacyData = legacyDoc.data();

  // Nunca persistir contraseña en texto plano
  delete legacyData.contrasena;

  const batch = admin.firestore().batch();
  batch.set(correctRef, { ...legacyData, uid });
  if (legacyDoc.id !== uid) {
    batch.delete(legacyDoc.ref);
  }
  await batch.commit();

  return { ok: true, migrated: true, oldDocId: legacyDoc.id };
});
