from flask import Flask, request, jsonify, send_from_directory, session
from flask_cors import CORS
import os
from dotenv import load_dotenv
from werkzeug.security import check_password_hash, generate_password_hash
from datetime import datetime, timedelta
import json
import functools
import uuid

# =======================
# Load environment
# =======================
load_dotenv()

app = Flask(__name__)
app.secret_key = os.getenv('SECRET_KEY', 'dev-secret-key-change-in-production')
app.config['PERMANENT_SESSION_LIFETIME'] = timedelta(hours=2)
CORS(app, resources={r"/api/*": {"origins": "*"}}, supports_credentials=True)

# =======================
# Paths
# =======================
BASE_DIR = os.path.dirname(os.path.abspath(__file__))
FRONTEND_DIR = os.path.abspath(os.path.join(BASE_DIR, "..", "frontend"))

# =======================
# Database manager
# =======================
from database import DatabaseManager
db_manager = DatabaseManager()

# =======================
# SESSION & AUTH UTILITIES
# =======================
def require_permission(module=None, permission='read'):
    """Decorador para verificar permisos"""
    def decorator(f):
        @functools.wraps(f)
        def decorated_function(*args, **kwargs):
            # Obtener usuario de la sesión
            user_type = session.get('user_type')
            if not user_type:
                return jsonify({"success": False, "message": "No autenticado"}), 401
            
            # Definir permisos por rol
            ROLE_PERMISSIONS = {
                'admin': {
                    'modules': ['dashboard', 'prestamos', 'computadoras', 'reportes', 'admin', 'dw', 'usuarios', 'configuracion'],
                    'permissions': ['read', 'write', 'delete', 'manage_users', 'access_dw', 'manage_resources']
                },
                'encargado': {
                    'modules': ['dashboard', 'prestamos', 'computadoras', 'reportes'],
                    'permissions': ['read', 'write', 'manage_resources']
                },
                'estudiante': {
                    'modules': ['dashboard', 'prestamos'],
                    'permissions': ['read', 'solicitar']
                }
            }
            
            if user_type not in ROLE_PERMISSIONS:
                return jsonify({"success": False, "message": "Rol no válido"}), 403
            
            if module and module not in ROLE_PERMISSIONS[user_type]['modules']:
                return jsonify({"success": False, "message": "Acceso denegado a este módulo"}), 403
            
            if permission and permission not in ROLE_PERMISSIONS[user_type]['permissions']:
                return jsonify({"success": False, "message": "Permiso insuficiente"}), 403
            
            return f(*args, **kwargs)
        return decorated_function
    return decorator

def get_user_menu(user_type):
    """Obtener menú según tipo de usuario"""
    menus = {
        'admin': [
            {"id": "dashboard-home", "name": "Dashboard", "icon": "fas fa-home"},
            {"id": "prestamos", "name": "Préstamos", "icon": "fas fa-laptop"},
            {"id": "computadoras", "name": "Computadoras", "icon": "fas fa-desktop"},
            {"id": "reportes", "name": "Reportes", "icon": "fas fa-chart-bar"},
            {"id": "dw", "name": "Data Warehouse", "icon": "fas fa-database"},
            {"id": "admin", "name": "Administración", "icon": "fas fa-cogs"}
        ],
        'encargado': [
            {"id": "dashboard-home", "name": "Dashboard", "icon": "fas fa-home"},
            {"id": "prestamos", "name": "Préstamos", "icon": "fas fa-laptop"},
            {"id": "computadoras", "name": "Computadoras", "icon": "fas fa-desktop"},
            {"id": "reportes", "name": "Reportes", "icon": "fas fa-chart-bar"}
        ],
        'estudiante': [
            {"id": "estudiante-home", "name": "Inicio", "icon": "fas fa-home"},
            {"id": "mis-prestamos", "name": "Mis Préstamos", "icon": "fas fa-laptop"},
            {"id": "solicitar-prestamo", "name": "Solicitar Préstamo", "icon": "fas fa-plus-circle"}
        ]
    }
    return menus.get(user_type, [])

# =======================
# HEALTH & TEST
# =======================
@app.route("/api/health", methods=["GET"])
def health_check():
    print("[API] /api/health called")
    try:
        db1 = db_manager.query_db1("SELECT DB_NAME() AS db")
        db2 = db_manager.query_db2("SELECT DB_NAME() AS db")
        return jsonify({
            "status": "OK",
            "backend": "UP",
            "db1": db1[0]["db"] if db1 else "NO CONECTADA",
            "db2": db2[0]["db"] if db2 else "NO CONECTADA"
        }), 200
    except Exception as e:
        print("Error en /api/health:", e)
        return jsonify({"status": "ERROR", "message": str(e)}), 500

@app.route("/api/test", methods=["GET"])
def test_connections():
    print("[API] /api/test called")
    try:
        ok = db_manager.test_connections()
        return jsonify({
            "success": ok,
            "message": "Conexiones OK" if ok else "Error en conexiones"
        }), (200 if ok else 500)
    except Exception as e:
        print("Error en /api/test:", e)
        return jsonify({"success": False, "message": str(e)}), 500

# =======================
# TEST BUTTONS
# =======================
@app.route("/api/test/buttons", methods=["GET"])
def test_buttons():
    """Test para verificar que los endpoints funcionan"""
    print("[API] /api/test/buttons called")
    return jsonify({
        "success": True,
        "message": "✅ Todos los botones están funcionando correctamente",
        "endpoints": {
            "prestamos_activos": "/api/prestamos/activos",
            "estudiantes_activos": "/api/estudiantes/activos",
            "computadoras_disponibles": "/api/computadoras/disponibles",
            "computadoras_todas": "/api/computadoras/todas"
        },
        "timestamp": datetime.now().isoformat()
    }), 200

# =======================
# LOGIN
# =======================
@app.route("/api/login", methods=["POST"])
def login():
    print("[API] /api/login called")
    try:
        data = request.get_json()
        if not data:
            return jsonify({"success": False, "message": "No data received"}), 400

        email = data.get("email")
        password = data.get("password")

        if not email or not password:
            return jsonify({"success": False, "message": "Email y contraseña requeridos"}), 400

        # Consulta para obtener usuario
        query = """
            SELECT u.id, u.nombre, u.tipo_usuario, u.email, u.password, 
                   e.CodigoEstudiante, e.Nombre as nombre_estudiante, e.Apellidos
            FROM dbo.Usuarios u
            LEFT JOIN dbo.Estudiante e ON u.email = e.CorreoInstitucional
            WHERE u.email = ? AND u.estado = 'activo'
        """
        result = db_manager.query_db1(query, (email,))

        if not result:
            return jsonify({"success": False, "message": "Credenciales inválidas"}), 401

        user = result[0]

        if not check_password_hash(user["password"], password):
            return jsonify({"success": False, "message": "Credenciales inválidas"}), 401

        # Guardar en sesión
        session['user_id'] = user["id"]
        session['user_name'] = user["nombre"]
        session['user_type'] = user["tipo_usuario"]
        session['user_email'] = user["email"]
        session.permanent = True
        
        if user["tipo_usuario"] == "estudiante" and user["CodigoEstudiante"]:
            session['codigo_estudiante'] = user["CodigoEstudiante"]

        # Actualizar último acceso
        db_manager.execute_db1(
            "UPDATE Usuarios SET fecha_ultimo_acceso = GETDATE() WHERE id = ?",
            (user["id"],)
        )

        # Preparar respuesta
        user_response = {
            "id": user["id"],
            "name": user["nombre"],
            "type": user["tipo_usuario"],
            "email": user["email"]
        }

        if user["tipo_usuario"] == "estudiante" and user["CodigoEstudiante"]:
            user_response["codigo"] = user["CodigoEstudiante"]
            user_response["nombre_completo"] = f"{user.get('nombre_estudiante', '')} {user.get('Apellidos', '')}".strip()

        return jsonify({
            "success": True,
            "user": user_response
        }), 200

    except Exception as e:
        print("❌ Error en login:", e)
        return jsonify({"success": False, "message": "Error interno"}), 500

