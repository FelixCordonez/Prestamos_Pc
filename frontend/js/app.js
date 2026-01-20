// app.js - SISTEMA COMPLETO DE PRÉSTAMOS ESPOCH
console.log("JavaScript CARGADO - Sistema de Préstamos ESPOCH");

// URL base del backend
const API_BASE_URL = window.location.origin + '/api';

// Definición de roles
const USER_ROLES = {
    ADMIN: 'admin',
    ENCARGADO: 'encargado',
    ESTUDIANTE: 'estudiante'
};

// Variable global para el rol actual
let currentUserRole = USER_ROLES.ESTUDIANTE;

// Elementos DOM globales
let loginForm, loginPage, dashboard, logoutBtn;

document.addEventListener('DOMContentLoaded', function() {
    console.log("DOM completamente cargado y listo");
    
    // Elementos del DOM
    loginForm = document.getElementById('login-form');
    loginPage = document.getElementById('login-page');
    dashboard = document.getElementById('dashboard');
    logoutBtn = document.getElementById('logout-btn');

    console.log("Elementos encontrados:");
    console.log("- Formulario login:", loginForm);
    console.log("- Página login:", loginPage);
    console.log("- Dashboard:", dashboard);
    console.log("- Botón logout:", logoutBtn);

    // 1. PRIMERO: Probar conexión al backend
    testBackendConnection();

    // 2. MANEJADOR DE LOGIN
    if (loginForm) {
        loginForm.addEventListener('submit', async function(e) {
            e.preventDefault();
            console.log("Formulario de login enviado");
            
            const email = document.getElementById('username').value.trim();
            const password = document.getElementById('password').value;
            
            console.log("Intentando login con:", email);

            // Validación básica
            if (!email || !password) {
                showError('Por favor, complete todos los campos');
                return;
            }

            // Validar formato de email institucional
            if (!isValidEmail(email)) {
                showError('Por favor, ingrese un correo institucional válido');
                return;
            }

            // Llamar a la API para login
            await loginWithAPI(email, password);
        });
    }

    // 3. Manejo de logout
    if (logoutBtn) {
        logoutBtn.addEventListener('click', async function() {
            console.log("🚪 Cerrando sesión...");
            await logout();
        });
    }

    // 4. Verificar si hay sesión activa
    checkSession();

    // Inicializar sistema
    startSlideshow();
    
    console.log("SISTEMA INICIALIZADO CORRECTAMENTE");
});

// ====================
// FUNCIONES DE AUTENTICACIÓN Y SESIÓN
// ====================

async function checkSession() {
    try {
        const response = await fetch(`${API_BASE_URL}/user/session`);
        const data = await response.json();
        
        if (data.authenticated) {
            console.log("✅ Sesión activa encontrada:", data.user);
            loginSuccess(data.user);
        }
    } catch (error) {
        console.log("No hay sesión activa o error al verificar");
    }
}

async function loginWithAPI(email, password) {
    try {
        console.log("Enviando credenciales a API...");
        
        const response = await fetch(`${API_BASE_URL}/login`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ email, password })
        });
        
        const data = await response.json();
        console.log("Respuesta API:", data);
        
        if (data.success) {
            console.log("✓ Login exitoso para:", data.user.name);
            loginSuccess(data.user);
        } else {
            console.log("✗ Login fallido:", data.message);
            showError(data.message || 'Credenciales inválidas');
        }
    } catch (error) {
        console.error('Error en conexión con el servidor:', error);
        showError('Error de conexión con el servidor. Verifica que el backend esté ejecutándose.');
    }
}

function loginSuccess(userData) {
    console.log("Login exitoso para:", userData.name, "Tipo:", userData.type, "Datos:", userData);
    
    // Guardar información del usuario
    currentUserRole = userData.type;
    sessionStorage.setItem('userType', userData.type);
    sessionStorage.setItem('userName', userData.name);
    sessionStorage.setItem('userId', userData.id);
    sessionStorage.setItem('userEmail', userData.email);
    
    if (userData.type === 'estudiante' && userData.codigo) {
        sessionStorage.setItem('codigoEstudiante', userData.codigo);
    }
    
    // Ocultar login, mostrar dashboard
    if (loginPage) loginPage.classList.add('hidden');
    if (dashboard) dashboard.classList.remove('hidden');
    
    // Actualizar interfaz
    updateUserInterface(userData);
    
    // Cargar menú dinámico según rol
    loadUserMenu(userData.type);
    
    // Cargar vista inicial según rol
    loadInitialView(userData.type);
    
    console.log("✓ Dashboard cargado para rol:", userData.type);
}

function updateUserInterface(userData) {
    if (document.getElementById('user-welcome')) {
        document.getElementById('user-welcome').textContent = `Bienvenido, ${userData.name}`;
    }
    if (document.getElementById('user-role')) {
        document.getElementById('user-role').textContent = `Rol: ${userData.type}`;
    }
    if (document.getElementById('user-email')) {
        document.getElementById('user-email').textContent = userData.email;
    }
    if (document.getElementById('current-role-display')) {
        document.getElementById('current-role-display').textContent = userData.type.charAt(0).toUpperCase() + userData.type.slice(1);
    }
    if (document.getElementById('footer-role')) {
        document.getElementById('footer-role').textContent = `Sistema de Préstamos - ${userData.type.charAt(0).toUpperCase() + userData.type.slice(1)}`;
    }
}

async function logout() {
    try {
        const response = await fetch(`${API_BASE_URL}/logout`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            }
        });
        
        const data = await response.json();
        
        if (data.success) {
            // Limpiar sessionStorage
            sessionStorage.clear();
            
            // Ocultar dashboard, mostrar login
            if (dashboard) dashboard.classList.add('hidden');
            if (loginPage) loginPage.classList.remove('hidden');
            
            // Limpiar formulario
            if (loginForm) loginForm.reset();
            
            // Limpiar errores
            const existingError = document.querySelector('.error-message');
            if (existingError) {
                existingError.remove();
            }
            
            console.log("Sesión cerrada - Volviendo a login");
            alert("✅ Sesión cerrada exitosamente");
        }
    } catch (error) {
        console.error('Error al cerrar sesión:', error);
        alert("❌ Error al cerrar sesión");
    }
}

// ====================
// FUNCIONES DE MENÚ Y NAVEGACIÓN
// ====================

async function loadUserMenu(userType) {
    try {
        const response = await fetch(`${API_BASE_URL}/user/menu`);
        const data = await response.json();
        
        if (data.success && data.menu) {
            createMenuFromData(data.menu, userType);
        } else {
            // Si falla, usar menú por defecto
            loadDefaultMenu(userType);
        }
    } catch (error) {
        console.error('Error cargando menú:', error);
        loadDefaultMenu(userType);
    }
}

function loadDefaultMenu(userType) {
    console.log("Cargando menú por defecto para:", userType);
    
    const navMenu = document.querySelector('.nav-menu');
    if (!navMenu) {
        console.error("No se encontró el elemento .nav-menu");
        return;
    }
    
    navMenu.innerHTML = '';
    
    // Definir menús por defecto - SIN DASHBOARD PARA ESTUDIANTES
    const defaultMenus = {
        'admin': [
            {id: 'dashboard-home', name: 'Dashboard', icon: 'fas fa-home'},
            {id: 'prestamos', name: 'Préstamos', icon: 'fas fa-laptop'},
            {id: 'computadoras', name: 'Computadoras', icon: 'fas fa-desktop'},
            {id: 'reportes', name: 'Reportes', icon: 'fas fa-chart-bar'},
            {id: 'dw', name: 'Data Warehouse', icon: 'fas fa-database'},
            {id: 'admin', name: 'Administración', icon: 'fas fa-cogs'}
        ],
        'encargado': [
            {id: 'dashboard-home', name: 'Dashboard', icon: 'fas fa-home'},
            {id: 'prestamos', name: 'Préstamos', icon: 'fas fa-laptop'},
            {id: 'computadoras', name: 'Computadoras', icon: 'fas fa-desktop'},
            {id: 'reportes', name: 'Reportes', icon: 'fas fa-chart-bar'}
        ],
        'estudiante': [
            {id: 'estudiante-home', name: 'Inicio', icon: 'fas fa-home'},
            {id: 'mis-prestamos', name: 'Mis Préstamos', icon: 'fas fa-laptop'},
            {id: 'solicitar-prestamo', name: 'Solicitar Préstamo', icon: 'fas fa-plus-circle'}
        ]
    };
    
    const menuItems = defaultMenus[userType] || defaultMenus.estudiante;
    createMenuFromData(menuItems, userType);
}

function createMenuFromData(menuItems, userType) {
    const navMenu = document.querySelector('.nav-menu');
    if (!navMenu) return;
    
    navMenu.innerHTML = '';
    
    menuItems.forEach(item => {
        const li = document.createElement('li');
        li.className = 'nav-item';
        li.innerHTML = `
            <a href="#" data-page="${item.id}" class="nav-link ${item.id === 'estudiante-home' || item.id === 'dashboard-home' ? 'active' : ''}">
                <i class="${item.icon}"></i> ${item.name}
            </a>
        `;
        navMenu.appendChild(li);
    });
    
    // Agregar evento a los enlaces
    document.querySelectorAll('.nav-link').forEach(link => {
        link.addEventListener('click', function(e) {
            e.preventDefault();
            const targetPage = this.getAttribute('data-page');
            showPage(targetPage, currentUserRole);
        });
    });
}

function loadInitialView(userType) {
    switch(userType) {
        case USER_ROLES.ADMIN:
            showPage('dashboard-home', userType);
            break;
        case USER_ROLES.ENCARGADO:
            showPage('dashboard-home', userType);
            break;
        case USER_ROLES.ESTUDIANTE:
            showPage('estudiante-home', userType); // Página de inicio del estudiante
            break;
        default:
            showPage('estudiante-home', userType);
    }
}

function showPage(pageId, userType) {
    console.log("Cambiando a página:", pageId, "para rol:", userType);
    
    // Verificar permisos
    if (!hasPermission(pageId, userType)) {
        alert('No tienes permiso para acceder a esta página');
        return;
    }
    
    // Ocultar navegación activa
    document.querySelectorAll('.nav-link').forEach(link => {
        link.classList.remove('active');
    });
    
    // Activar enlace actual
    const currentLink = document.querySelector(`.nav-link[data-page="${pageId}"]`);
    if (currentLink) {
        currentLink.classList.add('active');
    }
    
    // Cargar contenido de la página
    loadPageContent(pageId, userType);
}

function hasPermission(pageId, userType) {
    const permissions = {
        'admin': ['dashboard-home', 'prestamos', 'computadoras', 'reportes', 'dw', 'admin', 'usuarios'],
        'encargado': ['dashboard-home', 'prestamos', 'computadoras', 'reportes', 'autorizar'],
        'estudiante': ['estudiante-home', 'mis-prestamos', 'solicitar-prestamo', 'historial']
    };
    
    return permissions[userType] && permissions[userType].includes(pageId);
}

