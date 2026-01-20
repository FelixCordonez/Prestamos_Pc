import subprocess
import os
from datetime import datetime
import shutil

def backup_databases():
    """Realizar backup de ambas bases de datos"""
    timestamp = datetime.now().strftime('%Y%m%d_%H%M%S')
    backup_dir = f"backups/{timestamp}"
    
    # Crear directorio de backup
    os.makedirs(backup_dir, exist_ok=True)
    
    # Comandos para backup SQL Server
    commands = [
        # Backup BD1
        f'sqlcmd -S {os.getenv("DB1_SERVER")} -U {os.getenv("DB1_USER")} '
        f'-P {os.getenv("DB1_PASS")} -Q "BACKUP DATABASE SistemasdePrestamos_PC '
        f'TO DISK=\'{backup_dir}/bd1_backup.bak\' WITH FORMAT"',
        
        # Backup BD2
        f'sqlcmd -S {os.getenv("DB2_SERVER")} -U {os.getenv("DB2_USER")} '
        f'-P {os.getenv("DB2_PASS")} -Q "BACKUP DATABASE DW_SistemasdePrestamos_PC '
        f'TO DISK=\'{backup_dir}/bd2_backup.bak\' WITH FORMAT"'
    ]
    
    # Ejecutar comandos
    for cmd in commands:
        subprocess.run(cmd, shell=True)
    
    # Comprimir backups
    shutil.make_archive(f'{backup_dir}', 'zip', backup_dir)
    
    # Eliminar directorio temporal
    shutil.rmtree(backup_dir)
    
    print(f"Backup completado: {backup_dir}.zip")
    return f'{backup_dir}.zip'