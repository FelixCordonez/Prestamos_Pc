from flask import Blueprint, request, jsonify, session
from functools import wraps
from database import db_manager
import json
from datetime import datetime, timedelta
import pandas as pd
from io import BytesIO
import base64

# Crear Blueprint para admin
admin_bp = Blueprint('admin', __name__, url_prefix='/api/admin')

# Decorador para verificar que es admin
def admin_required(f):
    @wraps(f)
    def decorated_function(*args, **kwargs):
        if session.get('user_type') != 'admin':
            return jsonify({"success": False, "message": "Acceso restringido a administradores"}), 403
        return f(*args, **kwargs)
    return decorated_function

# =======================
# PRÉSTAMOS - ADMIN
# =======================
@admin_bp.route('/prestamos/todos', methods=['GET'])
@admin_required
def todos_prestamos():
    """Obtener todos los préstamos con filtros avanzados"""
    print("[ADMIN] /api/admin/prestamos/todos called")
    try:
        # Parámetros de filtro
        fecha_desde = request.args.get('fecha_desde')
        fecha_hasta = request.args.get('fecha_hasta')
        estado = request.args.get('estado')
        carrera = request.args.get('carrera')
        pagina = int(request.args.get('pagina', 1))
        por_pagina = int(request.args.get('por_pagina', 20))
        
        # Construir consulta dinámica
        query = """
            SELECT 
                p.IdPrestamo,
                p.FechaPrestamo,
                p.HoraPrestamo,
                p.FechaDevolucion,
                p.EstadoPrestamo,
                e.CodigoEstudiante,
                e.Nombre + ' ' + e.Apellidos AS Estudiante,
                e.CorreoInstitucional,
                c.CodInstitucional,
                c.ModeloCaracteristicas AS Computadora,
                c.MarcaOtros AS Marca,
                cr.NombreCarrera,
                r.NombresApellidos AS Responsable,
                a.Periodo
            FROM Prestamo p
            JOIN Asignacion a ON p.IdAsignacion = a.IdAsignacion
            JOIN Estudiante e ON a.CodigoEstudiante = e.CodigoEstudiante
            JOIN Computadora c ON a.CodInstitucional = c.CodInstitucional
            JOIN Carrera cr ON e.CodigoCarrera = cr.CodigoCarrera
            JOIN Responsable r ON a.IdResponsable = r.IdResponsable
            WHERE 1=1
        """
        
        params = []
        
        # Aplicar filtros
        if fecha_desde:
            query += " AND p.FechaPrestamo >= ?"
            params.append(fecha_desde)
        
        if fecha_hasta:
            query += " AND p.FechaPrestamo <= ?"
            params.append(fecha_hasta)
        
        if estado and estado != 'Todos':
            query += " AND p.EstadoPrestamo = ?"
            params.append(estado)
        
        if carrera and carrera != 'Todas':
            query += " AND e.CodigoCarrera = ?"
            params.append(carrera)
        
        # Ordenar
        query += " ORDER BY p.FechaPrestamo DESC"
        
        # Paginación
        offset = (pagina - 1) * por_pagina
        query += " OFFSET ? ROWS FETCH NEXT ? ROWS ONLY"
        params.extend([offset, por_pagina])
        
        prestamos = db_manager.query_db1(query, tuple(params))
        
        # Obtener total para paginación
        count_query = """
            SELECT COUNT(*) as total
            FROM Prestamo p
            JOIN Asignacion a ON p.IdAsignacion = a.IdAsignacion
            JOIN Estudiante e ON a.CodigoEstudiante = e.CodigoEstudiante
            WHERE 1=1
        """
        
        count_params = []
        if fecha_desde:
            count_query += " AND p.FechaPrestamo >= ?"
            count_params.append(fecha_desde)
        if fecha_hasta:
            count_query += " AND p.FechaPrestamo <= ?"
            count_params.append(fecha_hasta)
        if estado and estado != 'Todos':
            count_query += " AND p.EstadoPrestamo = ?"
            count_params.append(estado)
        if carrera and carrera != 'Todas':
            count_query += " AND e.CodigoCarrera = ?"
            count_params.append(carrera)
        
        total_result = db_manager.query_db1(count_query, tuple(count_params))
        total = total_result[0]['total'] if total_result else 0
        
        return jsonify({
            "success": True,
            "prestamos": prestamos or [],
            "paginacion": {
                "pagina": pagina,
                "por_pagina": por_pagina,
                "total": total,
                "total_paginas": (total + por_pagina - 1) // por_pagina
            }
        }), 200
        
    except Exception as e:
        print("Error en todos_prestamos:", e)
        return jsonify({"success": False, "message": str(e)}), 500