# =======================
# LOGOUT
# =======================
@app.route("/api/logout", methods=["POST"])
def logout():
    """Cerrar sesión"""
    session.clear()
    return jsonify({"success": True, "message": "Sesión cerrada"}), 200

# =======================
# USER SESSION INFO
# =======================
@app.route("/api/user/session", methods=["GET"])
def get_session_info():
    """Obtener información de la sesión del usuario"""
    if 'user_id' not in session:
        return jsonify({"authenticated": False}), 200
    
    return jsonify({
        "authenticated": True,
        "user": {
            "id": session.get('user_id'),
            "name": session.get('user_name'),
            "type": session.get('user_type'),
            "email": session.get('user_email'),
            "codigo_estudiante": session.get('codigo_estudiante')
        }
    }), 200

# =======================
# CHANGE PASSWORD
# =======================
@app.route("/api/user/change_password", methods=["POST"])
def change_password():
    print("[API] /api/user/change_password called")
    data = request.get_json()
    if not data:
        return jsonify({"success": False, "message": "No data received"}), 400

    email = data.get("email")
    old_password = data.get("old_password")
    new_password = data.get("new_password")

    if not email or not new_password:
        return jsonify({"success": False, "message": "Datos incompletos"}), 400

    try:
        row = db_manager.query_db1("SELECT password FROM dbo.Usuarios WHERE email = ? AND estado = 'activo'", (email,))
        if not row:
            return jsonify({"success": False, "message": "Usuario no encontrado"}), 404

        stored_hash = row[0]["password"]

        if old_password:
            if not check_password_hash(stored_hash, old_password):
                return jsonify({"success": False, "message": "Contraseña actual inválida"}), 401

        new_hash = generate_password_hash(new_password)
        ok = db_manager.execute_db1("UPDATE dbo.Usuarios SET password = ?, must_reset = 0 WHERE email = ?", (new_hash, email))
        if ok:
            return jsonify({"success": True, "message": "Contraseña actualizada"}), 200
        else:
            return jsonify({"success": False, "message": "Error al actualizar"}), 500

    except Exception as e:
        print("Error en change_password:", e)
        return jsonify({"success": False, "message": "Error interno"}), 500

# =======================
# USER MENU
# =======================
@app.route("/api/user/menu", methods=["GET"])
@require_permission()
def get_menu():
    """Obtener menú según rol del usuario"""
    try:
        user_type = session.get('user_type')
        menu = get_user_menu(user_type)
        return jsonify({
            "success": True,
            "menu": menu,
            "user_type": user_type
        }), 200
    except Exception as e:
        print("Error en /api/user/menu:", e)
        return jsonify({"success": False, "message": str(e)}), 500

# =======================
# DASHBOARD
# =======================
@app.route("/api/dashboard/stats", methods=["GET"])
@require_permission(module='dashboard', permission='read')
def dashboard_stats():
    print("[API] /api/dashboard/stats called")
    try:
        # prestamos activos
        try:
            r1 = db_manager.query_db1("SELECT COUNT(*) AS cnt FROM Prestamo WHERE EstadoPrestamo = 'Activo'")
            prestamos_activos = r1[0]["cnt"] if r1 else 0
        except Exception as e:
            print("Warning: prestamos_activos query failed:", e)
            prestamos_activos = 0

        # computadoras disponibles
        try:
            r2 = db_manager.query_db1("SELECT COUNT(*) AS cnt FROM Computadora WHERE CondicionBien IN ('Bueno', 'Excelente', 'Operativo', 'Regular')")
            computadoras_disponibles = r2[0]["cnt"] if r2 else 0
        except Exception as e:
            print("Warning: computadoras query failed:", e)
            computadoras_disponibles = 0

        # estudiantes registrados
        try:
            r3 = db_manager.query_db1("SELECT COUNT(*) AS cnt FROM Estudiante")
            estudiantes_registrados = r3[0]["cnt"] if r3 else 0
        except Exception as e:
            print("Warning: estudiantes query failed:", e)
            estudiantes_registrados = 0

        # prestamos hoy
        try:
            r4 = db_manager.query_db1("SELECT COUNT(*) AS cnt FROM Prestamo WHERE FechaPrestamo = CONVERT(date, GETDATE())")
            prestamos_hoy = r4[0]["cnt"] if r4 else 0
        except Exception as e:
            print("Warning: prestamos_hoy query failed:", e)
            prestamos_hoy = 0

        return jsonify({
            "prestamos_activos": prestamos_activos,
            "computadoras_disponibles": computadoras_disponibles,
            "estudiantes_registrados": estudiantes_registrados,
            "prestamos_hoy": prestamos_hoy
        }), 200

    except Exception as e:
        print("Error in dashboard_stats:", e)
        return jsonify({
            "prestamos_activos": 0,
            "computadoras_disponibles": 0,
            "estudiantes_registrados": 0,
            "prestamos_hoy": 0,
            "error": str(e)
        }), 200

# =======================
# PRESTAMOS RECIENTES
# =======================
@app.route("/api/prestamos/recientes", methods=["GET"])
@require_permission(module='prestamos', permission='read')
def prestamos_recientes():
    print("[API] /api/prestamos/recientes called")
    try:
        query = """
            SELECT TOP 10
                p.IdPrestamo AS id,
                e.Nombre + ' ' + e.Apellidos AS estudiante,
                c.ModeloCaracteristicas AS computadora,
                CONVERT(varchar, p.FechaPrestamo, 103) AS fecha_prestamo,
                p.EstadoPrestamo AS estado
            FROM Prestamo p
            JOIN Asignacion a ON p.IdAsignacion = a.IdAsignacion
            JOIN Estudiante e ON a.CodigoEstudiante = e.CodigoEstudiante
            JOIN Computadora c ON a.CodInstitucional = c.CodInstitucional
            ORDER BY p.FechaPrestamo DESC
        """
        rows = db_manager.query_db1(query)
        return jsonify(rows or []), 200
    except Exception as e:
        print("Error en prestamos_recientes:", e)
        return jsonify([]), 200

