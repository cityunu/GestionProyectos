const express = require('express');
const cors = require('cors');
const jwt = require('jsonwebtoken');
const connection = require('./db');
const path = require('path');
const multer = require('multer');
const fs = require('fs');
const bcrypt = require('bcrypt');

const app = express();
const PORT = 3000;
const JWT_SECRET = 'esto-es-una-contraseña-segura';

// ======================
// CONFIG UPLOADS
// ======================

const uploadDir = path.join(__dirname, 'uploads');

if (!fs.existsSync(uploadDir)) {
    fs.mkdirSync(uploadDir);
}

const storage = multer.diskStorage({

    destination: (req, file, cb) => {
        cb(null, uploadDir);
    },

    filename: (req, file, cb) => {
        const uniqueName = Date.now() + '-' + file.originalname;
        cb(null, uniqueName);
    }

});

const upload = multer({ storage });

app.use('/uploads', express.static(uploadDir));

// ======================
// MIDDLEWARES
// ======================

app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'frontend')));

// ======================
// LOGIN
// ======================



app.post('/api/login', (req, res) => {

    const { usuario, password } = req.body;

    connection.query(
        'SELECT id, usuario, password, rol FROM usuarios WHERE usuario = ?',
        [usuario],
        async (err, rows) => {

            if (err)
                return res.status(500).json({ error: 'Error en BD' });

            if (rows.length === 0)
                return res.status(401).json({ error: 'Credenciales inválidas' });

            const user = rows[0];

            const coincide = await bcrypt.compare(password, user.password);

            if (!coincide)
                return res.status(401).json({ error: 'Credenciales inválidas' });

            const token = jwt.sign(
                { id: user.id, usuario: user.usuario, rol: user.rol },
                JWT_SECRET,
                { expiresIn: '2h' }
            );

            res.json({
                token,
                usuario: user.usuario,
                rol: user.rol
            });

        }
    );

});

// ======================
// AUTH
// ======================

function auth(req, res, next) {

    const header = req.headers.authorization;

    if (!header || !header.startsWith('Bearer '))
        return res.status(401).json({ error: 'No autorizado' });

    try {

        const token = header.split(' ')[1];
        req.user = jwt.verify(token, JWT_SECRET);
        next();

    } catch {

        return res.status(401).json({ error: 'Token inválido' });

    }

}


   function requireRole(...roles) {
    return (req, res, next) => {
        if (!roles.includes(req.user.rol)) {
            return res.status(403).json({ error: 'No autorizado' });
        }
        next();
    };
}



// ======================
// PROYECTOS RESPONSABLES
// ======================

app.get('/api/responsables', auth, (req, res) => {

    connection.query(
        'SELECT * FROM responsables',
        (err, results) => {

            if (err)
                return res.status(500).json({ error: 'Error al obtener responsables' });

            res.json(results);

        }
    );

});

// ======================
// PROYECTOS (JOIN)
// ======================

app.get('/api/proyectos', auth, (req, res) => {

     const query = `
        SELECT 
            p.id,
            p.nombre,
            p.descripcion,
            p.fecha,
            p.prioridad,
            p.id_responsable,
            p.imagen_urls,
            r.nombre AS responsable_nombre,
            r.correo AS responsable_correo,
            r.puesto AS responsable_puesto
        FROM proyectos p
        INNER JOIN responsables r
        ON r.id = p.id_responsable
        ORDER BY p.fecha DESC
    `;

    connection.query(query, (err, results) => {

        if (err)
            return res.status(500).json({ error: 'Error al obtener proyectos' });

        results = results.map(p => ({
            ...p,
            imagenes: p.imagen_urls ? JSON.parse(p.imagen_urls) : []
        }));

        res.json(results);

    });

});


// CREAR PROYECTO

app.post('/api/proyectos',
    auth,
    requireRole('admin'),
    upload.array('imagenes', 5),
    (req, res) => {

        const { nombre, descripcion, fecha, prioridad, id_responsable } = req.body;

        const files = req.files || [];

        const imagenes = files.map(f => '/uploads/' + f.filename);

        const imagenesJSON = JSON.stringify(imagenes);

        connection.query(
            `INSERT INTO proyectos 
            (nombre, descripcion, fecha, prioridad, id_responsable, imagen_urls)
            VALUES (?, ?, ?, ?, ?, ?)`,
            [nombre, descripcion || '', fecha, prioridad, id_responsable, imagenesJSON],
            (err, result) => {

                if (err)
                    return res.status(500).json({ error: 'Error al crear proyecto' });

                res.status(201).json({
                    mensaje: 'Proyecto creado',
                    id: result.insertId
                });

            }
        );

    }
);


