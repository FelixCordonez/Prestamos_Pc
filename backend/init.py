from flask import Flask
from .admin_routes import admin_bp

def create_app():
    app = Flask(__name__)
    
    # Registrar blueprints
    app.register_blueprint(admin_bp)
    
    return app