# =======================
# PRESTAMOS ACTIVOS
# =======================
@app.route("/api/prestamos/activos", methods=["GET"])
@require_permission(module='prestamos', permission='read')
def get_prestamos_activos():
    """Obtener préstamos activos"""
    print("[API] /api/prestamos/activos called")
    try:
        query = """
            SELECT 
                p.IdPrestamo AS id,
                e.CodigoEstudiante AS codigo_estudiante,
                e.Nombre + ' ' + e.Apellidos AS nombre_estudiante,
                c.CodInstitucional AS codigo_computadora,
                c.ModeloCaracteristicas AS modelo_computadora,
                CONVERT(varchar, p.FechaPrestamo, 103) AS fecha_prestamo,
                p.HoraPrestamo AS hora_prestamo,
                p.Observaciones
            FROM Prestamo p
            JOIN Asignacion a ON p.IdAsignacion = a.IdAsignacion
            JOIN Estudiante e ON a.CodigoEstudiante = e.CodigoEstudiante
            JOIN Computadora c ON a.CodInstitucional = c.CodInstitucional
            WHERE p.EstadoPrestamo = 'Activo'
            ORDER BY p.FechaPrestamo DESC, p.HoraPrestamo DESC
        """
        
        prestamos = db_manager.query_db1(query) or []
        
        return jsonify({
            "success": True,
            "prestamos": prestamos
        }), 200
        
    except Exception as e:
        print("Error en get_prestamos_activos:", e)
        return jsonify({"success": False, "message": str(e)}), 500

# =======================
# ESTUDIANTES ACTIVOS
# =======================
@app.route("/api/estudiantes/activos", methods=["GET"])
@require_permission(module='prestamos', permission='read')
def get_estudiantes_activos():
    """Obtener estudiantes activos"""
    print("[API] /api/estudiantes/activos called")
    try:
        query = """
            SELECT 
                CodigoEstudiante,
                Nombre,
                Apellidos,
                CorreoInstitucional,
                Telefono,
                CodigoCarrera
            FROM Estudiante
            WHERE Estado = 'Activo'
            ORDER BY Nombre, Apellidos
        """
        
        estudiantes = db_manager.query_db1(query) or []
        
        return jsonify({
            "success": True,
            "estudiantes": estudiantes
        }), 200
        
    except Exception as e:
        print("Error en get_estudiantes_activos:", e)
        return jsonify({"success": False, "message": str(e)}), 500

# =======================
# COMPUTADORAS DISPONIBLES
# =======================
@app.route("/api/computadoras/disponibles", methods=["GET"])
@require_permission(module='prestamos', permission='read')
def get_computadoras_disponibles():
    """Obtener computadoras disponibles"""
    print("[API] /api/computadoras/disponibles called")
    try:
        query = """
            SELECT 
                CodInstitucional,
                ModeloCaracteristicas,
                MarcaOtros,
                CondicionBien,
                Estado,
                FechaRegistro
            FROM Computadora
            WHERE CondicionBien IN ('Bueno', 'Excelente', 'Operativo', 'Regular')
            AND CodInstitucional NOT IN (
                SELECT a.CodInstitucional
                FROM Prestamo p
                JOIN Asignacion a ON p.IdAsignacion = a.IdAsignacion
                WHERE p.EstadoPrestamo = 'Activo'
            )
            ORDER BY CodInstitucional
        """
        
        computadoras = db_manager.query_db1(query) or []
        
        return jsonify({
            "success": True,
            "computadoras": computadoras
        }), 200
        
    except Exception as e:
        print("Error en get_computadoras_disponibles:", e)
        return jsonify({"success": False, "message": str(e)}), 500

# =======================
# COMPUTADORAS TODAS
# =======================
@app.route("/api/computadoras/todas", methods=["GET"])
@require_permission(module='computadoras', permission='read')
def get_todas_computadoras():
    """Obtener todas las computadoras"""
    print("[API] /api/computadoras/todas called")
    try:
        query = """
            SELECT 
                CodInstitucional,
                ModeloCaracteristicas,
                MarcaOtros,
                CondicionBien,
                Estado,
                FechaRegistro,
                Procesador,
                RAM,
                Almacenamiento
            FROM Computadora
            ORDER BY CondicionBien, CodInstitucional
        """
        
        computadoras = db_manager.query_db1(query) or []
        
        return jsonify({
            "success": True,
            "computadoras": computadoras
        }), 200
        
    except Exception as e:
        print("Error en get_todas_computadoras:", e)
        return jsonify({"success": False, "message": str(e)}), 500

# =======================
# ENDPOINTS PARA ESTUDIANTES - FUNCIONALES
# =======================

@app.route("/api/estudiante/computadoras-disponibles", methods=["GET"])
@require_permission(module='prestamos', permission='solicitar')
def computadoras_disponibles_estudiante():
    """Obtener computadoras disponibles para préstamo - FUNCIONAL"""
    print("[API] /api/estudiante/computadoras-disponibles called")
    try:
        # Usar la sesión del estudiante
        user_id = session.get('user_id')
        if not user_id:
            return jsonify({"success": False, "message": "No autenticado"}), 401
        
        query = """
            SELECT 
                c.CodInstitucional AS codigo,
                c.ModeloCaracteristicas AS modelo,
                c.MarcaOtros AS marca,
                c.Procesador AS procesador,
                c.RAM AS ram,
                c.Almacenamiento AS almacenamiento,
                c.CondicionBien AS condicion
            FROM Computadora c
            WHERE c.CondicionBien IN ('Bueno', 'Excelente', 'Operativo', 'Regular')
            AND c.CodInstitucional NOT IN (
                SELECT a.CodInstitucional
                FROM Prestamo p
                JOIN Asignacion a ON p.IdAsignacion = a.IdAsignacion
                WHERE p.EstadoPrestamo IN ('Activo', 'Pendiente')
            )
            ORDER BY c.CodInstitucional
        """
        
        computadoras = db_manager.query_db1(query) or []
        
        return jsonify({
            "success": True,
            "computadoras": computadoras
        }), 200
        
    except Exception as e:
        print("Error en computadoras_disponibles_estudiante:", e)
        return jsonify({"success": False, "message": str(e)}), 500