@admin_bp.route('/prestamos/estadisticas', methods=['GET'])
@admin_required
def estadisticas_prestamos():
    """Estadísticas avanzadas de préstamos"""
    print("[ADMIN] /api/admin/prestamos/estadisticas called")
    try:
        # Estadísticas por estado
        query_estados = """
            SELECT 
                EstadoPrestamo AS estado,
                COUNT(*) AS cantidad,
                ROUND(COUNT(*) * 100.0 / (SELECT COUNT(*) FROM Prestamo), 2) AS porcentaje
            FROM Prestamo
            GROUP BY EstadoPrestamo
            ORDER BY cantidad DESC
        """
        
        # Préstamos por mes (últimos 6 meses)
        query_mensual = """
            SELECT 
                YEAR(FechaPrestamo) AS año,
                MONTH(FechaPrestamo) AS mes,
                COUNT(*) AS total_prestamos,
                SUM(CASE WHEN EstadoPrestamo = 'Activo' THEN 1 ELSE 0 END) AS activos,
                SUM(CASE WHEN EstadoPrestamo = 'Finalizado' THEN 1 ELSE 0 END) AS finalizados
            FROM Prestamo
            WHERE FechaPrestamo >= DATEADD(MONTH, -6, GETDATE())
            GROUP BY YEAR(FechaPrestamo), MONTH(FechaPrestamo)
            ORDER BY año DESC, mes DESC
        """
        
        # Top 10 estudiantes con más préstamos
        query_top_estudiantes = """
            SELECT TOP 10
                e.CodigoEstudiante,
                e.Nombre + ' ' + e.Apellidos AS estudiante,
                e.CodigoCarrera,
                cr.NombreCarrera,
                COUNT(p.IdPrestamo) AS total_prestamos
            FROM Prestamo p
            JOIN Asignacion a ON p.IdAsignacion = a.IdAsignacion
            JOIN Estudiante e ON a.CodigoEstudiante = e.CodigoEstudiante
            JOIN Carrera cr ON e.CodigoCarrera = cr.CodigoCarrera
            GROUP BY e.CodigoEstudiante, e.Nombre, e.Apellidos, e.CodigoCarrera, cr.NombreCarrera
            ORDER BY total_prestamos DESC
        """
        
        # Computadoras más utilizadas
        query_top_computadoras = """
            SELECT TOP 10
                c.CodInstitucional,
                c.ModeloCaracteristicas AS modelo,
                c.MarcaOtros AS marca,
                COUNT(p.IdPrestamo) AS veces_prestada
            FROM Prestamo p
            JOIN Asignacion a ON p.IdAsignacion = a.IdAsignacion
            JOIN Computadora c ON a.CodInstitucional = c.CodInstitucional
            GROUP BY c.CodInstitucional, c.ModeloCaracteristicas, c.MarcaOtros
            ORDER BY veces_prestada DESC
        """
        
        estados = db_manager.query_db1(query_estados)
        mensual = db_manager.query_db1(query_mensual)
        top_estudiantes = db_manager.query_db1(query_top_estudiantes)
        top_computadoras = db_manager.query_db1(query_top_computadoras)
        
        # Calcular promedios
        query_promedios = """
            SELECT 
                AVG(DATEDIFF(HOUR, FechaPrestamo, FechaDevolucion)) AS duracion_promedio_horas,
                AVG(DATEDIFF(DAY, FechaPrestamo, FechaDevolucion)) AS duracion_promedio_dias
            FROM Prestamo 
            WHERE EstadoPrestamo = 'Finalizado' 
            AND FechaDevolucion IS NOT NULL
        """
        
        promedios = db_manager.query_db1(query_promedios)
        
        return jsonify({
            "success": True,
            "estadisticas": {
                "por_estado": estados or [],
                "mensual": mensual or [],
                "top_estudiantes": top_estudiantes or [],
                "top_computadoras": top_computadoras or [],
                "promedios": promedios[0] if promedios else {}
            }
        }), 200
        
    except Exception as e:
        print("Error en estadisticas_prestamos:", e)
        return jsonify({"success": False, "message": str(e)}), 500

