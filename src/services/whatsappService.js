
export function whatsappLink(visit, message = "") {
  let phone = String(
    visit.mobile || visit.customers?.mobile || ""
  ).replace(/\D/g, "");

  if (phone.length === 10) {
    phone = "91" + phone;
  }

  if (!/^91\d{10}$/.test(phone)) {
    return null;
  }

  return `https://web.whatsapp.com/send?phone=${phone}&text=${encodeURIComponent(message)}`;
}

export function openWhatsAppWithMessage(visit, message) {
  const text = String(message || "").trim();
  const url = whatsappLink(visit, text);

  if (!url) {
    alert("Invalid customer mobile number.");
    return;
  }

  if (!text) {
    alert("Confirmation message is empty.");
    return;
  }

  if (navigator.clipboard?.writeText) {
    navigator.clipboard.writeText(text).catch(() => {
      console.warn("Unable to copy message.");
    });
  }

  window.open(url, "_blank", "noopener,noreferrer");
}