async function loadPageContent(pageId, userType) {
    const pageContainer = document.getElementById('page-container');
    if (!pageContainer) return;
    
    // Limpiar contenedor
    pageContainer.innerHTML = '<div class="text-center py-5"><div class="spinner-border text-primary"></div><p class="mt-2">Cargando...</p></div>';
    
    switch(pageId) {
        case 'dashboard-home':
            if (userType === 'estudiante') {
                // Redirigir a página de inicio del estudiante
                await loadEstudianteHomePage();
            } else {
                await loadDashboardPage();
            }
            break;
        case 'estudiante-home':
            await loadEstudianteHomePage();
            break;
        case 'mis-prestamos':
            await loadMisPrestamosPage();
            break;
        case 'solicitar-prestamo':
            await loadSolicitarPrestamoPage();
            break;
        case 'prestamos':
            await loadPrestamosPage();
            break;
        case 'computadoras':
            await loadComputadorasPage();
            break;
        case 'reportes':
            await loadReportesPage();
            break;
        case 'dw':
            await loadDWPage();
            break;
        case 'admin':
            await loadAdminPage();
            break;
        default:
            await loadEstudianteHomePage();
    }
}

// ====================
// PÁGINAS DEL SISTEMA
// ====================

// 1. DASHBOARD (para admin y encargado - MANTENER EXISTENTE)
async function loadDashboardPage() {
    const pageContainer = document.getElementById('page-container');
    
    const content = `
        <div class="page-content active">
            <h2>Dashboard Principal</h2>
            <div class="row">
                <div class="col-md-3">
                    <div class="card card-role ${currentUserRole} mb-3">
                        <div class="card-body">
                            <h5 class="card-title">Préstamos Activos</h5>
                            <h2 id="prestamos-activos" class="card-text">0</h2>
                        </div>
                    </div>
                </div>
                <div class="col-md-3">
                    <div class="card card-role ${currentUserRole} mb-3">
                        <div class="card-body">
                            <h5 class="card-title">Computadoras Disponibles</h5>
                            <h2 id="computadoras-disponibles" class="card-text">0</h2>
                        </div>
                    </div>
                </div>
                <div class="col-md-3">
                    <div class="card card-role ${currentUserRole} mb-3">
                        <div class="card-body">
                            <h5 class="card-title">Estudiantes Registrados</h5>
                            <h2 id="estudiantes-registrados" class="card-text">0</h2>
                        </div>
                    </div>
                </div>
                <div class="col-md-3">
                    <div class="card card-role ${currentUserRole} mb-3">
                        <div class="card-body">
                            <h5 class="card-title">Préstamos Hoy</h5>
                            <h2 id="prestamos-hoy" class="card-text">0</h2>
                        </div>
                    </div>
                </div>
            </div>
            
            <h3 class="mt-4">Préstamos Recientes</h3>
            <div class="card">
                <div class="card-body">
                    <table class="table table-striped">
                        <thead>
                            <tr>
                                <th>Estudiante</th>
                                <th>Computadora</th>
                                <th>Fecha Préstamo</th>
                                <th>Estado</th>
                            </tr>
                        </thead>
                        <tbody id="prestamos-recientes">
                            <!-- Datos cargados dinámicamente -->
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    `;
    
    pageContainer.innerHTML = content;
    
    // Cargar datos del dashboard
    await loadDashboardData();
}

// 1.1 PÁGINA DE INICIO DEL ESTUDIANTE (REEMPLAZA EL DASHBOARD PARA ESTUDIANTES)
async function loadEstudianteHomePage() {
    const pageContainer = document.getElementById('page-container');
    
    const content = `
        <div class="page-content active">
            <div class="row">
                <div class="col-md-12">
                    <div class="card bg-primary text-white mb-4">
                        <div class="card-body text-center">
                            <h3>Bienvenido al Sistema de Préstamos</h3>
                            <p class="mb-0">Gestiona tus préstamos de computadoras</p>
                        </div>
                    </div>
                </div>
            </div>
            
            <div class="row">
                <div class="col-md-6">
                    <div class="card mb-4">
                        <div class="card-body text-center">
                            <h5 class="card-title">Mis Préstamos</h5>
                            <p class="card-text">Revisa el estado de tus préstamos actuales y anteriores</p>
                            <button class="btn btn-primary" onclick="showPage('mis-prestamos', '${currentUserRole}')">
                                <i class="fas fa-laptop"></i> Ver Mis Préstamos
                            </button>
                        </div>
                    </div>
                </div>
                <div class="col-md-6">
                    <div class="card mb-4">
                        <div class="card-body text-center">
                            <h5 class="card-title">Solicitar Préstamo</h5>
                            <p class="card-text">Solicita una computadora para préstamo</p>
                            <button class="btn btn-success" onclick="showPage('solicitar-prestamo', '${currentUserRole}')">
                                <i class="fas fa-plus-circle"></i> Nueva Solicitud
                            </button>
                        </div>
                    </div>
                </div>
            </div>
            
            <div class="card">
                <div class="card-header">
                    <h5 class="mb-0">Mis Préstamos Recientes</h5>
                </div>
                <div class="card-body">
                    <div class="table-responsive">
                        <table class="table table-striped">
                            <thead>
                                <tr>
                                    <th>Computadora</th>
                                    <th>Fecha</th>
                                    <th>Estado</th>
                                </tr>
                            </thead>
                            <tbody id="prestamos-recientes-estudiante">
                                <tr>
                                    <td colspan="3" class="text-center py-3">
                                        Cargando...
                                    </td>
                                </tr>
                            </tbody>
                        </table>
                    </div>
                </div>
            </div>
        </div>
    `;
    
    pageContainer.innerHTML = content;
    
    // Cargar préstamos recientes del estudiante
    await cargarPrestamosRecientesEstudiante();
}

async function cargarPrestamosRecientesEstudiante() {
    try {
        const response = await fetch(`${API_BASE_URL}/estudiante/mis-prestamos`);
        const data = await response.json();
        
        const tbody = document.getElementById('prestamos-recientes-estudiante');
        if (tbody) {
            tbody.innerHTML = '';
            
            if (data.success && data.prestamos && data.prestamos.length > 0) {
                // Mostrar solo los últimos 5
                data.prestamos.slice(0, 5).forEach(prestamo => {
                    const row = document.createElement('tr');
                    row.innerHTML = `
                        <td>${prestamo.modelo_computadora || 'N/A'}</td>
                        <td>${formatDate(prestamo.fecha_prestamo)}</td>
                        <td><span class="badge ${getEstadoBadgeClass(prestamo.estado)}">${prestamo.estado || 'N/A'}</span></td>
                    `;
                    tbody.appendChild(row);
                });
            } else {
                const row = document.createElement('tr');
                row.innerHTML = `
                    <td colspan="3" class="text-center py-3">
                        No tienes préstamos registrados
                    </td>
                `;
                tbody.appendChild(row);
            }
        }
    } catch (error) {
        console.error('Error cargando préstamos recientes:', error);
        const tbody = document.getElementById('prestamos-recientes-estudiante');
        if (tbody) {
            tbody.innerHTML = `
                <tr>
                    <td colspan="3" class="text-center py-3 text-danger">
                        Error al cargar los préstamos
                    </td>
                </tr>
            `;
        }
    }
}

// 2. MIS PRÉSTAMOS (Estudiantes) - VERSIÓN MEJORADA
async function loadMisPrestamosPage() {
    const pageContainer = document.getElementById('page-container');
    
    const content = `
        <div class="page-content active">
            <div class="d-flex justify-content-between align-items-center mb-4">
                <h2>Mis Préstamos</h2>
                <div>
                    <button class="btn btn-primary" onclick="showPage('solicitar-prestamo', '${currentUserRole}')">
                        <i class="fas fa-plus"></i> Nueva Solicitud
                    </button>
                    <button class="btn btn-secondary" onclick="cargarMisPrestamos()">
                        <i class="fas fa-sync"></i> Actualizar
                    </button>
                </div>
            </div>
            
            <div class="card">
                <div class="card-body">
                    <div class="table-responsive">
                        <table class="table table-striped" id="tabla-mis-prestamos">
                            <thead>
                                <tr>
                                    <th>Computadora</th>
                                    <th>Código</th>
                                    <th>Fecha Solicitud</th>
                                    <th>Hora</th>
                                    <th>Motivo</th>
                                    <th>Estado</th>
                                    <th>Fecha Devolución</th>
                                </tr>
                            </thead>
                            <tbody>
                                <tr>
                                    <td colspan="7" class="text-center py-4">
                                        <div class="spinner-border text-primary"></div>
                                        <p class="mt-2">Cargando préstamos...</p>
                                    </td>
                                </tr>
                            </tbody>
                        </table>
                    </div>
                </div>
            </div>
            
            <div class="alert alert-info mt-3">
                <h5><i class="fas fa-info-circle"></i> Estados de Préstamo:</h5>
                <ul class="mb-0">
                    <li><span class="badge bg-warning">Pendiente</span> - Esperando aprobación del encargado</li>
                    <li><span class="badge bg-success">Activo</span> - Préstamo en curso</li>
                    <li><span class="badge bg-secondary">Finalizado</span> - Computadora devuelta</li>
                    <li><span class="badge bg-danger">Rechazado</span> - Solicitud rechazada</li>
                </ul>
            </div>
        </div>
    `;
    
    pageContainer.innerHTML = content;
    await cargarMisPrestamos();
}

async function cargarMisPrestamos() {
    try {
        const response = await fetch(`${API_BASE_URL}/estudiante/mis-prestamos`);
        const data = await response.json();
        
        const tbody = document.querySelector('#tabla-mis-prestamos tbody');
        if (tbody) {
            tbody.innerHTML = '';
            
            if (data.success && data.prestamos && data.prestamos.length > 0) {
                data.prestamos.forEach(prestamo => {
                    const row = document.createElement('tr');
                    row.innerHTML = `
                        <td>${prestamo.modelo_computadora || 'N/A'}</td>
                        <td>${prestamo.codigo_computadora || 'N/A'}</td>
                        <td>${formatDate(prestamo.fecha_prestamo)}</td>
                        <td>${prestamo.hora_prestamo || 'N/A'}</td>
                        <td>${prestamo.motivo || 'Sin motivo especificado'}</td>
                        <td><span class="badge ${getEstadoBadgeClass(prestamo.estado)}">${prestamo.estado || 'N/A'}</span></td>
                        <td>${prestamo.fecha_devolucion ? formatDate(prestamo.fecha_devolucion) : 'Pendiente'}</td>
                    `;
                    tbody.appendChild(row);
                });
            } else {
                const row = document.createElement('tr');
                row.innerHTML = `
                    <td colspan="7" class="text-center py-4">
                        <i class="fas fa-laptop fa-3x text-muted mb-3"></i>
                        <h5>No tienes préstamos registrados</h5>
                        <p class="text-muted">Solicita tu primer préstamo haciendo clic en "Nueva Solicitud"</p>
                        <button class="btn btn-primary" onclick="showPage('solicitar-prestamo', '${currentUserRole}')">
                            <i class="fas fa-plus"></i> Solicitar Préstamo
                        </button>
                    </td>
                `;
                tbody.appendChild(row);
            }
        }
    } catch (error) {
        console.error('Error cargando mis préstamos:', error);
        const tbody = document.querySelector('#tabla-mis-prestamos tbody');
        if (tbody) {
            tbody.innerHTML = `
                <tr>
                    <td colspan="7" class="text-center py-4 text-danger">
                        <i class="fas fa-exclamation-triangle fa-2x mb-2"></i>
                        <h5>Error al cargar los préstamos</h5>
                        <p>No se pudieron cargar tus préstamos. Verifica tu conexión o intenta más tarde.</p>
                        <button class="btn btn-secondary" onclick="cargarMisPrestamos()">
                            <i class="fas fa-redo"></i> Reintentar
                        </button>
                    </td>
                </tr>
            `;
        }
    }
}