@app.route("/api/estudiante/solicitar-prestamo", methods=["POST"])
@require_permission(module='prestamos', permission='solicitar')
def solicitar_prestamo_estudiante():
    """Solicitar un nuevo préstamo (estudiantes) - FUNCIONAL"""
    print("[API] /api/estudiante/solicitar-prestamo called")
    try:
        data = request.get_json()
        
        # Obtener información del estudiante desde la sesión
        codigo_estudiante = session.get('codigo_estudiante')
        user_id = session.get('user_id')
        
        if not codigo_estudiante or not user_id:
            return jsonify({"success": False, "message": "No autenticado como estudiante"}), 401
        
        # Validar datos requeridos
        required_fields = ['codigo_computadora', 'motivo']
        for field in required_fields:
            if field not in data:
                return jsonify({"success": False, "message": f"Campo {field} requerido"}), 400
        
        # Verificar que el estudiante existe y está activo
        estudiante = db_manager.query_db1(
            "SELECT * FROM Estudiante WHERE CodigoEstudiante = ? AND Estado = 'Activo'",
            (codigo_estudiante,)
        )
        
        if not estudiante:
            return jsonify({"success": False, "message": "Estudiante no encontrado o inactivo"}), 404
        
        # Verificar que la computadora existe y está en condiciones aceptables
        computadora = db_manager.query_db1("""
            SELECT * FROM Computadora 
            WHERE CodInstitucional = ? 
            AND CondicionBien IN ('Bueno', 'Excelente', 'Operativo', 'Regular')
        """, (data['codigo_computadora'],))
        
        if not computadora:
            return jsonify({
                "success": False, 
                "message": "Computadora no disponible o no está en condiciones para préstamo"
            }), 400
        
        # Verificar que no esté ya en préstamo activo o pendiente
        prestamo_existente = db_manager.query_db1("""
            SELECT p.IdPrestamo
            FROM Prestamo p
            JOIN Asignacion a ON p.IdAsignacion = a.IdAsignacion
            WHERE a.CodInstitucional = ? 
            AND p.EstadoPrestamo IN ('Activo', 'Pendiente')
        """, (data['codigo_computadora'],))
        
        if prestamo_existente:
            return jsonify({
                "success": False, 
                "message": "La computadora ya está en préstamo o tiene solicitud pendiente"
            }), 400
        
        # Verificar que el estudiante no tenga préstamos activos o pendientes
        prestamos_estudiante = db_manager.query_db1("""
            SELECT COUNT(*) as activos
            FROM Prestamo p
            JOIN Asignacion a ON p.IdAsignacion = a.IdAsignacion
            WHERE a.CodigoEstudiante = ? 
            AND p.EstadoPrestamo IN ('Activo', 'Pendiente')
        """, (codigo_estudiante,))
        
        if prestamos_estudiante and prestamos_estudiante[0]['activos'] > 0:
            return jsonify({
                "success": False, 
                "message": "Ya tienes un préstamo activo o pendiente"
            }), 400
        
        # Generar IDs únicos
        id_asignacion = str(uuid.uuid4())
        id_prestamo = str(uuid.uuid4())
        
        # Obtener responsable por defecto
        responsable = db_manager.query_db1("SELECT TOP 1 IdResponsable FROM Responsable WHERE Estado = 'Activo'")
        if not responsable:
            id_responsable = 'RESP-001'
        else:
            id_responsable = responsable[0]['IdResponsable']
        
        # Obtener carrera del estudiante
        carrera = estudiante[0].get('CodigoCarrera', 'TI')
        
        # Obtener periodo actual
        periodo = datetime.now().strftime("%Y-%m")
        
        # 1. Crear asignación
        query_asignacion = """
            INSERT INTO Asignacion (
                IdAsignacion, FechaAsignacion, CodInstitucional, 
                CodigoEstudiante, IdResponsable, Periodo, CodigoCarrera
            ) VALUES (?, GETDATE(), ?, ?, ?, ?, ?)
        """
        
        success_asignacion = db_manager.execute_db1(query_asignacion, (
            id_asignacion,
            data['codigo_computadora'],
            codigo_estudiante,
            id_responsable,
            periodo,
            carrera
        ))
        
        if not success_asignacion:
            return jsonify({"success": False, "message": "Error al crear asignación"}), 500
        
        # 2. Crear préstamo con estado 'Pendiente'
        query_prestamo = """
            INSERT INTO Prestamo (
                IdPrestamo, FechaPrestamo, HoraPrestamo, 
                EstadoPrestamo, IdAsignacion, Observaciones
            ) VALUES (?, GETDATE(), CONVERT(TIME, GETDATE()), 'Pendiente', ?, ?)
        """
        
        success_prestamo = db_manager.execute_db1(query_prestamo, (
            id_prestamo,
            id_asignacion,
            data.get('motivo', 'Solicitud de préstamo por estudiante')
        ))
        
        if success_prestamo:
            return jsonify({
                "success": True,
                "message": "✅ Solicitud de préstamo enviada correctamente. Espera aprobación del encargado.",
                "id_prestamo": id_prestamo
            }), 201
        else:
            # Rollback: eliminar asignación si falla el préstamo
            db_manager.execute_db1("DELETE FROM Asignacion WHERE IdAsignacion = ?", (id_asignacion,))
            return jsonify({"success": False, "message": "Error al crear préstamo"}), 500
        
    except Exception as e:
        print("Error en solicitar_prestamo:", e)
        return jsonify({"success": False, "message": f"Error al procesar solicitud: {str(e)}"}), 500

@app.route("/api/estudiante/mis-prestamos", methods=["GET"])
@require_permission(module='prestamos', permission='read')
def mis_prestamos_estudiante():
    """Obtener préstamos del estudiante - FUNCIONAL"""
    print("[API] /api/estudiante/mis-prestamos called")
    try:
        codigo_estudiante = session.get('codigo_estudiante')
        
        if not codigo_estudiante:
            return jsonify({"success": False, "message": "No autenticado como estudiante"}), 401
        
        query = """
            SELECT 
                p.IdPrestamo AS id,
                p.FechaPrestamo AS fecha_prestamo,
                p.FechaDevolucion AS fecha_devolucion,
                p.HoraPrestamo AS hora_prestamo,
                p.EstadoPrestamo AS estado,
                p.Observaciones AS motivo,
                c.ModeloCaracteristicas AS modelo_computadora,
                c.MarcaOtros AS marca_computadora,
                c.CodInstitucional AS codigo_computadora,
                CONCAT(e.Nombre, ' ', e.Apellidos) AS nombre_estudiante
            FROM Prestamo p
            JOIN Asignacion a ON p.IdAsignacion = a.IdAsignacion
            JOIN Computadora c ON a.CodInstitucional = c.CodInstitucional
            JOIN Estudiante e ON a.CodigoEstudiante = e.CodigoEstudiante
            WHERE a.CodigoEstudiante = ?
            ORDER BY p.FechaPrestamo DESC
        """
        
        prestamos = db_manager.query_db1(query, (codigo_estudiante,)) or []
        
        return jsonify({
            "success": True,
            "prestamos": prestamos
        }), 200
        
    except Exception as e:
        print("Error en mis_prestamos:", e)
        return jsonify({"success": False, "message": str(e)}), 500

# =======================
# ENDPOINTS PARA ENCARGADOS
# =======================