// EDITAR PROYECTO

app.put('/api/proyectos/:id',
    auth,
    requireRole('admin'),
    upload.array('imagenes', 5),
    (req, res) => {

        const { id } = req.params;

        const {
            nombre,
            descripcion,
            fecha,
            prioridad,
            id_responsable
        } = req.body;

        const files = req.files || [];

        const imagenes = files.map(f => '/uploads/' + f.filename);

        const imagenesJSON = JSON.stringify(imagenes);

        connection.query(
            `UPDATE proyectos 
            SET nombre=?, descripcion=?, fecha=?, prioridad=?, id_responsable=?, imagen_urls=? 
            WHERE id=?`,
            [nombre, descripcion || '', fecha, prioridad, id_responsable, imagenesJSON, id],
            (err, result) => {

                if (err)
                    return res.status(500).json({ error: 'Error al actualizar' });

                res.json({ mensaje: 'Proyecto actualizado' });

            }
        );

    }
);


// ELIMINAR

app.delete('/api/proyectos/:id',
    auth,
    requireRole('admin'),
    (req, res) => {

        const { id } = req.params;

        connection.query(
            'DELETE FROM proyectos WHERE id=?',
            [id],
            (err) => {

                if (err)
                    return res.status(500).json({ error: 'Error al eliminar' });

                res.json({ mensaje: 'Proyecto eliminado' });

            }
        );

    }
);

// ======================
// PROYECTOS BASICOS
// ======================

// Obtener proyectos
app.get('/api/basica', auth, (req, res) => {

    const query = `
        SELECT id, nombre, descripcion, fecha, prioridad
        FROM proyectos
        ORDER BY fecha DESC
    `;

    connection.query(query, (err, results) => {

        if (err) {
            console.error(err);
            return res.status(500).json({ error: 'Error al obtener proyectos' });
        }

        res.json(results);

    });

});


// CREAR PROYECTO

app.post('/api/basica', auth, requireRole('admin','invitado'), (req, res) => {

    const { nombre, descripcion, fecha, prioridad } = req.body;

    connection.query(
        `INSERT INTO proyectos (nombre, descripcion, fecha, prioridad)
        VALUES (?, ?, ?, ?)`,
        [nombre, descripcion || '', fecha, prioridad],
        (err, result) => {

            if (err) {
                console.error(err);
                return res.status(500).json({ error: 'Error al crear proyecto' });
            }

            res.status(201).json({ mensaje: 'Proyecto creado' });

        }
    );

});


// EDITAR PROYECTO

app.put('/api/basica/:id', auth, requireRole('admin','invitado'), (req, res) => {

    const { id } = req.params;
    const { nombre, descripcion, fecha, prioridad } = req.body;

    connection.query(
        `UPDATE proyectos 
         SET nombre=?, descripcion=?, fecha=?, prioridad=? 
         WHERE id=?`,
        [nombre, descripcion || '', fecha, prioridad, id],
        (err) => {

            if (err) {
                console.error(err);
                return res.status(500).json({ error: 'Error al actualizar' });
            }

            res.json({ mensaje: 'Proyecto actualizado' });

        }
    );

});



// ELIMINAR PROYECTO

app.delete('/api/basica/:id', auth, requireRole('admin','invitado'), (req, res) => {

    const { id } = req.params;

    connection.query(
        `DELETE FROM proyectos WHERE id=?`,
        [id],
        (err) => {

            if (err) {
                console.error(err);
                return res.status(500).json({ error: 'Error al eliminar' });
            }

            res.json({ mensaje: 'Proyecto eliminado' });

        }
    );

});

// ======================
// REGISTRO USUARIOS
// ======================

app.post('/api/usuarios', auth, requireRole('admin'), async (req, res) => {

    try {
        const { usuario, password, rol } = req.body;

        if (!usuario || !password || !rol) {
            return res.status(400).json({ error: 'Faltan datos' });
        }

        // Verificar si existe
        connection.query(
            'SELECT * FROM usuarios WHERE usuario = ?',
            [usuario],
            async (err, results) => {

                if (err)
                    return res.status(500).json({ error: 'Error en BD' });

                if (results.length > 0)
                    return res.status(400).json({ error: 'Usuario ya existe' });

                // Encriptar password
                const hash = await bcrypt.hash(password, 10);

                // Insertar
                connection.query(
                    'INSERT INTO usuarios (usuario, password, rol) VALUES (?, ?, ?)',
                    [usuario, hash, rol],
                    (err, result) => {

                        if (err)
                            return res.status(500).json({ error: 'Error al registrar usuario' });

                        res.status(201).json({
                            mensaje: 'Usuario registrado correctamente'
                        });

                    }
                );

            }
        );

    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Error del servidor' });
    }

});