# =======================
# COMPUTADORAS - ADMIN (CRUD COMPLETO)
# =======================
@admin_bp.route('/computadoras/<codigo>', methods=['GET'])
@admin_required
def obtener_computadora(codigo):
    """Obtener detalles de una computadora específica"""
    print(f"[ADMIN] /api/admin/computadoras/{codigo} called")
    try:
        query = """
            SELECT 
                c.*,
                COUNT(p.IdPrestamo) AS total_prestamos,
                MAX(p.FechaPrestamo) AS ultimo_prestamo
            FROM Computadora c
            LEFT JOIN Asignacion a ON c.CodInstitucional = a.CodInstitucional
            LEFT JOIN Prestamo p ON a.IdAsignacion = p.IdAsignacion
            WHERE c.CodInstitucional = ?
            GROUP BY c.CodInstitucional, c.CodigoBien, c.IdentificadorBien, 
                     c.SerieIdentificacion, c.ModeloCaracteristicas, 
                     c.MarcaOtros, c.ValorCompra, c.Color, c.Dimensiones, 
                     c.CondicionBien, c.FechaActualizacion
        """
        
        computadora = db_manager.query_db1(query, (codigo,))
        
        if not computadora:
            return jsonify({"success": False, "message": "Computadora no encontrada"}), 404
        
        # Obtener historial de préstamos de esta computadora
        historial_query = """
            SELECT 
                p.IdPrestamo,
                p.FechaPrestamo,
                p.EstadoPrestamo,
                e.Nombre + ' ' + e.Apellidos AS estudiante,
                e.CodigoEstudiante
            FROM Prestamo p
            JOIN Asignacion a ON p.IdAsignacion = a.IdAsignacion
            JOIN Estudiante e ON a.CodigoEstudiante = e.CodigoEstudiante
            WHERE a.CodInstitucional = ?
            ORDER BY p.FechaPrestamo DESC
        """
        
        historial = db_manager.query_db1(historial_query, (codigo,))
        
        return jsonify({
            "success": True,
            "computadora": computadora[0],
            "historial_prestamos": historial or []
        }), 200
        
    except Exception as e:
        print("Error en obtener_computadora:", e)
        return jsonify({"success": False, "message": str(e)}), 500

@admin_bp.route('/computadoras/<codigo>', methods=['PUT'])
@admin_required
def actualizar_computadora(codigo):
    """Actualizar información de una computadora"""
    print(f"[ADMIN] /api/admin/computadoras/{codigo} called (PUT)")
    try:
        data = request.get_json()
        
        # Validar que la computadora existe
        existe = db_manager.query_db1(
            "SELECT 1 FROM Computadora WHERE CodInstitucional = ?",
            (codigo,)
        )
        
        if not existe:
            return jsonify({"success": False, "message": "Computadora no encontrada"}), 404
        
        # Construir consulta de actualización dinámica
        campos_permitidos = [
            'ModeloCaracteristicas', 'MarcaOtros', 'ValorCompra', 
            'Color', 'Dimensiones', 'CondicionBien', 'FechaActualizacion'
        ]
        
        updates = []
        params = []
        
        for campo in campos_permitidos:
            if campo in data:
                updates.append(f"{campo} = ?")
                params.append(data[campo])
        
        if not updates:
            return jsonify({"success": False, "message": "No hay campos para actualizar"}), 400
        
        params.append(codigo)
        
        query = f"""
            UPDATE Computadora 
            SET {', '.join(updates)}
            WHERE CodInstitucional = ?
        """
        
        success = db_manager.execute_db1(query, tuple(params))
        
        if success:
            return jsonify({
                "success": True,
                "message": "Computadora actualizada correctamente"
            }), 200
        else:
            return jsonify({"success": False, "message": "Error al actualizar computadora"}), 500
            
    except Exception as e:
        print("Error en actualizar_computadora:", e)
        return jsonify({"success": False, "message": str(e)}), 500