// 3. SOLICITAR PRÉSTAMO (Estudiantes) - VERSIÓN MEJORADA
async function loadSolicitarPrestamoPage() {
    const pageContainer = document.getElementById('page-container');
    
    try {
        // Obtener computadoras disponibles
        const response = await fetch(`${API_BASE_URL}/estudiante/computadoras-disponibles`);
        const data = await response.json();
        
        let computadorasOptions = '<option value="">Seleccione una computadora</option>';
        if (data.success && data.computadoras && data.computadoras.length > 0) {
            data.computadoras.forEach(comp => {
                const specs = [];
                if (comp.procesador) specs.push(comp.procesador);
                if (comp.ram) specs.push(`${comp.ram}GB RAM`);
                if (comp.almacenamiento) specs.push(`${comp.almacenamiento}GB`);
                
                computadorasOptions += `
                    <option value="${comp.codigo}">
                        ${comp.codigo} - ${comp.modelo || 'Sin modelo'} (${specs.join(', ') || 'Sin especificaciones'})
                    </option>`;
            });
        } else {
            computadorasOptions += '<option value="" disabled>No hay computadoras disponibles</option>';
        }
        
        const codigoEstudiante = sessionStorage.getItem('codigoEstudiante') || '';
        
        const content = `
            <div class="page-content active">
                <h2>Solicitar Nuevo Préstamo</h2>
                <div class="card">
                    <div class="card-body">
                        <form id="form-solicitar-prestamo">
                            <div class="alert alert-info">
                                <i class="fas fa-info-circle"></i> 
                                Al solicitar un préstamo, la computadora será reservada temporalmente hasta que un encargado apruebe la solicitud.
                            </div>
                            
                            <div class="mb-3">
                                <label class="form-label">Código de Estudiante</label>
                                <input type="text" class="form-control" id="codigo-estudiante" 
                                       value="${codigoEstudiante}" 
                                       readonly disabled>
                                <small class="text-muted">Tu código de estudiante (solo lectura)</small>
                            </div>
                            
                            <div class="mb-3">
                                <label class="form-label">Seleccionar Computadora *</label>
                                <select class="form-control" id="select-computadora" required ${data.computadoras && data.computadoras.length === 0 ? 'disabled' : ''}>
                                    ${computadorasOptions}
                                </select>
                                <small class="text-muted">Solo se muestran computadoras disponibles</small>
                            </div>
                            
                            <div class="mb-3">
                                <label class="form-label">Motivo del Préstamo *</label>
                                <textarea class="form-control" id="motivo-prestamo" rows="3" 
                                          placeholder="Ej: Necesito la computadora para realizar un trabajo de investigación..." 
                                          required></textarea>
                                <small class="text-muted">Describe brevemente para qué necesitas la computadora</small>
                            </div>
                            
                            <div class="d-flex gap-2">
                                <button type="submit" class="btn btn-primary" ${data.computadoras && data.computadoras.length === 0 ? 'disabled' : ''}>
                                    <i class="fas fa-paper-plane"></i> Enviar Solicitud
                                </button>
                                <button type="button" class="btn btn-secondary" onclick="showPage('mis-prestamos', '${currentUserRole}')">
                                    <i class="fas fa-times"></i> Cancelar
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            </div>
        `;
        
        pageContainer.innerHTML = content;
        
        // Agregar evento al formulario
        const form = document.getElementById('form-solicitar-prestamo');
        if (form) {
            form.addEventListener('submit', async function(e) {
                e.preventDefault();
                await solicitarPrestamoEstudiante();
            });
        }
    } catch (error) {
        console.error('Error cargando página de solicitud:', error);
        pageContainer.innerHTML = `
            <div class="alert alert-danger">
                <h4>Error al cargar las computadoras disponibles</h4>
                <p>No se pudieron cargar las computadoras. Verifica tu conexión o intenta más tarde.</p>
                <button class="btn btn-secondary" onclick="showPage('estudiante-home', '${currentUserRole}')">
                    Volver al inicio
                </button>
            </div>
        `;
    }
}

async function solicitarPrestamoEstudiante() {
    try {
        const codigoComputadora = document.getElementById('select-computadora').value;
        const motivo = document.getElementById('motivo-prestamo').value;
        
        if (!codigoComputadora || !motivo) {
            alert('❌ Por favor, completa todos los campos requeridos');
            return;
        }
        
        const data = {
            codigo_computadora: codigoComputadora,
            motivo: motivo
        };
        
        // Mostrar indicador de carga
        const submitBtn = document.querySelector('#form-solicitar-prestamo button[type="submit"]');
        const originalText = submitBtn.innerHTML;
        const originalState = submitBtn.disabled;
        
        submitBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Procesando...';
        submitBtn.disabled = true;
        
        const response = await fetch(`${API_BASE_URL}/estudiante/solicitar-prestamo`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(data)
        });
        
        const result = await response.json();
        
        // Restaurar botón
        submitBtn.innerHTML = originalText;
        submitBtn.disabled = originalState;
        
        if (result.success) {
            alert('✅ ' + result.message);
            // Redirigir a mis préstamos
            showPage('mis-prestamos', currentUserRole);
        } else {
            alert('❌ Error: ' + result.message);
        }
    } catch (error) {
        console.error('Error:', error);
        alert('❌ Error al solicitar el préstamo. Verifica tu conexión.');
        
        // Restaurar botón
        const submitBtn = document.querySelector('#form-solicitar-prestamo button[type="submit"]');
        if (submitBtn) {
            submitBtn.innerHTML = '<i class="fas fa-paper-plane"></i> Enviar Solicitud';
            submitBtn.disabled = false;
        }
    }
}

// ====================
// FUNCIONES AUXILIARES NUEVAS
// ====================

function formatDate(dateString) {
    if (!dateString) return 'N/A';
    try {
        const date = new Date(dateString);
        return date.toLocaleDateString('es-ES');
    } catch (e) {
        return dateString;
    }
}

// ====================
// FUNCIONES EXISTENTES (MANTENER SIN CAMBIOS)
// ====================

// [Todas las funciones existentes para admin, encargado, dashboard, etc. se mantienen aquí...]

async function loadDashboardData() {
    try {
        // Obtener estadísticas
        const statsResponse = await fetch(`${API_BASE_URL}/dashboard/stats`);
        const statsData = await statsResponse.json();
        
        // Actualizar tarjetas con datos reales
        if (document.getElementById('prestamos-activos')) {
            document.getElementById('prestamos-activos').textContent = statsData.prestamos_activos || 0;
        }
        if (document.getElementById('computadoras-disponibles')) {
            document.getElementById('computadoras-disponibles').textContent = statsData.computadoras_disponibles || 0;
        }
        if (document.getElementById('estudiantes-registrados')) {
            document.getElementById('estudiantes-registrados').textContent = statsData.estudiantes_registrados || 0;
        }
        if (document.getElementById('prestamos-hoy')) {
            document.getElementById('prestamos-hoy').textContent = statsData.prestamos_hoy || 0;
        }

        // Obtener préstamos recientes
        const prestamosResponse = await fetch(`${API_BASE_URL}/prestamos/recientes`);
        const prestamos = await prestamosResponse.json();
        
        const tbody = document.getElementById('prestamos-recientes');
        if (tbody) {
            tbody.innerHTML = '';
            
            if (prestamos && prestamos.length > 0) {
                prestamos.forEach(prestamo => {
                    const row = document.createElement('tr');
                    row.innerHTML = `
                        <td>${prestamo.estudiante || 'N/A'}</td>
                        <td>${prestamo.computadora || 'N/A'}</td>
                        <td>${prestamo.fecha_prestamo || 'N/A'}</td>
                        <td><span class="badge ${getEstadoBadgeClass(prestamo.estado)}">${prestamo.estado || 'N/A'}</span></td>
                    `;
                    tbody.appendChild(row);
                });
            } else {
                const row = document.createElement('tr');
                row.innerHTML = `
                    <td colspan="4" class="text-center py-3">
                        No hay préstamos recientes
                    </td>
                `;
                tbody.appendChild(row);
            }
        }
        
        console.log("✓ Datos del dashboard cargados desde API");
    } catch (error) {
        console.error('Error cargando dashboard:', error);
    }
}

// 4. GESTIÓN DE PRÉSTAMOS (Encargados/Admin)
async function loadPrestamosPage() {
    const pageContainer = document.getElementById('page-container');
    
    const content = `
        <div class="page-content active">
            <h2>Gestión de Préstamos</h2>
            <div class="row mb-4">
                <div class="col-md-4">
                    <div class="card bg-primary text-white">
                        <div class="card-body text-center">
                            <h5>Préstamos Activos</h5>
                            <h3 id="prestamos-activos-count">0</h3>
                        </div>
                    </div>
                </div>
                <div class="col-md-4">
                    <div class="card bg-warning text-white">
                        <div class="card-body text-center">
                            <h5>Pendientes</h5>
                            <h3 id="prestamos-pendientes-count">0</h3>
                        </div>
                    </div>
                </div>
                <div class="col-md-4">
                    <div class="card bg-success text-white">
                        <div class="card-body text-center">
                            <h5>Completados Hoy</h5>
                            <h3 id="prestamos-completados-count">0</h3>
                        </div>
                    </div>
                </div>
            </div>
            
            <div class="d-flex gap-3 mb-4">
                <button class="btn btn-primary" onclick="window.nuevoPrestamo()">
                    <i class="fas fa-plus"></i> Nuevo Préstamo
                </button>
                <button class="btn btn-success" onclick="window.devolverComputadora()">
                    <i class="fas fa-undo"></i> Registrar Devolución
                </button>
                <button class="btn btn-info" onclick="cargarPrestamosActivos()">
                    <i class="fas fa-sync"></i> Actualizar
                </button>
            </div>
            
            <div class="card">
                <div class="card-header">
                    <h5 class="mb-0">Préstamos Activos</h5>
                </div>
                <div class="card-body">
                    <div class="table-responsive">
                        <table class="table table-striped" id="tabla-prestamos-activos">
                            <thead>
                                <tr>
                                    <th>ID</th>
                                    <th>Estudiante</th>
                                    <th>Computadora</th>
                                    <th>Fecha Préstamo</th>
                                    <th>Hora</th>
                                    <th>Acciones</th>
                                </tr>
                            </thead>
                            <tbody>
                                <!-- Datos cargados dinámicamente -->
                            </tbody>
                        </table>
                    </div>
                </div>
            </div>
        </div>
    `;
    
    pageContainer.innerHTML = content;
    await cargarPrestamosActivos();
}

