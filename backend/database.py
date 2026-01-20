# backend/database.py
import os
from dotenv import load_dotenv
import pyodbc

load_dotenv()

class DatabaseManager:
    def __init__(self):
        # Leer configuración única del servidor
        self.server = os.getenv("DB_SERVER")
        self.user = os.getenv("DB_USER")
        self.password = os.getenv("DB_PASSWORD")
        self.db1_name = os.getenv("DB1_NAME")
        self.db2_name = os.getenv("DB2_NAME")

        # Conectar a ambas bases
        self.connection_db1 = self.create_connection(self.db1_name)
        self.connection_db2 = self.create_connection(self.db2_name)

        if self.connection_db1 and self.connection_db2:
            print("✓ Conexiones establecidas a SQL Server")
        else:
            print("✗ Una o más conexiones fallaron")

    def create_connection(self, database):
        """Crear conexión a SQL Server con manejo de errores"""
        if not self.server or not database:
            print("✗ Faltan variables de entorno (DB_SERVER o DB?_NAME).")
            return None

        try:
            print(f"Conectando a {database} en {self.server}...")
            conn_str = (
                "DRIVER={ODBC Driver 17 for SQL Server};"
                f"SERVER={self.server};"
                f"DATABASE={database};"
                f"UID={self.user};PWD={self.password};"
                "Encrypt=no;TrustServerCertificate=yes;"
            )
            conn = pyodbc.connect(conn_str, timeout=5)
            print(f"✓ Conexión exitosa a {database}")
            return conn
        except pyodbc.Error as e:
            print(f"✗ Error conectando a {database}: {e}")
            return None
        except Exception as e:
            print(f"✗ Error inesperado conectando a {database}: {e}")
            return None

    # ---------- MÉTODOS DE PRUEBA ----------
    def test_connections(self):
        """Probar conexiones simples a ambas DB (SELECT 1). Retorna True/False."""
        try:
            ok1 = False
            ok2 = False

            if self.connection_db1:
                cur = self.connection_db1.cursor()
                cur.execute("SELECT 1 AS test")
                r = cur.fetchone()
                ok1 = (r is not None)

            if self.connection_db2:
                cur = self.connection_db2.cursor()
                cur.execute("SELECT 1 AS test")
                r = cur.fetchone()
                ok2 = (r is not None)

            return ok1 and ok2
        except Exception as e:
            print("✗ Error en test_connections:", e)
            return False

    # ---------- MÉTODOS DE CONSULTA ----------
    def query_db1(self, query, params=None):
        return self._execute_query(self.connection_db1, query, params)

    def query_db2(self, query, params=None):
        return self._execute_query(self.connection_db2, query, params)

    def execute_db1(self, query, params=None):
        return self._execute_command(self.connection_db1, query, params)

    def execute_db2(self, query, params=None):
        return self._execute_command(self.connection_db2, query, params)

    # ---------- FUNCIONES INTERNAS ----------
    def _execute_query(self, connection, query, params=None):
        try:
            if connection is None:
                print("✗ Conexión no disponible")
                return []

            cursor = connection.cursor()
            if params:
                cursor.execute(query, params)
            else:
                cursor.execute(query)

            if cursor.description:
                columns = [col[0] for col in cursor.description]
                return [dict(zip(columns, row)) for row in cursor.fetchall()]
            return []
        except Exception as e:
            print("✗ Error en consulta SQL:", e)
            print("Consulta:", query)
            return []

    def _execute_command(self, connection, query, params=None):
        try:
            if connection is None:
                print("✗ Conexión no disponible")
                return False

            cursor = connection.cursor()
            if params:
                cursor.execute(query, params)
            else:
                cursor.execute(query)
            connection.commit()
            return True
        except Exception as e:
            print("✗ Error en comando SQL:", e)
            if connection:
                try:
                    connection.rollback()
                except:
                    pass
            return False

    def close_connections(self):
        try:
            if self.connection_db1:
                self.connection_db1.close()
            if self.connection_db2:
                self.connection_db2.close()
        except Exception:
            pass

