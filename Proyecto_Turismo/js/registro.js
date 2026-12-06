import { api, appPath, appUrl } from "./api.js";
const form = document.getElementById("registerForm");
const message = document.getElementById("authMessage");
const password = document.getElementById("password");
const confirmPassword = document.getElementById("confirmPassword");
const strength = document.getElementById("passwordStrength");
const params = new URLSearchParams(location.search);
const requestedReturn = safeReturnUrl(params.get("returnUrl"));
const t = (key, fallback) => {
    const translated = window.WayPathI18n?.t(key);
    return translated && translated !== key ? translated : fallback;
};

password?.addEventListener("input", renderPasswordStrength);
confirmPassword?.addEventListener("input", validatePasswordMatch);

form.addEventListener("submit", async event => {
    event.preventDefault();
    validatePasswordMatch();
    if (!isStrongPassword(password.value)) {
        message.textContent = t("register.passwordError", "Usa al menos 8 caracteres.");
        return;
    }
    if (!form.reportValidity()) return;
    const button = form.querySelector('button[type="submit"]');
    button.disabled = true;
    message.textContent = t("register.creating", "Creando cuenta...");
    try {
        await api("/api/auth/register", { method: "POST", body: {
            nombre: document.getElementById("name").value.trim(),
            email: document.getElementById("email").value.trim(),
            password: document.getElementById("password").value
        } });
        form.reset();
        const suffix = requestedReturn ? `&returnUrl=${encodeURIComponent(requestedReturn)}` : "";
        location.assign(`${appPath("login.html")}?registered=1${suffix}`);
    } catch (error) { message.textContent = error.message; }
    finally { button.disabled = false; }
});

function renderPasswordStrength() {
    const score = passwordScore(password.value);
    strength?.classList.toggle("strong", score === 3);
    strength?.classList.toggle("medium", score === 2);
    strength?.classList.toggle("weak", score < 2);
    const label = score === 3
        ? t("register.strength.strong", "Contraseña segura")
        : score === 2
            ? t("register.strength.medium", "Contraseña aceptable")
            : t("register.strength.weak", "Contraseña débil");
    const bar = strength?.querySelector("span");
    const text = strength?.querySelector("small");
    if (bar) bar.style.width = `${Math.max(25, score * 33)}%`;
    if (text) text.textContent = `${label}. ${t("register.passwordRule", "Usa al menos 8 caracteres.")}`;
}

function validatePasswordMatch() {
    if (!confirmPassword) return;
    confirmPassword.setCustomValidity(password.value === confirmPassword.value ? "" : t("register.passwordMismatch", "Las contraseñas no coinciden."));
}

function passwordScore(value) {
    let score = 0;
    if (value.length >= 8) score += 1;
    if (value.length >= 12) score += 1;
    if (new Set(value).size >= 6) score += 1;
    return score;
}

function isStrongPassword(value) {
    return value.length >= 8;
}

function safeReturnUrl(value) {
    if (!value) return "";
    if (!value.startsWith("/") || value.startsWith("//")) return "";
    const candidate = new URL(value, location.origin);
    const appRoot = new URL(appUrl());
    return candidate.origin === location.origin && candidate.pathname.startsWith(appRoot.pathname)
        ? `${candidate.pathname}${candidate.search}${candidate.hash}`
        : "";
}