async function cargarPrestamosActivos() {
    try {
        const response = await fetch(`${API_BASE_URL}/prestamos/activos`);
        const data = await response.json();
        
        if (data.success && data.prestamos) {
            // Actualizar contadores
            if (document.getElementById('prestamos-activos-count')) {
                document.getElementById('prestamos-activos-count').textContent = data.prestamos.length;
            }
            
            // Actualizar tabla
            const tbody = document.querySelector('#tabla-prestamos-activos tbody');
            if (tbody) {
                tbody.innerHTML = '';
                
                data.prestamos.forEach(prestamo => {
                    const row = document.createElement('tr');
                    row.innerHTML = `
                        <td>${prestamo.id || 'N/A'}</td>
                        <td>${prestamo.nombre_estudiante || prestamo.estudiante || 'N/A'}</td>
                        <td>${prestamo.modelo_computadora || prestamo.computadora || 'N/A'}</td>
                        <td>${prestamo.fecha_prestamo || 'N/A'}</td>
                        <td>${prestamo.hora_prestamo || 'N/A'}</td>
                        <td>
                            <button class="btn btn-sm btn-warning" onclick="mostrarModalDevolucion('${prestamo.id}')">
                                <i class="fas fa-undo"></i> Devolver
                            </button>
                        </td>
                    `;
                    tbody.appendChild(row);
                });
            }
        } else {
            console.error('Error cargando préstamos activos:', data?.message);
        }
    } catch (error) {
        console.error('Error:', error);
    }
}

function mostrarModalDevolucion(idPrestamo) {
    const modalHTML = `
        <div class="modal fade" id="modalDevolucion" tabindex="-1">
            <div class="modal-dialog">
                <div class="modal-content">
                    <div class="modal-header">
                        <h5 class="modal-title">Registrar Devolución</h5>
                        <button type="button" class="btn-close" data-bs-dismiss="modal"></button>
                    </div>
                    <div class="modal-body">
                        <form id="formDevolucion">
                            <input type="hidden" id="id-prestamo-devolver" value="${idPrestamo}">
                            <div class="mb-3">
                                <label class="form-label">Observaciones</label>
                                <textarea class="form-control" id="observaciones-devolucion" rows="3" 
                                          placeholder="Observaciones sobre la devolución..."></textarea>
                            </div>
                        </form>
                    </div>
                    <div class="modal-footer">
                        <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Cancelar</button>
                        <button type="button" class="btn btn-primary" onclick="procesarDevolucion()">Registrar Devolución</button>
                    </div>
                </div>
            </div>
        </div>
    `;
    
    document.body.insertAdjacentHTML('beforeend', modalHTML);
    const modal = new bootstrap.Modal(document.getElementById('modalDevolucion'));
    modal.show();
    
    document.getElementById('modalDevolucion').addEventListener('hidden.bs.modal', function() {
        this.remove();
    });
}

async function procesarDevolucion() {
    try {
        const data = {
            id_prestamo: document.getElementById('id-prestamo-devolver').value,
            observaciones: document.getElementById('observaciones-devolucion').value
        };
        
        const response = await fetch(`${API_BASE_URL}/prestamos/devolver`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(data)
        });
        
        const result = await response.json();
        
        if (result.success) {
            alert('✅ ' + result.message);
            // Cerrar modal
            bootstrap.Modal.getInstance(document.getElementById('modalDevolucion')).hide();
            // Recargar datos
            await cargarPrestamosActivos();
            await loadDashboardData();
        } else {
            alert('❌ Error: ' + result.message);
        }
    } catch (error) {
        console.error('Error:', error);
        alert('❌ Error al procesar la devolución');
    }
}

// 5. GESTIÓN DE COMPUTADORAS
async function loadComputadorasPage() {
    const pageContainer = document.getElementById('page-container');
    
    const content = `
        <div class="page-content active">
            <h2>Gestión de Computadoras</h2>
            
            <div class="row mb-4">
                <div class="col-md-3">
                    <div class="card bg-success text-white">
                        <div class="card-body text-center">
                            <h5>Disponibles</h5>
                            <h3 id="computadoras-disponibles-count">0</h3>
                        </div>
                    </div>
                </div>
                <div class="col-md-3">
                    <div class="card bg-warning text-white">
                        <div class="card-body text-center">
                            <h5>En Préstamo</h5>
                            <h3 id="computadoras-prestadas-count">0</h3>
                        </div>
                    </div>
                </div>
                <div class="col-md-3">
                    <div class="card bg-secondary text-white">
                        <div class="card-body text-center">
                            <h5>En Mantenimiento</h5>
                            <h3 id="computadoras-mantenimiento-count">0</h3>
                        </div>
                    </div>
                </div>
                <div class="col-md-3">
                    <div class="card bg-info text-white">
                        <div class="card-body text-center">
                            <h5>Total</h5>
                            <h3 id="computadoras-total-count">0</h3>
                        </div>
                    </div>
                </div>
            </div>
            
            <div class="d-flex gap-3 mb-4">
                <button class="btn btn-primary" onclick="window.agregarComputadora()">
                    <i class="fas fa-plus"></i> Agregar Computadora
                </button>
                <button class="btn btn-success" onclick="window.generarReporte()">
                    <i class="fas fa-chart-bar"></i> Generar Reporte
                </button>
                <button class="btn btn-info" onclick="cargarComputadoras()">
                    <i class="fas fa-sync"></i> Actualizar
                </button>
            </div>
            
            <div class="card">
                <div class="card-header">
                    <h5 class="mb-0">Inventario de Computadoras</h5>
                </div>
                <div class="card-body">
                    <div class="table-responsive">
                        <table class="table table-striped" id="tabla-computadoras">
                            <thead>
                                <tr>
                                    <th>Código</th>
                                    <th>Modelo</th>
                                    <th>Marca</th>
                                    <th>Condición</th>
                                    <th>Estado</th>
                                    <th>Fecha Registro</th>
                                </tr>
                            </thead>
                            <tbody>
                                <!-- Datos cargados dinámicamente -->
                            </tbody>
                        </table>
                    </div>
                </div>
            </div>
        </div>
    `;
    
    pageContainer.innerHTML = content;
    await cargarComputadoras();
}

async function cargarComputadoras() {
    try {
        const response = await fetch(`${API_BASE_URL}/computadoras/todas`);
        const data = await response.json();
        
        if (data.success && data.computadoras) {
            // Calcular contadores
            const disponibles = data.computadoras.filter(c => c.CondicionBien === 'Disponible').length;
            const prestadas = data.computadoras.filter(c => c.CondicionBien === 'Prestado').length;
            const mantenimiento = data.computadoras.filter(c => c.CondicionBien === 'Mantenimiento').length;
            const total = data.computadoras.length;
            
            // Actualizar contadores
            if (document.getElementById('computadoras-disponibles-count')) {
                document.getElementById('computadoras-disponibles-count').textContent = disponibles;
            }
            if (document.getElementById('computadoras-prestadas-count')) {
                document.getElementById('computadoras-prestadas-count').textContent = prestadas;
            }
            if (document.getElementById('computadoras-mantenimiento-count')) {
                document.getElementById('computadoras-mantenimiento-count').textContent = mantenimiento;
            }
            if (document.getElementById('computadoras-total-count')) {
                document.getElementById('computadoras-total-count').textContent = total;
            }
            
            // Actualizar tabla
            const tbody = document.querySelector('#tabla-computadoras tbody');
            if (tbody) {
                tbody.innerHTML = '';
                
                data.computadoras.forEach(comp => {
                    const row = document.createElement('tr');
                    row.innerHTML = `
                        <td>${comp.CodInstitucional || comp.codigo}</td>
                        <td>${comp.ModeloCaracteristicas || comp.modelo}</td>
                        <td>${comp.MarcaOtros || comp.marca}</td>
                        <td><span class="badge ${comp.CondicionBien === 'Disponible' ? 'bg-success' : 
                                                comp.CondicionBien === 'Prestado' ? 'bg-warning' : 
                                                'bg-secondary'}">
                                ${comp.CondicionBien || 'N/A'}
                            </span>
                        </td>
                        <td>${comp.Estado || 'N/A'}</td>
                        <td>${comp.FechaRegistro ? new Date(comp.FechaRegistro).toLocaleDateString() : 'N/A'}</td>
                    `;
                    tbody.appendChild(row);
                });
            }
        }
    } catch (error) {
        console.error('Error cargando computadoras:', error);
    }
}

// 6. REPORTES
async function loadReportesPage() {
    const pageContainer = document.getElementById('page-container');
    
    const content = `
        <div class="page-content active">
            <h2>Reportes y Estadísticas</h2>
            <div class="row mb-4">
                <div class="col-md-6">
                    <div class="card">
                        <div class="card-body text-center">
                            <h5 class="card-title">Reporte de Préstamos</h5>
                            <p class="card-text">Genera reportes detallados de préstamos por período</p>
                            <button class="btn btn-primary" onclick="window.generarReporteEstadisticas()">
                                <i class="fas fa-chart-line"></i> Generar Reporte
                            </button>
                        </div>
                    </div>
                </div>
                <div class="col-md-6">
                    <div class="card">
                        <div class="card-body text-center">
                            <h5 class="card-title">Exportar Datos</h5>
                            <p class="card-text">Exporta datos a diferentes formatos (CSV, PDF, JSON)</p>
                            <button class="btn btn-success" onclick="window.exportarDatos()">
                                <i class="fas fa-download"></i> Exportar Datos
                            </button>
                        </div>
                    </div>
                </div>
            </div>
            
            <div class="card">
                <div class="card-header">
                    <h5 class="mb-0">Estadísticas Rápidas</h5>
                </div>
                <div class="card-body">
                    <div class="row" id="estadisticas-rapidas">
                        <div class="col-md-4 text-center">
                            <h5>Préstamos del Mes</h5>
                            <h3 id="prestamos-mes">0</h3>
                        </div>
                        <div class="col-md-4 text-center">
                            <h5>Computadoras Activas</h5>
                            <h3 id="computadoras-activas">0</h3>
                        </div>
                        <div class="col-md-4 text-center">
                            <h5>Tasa de Utilización</h5>
                            <h3 id="tasa-utilizacion">0%</h3>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    `;
    
    pageContainer.innerHTML = content;
    await cargarEstadisticasRapidas();
}