@admin_bp.route('/computadoras/<codigo>', methods=['DELETE'])
@admin_required
def eliminar_computadora(codigo):
    """Eliminar una computadora (lógico - cambiar estado)"""
    print(f"[ADMIN] /api/admin/computadoras/{codigo} called (DELETE)")
    try:
        # Verificar que no tenga préstamos activos
        prestamos_activos = db_manager.query_db1("""
            SELECT COUNT(*) as activos
            FROM Prestamo p
            JOIN Asignacion a ON p.IdAsignacion = a.IdAsignacion
            WHERE a.CodInstitucional = ? AND p.EstadoPrestamo = 'Activo'
        """, (codigo,))
        
        if prestamos_activos and prestamos_activos[0]['activos'] > 0:
            return jsonify({
                "success": False, 
                "message": "No se puede eliminar una computadora con préstamos activos"
            }), 400
        
        # Cambiar estado a "Eliminada" en lugar de borrar
        query = """
            UPDATE Computadora 
            SET CondicionBien = 'Eliminada',
                FechaActualizacion = GETDATE()
            WHERE CodInstitucional = ?
        """
        
        success = db_manager.execute_db1(query, (codigo,))
        
        if success:
            return jsonify({
                "success": True,
                "message": "Computadora marcada como eliminada"
            }), 200
        else:
            return jsonify({"success": False, "message": "Error al eliminar computadora"}), 500
            
    except Exception as e:
        print("Error en eliminar_computadora:", e)
        return jsonify({"success": False, "message": str(e)}), 500

