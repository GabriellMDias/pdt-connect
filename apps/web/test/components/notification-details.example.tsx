import { useState } from "react";
import NotificationDetailsModal from "../../src/components/modals/NotificationDetailsModal";
import type { NotificationRecipient } from "../../src/services/notifications";

const recipient: NotificationRecipient = {
  id: 901,
  notificationId: 801,
  userId: 501,
  readAt: null,
  notification: {
    id: 801,
    type: "synthetic",
    title: "Aviso sintético <b>literal</b>",
    message: "Mensagem <strong>literal</strong>.\nSegunda linha do aviso.",
    data: { destination: "synthetic-only" },
    createdAt: "2026-11-18T12:30:00.000Z",
  },
};

export function NotificationDetailsExample() {
  const [open, setOpen] = useState(false);
  const [item, setItem] = useState<NotificationRecipient | null>(recipient);
  const [closes, setCloses] = useState(0);
  function show(value: NotificationRecipient | null) {
    setItem(value);
    setOpen(true);
  }
  return (
    <section>
      <p>Somente apresentação; abrir detalhes não marca leitura nem navega.</p>
      <button type="button" onClick={() => show(recipient)}>
        Ver aviso sintético
      </button>
      <button type="button" onClick={() => show(null)}>
        Abrir sem destinatário
      </button>
      <button type="button" onClick={() => show({ ...recipient,
        notification: { ...recipient.notification, createdAt: "data legada inválida" },
      })}>
        Ver aviso com data inválida
      </button>
      <output aria-label="Fechamentos de detalhes">{closes}</output>
      <output aria-label="Leitura do aviso">{item?.readAt ?? "Não lida"}</output>
      <NotificationDetailsModal open={open} item={item} onClose={() => {
        setCloses((value) => value + 1);
        setOpen(false);
      }} />
    </section>
  );
}
