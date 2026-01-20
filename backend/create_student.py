import pyodbc
from werkzeug.security import generate_password_hash
from datetime import datetime
import sys

# ================= CONFIG =================
SERVER = r"DESKTOP-MK2B3AN\SQLDEVELOPER"
DATABASE = "SistemasdePrestamos_PC"
USER = "sa"
PASSWORD = "sql"

# ================= DATOS ESTUDIANTE =================
codigo_estudiante = "3012"
nombre = "Josue"
apellidos = "Guerrero Bifarini"
email = "josueo.guerrero@espoch.edu.ec"
telefono = "0999684331"
codigo_carrera = "TI"          
password_plano = "TIPAO3...JOGB2025"

# ================= VALIDACIONES =================
if not email.lower().endswith("@espoch.edu.ec"):
    print("❌ El correo debe ser institucional (@espoch.edu.ec)")
    sys.exit(1)

# ================= CONEXIÓN =================
conn_str = (
    "DRIVER={ODBC Driver 17 for SQL Server};"
    f"SERVER={SERVER};DATABASE={DATABASE};UID={USER};PWD={PASSWORD};"
    "Encrypt=no;TrustServerCertificate=yes;"
)

conn = pyodbc.connect(conn_str)
cur = conn.cursor()

# ================= VALIDAR DUPLICADOS =================
if cur.execute(
    "SELECT 1 FROM Estudiante WHERE CodigoEstudiante = ?", codigo_estudiante
).fetchone():
    print("❌ El estudiante ya existe")
    sys.exit(1)

if cur.execute(
    "SELECT 1 FROM Usuarios WHERE email = ?", email
).fetchone():
    print("❌ El usuario ya existe")
    sys.exit(1)

# ================= INSERT Estudiante =================
cur.execute("""
    INSERT INTO Estudiante (
        CodigoEstudiante,
        Nombre,
        Apellidos,
        CorreoInstitucional,
        Telefono,
        CodigoCarrera,
        Contrasena
    ) VALUES (?, ?, ?, ?, ?, ?, ?)
""", (
    codigo_estudiante,
    nombre,
    apellidos,
    email,
    telefono,
    codigo_carrera,
    password_plano        
))

# ================= INSERT Usuarios =================
hashed_password = generate_password_hash(password_plano)

cur.execute("""
    INSERT INTO Usuarios (
        nombre,
        email,
        password,
        tipo_usuario,
        estado,
        fecha_creacion,
        must_reset
    ) VALUES (?, ?, ?, ?, ?, ?, ?)
""", (
    f"{nombre} {apellidos}",
    email,
    hashed_password,
    "estudiante",
    "activo",
    datetime.now(),
    0
))

conn.commit()
cur.close()
conn.close()

print("✅ Estudiante y usuario creados correctamente")
print("Usuario:", email)
print("Contraseña:", password_plano)