# =======================
# REPORTES - ADMIN
# =======================
@admin_bp.route('/reportes/generar', methods=['POST'])
@admin_required
def generar_reporte():
    """Generar reporte personalizado"""
    print("[ADMIN] /api/admin/reportes/generar called")
    try:
        data = request.get_json()
        
        tipo_reporte = data.get('tipo_reporte')
        fecha_inicio = data.get('fecha_inicio')
        fecha_fin = data.get('fecha_fin')
        formato = data.get('formato', 'json')  # json, excel, pdf
        
        if not tipo_reporte:
            return jsonify({"success": False, "message": "Tipo de reporte requerido"}), 400
        
        reporte_data = None
        nombre_reporte = ""
        
        if tipo_reporte == 'prestamos_diarios':
            nombre_reporte = "Reporte de Préstamos Diarios"
            query = """
                SELECT 
                    CONVERT(date, p.FechaPrestamo) AS fecha,
                    COUNT(*) AS total_prestamos,
                    SUM(CASE WHEN p.EstadoPrestamo = 'Activo' THEN 1 ELSE 0 END) AS activos,
                    SUM(CASE WHEN p.EstadoPrestamo = 'Finalizado' THEN 1 ELSE 0 END) AS finalizados,
                    SUM(CASE WHEN p.EstadoPrestamo = 'Rechazado' THEN 1 ELSE 0 END) AS rechazados
                FROM Prestamo p
                WHERE p.FechaPrestamo BETWEEN ? AND ?
                GROUP BY CONVERT(date, p.FechaPrestamo)
                ORDER BY fecha
            """
            params = [fecha_inicio, fecha_fin]
            reporte_data = db_manager.query_db1(query, tuple(params))
            
        elif tipo_reporte == 'uso_computadoras':
            nombre_reporte = "Reporte de Uso de Computadoras"
            query = """
                SELECT 
                    c.CodInstitucional,
                    c.ModeloCaracteristicas AS modelo,
                    c.MarcaOtros AS marca,
                    c.CondicionBien AS estado,
                    COUNT(p.IdPrestamo) AS veces_utilizada,
                    ROUND(AVG(dbo.FN_DiasPrestamo(p.FechaPrestamo, p.FechaDevolucion)), 1) AS duracion_promedio_dias
                FROM Computadora c
                LEFT JOIN Asignacion a ON c.CodInstitucional = a.CodInstitucional
                LEFT JOIN Prestamo p ON a.IdAsignacion = p.IdAsignacion
                WHERE p.FechaPrestamo BETWEEN ? AND ? OR p.FechaPrestamo IS NULL
                GROUP BY c.CodInstitucional, c.ModeloCaracteristicas, c.MarcaOtros, c.CondicionBien
                ORDER BY veces_utilizada DESC
            """
            params = [fecha_inicio, fecha_fin]
            reporte_data = db_manager.query_db1(query, tuple(params))
            
        elif tipo_reporte == 'estudiantes_activos':
            nombre_reporte = "Reporte de Estudiantes Activos"
            query = """
                SELECT 
                    e.CodigoEstudiante,
                    e.Nombre + ' ' + e.Apellidos AS estudiante,
                    e.CorreoInstitucional,
                    cr.NombreCarrera,
                    COUNT(p.IdPrestamo) AS total_prestamos,
                    SUM(CASE WHEN p.EstadoPrestamo = 'Activo' THEN 1 ELSE 0 END) AS prestamos_activos
                FROM Estudiante e
                JOIN Carrera cr ON e.CodigoCarrera = cr.CodigoCarrera
                LEFT JOIN Asignacion a ON e.CodigoEstudiante = a.CodigoEstudiante
                LEFT JOIN Prestamo p ON a.IdAsignacion = p.IdAsignacion
                WHERE p.FechaPrestamo BETWEEN ? AND ? OR p.FechaPrestamo IS NULL
                GROUP BY e.CodigoEstudiante, e.Nombre, e.Apellidos, e.CorreoInstitucional, cr.NombreCarrera
                HAVING COUNT(p.IdPrestamo) > 0
                ORDER BY total_prestamos DESC
            """
            params = [fecha_inicio, fecha_fin]
            reporte_data = db_manager.query_db1(query, tuple(params))
        
        if formato == 'excel' and reporte_data:
            # Generar Excel (requiere pandas)
            df = pd.DataFrame(reporte_data)
            output = BytesIO()
            with pd.ExcelWriter(output, engine='openpyxl') as writer:
                df.to_excel(writer, sheet_name='Reporte', index=False)
            excel_data = output.getvalue()
            
            return jsonify({
                "success": True,
                "formato": "excel",
                "nombre_reporte": f"{nombre_reporte}.xlsx",
                "data_base64": base64.b64encode(excel_data).decode('utf-8')
            }), 200
        
        else:
            return jsonify({
                "success": True,
                "formato": "json",
                "nombre_reporte": nombre_reporte,
                "data": reporte_data or []
            }), 200
            
    except Exception as e:
        print("Error en generar_reporte:", e)
        return jsonify({"success": False, "message": str(e)}), 500

# =======================
# ADMINISTRACIÓN DEL SISTEMA
# =======================
@admin_bp.route('/sistema/config', methods=['GET'])
@admin_required
def obtener_configuracion():
    """Obtener configuración del sistema"""
    print("[ADMIN] /api/admin/sistema/config called")
    try:
        config = {
            "limite_prestamos_por_estudiante": 1,
            "tiempo_maximo_prestamo_horas": 4,
            "dias_maximo_prestamo": 7,
            "horario_apertura": "08:00",
            "horario_cierre": "20:00",
            "notificar_vencimiento_minutos": 30,
            "correo_notificaciones": "prestamos@espoch.edu.ec",
            "modo_mantenimiento": False,
            "backup_automatico": True,
            "intervalo_backup_horas": 24
        }
        
        return jsonify({
            "success": True,
            "configuracion": config
        }), 200
        
    except Exception as e:
        print("Error en obtener_configuracion:", e)
        return jsonify({"success": False, "message": str(e)}), 500