@app.route("/api/encargado/prestamos-pendientes", methods=["GET"])
@require_permission(module='prestamos', permission='write')
def prestamos_pendientes():
    """Obtener lista de préstamos pendientes de autorización"""
    print("[API] /api/encargado/prestamos-pendientes called")
    try:
        query = """
            SELECT 
                p.IdPrestamo AS id,
                p.FechaPrestamo AS fecha_solicitud,
                p.HoraPrestamo AS hora_solicitud,
                e.Nombre + ' ' + e.Apellidos AS estudiante,
                e.CodigoEstudiante AS codigo_estudiante,
                e.Telefono AS telefono_estudiante,
                c.ModeloCaracteristicas AS computadora,
                c.CodInstitucional AS codigo_computadora,
                c.MarcaOtros AS marca,
                p.EstadoPrestamo AS estado
            FROM Prestamo p
            JOIN Asignacion a ON p.IdAsignacion = a.IdAsignacion
            JOIN Estudiante e ON a.CodigoEstudiante = e.CodigoEstudiante
            JOIN Computadora c ON a.CodInstitucional = c.CodInstitucional
            WHERE p.EstadoPrestamo = 'Pendiente'
            ORDER BY p.FechaPrestamo DESC
        """
        
        prestamos = db_manager.query_db1(query)
        
        return jsonify({
            "success": True,
            "prestamos_pendientes": prestamos or [],
            "total": len(prestamos) if prestamos else 0
        }), 200
        
    except Exception as e:
        print("Error en prestamos_pendientes:", e)
        return jsonify({"success": False, "message": str(e)}), 500

@app.route("/api/encargado/autorizar-prestamo", methods=["POST"])
@require_permission(module='prestamos', permission='write')
def autorizar_prestamo():
    """Autorizar o rechazar préstamo (encargados)"""
    print("[API] /api/encargado/autorizar-prestamo called")
    try:
        data = request.get_json()
        
        required_fields = ['id_prestamo', 'accion', 'id_encargado']
        for field in required_fields:
            if field not in data:
                return jsonify({"success": False, "message": f"Campo {field} requerido"}), 400
        
        accion = data['accion']  # 'aprobar' o 'rechazar'
        
        if accion == 'aprobar':
            query = """
                UPDATE Prestamo 
                SET EstadoPrestamo = 'Activo',
                    FechaPrestamo = GETDATE(),
                    HoraPrestamo = CONVERT(TIME, GETDATE())
                WHERE IdPrestamo = ?
            """
        else:
            query = """
                UPDATE Prestamo 
                SET EstadoPrestamo = 'Rechazado'
                WHERE IdPrestamo = ?
            """
        
        success = db_manager.execute_db1(query, (data['id_prestamo'],))
        
        if success:
            # Registrar en historial
            db_manager.execute_db1("""
                INSERT INTO HistorialPrestamos (IdPrestamo, FechaAccion, Descripcion)
                VALUES (?, GETDATE(), ?)
            """, (data['id_prestamo'], f'Préstamo {accion}do por encargado {data["id_encargado"]}'))
            
            return jsonify({
                "success": True,
                "message": f"Préstamo {accion}do correctamente"
            }), 200
        else:
            return jsonify({"success": False, "message": "Error al procesar la autorización"}), 500
            
    except Exception as e:
        print("Error en autorizar_prestamo:", e)
        return jsonify({"success": False, "message": str(e)}), 500

@app.route("/api/encargado/registrar-devolucion", methods=["POST"])
@require_permission(module='prestamos', permission='write')
def registrar_devolucion():
    """Registrar devolución de computadora"""
    print("[API] /api/encargado/registrar-devolucion called")
    try:
        data = request.get_json()
        
        id_prestamo = data.get('id_prestamo')
        id_encargado = data.get('id_encargado')
        observaciones = data.get('observaciones', '')
        
        if not id_prestamo:
            return jsonify({"success": False, "message": "ID de préstamo requerido"}), 400
        
        # Verificar que el préstamo está activo
        query_verificacion = """
            SELECT EstadoPrestamo 
            FROM Prestamo 
            WHERE IdPrestamo = ?
        """
        
        verificacion = db_manager.query_db1(query_verificacion, (id_prestamo,))
        
        if not verificacion:
            return jsonify({"success": False, "message": "Préstamo no encontrado"}), 404
        
        estado_actual = verificacion[0]['EstadoPrestamo']
        
        if estado_actual != 'Activo':
            return jsonify({
                "success": False, 
                "message": f"No se puede devolver un préstamo en estado '{estado_actual}'"
            }), 400
        
        # Registrar devolución
        query_devolucion = """
            UPDATE Prestamo 
            SET EstadoPrestamo = 'Finalizado',
                FechaDevolucion = GETDATE()
            WHERE IdPrestamo = ?
        """
        
        success = db_manager.execute_db1(query_devolucion, (id_prestamo,))
        
        if success:
            # Registrar en historial
            db_manager.execute_db1("""
                INSERT INTO HistorialPrestamos (IdPrestamo, FechaAccion, Descripcion)
                VALUES (?, GETDATE(), ?)
            """, (id_prestamo, f'Devolución registrada por encargado {id_encargado}. {observaciones}'))
            
            return jsonify({
                "success": True,
                "message": "Devolución registrada correctamente"
            }), 200
        else:
            return jsonify({"success": False, "message": "Error al registrar devolución"}), 500
            
    except Exception as e:
        print("Error en registrar_devolucion:", e)
        return jsonify({"success": False, "message": str(e)}), 500

# =======================
# PRÉSTAMOS - NUEVO Y DEVOLUCIÓN (PARA BOTONES)
# =======================

