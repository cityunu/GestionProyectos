const API_URL = '/api/proyectos';
const API_RESPONSABLES = '/api/responsables';

const listaProyectos = document.getElementById('listaProyectos');
const sinProyectos = document.getElementById('sinProyectos');
const formProyecto = document.getElementById('formProyecto');
const modalTitulo = document.getElementById('modalTitulo');
const btnGuardar = document.getElementById('btnGuardar');
const btnNuevo = document.getElementById('btnNuevo');
const inputId = document.getElementById('proyectoId');
const inputNombre = document.getElementById('nombre');
const inputDescripcion = document.getElementById('descripcion');
const inputFecha = document.getElementById('fecha');
const inputPrioridad = document.getElementById('prioridad');
const inputResponsable = document.getElementById('responsable');

const token = localStorage.getItem('token');
const rol = localStorage.getItem('rol');
const usuario = localStorage.getItem('usuario');

if (!token) window.location.href = 'login.html';
document.getElementById('userInfo').textContent = `${usuario} (${rol})`;

if (rol !== 'admin') {
    document.getElementById('navImagenes').style.display = 'none';
    btnNuevo.style.display = 'none';
}

function authHeaders(conContentType = true) {
    const h = { 'Authorization': 'Bearer ' + token };
    if (conContentType) h['Content-Type'] = 'application/json';
    return h;
}

async function logout() {
    try { await fetch('/api/logout', { method: 'POST' }); } catch (e) {}
    localStorage.removeItem('token');
    localStorage.removeItem('usuario');
    localStorage.removeItem('rol');
    document.cookie = 'token=; Max-Age=0; path=/';
    window.location.href = 'login.html';
}

function cerrarSesion() { logout(); }

window.onload = () => {
    cargarProyectos();
    cargarResponsables();
};

document.getElementById('fecha').min = new Date().toISOString().split('T')[0];
btnNuevo.addEventListener('click', () => prepararModoCrear());
formProyecto.addEventListener('submit', guardarOActualizar);

async function cargarProyectos() {
    try {
        const response = await fetch(API_URL, { headers: authHeaders(false) });
        if (response.status === 401) { localStorage.clear(); window.location.href = 'login.html'; return; }
        const proyectos = await response.json();
        mostrarProyectos(proyectos);
    } catch (error) {
        console.error('Error:', error);
        alert('Error al cargar proyectos');
    }
}

async function cargarResponsables() {
    try {
        const response = await fetch(API_RESPONSABLES, { headers: authHeaders(false) });
        if (response.status === 401) { localStorage.clear(); window.location.href = 'login.html'; return; }
        if (!response.ok) { console.error('Error responsables:', response.status); return; }

        const responsables = await response.json();
        inputResponsable.innerHTML = '<option value="">Seleccionar responsable</option>';
        responsables.forEach((r) => {
            const option = document.createElement('option');
            option.value = r.id;
            option.textContent = `${r.nombre} — ${r.puesto}`;
            inputResponsable.appendChild(option);
        });
    } catch (error) {
        console.error('Error al cargar responsables:', error);
    }
}

function mostrarProyectos(proyectos) {
    listaProyectos.innerHTML = '';

    if (proyectos.length === 0) {
        sinProyectos.style.display = 'block';
        return;
    }

    sinProyectos.style.display = 'none';

    proyectos.forEach((p) => {
        const fechaFormateada = new Date(p.fecha).toLocaleDateString('es-ES');

        const botonesAdmin = rol === 'admin' ? `
            <div class="d-flex gap-2">
                <button class="btn btn-sm btn-outline-primary"
                    onclick='abrirEditar(${JSON.stringify(p)})'>Editar</button>
                <button class="btn btn-sm btn-outline-danger"
                    onclick="eliminarProyecto(${p.id})">Eliminar</button>
            </div>` : '';



// Función para escapar caracteres especiales y evitar XSS
        function soloTexto(texto) {
    return texto
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;");
    }

listaProyectos.innerHTML += `
<div class="card ${soloTexto(p.prioridad)}">
    <div class="card-body">
        <div class="d-flex justify-content-between align-items-start">
            <div>
                <h5 class="card-title mb-1">${soloTexto(p.nombre)}</h5>
                <p class="card-text mb-2">${soloTexto(p.descripcion || 'Sin descripción')}</p>
                <div class="d-flex gap-2 align-items-center flex-wrap">
                    <span class="badge bg-secondary">${soloTexto(p.prioridad)}</span>
                    <small class="text-muted">${fechaFormateada}</small>
                    <small class="text-muted">
                        ${soloTexto(p.responsable_nombre)} - ${soloTexto(p.responsable_puesto)}
                    </small>
                </div>
            </div>
            ${botonesAdmin}
        </div>
    </div>
</div>`;

    });
}

async function guardarOActualizar(event) {
    event.preventDefault();

    const id = inputId.value;
    const proyecto = {
        nombre: inputNombre.value.trim(),
        descripcion: inputDescripcion.value.trim(),
        fecha: inputFecha.value,
        prioridad: inputPrioridad.value,
        id_responsable: inputResponsable.value
    };

    try {
        const response = await fetch(id ? `${API_URL}/${id}` : API_URL, {
            method: id ? 'PUT' : 'POST',
            headers: authHeaders(true),
            body: JSON.stringify(proyecto)
        });

        if (response.status === 401) { localStorage.clear(); window.location.href = 'login.html'; return; }
        if (!response.ok) {
            const err = await response.json().catch(() => ({}));
            throw new Error(err.error || 'Error en la operación');
        }

        bootstrap.Modal.getInstance(document.getElementById('modalProyecto')).hide();
        formProyecto.reset();
        inputId.value = '';
        await cargarProyectos();

    } catch (error) {
        console.error('Error:', error);
        alert(error.message || 'Error al guardar/editar');
    }
}

function abrirEditar(proyecto) {
    inputId.value = proyecto.id;
    inputNombre.value = proyecto.nombre || '';
    inputDescripcion.value = proyecto.descripcion || '';
    inputFecha.value = (proyecto.fecha || '').split('T')[0];
    inputPrioridad.value = proyecto.prioridad || '';
    inputResponsable.value = proyecto.id_responsable || '';

    modalTitulo.textContent = 'Editar Proyecto';
    btnGuardar.textContent = 'Actualizar';

    new bootstrap.Modal(document.getElementById('modalProyecto')).show();
}

function prepararModoCrear() {
    inputId.value = '';
    formProyecto.reset();
    modalTitulo.textContent = 'Nuevo Proyecto';
    btnGuardar.textContent = 'Guardar';
}

async function eliminarProyecto(id) {
    if (!confirm('¿Seguro que deseas eliminar este proyecto?')) return;

    try {
        const response = await fetch(`${API_URL}/${id}`, {
            method: 'DELETE',
            headers: authHeaders(false)
        });

        if (response.status === 401) { localStorage.clear(); window.location.href = 'login.html'; return; }
        if (!response.ok) {
            const err = await response.json().catch(() => ({}));
            throw new Error(err.error || 'Error al eliminar');
        }

        await cargarProyectos();

    } catch (error) {
        console.error('Error:', error);
        alert(error.message || 'Error al eliminar');
    }
}