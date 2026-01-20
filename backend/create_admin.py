# backend/create_admin.py
import pyodbc
from werkzeug.security import generate_password_hash

conn = pyodbc.connect(
    "DRIVER={ODBC Driver 17 for SQL Server};"
    "SERVER=DESKTOP-MK2B3AN\\SQLDEVELOPER;"
    "DATABASE=SistemasdePrestamos_PC;UID=sa;PWD=sql;TrustServerCertificate=yes;"
)
cur = conn.cursor()

hashed = generate_password_hash("AdminPass123")  # change password before running

cur.execute("""
    INSERT INTO dbo.Usuarios (nombre, email, password, tipo_usuario)
    VALUES (?, ?, ?, ?)
""", ("Administrador", "admin@espoch.edu.ec", hashed, "admin"))

conn.commit()
cur.close()
conn.close()
print("Admin user created.")