async function cargarEstadisticasRapidas() {
    try {
        const response = await fetch(`${API_BASE_URL}/reportes/estadisticas`);
        const data = await response.json();
        
        if (data.success && data.reporte) {
            const prestamosMes = data.reporte.prestamos_por_dia.reduce((sum, item) => sum + item.cantidad, 0);
            const computadorasActivas = data.reporte.top_computadoras.length;
            const tasaUtilizacion = computadorasActivas > 0 ? Math.round((prestamosMes / computadorasActivas) * 100) : 0;
            
            if (document.getElementById('prestamos-mes')) {
                document.getElementById('prestamos-mes').textContent = prestamosMes;
            }
            if (document.getElementById('computadoras-activas')) {
                document.getElementById('computadoras-activas').textContent = computadorasActivas;
            }
            if (document.getElementById('tasa-utilizacion')) {
                document.getElementById('tasa-utilizacion').textContent = tasaUtilizacion + '%';
            }
        }
    } catch (error) {
        console.error('Error cargando estadísticas rápidas:', error);
    }
}

// 7. DATA WAREHOUSE
async function loadDWPage() {
    const pageContainer = document.getElementById('page-container');
    
    const content = `
        <div class="page-content active">
            <h2>Data Warehouse - Análisis Avanzado</h2>
            <div class="row">
                <div class="col-md-6">
                    <div class="card">
                        <div class="card-header">
                            <h5 class="mb-0">Estadísticas Generales</h5>
                        </div>
                        <div class="card-body" id="dw-estadisticas">
                            Cargando...
                        </div>
                    </div>
                </div>
                <div class="col-md-6">
                    <div class="card">
                        <div class="card-header">
                            <h5 class="mb-0">Préstamos por Estado</h5>
                        </div>
                        <div class="card-body" id="dw-por-estado">
                            <p class="text-muted">Cargando datos...</p>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    `;
    
    pageContainer.innerHTML = content;
    
    // Intentar cargar datos del DW
    try {
        const response = await fetch(`${API_BASE_URL}/dw/estadisticas`);
        const data = await response.json();
        
        if (data.success) {
            const container = document.getElementById('dw-estadisticas');
            if (container) {
                container.innerHTML = `
                    <div class="row">
                        <div class="col-6">
                            <p><strong>Total Préstamos:</strong> ${data.estadisticas?.total_prestamos || 0}</p>
                            <p><strong>Duración Promedio:</strong> ${(data.estadisticas?.duracion_promedio || 0).toFixed(1)} días</p>
                        </div>
                        <div class="col-6">
                            <p><strong>Estudiantes Activos:</strong> ${data.estadisticas?.estudiantes_activos || 0}</p>
                            <p><strong>Computadoras Utilizadas:</strong> ${data.estadisticas?.computadoras_utilizadas || 0}</p>
                        </div>
                    </div>
                `;
            }
            
            const estadoContainer = document.getElementById('dw-por-estado');
            if (estadoContainer && data.por_estado && data.por_estado.length > 0) {
                let html = '<table class="table table-sm">';
                data.por_estado.forEach(item => {
                    html += `
                        <tr>
                            <td>${item.estado || 'N/A'}</td>
                            <td><span class="badge bg-primary">${item.cantidad || 0}</span></td>
                        </tr>
                    `;
                });
                html += '</table>';
                estadoContainer.innerHTML = html;
            }
        }
    } catch (error) {
        console.error('Error cargando DW:', error);
        const container = document.getElementById('dw-estadisticas');
        if (container) {
            container.innerHTML = '<p class="text-danger">Error al cargar datos del Data Warehouse</p>';
        }
    }
}

// 8. ADMINISTRACIÓN
async function loadAdminPage() {
    const pageContainer = document.getElementById('page-container');
    
    const content = `
        <div class="page-content active">
            <h2>Panel de Administración</h2>
            <div class="row mb-4">
                <div class="col-md-4">
                    <div class="card bg-primary text-white">
                        <div class="card-body text-center">
                            <h5>Gestión de Usuarios</h5>
                            <p>Administra usuarios del sistema</p>
                            <button class="btn btn-light btn-sm" onclick="window.gestionarUsuarios()">
                                <i class="fas fa-users"></i> Gestionar
                            </button>
                        </div>
                    </div>
                </div>
                <div class="col-md-4">
                    <div class="card bg-secondary text-white">
                        <div class="card-body text-center">
                            <h5>Configuración</h5>
                            <p>Configura parámetros del sistema</p>
                            <button class="btn btn-light btn-sm" onclick="window.configurarSistema()">
                                <i class="fas fa-cogs"></i> Configurar
                            </button>
                        </div>
                    </div>
                </div>
                <div class="col-md-4">
                    <div class="card bg-danger text-white">
                        <div class="card-body text-center">
                            <h5>Backup</h5>
                            <p>Realiza copias de seguridad</p>
                            <button class="btn btn-light btn-sm" onclick="window.realizarBackup()">
                                <i class="fas fa-database"></i> Realizar Backup
                            </button>
                        </div>
                    </div>
                </div>
            </div>
            
            <div class="card">
                <div class="card-header">
                    <h5 class="mb-0">Información del Sistema</h5>
                </div>
                <div class="card-body">
                    <div class="row">
                        <div class="col-md-6">
                            <p><strong>Base de Datos Principal:</strong> SistemasdePrestamos_PC</p>
                            <p><strong>Base de Datos DW:</strong> DW_SistemasdePrestamos_PC</p>
                        </div>
                        <div class="col-md-6">
                            <p><strong>Usuarios Registrados:</strong> <span id="total-usuarios">0</span></p>
                            <p><strong>Última Actualización:</strong> <span id="ultima-actualizacion">${new Date().toLocaleDateString()}</span></p>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    `;
    
    pageContainer.innerHTML = content;
    await cargarInfoSistema();
}

async function cargarInfoSistema() {
    try {
        const response = await fetch(`${API_BASE_URL}/admin/usuarios`);
        const data = await response.json();
        
        if (data.success && data.usuarios) {
            if (document.getElementById('total-usuarios')) {
                document.getElementById('total-usuarios').textContent = data.usuarios.length;
            }
        }
    } catch (error) {
        console.error('Error cargando información del sistema:', error);
    }
}

// ====================
// FUNCIONES DE BOTONES EXISTENTES
// ====================

// 1. NUEVO PRÉSTAMO
window.nuevoPrestamo = async function() {
    console.log("Botón 'Nuevo Préstamo' clickeado - Implementación REAL");
    
    // Verificar permisos
    const userType = sessionStorage.getItem('userType');
    if (!['encargado', 'admin'].includes(userType)) {
        alert('❌ Solo encargados y administradores pueden crear préstamos');
        return;
    }
    
    try {
        // Cargar datos necesarios
        const [estudiantesRes, computadorasRes] = await Promise.all([
            fetch(`${API_BASE_URL}/estudiantes/activos`),
            fetch(`${API_BASE_URL}/computadoras/disponibles`)
        ]);
        
        const estudiantesData = await estudiantesRes.json();
        const computadorasData = await computadorasRes.json();
        
        let estudiantesOptions = '<option value="">Seleccionar estudiante...</option>';
        if (estudiantesData.success && estudiantesData.estudiantes) {
            estudiantesData.estudiantes.forEach(est => {
                estudiantesOptions += `<option value="${est.CodigoEstudiante}">${est.CodigoEstudiante} - ${est.Nombre} ${est.Apellidos}</option>`;
            });
        }
        
        let computadorasOptions = '<option value="">Seleccionar computadora...</option>';
        if (computadorasData.success && computadorasData.computadoras) {
            computadorasData.computadoras.forEach(comp => {
                computadorasOptions += `<option value="${comp.CodInstitucional}">${comp.CodInstitucional} - ${comp.ModeloCaracteristicas}</option>`;
            });
        }
        
        // Crear modal
        const modalHTML = `
            <div class="modal fade" id="modalNuevoPrestamo" tabindex="-1">
                <div class="modal-dialog modal-lg">
                    <div class="modal-content">
                        <div class="modal-header">
                            <h5 class="modal-title">Nuevo Préstamo</h5>
                            <button type="button" class="btn-close" data-bs-dismiss="modal"></button>
                        </div>
                        <div class="modal-body">
                            <form id="formNuevoPrestamo">
                                <div class="row">
                                    <div class="col-md-6 mb-3">
                                        <label class="form-label">Estudiante *</label>
                                        <select class="form-control" id="codigoEstudiante" required>
                                            ${estudiantesOptions}
                                        </select>
                                    </div>
                                    <div class="col-md-6 mb-3">
                                        <label class="form-label">Computadora *</label>
                                        <select class="form-control" id="codigoComputadora" required>
                                            ${computadorasOptions}
                                        </select>
                                    </div>
                                </div>
                                <div class="mb-3">
                                    <label class="form-label">Motivo del Préstamo *</label>
                                    <textarea class="form-control" id="motivoPrestamo" rows="3" required></textarea>
                                </div>
                                <div class="alert alert-info">
                                    <small><i class="fas fa-info-circle"></i> El préstamo se creará con estado "Activo"</small>
                                </div>
                            </form>
                        </div>
                        <div class="modal-footer">
                            <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Cancelar</button>
                            <button type="button" class="btn btn-primary" onclick="enviarNuevoPrestamo()">Crear Préstamo</button>
                        </div>
                    </div>
                </div>
            </div>
        `;
        
        document.body.insertAdjacentHTML('beforeend', modalHTML);
        const modal = new bootstrap.Modal(document.getElementById('modalNuevoPrestamo'));
        modal.show();
        
        document.getElementById('modalNuevoPrestamo').addEventListener('hidden.bs.modal', function() {
            this.remove();
        });
        
    } catch (error) {
        console.error('Error:', error);
        alert('❌ Error al cargar datos para nuevo préstamo');
    }
};

async function enviarNuevoPrestamo() {
    try {
        const data = {
            codigo_estudiante: document.getElementById('codigoEstudiante').value,
            codigo_computadora: document.getElementById('codigoComputadora').value,
            id_encargado: sessionStorage.getItem('userId'),
            motivo: document.getElementById('motivoPrestamo').value
        };
        
        const response = await fetch(`${API_BASE_URL}/prestamos/nuevo`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(data)
        });
        
        const result = await response.json();
        
        if (result.success) {
            alert('✅ ' + result.message);
            // Cerrar modal
            bootstrap.Modal.getInstance(document.getElementById('modalNuevoPrestamo')).hide();
            // Recargar datos del dashboard
            await loadDashboardData();
            // Recargar página actual si es la de préstamos
            if (document.querySelector('.page-content.active h2')?.textContent === 'Gestión de Préstamos') {
                await cargarPrestamosActivos();
            }
        } else {
            alert('❌ Error: ' + result.message);
        }
    } catch (error) {
        console.error('Error:', error);
        alert('❌ Error al crear el préstamo');
    }
}