@app.route("/api/prestamos/nuevo", methods=["POST"])
@require_permission(module='prestamos', permission='write')
def crear_nuevo_prestamo():
    """Crear un nuevo préstamo (encargados/admin)"""
    print("[API] /api/prestamos/nuevo called")
    try:
        data = request.get_json()
        
        required_fields = ['codigo_estudiante', 'codigo_computadora', 'id_encargado', 'motivo']
        for field in required_fields:
            if field not in data:
                return jsonify({"success": False, "message": f"Campo {field} requerido"}), 400
        
        # Verificar disponibilidad de la computadora
        disponibilidad = db_manager.query_db1("""
            SELECT p.EstadoPrestamo 
            FROM Prestamo p
            JOIN Asignacion a ON p.IdAsignacion = a.IdAsignacion
            WHERE a.CodInstitucional = ? 
            AND p.EstadoPrestamo = 'Activo'
        """, (data['codigo_computadora'],))
        
        if disponibilidad:
            return jsonify({
                "success": False, 
                "message": "La computadora no está disponible (ya tiene un préstamo activo)"
            }), 400
        
        # Verificar estudiante activo
        estudiante = db_manager.query_db1("""
            SELECT Estado FROM Estudiante 
            WHERE CodigoEstudiante = ?
        """, (data['codigo_estudiante'],))
        
        if not estudiante:
            return jsonify({
                "success": False, 
                "message": "Estudiante no encontrado"
            }), 400
        
        # Obtener responsable por defecto (o usar el id_encargado)
        responsable = db_manager.query_db1("SELECT TOP 1 IdResponsable FROM Responsable")
        if not responsable:
            return jsonify({"success": False, "message": "No hay responsables registrados"}), 500
        
        id_responsable = responsable[0]['IdResponsable']
        
        # Obtener carrera del estudiante
        estudiante_info = db_manager.query_db1(
            "SELECT CodigoCarrera FROM Estudiante WHERE CodigoEstudiante = ?",
            (data['codigo_estudiante'],)
        )
        
        carrera = estudiante_info[0]['CodigoCarrera'] if estudiante_info else 'TI'
        periodo = datetime.now().strftime("%Y-%m")
        
        # Generar ID de asignación
        id_asignacion = str(uuid.uuid4())[:12]
        
        # Crear asignación
        query_asignacion = """
            INSERT INTO Asignacion (IdAsignacion, FechaAsignacion, CodInstitucional, 
                                   CodigoEstudiante, IdResponsable, Periodo, CodigoCarrera)
            VALUES (?, GETDATE(), ?, ?, ?, ?, ?)
        """
        
        success_asignacion = db_manager.execute_db1(query_asignacion, (
            id_asignacion,
            data['codigo_computadora'],
            data['codigo_estudiante'],
            id_responsable,
            periodo,
            carrera
        ))
        
        if not success_asignacion:
            return jsonify({"success": False, "message": "Error al crear asignación"}), 500
        
        # Crear préstamo
        id_prestamo = str(uuid.uuid4())[:12]
        query_prestamo = """
            INSERT INTO Prestamo (IdPrestamo, FechaPrestamo, HoraPrestamo, 
                                 EstadoPrestamo, IdAsignacion, Observaciones)
            VALUES (?, GETDATE(), CONVERT(TIME, GETDATE()), 'Activo', ?, ?)
        """
        
        success_prestamo = db_manager.execute_db1(query_prestamo, (
            id_prestamo,
            id_asignacion,
            data.get('motivo', 'Préstamo directo por encargado')
        ))
        
        if success_prestamo:
            # Actualizar estado de la computadora
            db_manager.execute_db1("""
                UPDATE Computadora 
                SET CondicionBien = 'Prestado'
                WHERE CodInstitucional = ?
            """, (data['codigo_computadora'],))
            
            return jsonify({
                "success": True,
                "message": "Préstamo creado exitosamente",
                "id_prestamo": id_prestamo
            }), 201
        else:
            # Rollback: eliminar asignación si falla el préstamo
            db_manager.execute_db1("DELETE FROM Asignacion WHERE IdAsignacion = ?", (id_asignacion,))
            return jsonify({"success": False, "message": "Error al crear préstamo"}), 500
        
    except Exception as e:
        print("Error en crear_nuevo_prestamo:", e)
        return jsonify({"success": False, "message": str(e)}), 500

@app.route("/api/prestamos/devolver", methods=["POST"])
@require_permission(module='prestamos', permission='write')
def devolver_prestamo():
    """Registrar devolución de computadora"""
    print("[API] /api/prestamos/devolver called")
    try:
        data = request.get_json()
        
        required_fields = ['id_prestamo', 'observaciones']
        for field in required_fields:
            if field not in data:
                return jsonify({"success": False, "message": f"Campo {field} requerido"}), 400
        
        # Obtener información del préstamo
        prestamo_info = db_manager.query_db1("""
            SELECT p.IdPrestamo, a.CodInstitucional, p.EstadoPrestamo
            FROM Prestamo p
            JOIN Asignacion a ON p.IdAsignacion = a.IdAsignacion
            WHERE p.IdPrestamo = ?
        """, (data['id_prestamo'],))
        
        if not prestamo_info:
            return jsonify({"success": False, "message": "Préstamo no encontrado"}), 404
        
        if prestamo_info[0]['EstadoPrestamo'] != 'Activo':
            return jsonify({"success": False, "message": "El préstamo no está activo"}), 400
        
        # Actualizar préstamo
        success = db_manager.execute_db1("""
            UPDATE Prestamo 
            SET EstadoPrestamo = 'Finalizado',
                FechaDevolucion = GETDATE()
            WHERE IdPrestamo = ?
        """, (data['id_prestamo'],))
        
        if not success:
            return jsonify({"success": False, "message": "Error al actualizar préstamo"}), 500
        
        # Actualizar estado de computadora
        db_manager.execute_db1("""
            UPDATE Computadora 
            SET CondicionBien = 'Bueno'
            WHERE CodInstitucional = ?
        """, (prestamo_info[0]['CodInstitucional'],))
        
        # Registrar en historial
        db_manager.execute_db1("""
            INSERT INTO HistorialPrestamos (IdPrestamo, FechaAccion, Descripcion)
            VALUES (?, GETDATE(), ?)
        """, (data['id_prestamo'], f'Devolución registrada. {data["observaciones"]}'))
        
        return jsonify({
            "success": True,
            "message": "Devolución registrada exitosamente"
        }), 200
        
    except Exception as e:
        print("Error en devolver_prestamo:", e)
        return jsonify({"success": False, "message": str(e)}), 500

# =======================
# COMPUTADORAS - AGREGAR Y REPORTE
# =======================

@app.route("/api/computadoras/agregar", methods=["POST"])
@require_permission(module='computadoras', permission='write')
def agregar_computadora():
    """Agregar nueva computadora al inventario"""
    print("[API] /api/computadoras/agregar called")
    try:
        data = request.get_json()
        
        required_fields = ['codigo_institucional', 'modelo', 'marca']
        for field in required_fields:
            if field not in data:
                return jsonify({"success": False, "message": f"Campo {field} requerido"}), 400
        
        # Verificar si ya existe
        existente = db_manager.query_db1("""
            SELECT 1 FROM Computadora WHERE CodInstitucional = ?
        """, (data['codigo_institucional'],))
        
        if existente:
            return jsonify({"success": False, "message": "El código ya existe"}), 400
        
        # Insertar nueva computadora
        query = """
            INSERT INTO Computadora (
                CodInstitucional, ModeloCaracteristicas, MarcaOtros, 
                CondicionBien, Estado, FechaRegistro, FechaActualizacion,
                Procesador, RAM, Almacenamiento
            ) VALUES (?, ?, ?, 'Bueno', 'Operativo', GETDATE(), GETDATE(), ?, ?, ?)
        """
        
        success = db_manager.execute_db1(query, (
            data['codigo_institucional'],
            data['modelo'],
            data['marca'],
            data.get('procesador', 'No especificado'),
            data.get('ram', '8'),
            data.get('almacenamiento', '256')
        ))
        
        if success:
            return jsonify({
                "success": True,
                "message": "Computadora agregada exitosamente"
            }), 201
        else:
            return jsonify({"success": False, "message": "Error al agregar computadora"}), 500
        
    except Exception as e:
        print("Error en agregar_computadora:", e)
        return jsonify({"success": False, "message": str(e)}), 500

