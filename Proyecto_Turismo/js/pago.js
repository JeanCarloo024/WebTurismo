import { api, appUrl } from "./api.js";
import { errorMessageWithTrace, t } from "./frontend-utils.js";
import { getDestinationImage } from "./destination-images.js";

document.addEventListener("DOMContentLoaded", initCheckout);

let currentDetail = null;
let availableMethods = [];
let selectedMethod = null;

async function initCheckout() {
    try {
        const [mine, destinations, methods] = await Promise.all([
            api("/api/reservas/me"),
            api("/api/catalogo/destinos"),
            api("/api/pagos/metodos")
        ]);

        availableMethods = (methods || []).filter(
            m => String(m.codigo || "").toUpperCase() !== "EFECTIVO"
        );

        const storedId = Number(localStorage.getItem("wp_reserva_id") || 0);
        const pending = mine.find(r => Number(r.reservaId) === storedId && r.estado === "PENDIENTE_PAGO")
            || mine.find(r => r.estado === "PENDIENTE_PAGO");

        if (!pending) {
            return showError("No tienes reservas pendientes de pago en este momento.");
        }

        currentDetail = await api(`/api/reservas/me/${pending.reservaId}`);
        localStorage.setItem("wp_reserva_id", currentDetail.reservaId);

        text("sumDestino", currentDetail.destino);
        text("sumFecha", formatRange(currentDetail.fechaInicio, currentDetail.fechaFin));
        text("sumTotal", money(currentDetail.total));
        const image = document.getElementById("sumImg");
        image.src = getDestinationImage({ destino: currentDetail.destino }, destinations);
        image.alt = currentDetail.destino;

        if (!availableMethods.length) {
            return showError("No hay métodos de pago digitales habilitados en la base de datos.");
        }

        selectedMethod = availableMethods[0];
        renderGateway();
    } catch (error) {
        showError(errorMessageWithTrace(error, t("payment.errors.load", "No se pudo cargar la reserva.")));
    }
}