// 2. DEVOLVER COMPUTADORA
window.devolverComputadora = async function() {
    console.log("Botón 'Registrar Devolución' clickeado - Implementación REAL");
    
    // Verificar permisos
    const userType = sessionStorage.getItem('userType');
    if (!['encargado', 'admin'].includes(userType)) {
        alert('❌ Solo encargados y administradores pueden registrar devoluciones');
        return;
    }
    
    try {
        // Cargar préstamos activos
        const response = await fetch(`${API_BASE_URL}/prestamos/activos`);
        const data = await response.json();
        
        if (!data.success || !data.prestamos || data.prestamos.length === 0) {
            alert('ℹ️ No hay préstamos activos para devolver');
            return;
        }
        
        let prestamosOptions = '<option value="">Seleccionar préstamo...</option>';
        data.prestamos.forEach(prestamo => {
            prestamosOptions += `<option value="${prestamo.id}">${prestamo.id} - ${prestamo.nombre_estudiante} (${prestamo.modelo_computadora})</option>`;
        });
        
        // Crear modal
        const modalHTML = `
            <div class="modal fade" id="modalDevolucionSimple" tabindex="-1">
                <div class="modal-dialog">
                    <div class="modal-content">
                        <div class="modal-header">
                            <h5 class="modal-title">Registrar Devolución</h5>
                            <button type="button" class="btn-close" data-bs-dismiss="modal"></button>
                        </div>
                        <div class="modal-body">
                            <form id="formDevolucionSimple">
                                <div class="mb-3">
                                    <label class="form-label">Seleccionar Préstamo *</label>
                                    <select class="form-control" id="selectPrestamoDevolver" required>
                                        ${prestamosOptions}
                                    </select>
                                </div>
                                <div class="mb-3">
                                    <label class="form-label">Observaciones</label>
                                    <textarea class="form-control" id="observacionesDevolucionSimple" rows="3" 
                                              placeholder="Observaciones sobre la devolución..."></textarea>
                                </div>
                            </form>
                        </div>
                        <div class="modal-footer">
                            <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Cancelar</button>
                            <button type="button" class="btn btn-primary" onclick="procesarDevolucionSimple()">Registrar Devolución</button>
                        </div>
                    </div>
                </div>
            </div>
        `;
        
        document.body.insertAdjacentHTML('beforeend', modalHTML);
        const modal = new bootstrap.Modal(document.getElementById('modalDevolucionSimple'));
        modal.show();
        
        document.getElementById('modalDevolucionSimple').addEventListener('hidden.bs.modal', function() {
            this.remove();
        });
        
    } catch (error) {
        console.error('Error:', error);
        alert('❌ Error al cargar préstamos activos');
    }
};

async function procesarDevolucionSimple() {
    try {
        const prestamoId = document.getElementById('selectPrestamoDevolver').value;
        if (!prestamoId) {
            alert('❌ Por favor, seleccione un préstamo');
            return;
        }
        
        const data = {
            id_prestamo: prestamoId,
            observaciones: document.getElementById('observacionesDevolucionSimple').value
        };
        
        const response = await fetch(`${API_BASE_URL}/prestamos/devolver`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(data)
        });
        
        const result = await response.json();
        
        if (result.success) {
            alert('✅ ' + result.message);
            // Cerrar modal
            bootstrap.Modal.getInstance(document.getElementById('modalDevolucionSimple')).hide();
            // Recargar datos del dashboard
            await loadDashboardData();
            // Recargar página actual si es la de préstamos
            if (document.querySelector('.page-content.active h2')?.textContent === 'Gestión de Préstamos') {
                await cargarPrestamosActivos();
            }
        } else {
            alert('❌ Error: ' + result.message);
        }
    } catch (error) {
        console.error('Error:', error);
        alert('❌ Error al registrar la devolución');
    }
}

// 3. AGREGAR COMPUTADORA
window.agregarComputadora = async function() {
    console.log("Botón 'Agregar Computadora' clickeado - Implementación REAL");
    
    const modalHTML = `
        <div class="modal fade" id="modalAgregarComputadora" tabindex="-1">
            <div class="modal-dialog modal-lg">
                <div class="modal-content">
                    <div class="modal-header">
                        <h5 class="modal-title">Agregar Nueva Computadora</h5>
                        <button type="button" class="btn-close" data-bs-dismiss="modal"></button>
                    </div>
                    <div class="modal-body">
                        <form id="formAgregarComputadora">
                            <div class="row">
                                <div class="col-md-6 mb-3">
                                    <label class="form-label">Código Institucional *</label>
                                    <input type="text" class="form-control" id="codigoInstitucional" required>
                                    <small class="text-muted">Ej: PC-LAB1-001</small>
                                </div>
                                <div class="col-md-6 mb-3">
                                    <label class="form-label">Marca *</label>
                                    <input type="text" class="form-control" id="marca" required>
                                </div>
                            </div>
                            <div class="row">
                                <div class="col-md-6 mb-3">
                                    <label class="form-label">Modelo *</label>
                                    <input type="text" class="form-control" id="modelo" required>
                                </div>
                                <div class="col-md-6 mb-3">
                                    <label class="form-label">Procesador</label>
                                    <input type="text" class="form-control" id="procesador" value="Intel Core i5">
                                </div>
                            </div>
                            <div class="row">
                                <div class="col-md-6 mb-3">
                                    <label class="form-label">RAM (GB)</label>
                                    <input type="number" class="form-control" id="ram" min="4" max="64" value="8">
                                </div>
                                <div class="col-md-6 mb-3">
                                    <label class="form-label">Almacenamiento (GB)</label>
                                    <input type="number" class="form-control" id="almacenamiento" min="128" max="2048" value="256">
                                </div>
                            </div>
                        </form>
                    </div>
                    <div class="modal-footer">
                        <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Cancelar</button>
                        <button type="button" class="btn btn-primary" onclick="enviarNuevaComputadora()">Agregar Computadora</button>
                    </div>
                </div>
            </div>
        </div>
    `;
    
    document.body.insertAdjacentHTML('beforeend', modalHTML);
    const modal = new bootstrap.Modal(document.getElementById('modalAgregarComputadora'));
    modal.show();
    
    document.getElementById('modalAgregarComputadora').addEventListener('hidden.bs.modal', function() {
        this.remove();
    });
};

async function enviarNuevaComputadora() {
    try {
        const data = {
            codigo_institucional: document.getElementById('codigoInstitucional').value,
            modelo: document.getElementById('modelo').value,
            marca: document.getElementById('marca').value,
            procesador: document.getElementById('procesador').value,
            ram: document.getElementById('ram').value,
            almacenamiento: document.getElementById('almacenamiento').value
        };
        
        const response = await fetch(`${API_BASE_URL}/computadoras/agregar`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(data)
        });
        
        const result = await response.json();
        
        if (result.success) {
            alert('✅ ' + result.message);
            bootstrap.Modal.getInstance(document.getElementById('modalAgregarComputadora')).hide();
            // Si estamos en la página de computadoras, recargar
            if (document.querySelector('.page-content.active h2')?.textContent === 'Gestión de Computadoras') {
                await cargarComputadoras();
            }
        } else {
            alert('❌ Error: ' + result.message);
        }
    } catch (error) {
        console.error('Error:', error);
        alert('❌ Error al agregar la computadora');
    }
}

// 4. GENERAR REPORTE COMPUTADORAS
window.generarReporte = async function() {
    console.log("Botón 'Generar Reporte' clickeado - Implementación REAL");
    
    try {
        const response = await fetch(`${API_BASE_URL}/computadoras/reporte`);
        const result = await response.json();
        
        if (result.success) {
            const reporte = result.reporte;
            
            // Crear modal con reporte
            const modalHTML = `
                <div class="modal fade" id="modalReporteComputadoras" tabindex="-1">
                    <div class="modal-dialog modal-xl">
                        <div class="modal-content">
                            <div class="modal-header">
                                <h5 class="modal-title">Reporte de Computadoras</h5>
                                <button type="button" class="btn-close" data-bs-dismiss="modal"></button>
                            </div>
                            <div class="modal-body">
                                <div class="row mb-4">
                                    <div class="col-md-3">
                                        <div class="card bg-primary text-white">
                                            <div class="card-body text-center">
                                                <h5>Total</h5>
                                                <h3>${reporte.total}</h3>
                                            </div>
                                        </div>
                                    </div>
                                    <div class="col-md-3">
                                        <div class="card bg-success text-white">
                                            <div class="card-body text-center">
                                                <h5>Disponibles</h5>
                                                <h3>${reporte.disponibles}</h3>
                                            </div>
                                        </div>
                                    </div>
                                    <div class="col-md-3">
                                        <div class="card bg-warning text-white">
                                            <div class="card-body text-center">
                                                <h5>Prestadas</h5>
                                                <h3>${reporte.prestadas}</h3>
                                            </div>
                                        </div>
                                    </div>
                                    <div class="col-md-3">
                                        <button class="btn btn-info w-100 h-100" onclick="descargarReporteComputadoras()">
                                            <i class="fas fa-download"></i> Descargar
                                        </button>
                                    </div>
                                </div>
                                
                                <h5>Detalle por Condición</h5>
                                <table class="table table-bordered">
                                    <thead>
                                        <tr>
                                            <th>Condición</th>
                                            <th>Cantidad</th>
                                            <th>Porcentaje</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        ${reporte.por_condicion.map(item => `
                                            <tr>
                                                <td>${item.condicion}</td>
                                                <td>${item.cantidad}</td>
                                                <td>${reporte.total > 0 ? ((item.cantidad / reporte.total) * 100).toFixed(1) : 0}%</td>
                                            </tr>
                                        `).join('')}
                                    </tbody>
                                </table>
                                
                                <h5 class="mt-4">Detalle Completo (Primeros 20 registros)</h5>
                                <div style="max-height: 400px; overflow-y: auto;">
                                    <table class="table table-striped">
                                        <thead>
                                            <tr>
                                                <th>Código</th>
                                                <th>Modelo</th>
                                                <th>Marca</th>
                                                <th>Condición</th>
                                                <th>Estado</th>
                                                <th>Fecha Registro</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            ${reporte.detalle.slice(0, 20).map(item => `
                                                <tr>
                                                    <td>${item.codigo}</td>
                                                    <td>${item.modelo}</td>
                                                    <td>${item.marca}</td>
                                                    <td><span class="badge ${item.condicion === 'Disponible' ? 'bg-success' : 
                                                                           item.condicion === 'Prestado' ? 'bg-warning' : 
                                                                           'bg-secondary'}">${item.condicion}</span></td>
                                                    <td>${item.Estado || item.estado || 'N/A'}</td>
                                                    <td>${item.fecha_registro || 'N/A'}</td>
                                                </tr>
                                            `).join('')}
                                        </tbody>
                                    </table>
                                </div>
                            </div>
                            <div class="modal-footer">
                                <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Cerrar</button>
                            </div>
                        </div>
                    </div>
                </div>
            `;
            
            document.body.insertAdjacentHTML('beforeend', modalHTML);
            const modal = new bootstrap.Modal(document.getElementById('modalReporteComputadoras'));
            modal.show();
            
            document.getElementById('modalReporteComputadoras').addEventListener('hidden.bs.modal', function() {
                this.remove();
            });
        } else {
            alert('❌ Error: ' + result.message);
        }
    } catch (error) {
        console.error('Error:', error);
        alert('❌ Error al generar el reporte');
    }
};