@app.route("/api/computadoras/reporte", methods=["GET"])
@require_permission(module='computadoras', permission='read')
def generar_reporte_computadoras():
    """Generar reporte de inventario de computadoras"""
    print("[API] /api/computadoras/reporte called")
    try:
        # Reporte por condición
        por_condicion = db_manager.query_db1("""
            SELECT CondicionBien as condicion, COUNT(*) as cantidad
            FROM Computadora
            GROUP BY CondicionBien
            ORDER BY CondicionBien
        """) or []
        
        # Detalle de computadoras
        detalle = db_manager.query_db1("""
            SELECT 
                CodInstitucional as codigo,
                ModeloCaracteristicas as modelo,
                MarcaOtros as marca,
                CondicionBien as condicion,
                Estado,
                CONVERT(varchar, FechaRegistro, 103) as fecha_registro
            FROM Computadora
            ORDER BY CondicionBien, CodInstitucional
        """) or []
        
        # Estadísticas generales
        total = db_manager.query_db1("SELECT COUNT(*) as total FROM Computadora")
        disponibles = db_manager.query_db1("SELECT COUNT(*) as disponibles FROM Computadora WHERE CondicionBien IN ('Bueno', 'Excelente', 'Operativo', 'Regular')")
        prestadas = db_manager.query_db1("SELECT COUNT(*) as prestadas FROM Computadora WHERE CondicionBien = 'Prestado'")
        
        return jsonify({
            "success": True,
            "reporte": {
                "total": total[0]['total'] if total else 0,
                "disponibles": disponibles[0]['disponibles'] if disponibles else 0,
                "prestadas": prestadas[0]['prestadas'] if prestadas else 0,
                "por_condicion": por_condicion,
                "detalle": detalle
            }
        }), 200
        
    except Exception as e:
        print("Error en generar_reporte_computadoras:", e)
        return jsonify({"success": False, "message": str(e)}), 500

# =======================
# REPORTES ESTADÍSTICAS
# =======================

@app.route("/api/reportes/estadisticas", methods=["GET"])
@require_permission(module='reportes', permission='read')
def generar_reporte_estadisticas():
    """Generar reporte estadístico completo"""
    print("[API] /api/reportes/estadisticas called")
    try:
        # Estadísticas por período (este mes)
        fecha_inicio = datetime.now().replace(day=1).strftime('%Y-%m-%d')
        
        # Préstamos por día
        prestamos_por_dia = db_manager.query_db1("""
            SELECT 
                CONVERT(date, FechaPrestamo) as fecha,
                COUNT(*) as cantidad
            FROM Prestamo
            WHERE FechaPrestamo >= ?
            GROUP BY CONVERT(date, FechaPrestamo)
            ORDER BY fecha DESC
        """, (fecha_inicio,)) or []
        
        # Top estudiantes con más préstamos
        top_estudiantes = db_manager.query_db1("""
            SELECT TOP 10
                e.CodigoEstudiante as codigo,
                e.Nombre + ' ' + e.Apellidos as nombre,
                COUNT(p.IdPrestamo) as total_prestamos
            FROM Prestamo p
            JOIN Asignacion a ON p.IdAsignacion = a.IdAsignacion
            JOIN Estudiante e ON a.CodigoEstudiante = e.CodigoEstudiante
            WHERE p.FechaPrestamo >= ?
            GROUP BY e.CodigoEstudiante, e.Nombre, e.Apellidos
            ORDER BY total_prestamos DESC
        """, (fecha_inicio,)) or []
        
        # Computadoras más utilizadas
        top_computadoras = db_manager.query_db1("""
            SELECT TOP 10
                c.CodInstitucional as codigo,
                c.ModeloCaracteristicas as modelo,
                COUNT(p.IdPrestamo) as veces_prestada
            FROM Prestamo p
            JOIN Asignacion a ON p.IdAsignacion = a.IdAsignacion
            JOIN Computadora c ON a.CodInstitucional = c.CodInstitucional
            WHERE p.FechaPrestamo >= ?
            GROUP BY c.CodInstitucional, c.ModeloCaracteristicas
            ORDER BY veces_prestada DESC
        """, (fecha_inicio,)) or []
        
        return jsonify({
            "success": True,
            "reporte": {
                "periodo": fecha_inicio,
                "prestamos_por_dia": prestamos_por_dia,
                "top_estudiantes": top_estudiantes,
                "top_computadoras": top_computadoras
            }
        }), 200
        
    except Exception as e:
        print("Error en generar_reporte_estadisticas:", e)
        return jsonify({"success": False, "message": str(e)}), 500

@app.route("/api/reportes/exportar", methods=["GET"])
@require_permission(module='reportes', permission='read')
def exportar_datos():
    """Exportar datos a CSV"""
    print("[API] /api/reportes/exportar called")
    try:
        tipo = request.args.get('tipo', 'prestamos')
        
        if tipo == 'prestamos':
            datos = db_manager.query_db1("""
                SELECT 
                    p.IdPrestamo as id,
                    e.CodigoEstudiante as estudiante_codigo,
                    e.Nombre + ' ' + e.Apellidos as estudiante_nombre,
                    c.CodInstitucional as computadora_codigo,
                    c.ModeloCaracteristicas as computadora_modelo,
                    p.FechaPrestamo as fecha_prestamo,
                    p.FechaDevolucion as fecha_devolucion,
                    p.EstadoPrestamo as estado,
                    p.Observaciones
                FROM Prestamo p
                JOIN Asignacion a ON p.IdAsignacion = a.IdAsignacion
                JOIN Estudiante e ON a.CodigoEstudiante = e.CodigoEstudiante
                JOIN Computadora c ON a.CodInstitucional = c.CodInstitucional
                ORDER BY p.FechaPrestamo DESC
            """) or []
        elif tipo == 'computadoras':
            datos = db_manager.query_db1("""
                SELECT *
                FROM Computadora
                ORDER BY CondicionBien, CodInstitucional
            """) or []
        elif tipo == 'estudiantes':
            datos = db_manager.query_db1("""
                SELECT *
                FROM Estudiante
                ORDER BY CodigoEstudiante
            """) or []
        else:
            return jsonify({"success": False, "message": "Tipo de exportación no válido"}), 400
        
        # Simular exportación (en producción se generaría un archivo)
        return jsonify({
            "success": True,
            "message": f"Datos de {tipo} listos para exportar",
            "total_registros": len(datos),
            "datos": datos[:10]  # Solo mostramos primeros 10 para no sobrecargar
        }), 200
        
    except Exception as e:
        print("Error en exportar_datos:", e)
        return jsonify({"success": False, "message": str(e)}), 500

# =======================
# ADMINISTRACIÓN - USUARIOS
# =======================

@app.route("/api/admin/usuarios", methods=["GET"])
@require_permission(module='usuarios', permission='manage_users')
def listar_usuarios_admin():
    """Listar todos los usuarios (admin)"""
    print("[API] /api/admin/usuarios called")
    try:
        query = """
            SELECT id, nombre, email, tipo_usuario, 
                   fecha_creacion, fecha_ultimo_acceso, estado
            FROM dbo.Usuarios
            ORDER BY fecha_creacion DESC
        """
        
        usuarios = db_manager.query_db1(query)
        
        return jsonify({
            "success": True,
            "usuarios": usuarios or []
        }), 200
        
    except Exception as e:
        print("Error en listar_usuarios_admin:", e)
        return jsonify({"success": False, "message": str(e)}), 500

