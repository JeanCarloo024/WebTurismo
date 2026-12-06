export function t(key, fallback = key) {
    const translated = window.WayPathI18n?.t(key);
    return translated && translated !== key ? translated : fallback;
}

export function localDateIso(date = new Date()) {
    const offset = date.getTimezoneOffset() * 60000;
    return new Date(date.getTime() - offset).toISOString().slice(0, 10);
}

export function previousDateIso(date = new Date()) {
    const previous = new Date(date);
    previous.setDate(previous.getDate() - 1);
    return localDateIso(previous);
}

export function isValidPastDate(value, today = localDateIso()) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value || "") || value >= today) return false;
    const [year, month, day] = value.split("-").map(Number);
    const date = new Date(Date.UTC(year, month - 1, day));
    return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

// Mismas reglas que PasajeroReglas.cs en el backend.
export const MAX_PASSENGER_AGE = 120;

export function minBirthDateIso(today = new Date()) {
    const min = new Date(today);
    min.setFullYear(min.getFullYear() - MAX_PASSENGER_AGE);
    return localDateIso(min);
}

export function isValidBirthDate(value, today = localDateIso()) {
    return isValidPastDate(value, today) && value >= minBirthDateIso(new Date(`${today}T00:00:00`));
}

export function ageOn(birthIso, referenceIso = localDateIso()) {
    const [by, bm, bd] = birthIso.split("-").map(Number);
    const [ry, rm, rd] = referenceIso.split("-").map(Number);
    let age = ry - by;
    if (rm < bm || (rm === bm && rd < bd)) age--;
    return age;
}

export function passengerCategoryFor(birthIso, referenceIso = localDateIso()) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(birthIso || "")) return null;
    const age = ageOn(birthIso, referenceIso);
    if (age < 2) return "INFANTE";
    if (age < 12) return "NINO";
    if (age >= 65) return "ADULTO_MAYOR";
    return "ADULTO";
}

export function safeInternalReturnUrl(value, appUrl) {
    if (!value || !value.startsWith("/") || value.startsWith("//")) return "";
    try {
        const candidate = new URL(value, location.origin);
        const root = new URL(appUrl());
        return candidate.origin === location.origin && candidate.pathname.startsWith(root.pathname)
            ? `${candidate.pathname}${candidate.search}${candidate.hash}` : "";
    } catch { return ""; }
}

export function errorMessageWithTrace(error, fallback) {
    const message = error?.message || fallback;
    return error?.traceId ? `${message} ${t("errors.trace", "Código de diagnóstico")}: ${error.traceId}` : message;
}