@admin_bp.route('/sistema/logs', methods=['GET'])
@admin_required
def obtener_logs():
    """Obtener logs del sistema"""
    print("[ADMIN] /api/admin/sistema/logs called")
    try:
        # Ejemplo de logs (en producción se leería de archivo o BD)
        logs = [
            {
                "fecha": "2024-01-19 10:30:00",
                "usuario": "admin@espoch.edu.ec",
                "accion": "Login exitoso",
                "nivel": "INFO"
            },
            {
                "fecha": "2024-01-19 10:25:00",
                "usuario": "estudiante1@espoch.edu.ec",
                "accion": "Solicitud de préstamo",
                "nivel": "INFO"
            },
            {
                "fecha": "2024-01-19 09:45:00",
                "usuario": "encargado@espoch.edu.ec",
                "accion": "Autorización de préstamo",
                "nivel": "INFO"
            }
        ]
        
        return jsonify({
            "success": True,
            "logs": logs
        }), 200
        
    except Exception as e:
        print("Error en obtener_logs:", e)
        return jsonify({"success": False, "message": str(e)}), 500

@admin_bp.route('/sistema/backup', methods=['POST'])
@admin_required
def realizar_backup():
    """Realizar backup manual del sistema"""
    print("[ADMIN] /api/admin/sistema/backup called")
    try:
        from backup_db import backup_databases
        
        backup_path = backup_databases()
        
        return jsonify({
            "success": True,
            "message": "Backup realizado exitosamente",
            "path": backup_path
        }), 200
        
    except Exception as e:
        print("Error en realizar_backup:", e)
        return jsonify({"success": False, "message": str(e)}), 500

# =======================
# GESTIÓN DE USUARIOS
# =======================
@admin_bp.route('/usuarios/<int:user_id>', methods=['PUT'])
@admin_required
def actualizar_usuario(user_id):
    """Actualizar información de usuario"""
    print(f"[ADMIN] /api/admin/usuarios/{user_id} called (PUT)")
    try:
        data = request.get_json()
        
        # Verificar que el usuario existe
        usuario = db_manager.query_db1(
            "SELECT * FROM Usuarios WHERE id = ?",
            (user_id,)
        )
        
        if not usuario:
            return jsonify({"success": False, "message": "Usuario no encontrado"}), 404
        
        # Construir consulta de actualización
        updates = []
        params = []
        
        campos_permitidos = ['nombre', 'email', 'tipo_usuario', 'estado']
        
        for campo in campos_permitidos:
            if campo in data:
                updates.append(f"{campo} = ?")
                params.append(data[campo])
        
        if 'password' in data and data['password']:
            from werkzeug.security import generate_password_hash
            hashed_password = generate_password_hash(data['password'])
            updates.append("password = ?")
            updates.append("must_reset = 1")
            params.append(hashed_password)
        
        if not updates:
            return jsonify({"success": False, "message": "No hay campos para actualizar"}), 400
        
        params.append(user_id)
        
        query = f"""
            UPDATE Usuarios 
            SET {', '.join(updates)}
            WHERE id = ?
        """
        
        success = db_manager.execute_db1(query, tuple(params))
        
        if success:
            return jsonify({
                "success": True,
                "message": "Usuario actualizado correctamente"
            }), 200
        else:
            return jsonify({"success": False, "message": "Error al actualizar usuario"}), 500
            
    except Exception as e:
        print("Error en actualizar_usuario:", e)
        return jsonify({"success": False, "message": str(e)}), 500