// CAMBIAR PASSWORD
app.put('/api/usuarios/password', auth, async (req, res) => {

    try {
        const { passwordActual, nuevaPassword } = req.body;

        const userId = req.user.id;

        if (!passwordActual || !nuevaPassword) {
            return res.status(400).json({ error: 'Faltan datos' });
        }

        connection.query(
            'SELECT * FROM usuarios WHERE id = ?',
            [userId],
            async (err, results) => {

                if (err)
                    return res.status(500).json({ error: 'Error en BD' });

                if (results.length === 0)
                    return res.status(404).json({ error: 'Usuario no encontrado' });

                const user = results[0];

                const coincide = await bcrypt.compare(passwordActual, user.password);

                if (!coincide)
                    return res.status(400).json({ error: 'Contraseña incorrecta' });

                const nuevoHash = await bcrypt.hash(nuevaPassword, 10);

                connection.query(
                    'UPDATE usuarios SET password = ? WHERE id = ?',
                    [nuevoHash, userId],
                    (err) => {

                        if (err)
                            return res.status(500).json({ error: 'Error al actualizar' });

                        res.json({ mensaje: 'Contraseña actualizada' });

                    }
                );

            }
        );

    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Error del servidor' });
    }

});


// LISTAR USUARIOS (solo admin)
app.get('/usuarios', auth, requireRole('admin'), (req, res) => {

    connection.query(
        'SELECT id, usuario, password, rol FROM usuarios',
        (err, results) => {

            if (err) {
                return res.status(500).send('Error al obtener usuarios');
            }

            //Retire las contraseñas haseadas para evitar que se muestren en la tabla, ya que aun asi puede haber vulnerabilidad.
            const rows = results.map(u => `
                <tr>
                    <td>${u.id}</td>
                    <td>${u.usuario}</td>
                    <td>${u.rol}</td>
                </tr>
            `).join('');

            res.send(`
                <html>
                <head>
                    <title>Usuarios</title>
                    <link href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.0/dist/css/bootstrap.min.css" rel="stylesheet">
                </head>
                <body>
                    <div class="container mt-5">
                        <h2>Usuarios</h2>
                        <table class="table table-bordered">
                            <thead>
                                <tr>
                                    <th>ID</th>
                                    <th>Usuario</th>
                                    <th>Rol</th>
                                </tr>
                            </thead>
                            <tbody>
                                ${rows}
                            </tbody>
                        </table>
                        <a href="/index-usuarios.html" class="btn btn-secondary">Volver</a>
                    </div>
                </body>
                </html>
            `);

        }
    );

});

// ======================
// REGISTRO DE USUARIO
// ======================

app.post('/api/registro', async (req, res) => {

    try {
        const { usuario, password } = req.body;

        if (!usuario || !password) {
            return res.status(400).json({ error: 'Faltan datos' });
        }

        // Verificar si ya existe
        connection.query(
            'SELECT * FROM usuarios WHERE usuario = ?',
            [usuario],
            async (err, results) => {

                if (err)
                    return res.status(500).json({ error: 'Error en BD' });

                if (results.length > 0)
                    return res.status(400).json({ error: 'Usuario ya existe' });

                // Encriptar
                const hash = await bcrypt.hash(password, 10);

                // Insertar SIEMPRE como invitado
                connection.query(
                    'INSERT INTO usuarios (usuario, password, rol) VALUES (?, ?, ?)',
                    [usuario, hash, 'invitado'],
                    (err) => {

                        if (err)
                            return res.status(500).json({ error: 'Error al registrar' });

                        res.status(201).json({
                            mensaje: 'Cuenta creada correctamente'
                        });

                    }
                );

            }
        );

    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Error del servidor' });
    }

});


















// ======================
// FRONTEND
// ======================

app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'frontend', 'login.html'));
});

app.listen(PORT, () => {
    console.log(`Servidor en http://localhost:${PORT}`);
});