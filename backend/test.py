# test.py
import sys
print("Python path:", sys.executable)
print("\n")

try:
    import flask
    print("✅ flask importado - Versión:", flask.__version__)
except ImportError as e:
    print("❌ flask NO importado - Error:", e)

try:
    import flask_cors
    print("✅ flask_cors importado")
except ImportError as e:
    print("❌ flask_cors NO importado - Error:", e)

try:
    import pyodbc
    print("✅ pyodbc importado - Versión:", pyodbc.version)
    print("   Drivers:", pyodbc.drivers())
except ImportError as e:
    print("❌ pyodbc NO importado - Error:", e)

try:
    import dotenv
    print("✅ dotenv importado")
except ImportError as e:
    print("❌ dotenv NO importado - Error:", e)