function descargarReporteComputadoras() {
    alert('📥 Función de descarga implementada. En producción, esto generaría un archivo Excel/PDF.');
}

// 5. GENERAR REPORTE ESTADÍSTICAS
window.generarReporteEstadisticas = async function() {
    console.log("Botón 'Generar Reporte Completo' clickeado - Implementación REAL");
    
    try {
        const response = await fetch(`${API_BASE_URL}/reportes/estadisticas`);
        const result = await response.json();
        
        if (result.success) {
            // Crear página de reporte detallado
            const pageContainer = document.getElementById('page-container');
            const reporte = result.reporte;
            
            pageContainer.innerHTML = `
                <div class="page-content active">
                    <div class="d-flex justify-content-between align-items-center mb-4">
                        <h2>Reporte Estadístico Completo</h2>
                        <div>
                            <button class="btn btn-primary" onclick="exportarReporteEstadisticas()">
                                <i class="fas fa-download"></i> Exportar
                            </button>
                            <button class="btn btn-secondary" onclick="loadReportesPage()">
                                <i class="fas fa-arrow-left"></i> Volver
                            </button>
                        </div>
                    </div>
                    
                    <div class="row mb-4">
                        <div class="col-md-12">
                            <div class="card">
                                <div class="card-header">
                                    <h5 class="mb-0">Resumen del Período</h5>
                                </div>
                                <div class="card-body">
                                    <p><strong>Período analizado:</strong> Desde ${reporte.periodo}</p>
                                    <p><strong>Total de días con datos:</strong> ${reporte.prestamos_por_dia.length}</p>
                                </div>
                            </div>
                        </div>
                    </div>
                    
                    <div class="row mb-4">
                        <div class="col-md-6">
                            <div class="card">
                                <div class="card-header">
                                    <h5 class="mb-0">Top 10 Estudiantes</h5>
                                </div>
                                <div class="card-body">
                                    <table class="table table-striped">
                                        <thead>
                                            <tr>
                                                <th>#</th>
                                                <th>Código</th>
                                                <th>Nombre</th>
                                                <th>Préstamos</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            ${reporte.top_estudiantes.map((est, index) => `
                                                <tr>
                                                    <td>${index + 1}</td>
                                                    <td>${est.codigo}</td>
                                                    <td>${est.nombre}</td>
                                                    <td><span class="badge bg-primary">${est.total_prestamos}</span></td>
                                                </tr>
                                            `).join('')}
                                        </tbody>
                                    </table>
                                </div>
                            </div>
                        </div>
                        
                        <div class="col-md-6">
                            <div class="card">
                                <div class="card-header">
                                    <h5 class="mb-0">Top 10 Computadoras</h5>
                                </div>
                                <div class="card-body">
                                    <table class="table table-striped">
                                        <thead>
                                            <tr>
                                                <th>#</th>
                                                <th>Código</th>
                                                <th>Modelo</th>
                                                <th>Veces Prestada</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            ${reporte.top_computadoras.map((comp, index) => `
                                                <tr>
                                                    <td>${index + 1}</td>
                                                    <td>${comp.codigo}</td>
                                                    <td>${comp.modelo}</td>
                                                    <td><span class="badge bg-warning">${comp.veces_prestada}</span></td>
                                                </tr>
                                            `).join('')}
                                        </tbody>
                                    </table>
                                </div>
                            </div>
                        </div>
                    </div>
                    
                    <div class="card">
                        <div class="card-header">
                            <h5 class="mb-0">Préstamos por Día</h5>
                        </div>
                        <div class="card-body">
                            <table class="table">
                                <thead>
                                    <tr>
                                        <th>Fecha</th>
                                        <th>Cantidad de Préstamos</th>
                                        <th>Gráfico</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    ${reporte.prestamos_por_dia.map(item => `
                                        <tr>
                                            <td>${item.fecha}</td>
                                            <td>${item.cantidad}</td>
                                            <td>
                                                <div class="progress" style="height: 20px;">
                                                    <div class="progress-bar" role="progressbar" 
                                                         style="width: ${Math.min(item.cantidad * 10, 100)}%">
                                                        ${item.cantidad}
                                                    </div>
                                                </div>
                                            </td>
                                        </tr>
                                    `).join('')}
                                </tbody>
                            </table>
                        </div>
                    </div>
                </div>
            `;
        } else {
            alert('❌ Error: ' + result.message);
        }
    } catch (error) {
        console.error('Error:', error);
        alert('❌ Error al generar el reporte estadístico');
    }
};

function exportarReporteEstadisticas() {
    alert('📥 Función de exportación implementada. En producción, esto descargaría un archivo PDF/Excel con el reporte.');
}

// 6. EXPORTAR DATOS
window.exportarDatos = async function() {
    console.log("Botón 'Exportar Datos' clickeado - Implementación REAL");
    
    // Mostrar modal de exportación
    const modalHTML = `
        <div class="modal fade" id="modalExportacion" tabindex="-1">
            <div class="modal-dialog">
                <div class="modal-content">
                    <div class="modal-header">
                        <h5 class="modal-title">Exportar Datos</h5>
                        <button type="button" class="btn-close" data-bs-dismiss="modal"></button>
                    </div>
                    <div class="modal-body">
                        <div class="mb-3">
                            <label class="form-label">Seleccionar Tipo de Exportación</label>
                            <select class="form-control" id="tipoExportacion">
                                <option value="prestamos">Préstamos</option>
                                <option value="computadoras">Computadoras</option>
                                <option value="estudiantes">Estudiantes</option>
                            </select>
                        </div>
                        
                        <div class="mb-3">
                            <label class="form-label">Formato</label>
                            <select class="form-control" id="formatoExportacion">
                                <option value="csv">CSV (Excel)</option>
                                <option value="json">JSON</option>
                                <option value="pdf">PDF</option>
                            </select>
                        </div>
                        
                        <div class="mb-3">
                            <label class="form-label">Rango de Fechas</label>
                            <div class="row">
                                <div class="col-md-6">
                                    <input type="date" class="form-control" id="fechaInicio" value="${new Date().toISOString().split('T')[0]}">
                                </div>
                                <div class="col-md-6">
                                    <input type="date" class="form-control" id="fechaFin" value="${new Date().toISOString().split('T')[0]}">
                                </div>
                            </div>
                        </div>
                    </div>
                    <div class="modal-footer">
                        <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Cancelar</button>
                        <button type="button" class="btn btn-primary" onclick="procesarExportacion()">
                            <i class="fas fa-download"></i> Exportar
                        </button>
                    </div>
                </div>
            </div>
        </div>
    `;
    
    document.body.insertAdjacentHTML('beforeend', modalHTML);
    const modal = new bootstrap.Modal(document.getElementById('modalExportacion'));
    modal.show();
    
    document.getElementById('modalExportacion').addEventListener('hidden.bs.modal', function() {
        this.remove();
    });
};

async function procesarExportacion() {
    const tipo = document.getElementById('tipoExportacion').value;
    const formato = document.getElementById('formatoExportacion').value;
    const fechaInicio = document.getElementById('fechaInicio').value;
    const fechaFin = document.getElementById('fechaFin').value;
    
    try {
        const response = await fetch(`${API_BASE_URL}/reportes/exportar?tipo=${tipo}&formato=${formato}&inicio=${fechaInicio}&fin=${fechaFin}`);
        const result = await response.json();
        
        if (result.success) {
            alert(`✅ ${result.message}\nTotal registros: ${result.total_registros}\n\nEsta función descargaría un archivo ${formato.toUpperCase()} con los datos.`);
        } else {
            alert('❌ Error: ' + result.message);
        }
    } catch (error) {
        console.error('Error:', error);
        alert('❌ Error al exportar los datos');
    }
    
    // Cerrar modal
    bootstrap.Modal.getInstance(document.getElementById('modalExportacion')).hide();
}

// 7. GESTIONAR USUARIOS
window.gestionarUsuarios = async function() {
    console.log("Botón 'Gestionar Usuarios' clickeado - Implementación REAL");
    
    try {
        const response = await fetch(`${API_BASE_URL}/admin/usuarios`);
        const result = await response.json();
        
        if (result.success) {
            const pageContainer = document.getElementById('page-container');
            
            pageContainer.innerHTML = `
                <div class="page-content active">
                    <div class="d-flex justify-content-between align-items-center mb-4">
                        <h2>Gestión de Usuarios</h2>
                        <div>
                            <button class="btn btn-success" onclick="mostrarModalCrearUsuario()">
                                <i class="fas fa-plus"></i> Nuevo Usuario
                            </button>
                        </div>
                    </div>
                    
                    <div class="card">
                        <div class="card-body">
                            <table class="table table-striped">
                                <thead>
                                    <tr>
                                        <th>ID</th>
                                        <th>Nombre</th>
                                        <th>Email</th>
                                        <th>Tipo</th>
                                        <th>Estado</th>
                                        <th>Fecha Creación</th>
                                        <th>Último Acceso</th>
                                        <th>Acciones</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    ${result.usuarios.map(usuario => `
                                        <tr>
                                            <td>${usuario.id}</td>
                                            <td>${usuario.nombre}</td>
                                            <td>${usuario.email}</td>
                                            <td><span class="badge ${usuario.tipo_usuario === 'admin' ? 'bg-danger' : 
                                                                     usuario.tipo_usuario === 'encargado' ? 'bg-primary' : 
                                                                     'bg-success'}">
                                                    ${usuario.tipo_usuario}
                                                </span>
                                            </td>
                                            <td><span class="badge ${usuario.estado === 'activo' ? 'bg-success' : 'bg-secondary'}">
                                                    ${usuario.estado}
                                                </span>
                                            </td>
                                            <td>${usuario.fecha_creacion ? new Date(usuario.fecha_creacion).toLocaleDateString() : 'N/A'}</td>
                                            <td>${usuario.fecha_ultimo_acceso ? new Date(usuario.fecha_ultimo_acceso).toLocaleDateString() : 'N/A'}</td>
                                            <td>
                                                <button class="btn btn-sm btn-warning" onclick="cambiarEstadoUsuario(${usuario.id}, '${usuario.estado}')">
                                                    ${usuario.estado === 'activo' ? 'Desactivar' : 'Activar'}
                                                </button>
                                            </td>
                                        </tr>
                                    `).join('')}
                                </tbody>
                            </table>
                        </div>
                    </div>
                </div>
            `;
        } else {
            alert('❌ Error: ' + result.message);
        }
    } catch (error) {
        console.error('Error:', error);
        alert('❌ Error al cargar usuarios');
    }
};