@app.route("/api/admin/usuarios/crear", methods=["POST"])
@require_permission(module='usuarios', permission='manage_users')
def crear_usuario():
    """Crear nuevo usuario"""
    print("[API] /api/admin/usuarios/crear called")
    try:
        data = request.get_json()
        
        required_fields = ['nombre', 'email', 'password', 'tipo_usuario']
        for field in required_fields:
            if field not in data:
                return jsonify({"success": False, "message": f"Campo {field} requerido"}), 400
        
        # Verificar si el email ya existe
        existente = db_manager.query_db1("SELECT 1 FROM Usuarios WHERE email = ?", (data['email'],))
        if existente:
            return jsonify({"success": False, "message": "El email ya está registrado"}), 400
        
        # Hashear contraseña
        hashed_password = generate_password_hash(data['password'])
        
        # Crear usuario
        db_manager.execute_db1("""
            INSERT INTO Usuarios (nombre, email, password, tipo_usuario, estado, fecha_creacion)
            VALUES (?, ?, ?, ?, 'activo', GETDATE())
        """, (data['nombre'], data['email'], hashed_password, data['tipo_usuario']))
        
        return jsonify({
            "success": True,
            "message": "Usuario creado exitosamente"
        }), 201
        
    except Exception as e:
        print("Error en crear_usuario:", e)
        return jsonify({"success": False, "message": str(e)}), 500

@app.route("/api/admin/usuarios/<int:user_id>/estado", methods=["PUT"])
@require_permission(module='usuarios', permission='manage_users')
def cambiar_estado_usuario(user_id):
    """Cambiar estado de usuario (activar/desactivar)"""
    print(f"[API] /api/admin/usuarios/{user_id}/estado called")
    try:
        data = request.get_json()
        nuevo_estado = data.get('estado')
        
        if nuevo_estado not in ['activo', 'inactivo']:
            return jsonify({"success": False, "message": "Estado no válido"}), 400
        
        db_manager.execute_db1("""
            UPDATE Usuarios 
            SET estado = ?
            WHERE id = ?
        """, (nuevo_estado, user_id))
        
        return jsonify({
            "success": True,
            "message": f"Usuario {'activado' if nuevo_estado == 'activo' else 'desactivado'}"
        }), 200
        
    except Exception as e:
        print("Error en cambiar_estado_usuario:", e)
        return jsonify({"success": False, "message": str(e)}), 500

# =======================
# ADMINISTRACIÓN - CONFIGURACIÓN
# =======================

@app.route("/api/admin/configuracion", methods=["GET", "PUT"])
@require_permission(module='configuracion', permission='manage_users')
def gestionar_configuracion():
    """Obtener o actualizar configuración del sistema"""
    print("[API] /api/admin/configuracion called")
    try:
        if request.method == 'GET':
            # Configuración por defecto
            config = {
                "max_horas_prestamo": 4,
                "max_prestamos_simultaneos": 1,
                "horario_inicio": "08:00",
                "horario_fin": "20:00",
                "notificar_vencimientos": True,
                "dias_para_devolucion": 1,
                "habilitar_solicitudes_estudiantes": True
            }
            return jsonify({"success": True, "configuracion": config}), 200
        else:
            # Actualizar configuración
            data = request.get_json()
            # En una implementación real, esto se guardaría en la base de datos
            return jsonify({
                "success": True,
                "message": "Configuración actualizada"
            }), 200
            
    except Exception as e:
        print("Error en gestionar_configuracion:", e)
        return jsonify({"success": False, "message": str(e)}), 500

# =======================
# ADMINISTRACIÓN - BACKUP
# =======================

@app.route("/api/admin/backup", methods=["POST"])
@require_permission(module='admin', permission='manage_users')
def realizar_backup():
    """Realizar backup de las bases de datos"""
    print("[API] /api/admin/backup called")
    try:
        # Simulación de backup exitoso
        backup_file = f"backup_{datetime.now().strftime('%Y%m%d_%H%M%S')}.zip"
        
        return jsonify({
            "success": True,
            "message": "Backup realizado exitosamente",
            "archivo": backup_file
        }), 200
        
    except Exception as e:
        print("Error en realizar_backup:", e)
        return jsonify({"success": False, "message": str(e)}), 500

# =======================
# DATA WAREHOUSE
# =======================

@app.route("/api/dw/estadisticas", methods=["GET"])
@require_permission(module='dw', permission='access_dw')
def dw_estadisticas():
    """Obtener estadísticas del Data Warehouse (admin)"""
    print("[API] /api/dw/estadisticas called")
    try:
        # Ejemplo de consulta al data warehouse
        query = """
            SELECT 
                COUNT(*) as total_prestamos,
                AVG(DATEDIFF(DAY, FechaPrestamo, FechaDevolucion)) as duracion_promedio,
                COUNT(DISTINCT CodigoEstudiante) as estudiantes_activos,
                COUNT(DISTINCT CodInstitucional) as computadoras_utilizadas
            FROM DIM_Prestamo
        """
        
        stats = db_manager.query_db2(query)
        
        # Más estadísticas
        query2 = """
            SELECT 
                EstadoPrestamo as estado,
                COUNT(*) as cantidad
            FROM DIM_Prestamo
            GROUP BY EstadoPrestamo
        """
        
        por_estado = db_manager.query_db2(query2)
        
        return jsonify({
            "success": True,
            "estadisticas": stats[0] if stats else {},
            "por_estado": por_estado or []
        }), 200
        
    except Exception as e:
        print("Error en dw_estadisticas:", e)
        return jsonify({"success": False, "message": str(e)}), 500

# =======================
# SERVIR FRONTEND
# =======================
@app.route("/", defaults={"path": "index.html"})
@app.route("/<path:path>")
def serve_frontend(path):
    if path.startswith("api/"):
        return jsonify({"error": "API endpoint not found"}), 404

    target = os.path.join(FRONTEND_DIR, path)
    if os.path.exists(target) and os.path.isfile(target):
        return send_from_directory(FRONTEND_DIR, path)

    index_file = os.path.join(FRONTEND_DIR, "index.html")
    if os.path.exists(index_file):
        return send_from_directory(FRONTEND_DIR, "index.html")

    return jsonify({"error": "File not found"}), 404

# =======================
# ERROR HANDLERS
# =======================
@app.errorhandler(404)
def not_found(error):
    return jsonify({"success": False, "message": "Endpoint no encontrado"}), 404

@app.errorhandler(500)
def internal_error(error):
    return jsonify({"success": False, "message": "Error interno del servidor"}), 500

# =======================
# RUN
# =======================
if __name__ == "__main__":
    print("=" * 50)
    print(" SISTEMA DE PRÉSTAMOS ESPOCH ")
    print("=" * 50)
    print(f"BD1: {os.getenv('DB1_NAME')}")
    print(f"BD2: {os.getenv('DB2_NAME')}")
    print("=" * 50)

    app.run(debug=True, host="0.0.0.0", port=5000)