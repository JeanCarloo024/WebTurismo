import { api, appPath, appUrl, broadcastAuthChange } from "./api.js";
import { safeInternalReturnUrl, t } from "./frontend-utils.js";
const form = document.getElementById("loginForm");
const message = document.getElementById("authMessage");
const params = new URLSearchParams(location.search);
// Solo se vuelve a una página protegida si viene en la URL del login; un valor viejo guardado
// en el navegador hacía que cualquier inicio de sesión terminara en Reserva.
localStorage.removeItem("wp_auth_return_url");
const requestedReturn = safeInternalReturnUrl(params.get("returnUrl"), appUrl);
const registerLink = document.getElementById("registerFromLogin");
if (registerLink && requestedReturn) registerLink.href = `registro.html?returnUrl=${encodeURIComponent(requestedReturn)}`;
if (params.get("registered") === "1")
    message.textContent = t("login.registered", "Cuenta creada. Inicia sesión para continuar.");
form.addEventListener("submit", async event => {
    event.preventDefault();
    if (!form.reportValidity()) return;
    const button = form.querySelector('button[type="submit"]');
    button.disabled = true;
    message.textContent = t("login.verifying", "Verificando...");
    try {
        await api("/api/auth/login", { method: "POST", body: {
            email: document.getElementById("email").value.trim(),
            password: document.getElementById("password").value
        } });
        const user = await api("/api/auth/me");
        form.reset();
        broadcastAuthChange();
        const isAdministrator = (user.roles || []).some(role => String(role).toUpperCase() === "ADMINISTRADOR");
        const next = isAdministrator ? appPath("admin/index.html") : requestedReturn || appPath("index.html");
        location.assign(next);
    } catch (error) { message.textContent = error.message; }
    finally { button.disabled = false; }
});
document.querySelector(".forgot a").addEventListener("click", event => {
    event.preventDefault();
    message.textContent = t("login.recoveryUnavailable", "La recuperación de cuentas por correo aún no está disponible.");
});
