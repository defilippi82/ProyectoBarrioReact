import {useState, useEffect, useContext} from "react";
import {Link, useNavigate} from "react-router-dom";
import {collection, getDocs, deleteDoc, doc, Timestamp, query, where} from "firebase/firestore";
import {db} from "../../firebaseConfig/firebase";
import { UserContext } from "../Services/UserContext";
import Table from 'react-bootstrap/Table';

/* SWEET ALERT*/
import Swal from "sweetalert2";
import withReactContent from "sweetalert2-react-content";
const MySwal = withReactContent(Swal)

export const Reservas = ()=>{
    const { userData } = useContext(UserContext);
    const [reservas, setReservas] = useState([]);

    const reservasCollection = collection(db,"reservas");
    
    const navigate = useNavigate();
    
    useEffect(()=>{
        if (!userData?.barrioId) return;
        const getReservas = async()=>{
            const q = query(reservasCollection, where("barrioId", "==", userData.barrioId));
            const data = await getDocs(q);
            //console.log(data);
            setReservas(
                data.docs.map((doc)=>({
                    ...doc.data(),
                     id:doc.id, 
                     fecha: doc.data().fecha instanceof Timestamp
            ? doc.data().fecha.toDate().toLocaleString()
            : new Date(doc.data().fecha).toLocaleString()
        }))
        );
        }; getReservas()
    },[userData?.barrioId])
    const confirmDelete = async (id) => {
        try {
            await deleteDoc(doc(db, "reservas", id));
            setReservas(reservas.filter((reserva) => reserva.id !== id));
            MySwal.fire({
               title: "¡Borrado!",
               text: "Tu reserva ha sido eliminada.",
                icon:"success",
                showConfirmButton: true
            }).then(() => {
        // Redirigir al usuario a otra página después de la alerta
        navigate('/reservas');
        //window.location = '/reservas';
      });
        } catch (error) {
            MySwal.fire(
                "Error",
                "Ha ocurrido un error al intentar borrar la reserva.",
                "error"
            );
        }
    };
     

    return (
        <>
        <div className="container fluid">
            <div className="row">
                <div className="col">
                    <div className="row justify-content-center">
                    <Link to="/reservas/create" className="btn btn-secondary mt-2 mb-2">Crear Reserva</Link>
                    
                    </div>
                    <Table responsive bordered striped hover size="sm" variant="warning">
                        <thead>
                            <tr>
                                <td>Socio</td>
                                <td>Fecha</td>
                                <td>Cancha</td>
                                <td>Acciones</td>
                            </tr>
                        </thead>
                        <tbody>
                            {reservas.map((reserva) => (
                            <tr key={reserva.id}>
                                <td>{reserva.apellido}</td>
                                <td>{reserva.fecha}</td>
                                <td>{reserva.cancha}</td>
                                <td>
                                    <Link to ={`edit/${reserva.id}`} className="btn btn-light"><i className="fa-solid fa-pen-to-square"></i></Link>
                                    <button className="btn btn-danger" onClick={()=>confirmDelete(reserva.id)}><i className="fa-solid fa-trash"></i></button>
                                </td>
                                </tr>
                               )) }
                        </tbody>
                    </Table>
                </div>
            </div>
        </div>


        </>
    )
}