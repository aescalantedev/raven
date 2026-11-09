import {
  CheckCheck,
  ExternalLink,
  History,
  Send,
  Trash2,
} from "lucide-react";
import { useState } from "react";

interface NotificationItem {
  id: string;
  sender: string;
  role: string;
  timeAgo: string;
  message: string;
  type: "bot" | "whatsapp";
  link?: string;
}

const INITIAL_NOTIFICATIONS: NotificationItem[] = [
  {
    id: "notif-1",
    sender: "Grok Bot",
    role: "Asistente",
    timeAgo: "hace 13 min",
    message: "Repo de sincronización preparado con éxito en branch principal 🚀",
    type: "bot",
    link: "https://github.com/aescalantedev/raven",
  },
  {
    id: "notif-2",
    sender: "WhatsApp • Instinct",
    role: "",
    timeAgo: "hace 18 min",
    message: "Hie Raven 🪄 ¿probaste la latencia con Wi-Fi en el PC?",
    type: "whatsapp",
  },
];

export function MobileNotificationsWidget() {
  const [notifications, setNotifications] = useState<NotificationItem[]>(INITIAL_NOTIFICATIONS);
  const [replyText, setReplyText] = useState<string>("");
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 2500);
  };

  const handleSendReply = () => {
    if (!replyText.trim()) return;
    showToast(`✓ Respuesta enviada: "${replyText}"`);
    setReplyText("");
  };

  const handleDismiss = (id: string) => {
    setNotifications((prev) => prev.filter((n) => n.id !== id));
    showToast("Notificación descartada");
  };

  const handleClearAll = () => {
    setNotifications([]);
    showToast("Todas las notificaciones eliminadas");
  };

  return (
    <div className="relative w-full rounded-2xl bg-gradient-to-br from-raven-surface via-raven-surface/85 to-raven-elevated/60 border border-raven-border p-4 shadow-sm hover:border-raven-accent/30 transition-all flex flex-col justify-between">
      {/* Header */}
      <div className="flex items-center justify-between mb-2.5">
        <div className="flex items-center gap-2">
          <h3 className="text-[12.5px] font-bold text-raven-text">
            Notificaciones Móviles
          </h3>
          {notifications.length > 0 && (
            <span className="px-2 py-0.5 rounded-full bg-raven-error/20 text-raven-error border border-raven-error/30 text-[10px] font-bold">
              {notifications.length} nuevas
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 text-[11px] text-raven-muted">
          <button
            type="button"
            className="flex items-center gap-1 hover:text-raven-text transition-colors cursor-pointer"
          >
            <History className="w-3 h-3" />
            <span>Historial</span>
          </button>
          <span className="opacity-30">•</span>
          <button
            type="button"
            onClick={handleClearAll}
            className="flex items-center gap-1 hover:text-raven-error transition-colors cursor-pointer"
          >
            <Trash2 className="w-3 h-3" />
            <span>Limpiar todo</span>
          </button>
        </div>
      </div>

      {/* Notifications List */}
      <div className="flex flex-col gap-2.5 my-auto">
        {notifications.length === 0 ? (
          <div className="py-6 flex flex-col items-center justify-center text-center text-raven-muted gap-1 text-[11.5px]">
            <CheckCheck className="w-5 h-5 text-raven-success/60" />
            <span>No hay notificaciones pendientes en tu móvil</span>
          </div>
        ) : (
          notifications.map((item) => (
            <div
              key={item.id}
              className="p-3 rounded-xl bg-raven-elevated/70 border border-raven-border flex flex-col gap-1.5"
            >
              {/* Meta row */}
              <div className="flex items-center justify-between text-[11px]">
                <div className="flex items-center gap-2">
                  <div
                    className={`w-5 h-5 rounded-md flex items-center justify-center text-[10px] font-bold ${
                      item.type === "whatsapp"
                        ? "bg-raven-success/20 text-raven-success border border-raven-success/30"
                        : "bg-raven-accent/20 text-raven-accent border border-raven-accent/30"
                    }`}
                  >
                    {item.type === "whatsapp" ? "W" : "G"}
                  </div>
                  <span className="font-semibold text-raven-text">{item.sender}</span>
                  {item.role && (
                    <span className="text-raven-muted text-[10px]">
                      • {item.role}
                    </span>
                  )}
                </div>
                <span className="text-[10px] text-raven-muted font-mono">
                  {item.timeAgo}
                </span>
              </div>

              {/* Message text */}
              <p className="text-[11.5px] text-raven-text/90 leading-snug">
                {item.message}
              </p>

              {/* Action buttons or Quick Reply */}
              {item.type === "whatsapp" ? (
                <div className="flex items-center gap-2 mt-1">
                  <input
                    type="text"
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && handleSendReply()}
                    placeholder="Escribe una respuesta rápida..."
                    className="flex-1 px-3 py-1.5 rounded-lg bg-raven-bg border border-raven-border text-xs text-raven-text placeholder:text-raven-muted/50 focus:outline-hidden focus:border-raven-accent/60 transition-colors"
                  />
                  <button
                    type="button"
                    onClick={handleSendReply}
                    className="px-3.5 py-1.5 rounded-lg bg-raven-accent hover:bg-raven-accent/90 text-raven-text text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer shadow-xs"
                  >
                    <span>Enviar</span>
                    <Send className="w-3 h-3" />
                  </button>
                </div>
              ) : (
                <div className="flex items-center gap-2 mt-1">
                  <a
                    href={item.link ?? "#"}
                    target="_blank"
                    rel="noreferrer"
                    className="px-2.5 py-1 rounded-md bg-raven-surface hover:bg-raven-elevated text-raven-text text-[10.5px] font-medium border border-raven-border transition-colors flex items-center gap-1 cursor-pointer"
                  >
                    <span>Abrir enlace</span>
                    <ExternalLink className="w-3 h-3 opacity-60" />
                  </a>
                  <button
                    type="button"
                    onClick={() => handleDismiss(item.id)}
                    className="px-2.5 py-1 rounded-md text-raven-muted hover:text-raven-text text-[10.5px] font-medium transition-colors cursor-pointer"
                  >
                    Marcar leído
                  </button>
                </div>
              )}
            </div>
          ))
        )}
      </div>

      {/* Footer disclaimer */}
      <div className="text-center pt-2 text-[10px] text-raven-muted/60">
        Las notificaciones se sincronizan de manera cifrada de extremo a extremo.
      </div>

      {/* Toast */}
      {toastMessage && (
        <div className="absolute top-2 right-2 text-[10.5px] font-semibold text-raven-success bg-raven-surface px-2.5 py-0.5 rounded-full border border-raven-success/30 animate-fade-in shadow-md">
          {toastMessage}
        </div>
      )}
    </div>
  );
}