function renderGateway() {
    const panel = document.querySelector(".payment-unavailable");
    if (!panel) return;

    panel.style.cssText = "display:block;width:100%;max-width:100%;text-align:left;";
    panel.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:6px;width:100%;">
            <span style="font-size:.78rem;font-weight:700;letter-spacing:.05em;text-transform:uppercase;color:#f97316;">
                <i class="fa-solid fa-shield-halved"></i> Pasarela de Pago Segura
            </span>
            <span style="font-size:.82rem;color:#64748b;">Orden vinculada: <strong>${esc(currentDetail.codigoReserva)}</strong></span>
        </div>
        <h2 style="margin:0 0 4px;font-size:1.35rem;color:#0b2a4a;">Elige cómo deseas pagar</h2>
        <p style="margin:0 0 16px;font-size:.9rem;color:#475569;">Selecciona un medio digital, completa los datos y confirma tu compra.</p>

        <div id="methodTabs" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:10px;width:100%;margin-bottom:20px;"></div>

        <form id="gatewayForm" style="display:block;width:100%;" novalidate>
            <div id="methodFieldsHost" style="width:100%;"></div>

            <div id="pagoFeedback" style="margin-top:14px;width:100%;"></div>

            <button id="btnConfirmarPago" type="submit" class="wp-btn wp-btn-primary" style="width:100%;margin-top:16px;justify-content:center;padding:14px;font-size:1rem;">
                <i class="fa-solid fa-lock"></i> Pagar ${money(currentDetail.total)}
            </button>
        </form>
    `;

    renderMethodTabs();
    renderMethodFields();
    document.getElementById("gatewayForm").addEventListener("submit", handlePaymentSubmit);
}

function renderMethodTabs() {
    const host = document.getElementById("methodTabs");
    host.innerHTML = availableMethods.map(m => {
        const active = m.metodoPagoId === selectedMethod.metodoPagoId;
        const icon = methodIcon(m.codigo);
        return `
            <button type="button" data-method-id="${m.metodoPagoId}"
                style="display:flex;align-items:center;justify-content:center;gap:8px;width:100%;padding:12px 14px;border-radius:12px;cursor:pointer;font-weight:700;font-size:.85rem;transition:all .15s;
                border:2px solid ${active ? "#f97316" : "#e2e8f0"};
                background:${active ? "#fff7ed" : "#ffffff"};
                color:${active ? "#c2410c" : "#1e293b"};">
                <i class="${icon}" style="font-size:1.15rem;color:${active ? "#f97316" : "#64748b"};"></i>
                <span>${esc(m.nombre)}</span>
            </button>
        `;
    }).join("");

    host.querySelectorAll("button[data-method-id]").forEach(btn => {
        btn.addEventListener("click", () => {
            const id = Number(btn.dataset.methodId);
            selectedMethod = availableMethods.find(m => m.metodoPagoId === id) || availableMethods[0];
            document.getElementById("pagoFeedback").replaceChildren();
            renderMethodTabs();
            renderMethodFields();
        });
    });
}

function renderMethodFields() {
    const host = document.getElementById("methodFieldsHost");
    const code = String(selectedMethod.codigo || "").toUpperCase();

    if (code.includes("TARJETA")) {
        const isDebit = code.includes("DEBITO");
        host.innerHTML = `
            <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:18px;align-items:center;width:100%;">
                <div style="background:linear-gradient(135deg,#0b2a4a,#1e3a8a);color:#fff;border-radius:14px;padding:20px;box-shadow:0 8px 20px rgba(11,42,74,.18);min-height:172px;display:flex;flex-direction:column;justify-content:space-between;">
                    <div style="display:flex;justify-content:space-between;align-items:center;">
                        <span style="font-size:.74rem;letter-spacing:.08em;text-transform:uppercase;opacity:.85;">${isDebit ? "Tarjeta de Débito" : "Tarjeta de Crédito"}</span>
                        <span id="cardBrandBadge" style="font-weight:800;font-size:.95rem;"><i class="fa-brands fa-cc-visa"></i> VISA</span>
                    </div>
                    <div id="cardPreviewNumber" style="font-family:monospace;font-size:1.15rem;letter-spacing:.12em;margin:16px 0;">•••• •••• •••• ••••</div>
                    <div style="display:flex;justify-content:space-between;font-size:.76rem;text-transform:uppercase;opacity:.9;gap:10px;">
                        <div style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;"><span style="display:block;font-size:.64rem;opacity:.7;">Titular</span><strong id="cardPreviewName">NOMBRE DEL TITULAR</strong></div>
                        <div style="flex-shrink:0;"><span style="display:block;font-size:.64rem;opacity:.7;">Vence</span><strong id="cardPreviewExp">MM/AA</strong></div>
                    </div>
                </div>

                <div style="display:grid;gap:11px;width:100%;">
                    <div>
                        <label for="cardNumber" style="display:block;font-size:.83rem;font-weight:600;margin-bottom:4px;">Número de tarjeta</label>
                        <input id="cardNumber" class="wp-input" style="width:100%;" type="text" inputmode="numeric" maxlength="19" placeholder="4557 8801 2345 6789" required>
                    </div>
                    <div>
                        <label for="cardHolder" style="display:block;font-size:.83rem;font-weight:600;margin-bottom:4px;">Nombre y apellido del titular</label>
                        <input id="cardHolder" class="wp-input" style="width:100%;" type="text" maxlength="80" placeholder="Como figura en la tarjeta" required>
                    </div>
                    <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
                        <div>
                            <label for="cardExpiry" style="display:block;font-size:.83rem;font-weight:600;margin-bottom:4px;">Vencimiento (MM/AA)</label>
                            <input id="cardExpiry" class="wp-input" style="width:100%;" type="text" inputmode="numeric" maxlength="5" placeholder="08/29" required>
                        </div>
                        <div>
                            <label for="cardCvv" style="display:block;font-size:.83rem;font-weight:600;margin-bottom:4px;">Código CVV</label>
                            <input id="cardCvv" class="wp-input" style="width:100%;" type="password" inputmode="numeric" maxlength="4" placeholder="123" required>
                        </div>
                    </div>
                </div>
            </div>
        `;
        bindCardPreview();
        return;
    }

    if (code === "YAPE" || code === "PLIN") {
        const brandColor = code === "YAPE" ? "#742284" : "#00bfa5";
        host.innerHTML = `
            <div style="display:flex;gap:16px;align-items:center;flex-wrap:wrap;padding:16px;border-radius:12px;border:1px solid #e2e8f0;background:#fafafa;margin-bottom:14px;width:100%;">
                <div style="width:96px;height:96px;border-radius:10px;background:#fff;border:2px solid ${brandColor};display:grid;place-items:center;flex-shrink:0;">
                    <i class="fa-solid fa-qrcode" style="font-size:3.8rem;color:${brandColor};"></i>
                </div>
                <div style="flex:1;min-width:200px;">
                    <span style="display:inline-block;padding:3px 9px;border-radius:999px;background:${brandColor};color:#fff;font-size:.75rem;font-weight:700;margin-bottom:6px;">
                        Pago instantáneo ${esc(selectedMethod.nombre)}
                    </span>
                    <p style="margin:0 0 4px;font-size:.88rem;color:#1e293b;">Escanea el QR o transfiere al número <strong>987 654 321</strong> (WayPath Turismo S.A.C.).</p>
                    <p style="margin:0;font-size:.84rem;color:#64748b;">Monto exacto: <strong style="color:#0b2a4a;">${money(currentDetail.total)}</strong></p>
                </div>
            </div>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;width:100%;">
                <div>
                    <label for="walletPhone" style="display:block;font-size:.84rem;font-weight:600;margin-bottom:4px;">Tu celular ${esc(selectedMethod.nombre)}</label>
                    <input id="walletPhone" class="wp-input" style="width:100%;" type="tel" inputmode="numeric" maxlength="9" placeholder="999888777" required>
                </div>
                <div>
                    <label for="walletCode" style="display:block;font-size:.84rem;font-weight:600;margin-bottom:4px;">Código de aprobación (6 dígitos)</label>
                    <input id="walletCode" class="wp-input" style="width:100%;" type="text" inputmode="numeric" maxlength="6" placeholder="482910" required>
                </div>
            </div>
        `;
        return;
    }

    host.innerHTML = `
        <div style="padding:14px 16px;border-radius:12px;border:1px solid #cbd5e1;background:#f8fafc;margin-bottom:14px;font-size:.86rem;color:#1e293b;width:100%;">
            <strong style="display:block;margin-bottom:6px;color:#0b2a4a;"><i class="fa-solid fa-building-columns"></i> Cuentas recaudadoras WayPath Perú S.A.C.</strong>
            <div>• <strong>BCP Soles:</strong> 191-2849102-0-45 · <strong>CCI:</strong> 002-191-002849102045-52</div>
            <div>• <strong>Interbank Soles:</strong> 200-3004819201 · <strong>CCI:</strong> 003-200-003004819201-38</div>
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;width:100%;">
            <div>
                <label for="bankOrigin" style="display:block;font-size:.84rem;font-weight:600;margin-bottom:4px;">Banco de origen</label>
                <select id="bankOrigin" class="wp-select" style="width:100%;">
                    <option value="BCP">BCP</option>
                    <option value="Interbank">Interbank</option>
                    <option value="BBVA">BBVA</option>
                    <option value="Scotiabank">Scotiabank</option>
                </select>
            </div>
            <div>
                <label for="transferOpNumber" style="display:block;font-size:.84rem;font-weight:600;margin-bottom:4px;">N.° de operación / constancia</label>
                <input id="transferOpNumber" class="wp-input" style="width:100%;" type="text" inputmode="numeric" maxlength="12" placeholder="00491827" required>
            </div>
        </div>
    `;
}

function bindCardPreview() {
    const numInput = document.getElementById("cardNumber");
    const nameInput = document.getElementById("cardHolder");
    const expInput = document.getElementById("cardExpiry");

    numInput?.addEventListener("input", () => {
        const digits = numInput.value.replace(/\D/g, "").slice(0, 16);
        numInput.value = digits.replace(/(.{4})/g, "$1 ").trim();
        document.getElementById("cardPreviewNumber").textContent =
            (digits.padEnd(16, "•")).replace(/(.{4})/g, "$1 ").trim();
        const badge = document.getElementById("cardBrandBadge");
        badge.innerHTML = digits.startsWith("5")
            ? `<i class="fa-brands fa-cc-mastercard"></i> MASTERCARD`
            : `<i class="fa-brands fa-cc-visa"></i> VISA`;
    });

    nameInput?.addEventListener("input", () => {
        document.getElementById("cardPreviewName").textContent =
            nameInput.value.trim().toUpperCase() || "NOMBRE DEL TITULAR";
    });

    expInput?.addEventListener("input", () => {
        const digits = expInput.value.replace(/\D/g, "").slice(0, 4);
        expInput.value = digits.length > 2 ? `${digits.slice(0, 2)}/${digits.slice(2)}` : digits;
        document.getElementById("cardPreviewExp").textContent = expInput.value || "MM/AA";
    });
}

function validateAndDescribePayment() {
    const code = String(selectedMethod.codigo || "").toUpperCase();
    if (code.includes("TARJETA")) {
        const digits = document.getElementById("cardNumber").value.replace(/\D/g, "");
        const holder = document.getElementById("cardHolder").value.trim();
        const expiry = document.getElementById("cardExpiry").value.trim();
        const cvv = document.getElementById("cardCvv").value.replace(/\D/g, "");
        if (digits.length < 15) throw new Error("Ingresa un número de tarjeta válido de 16 dígitos.");
        if (holder.length < 3) throw new Error("Ingresa el nombre del titular de la tarjeta.");
        if (!/^(0[1-9]|1[0-2])\/\d{2}$/.test(expiry)) throw new Error("Ingresa una fecha de vencimiento válida (MM/AA).");
        if (cvv.length < 3) throw new Error("Ingresa el código de seguridad CVV (3 o 4 dígitos).");
        return `${selectedMethod.nombre} terminada en ${digits.slice(-4)} (${holder})`;
    }
    if (code === "YAPE" || code === "PLIN") {
        const phone = document.getElementById("walletPhone").value.replace(/\D/g, "");
        const opCode = document.getElementById("walletCode").value.replace(/\D/g, "");
        if (!/^9\d{8}$/.test(phone)) throw new Error("Ingresa un número de celular válido de 9 dígitos que empiece con 9.");
        if (opCode.length < 4) throw new Error("Ingresa el código de aprobación de la operación.");
        return `${selectedMethod.nombre} · Cel: ${phone} · Código Op: ${opCode}`;
    }
    const bank = document.getElementById("bankOrigin").value;
    const op = document.getElementById("transferOpNumber").value.trim();
    if (op.length < 4) throw new Error("Ingresa el número de operación de la transferencia.");
    return `Transferencia ${bank} · Constancia N.° ${op}`;
}

async function handlePaymentSubmit(event) {
    event.preventDefault();
    const feedback = document.getElementById("pagoFeedback");
    feedback.replaceChildren();

    let paymentSummary;
    try {
        paymentSummary = validateAndDescribePayment();
    } catch (validationError) {
        showInlineFeedback(validationError.message, "danger");
        return;
    }

    const button = document.getElementById("btnConfirmarPago");
    button.disabled = true;
    button.innerHTML = `<i class="fa-solid fa-spinner fa-spin"></i> Procesando pago...`;

    try {
        await new Promise(resolve => setTimeout(resolve, 900));

        const orden = await api("/api/pagos/ordenes", {
            method: "POST",
            body: { reservaId: Number(currentDetail.reservaId) }
        });

        button.innerHTML = `<i class="fa-solid fa-spinner fa-spin"></i> Verificando autorización...`;
        await new Promise(resolve => setTimeout(resolve, 700));

        const pago = await api("/api/pagos/intentos", {
            method: "POST",
            body: {
                ordenPagoId: Number(orden.ordenPagoId),
                metodoPagoId: Number(selectedMethod.metodoPagoId),
                resultadoSimulado: "APROBADO",
                mensaje: paymentSummary
            }
        });

        localStorage.removeItem("wp_reserva_id");
        if (window.Swal) {
            await Swal.fire({
                title: "¡Pago aprobado!",
                html: `Transacción <strong>${esc(pago.codigoTransaccion || orden.codigoOrden)}</strong> confirmada.<br>Se ha emitido tu compra y tus tickets.`,
                icon: "success",
                confirmButtonColor: "#f97316",
                confirmButtonText: "Ver mis compras"
            });
        }
        location.href = appUrl("compras.html");
    } catch (error) {
        button.disabled = false;
        button.innerHTML = `<i class="fa-solid fa-lock"></i> Pagar ${money(currentDetail.total)}`;
        showInlineFeedback(errorMessageWithTrace(error, "No se pudo procesar el pago."), "danger");
    }
}

function methodIcon(codigo) {
    const c = String(codigo || "").toUpperCase();
    if (c.includes("TARJETA")) return "fa-regular fa-credit-card";
    if (c === "YAPE" || c === "PLIN") return "fa-solid fa-qrcode";
    return "fa-solid fa-building-columns";
}

function showInlineFeedback(message, type = "danger") {
    const feedback = document.getElementById("pagoFeedback");
    if (!feedback) return;
    const alert = document.createElement("div");
    alert.className = `wp-alert wp-alert-${type}`;
    alert.textContent = message;
    feedback.replaceChildren(alert);
}

function showError(message) {
    const panel = document.querySelector(".payment-unavailable");
    if (!panel) return;
    const alert = document.createElement("div");
    alert.className = "wp-alert wp-alert-danger";
    alert.setAttribute("role", "alert");
    alert.textContent = message;
    panel.prepend(alert);
}

function formatRange(start, end) {
    const locale = document.documentElement.lang || "es-PE";
    const formatter = new Intl.DateTimeFormat(locale, { dateStyle: "medium" });
    return `${formatter.format(new Date(`${start}T00:00:00`))} – ${formatter.format(new Date(`${end}T00:00:00`))}`;
}

function money(value) {
    return Number(value || 0).toLocaleString(document.documentElement.lang || "es-PE", { style: "currency", currency: "PEN" });
}

function text(id, value) {
    const node = document.getElementById(id);
    if (node) node.textContent = value;
}

function esc(value) {
    return String(value ?? "").replace(/[&<>"']/g, ch => ({
        "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;"
    }[ch]));
}