function mostrarModalCrearUsuario() {
    const modalHTML = `
        <div class="modal fade" id="modalCrearUsuario" tabindex="-1">
            <div class="modal-dialog">
                <div class="modal-content">
                    <div class="modal-header">
                        <h5 class="modal-title">Crear Nuevo Usuario</h5>
                        <button type="button" class="btn-close" data-bs-dismiss="modal"></button>
                    </div>
                    <div class="modal-body">
                        <form id="formCrearUsuario">
                            <div class="mb-3">
                                <label class="form-label">Nombre Completo *</label>
                                <input type="text" class="form-control" id="nombreUsuario" required>
                            </div>
                            <div class="mb-3">
                                <label class="form-label">Email *</label>
                                <input type="email" class="form-control" id="emailUsuario" required>
                            </div>
                            <div class="mb-3">
                                <label class="form-label">Contraseña *</label>
                                <input type="password" class="form-control" id="passwordUsuario" required>
                            </div>
                            <div class="mb-3">
                                <label class="form-label">Tipo de Usuario *</label>
                                <select class="form-control" id="tipoUsuario" required>
                                    <option value="estudiante">Estudiante</option>
                                    <option value="encargado">Encargado</option>
                                    <option value="admin">Administrador</option>
                                </select>
                            </div>
                        </form>
                    </div>
                    <div class="modal-footer">
                        <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Cancelar</button>
                        <button type="button" class="btn btn-primary" onclick="crearNuevoUsuario()">Crear Usuario</button>
                    </div>
                </div>
            </div>
        </div>
    `;
    
    document.body.insertAdjacentHTML('beforeend', modalHTML);
    const modal = new bootstrap.Modal(document.getElementById('modalCrearUsuario'));
    modal.show();
}

async function crearNuevoUsuario() {
    try {
        const data = {
            nombre: document.getElementById('nombreUsuario').value,
            email: document.getElementById('emailUsuario').value,
            password: document.getElementById('passwordUsuario').value,
            tipo_usuario: document.getElementById('tipoUsuario').value
        };
        
        const response = await fetch(`${API_BASE_URL}/admin/usuarios/crear`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(data)
        });
        
        const result = await response.json();
        
        if (result.success) {
            alert('✅ ' + result.message);
            bootstrap.Modal.getInstance(document.getElementById('modalCrearUsuario')).hide();
            // Recargar lista de usuarios
            window.gestionarUsuarios();
        } else {
            alert('❌ Error: ' + result.message);
        }
    } catch (error) {
        console.error('Error:', error);
        alert('❌ Error al crear usuario');
    }
}

async function cambiarEstadoUsuario(userId, estadoActual) {
    const nuevoEstado = estadoActual === 'activo' ? 'inactivo' : 'activo';
    const confirmar = confirm(`¿Está seguro de ${nuevoEstado === 'activo' ? 'activar' : 'desactivar'} este usuario?`);
    
    if (!confirmar) return;
    
    try {
        const response = await fetch(`${API_BASE_URL}/admin/usuarios/${userId}/estado`, {
            method: 'PUT',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ estado: nuevoEstado })
        });
        
        const result = await response.json();
        
        if (result.success) {
            alert('✅ ' + result.message);
            // Recargar lista de usuarios
            window.gestionarUsuarios();
        } else {
            alert('❌ Error: ' + result.message);
        }
    } catch (error) {
        console.error('Error:', error);
        alert('❌ Error al cambiar estado del usuario');
    }
}

// 8. CONFIGURAR SISTEMA
window.configurarSistema = async function() {
    console.log("Botón 'Configurar Sistema' clickeado - Implementación REAL");
    
    try {
        // Obtener configuración actual
        const response = await fetch(`${API_BASE_URL}/admin/configuracion`);
        const result = await response.json();
        
        if (result.success) {
            const config = result.configuracion;
            
            const pageContainer = document.getElementById('page-container');
            pageContainer.innerHTML = `
                <div class="page-content active">
                    <h2>Configuración del Sistema</h2>
                    
                    <div class="card">
                        <div class="card-body">
                            <form id="formConfiguracion">
                                <div class="row">
                                    <div class="col-md-6 mb-3">
                                        <label class="form-label">Máximo horas por préstamo</label>
                                        <input type="number" class="form-control" id="maxHoras" 
                                               value="${config.max_horas_prestamo}" min="1" max="24">
                                    </div>
                                    <div class="col-md-6 mb-3">
                                        <label class="form-label">Máximo préstamos simultáneos</label>
                                        <input type="number" class="form-control" id="maxSimultaneos" 
                                               value="${config.max_prestamos_simultaneos}" min="1" max="5">
                                    </div>
                                </div>
                                
                                <div class="row">
                                    <div class="col-md-6 mb-3">
                                        <label class="form-label">Horario de inicio</label>
                                        <input type="time" class="form-control" id="horarioInicio" 
                                               value="${config.horario_inicio}">
                                    </div>
                                    <div class="col-md-6 mb-3">
                                        <label class="form-label">Horario de fin</label>
                                        <input type="time" class="form-control" id="horarioFin" 
                                               value="${config.horario_fin}">
                                    </div>
                                </div>
                                
                                <div class="row">
                                    <div class="col-md-6 mb-3">
                                        <label class="form-label">Días para devolución</label>
                                        <input type="number" class="form-control" id="diasDevolucion" 
                                               value="${config.dias_para_devolucion}" min="1" max="7">
                                    </div>
                                    <div class="col-md-6 mb-3">
                                        <div class="form-check mt-4">
                                            <input type="checkbox" class="form-check-input" id="notificarVencimientos" 
                                                   ${config.notificar_vencimientos ? 'checked' : ''}>
                                            <label class="form-check-label">Notificar vencimientos por email</label>
                                        </div>
                                    </div>
                                </div>
                                
                                <div class="mt-4">
                                    <button type="button" class="btn btn-primary" onclick="guardarConfiguracion()">
                                        <i class="fas fa-save"></i> Guardar Configuración
                                    </button>
                                    <button type="button" class="btn btn-secondary" onclick="loadAdminPage()">
                                        Cancelar
                                    </button>
                                </div>
                            </form>
                        </div>
                    </div>
                </div>
            `;
        }
    } catch (error) {
        console.error('Error:', error);
        alert('❌ Error al cargar configuración');
    }
};

async function guardarConfiguracion() {
    try {
        const config = {
            max_horas_prestamo: document.getElementById('maxHoras').value,
            max_prestamos_simultaneos: document.getElementById('maxSimultaneos').value,
            horario_inicio: document.getElementById('horarioInicio').value,
            horario_fin: document.getElementById('horarioFin').value,
            dias_para_devolucion: document.getElementById('diasDevolucion').value,
            notificar_vencimientos: document.getElementById('notificarVencimientos').checked
        };
        
        const response = await fetch(`${API_BASE_URL}/admin/configuracion`, {
            method: 'PUT',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(config)
        });
        
        const result = await response.json();
        
        if (result.success) {
            alert('✅ ' + result.message);
        } else {
            alert('❌ Error: ' + result.message);
        }
    } catch (error) {
        console.error('Error:', error);
        alert('❌ Error al guardar configuración');
    }
}

// 9. REALIZAR BACKUP
window.realizarBackup = async function() {
    console.log("Botón 'Realizar Backup' clickeado - Implementación REAL");
    
    const confirmar = confirm("¿Está seguro de realizar un backup de la base de datos?\nEsta operación puede tardar varios minutos.");
    if (!confirmar) return;
    
    try {
        const response = await fetch(`${API_BASE_URL}/admin/backup`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            }
        });
        
        const result = await response.json();
        
        if (result.success) {
            alert(`✅ ${result.message}\nArchivo generado: ${result.archivo || 'backup.zip'}`);
        } else {
            alert('❌ Error: ' + result.message);
        }
    } catch (error) {
        console.error('Error:', error);
        alert('❌ Error al realizar el backup. Verifica que el servidor esté ejecutándose.');
    }
};



// ====================
// FUNCIONES AUXILIARES EXISTENTES 
// ====================

function isValidEmail(email) {
    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return emailPattern.test(email);
}

function getEstadoBadgeClass(estado) {
    const classes = {
        'Activo': 'bg-success',
        'Pendiente': 'bg-warning',
        'Rechazado': 'bg-danger',
        'Finalizado': 'bg-secondary',
        'Devuelto': 'bg-info',
        'No Devuelto': 'bg-danger'
    };
    return classes[estado] || 'bg-secondary';
}

function showError(message) {
    // Limpiar errores anteriores
    const existingError = document.querySelector('.error-message');
    if (existingError) {
        existingError.remove();
    }
    
    // Crear nuevo mensaje de error
    const errorDiv = document.createElement('div');
    errorDiv.className = 'error-message';
    errorDiv.innerHTML = `
        <div style="background: #e74c3c; color: white; padding: 12px; border-radius: 6px; margin-bottom: 15px; text-align: center; font-size: 14px;">
            <strong>Error:</strong> ${message}
        </div>
    `;
    
    // Insertar al inicio del formulario
    if (loginForm) {
        loginForm.insertBefore(errorDiv, loginForm.firstChild);
    }
    console.log("Error mostrado:", message);
}

async function testBackendConnection() {
    try {
        console.log("Probando conexión con backend...");
        const response = await fetch(`${API_BASE_URL}/test`);
        const data = await response.json();
        console.log("Test backend:", data);
        
        if (data.success) {
            console.log("✓ Backend conectado correctamente");
        } else {
            console.warn("⚠ Backend reporta problemas");
        }
    } catch (error) {
        console.error("✗ No se puede conectar al backend:", error);
    }
}

function startSlideshow() {
    console.log("Iniciando carrusel de imágenes...");
    let slideIndex = 0;
    const slides = document.getElementsByClassName("mySlides");
    
    if (slides.length === 0) {
        console.log("No se encontraron imágenes para el carrusel");
        return;
    }
    
    function showSlides() {
        for (let i = 0; i < slides.length; i++) {
            slides[i].style.display = "none";
        }
        
        slideIndex++;
        if (slideIndex > slides.length) {
            slideIndex = 1;
        }
        
        if (slides[slideIndex - 1]) {
            slides[slideIndex - 1].style.display = "block";
        }
        
        setTimeout(showSlides, 5000);
    }
    
    showSlides();
    console.log("✓ Carrusel iniciado");
}