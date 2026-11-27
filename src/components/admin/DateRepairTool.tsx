"use client";

// ⚠️ HERRAMIENTA TEMPORAL — corrección de una sola vez.
// El bug viejo (editar re-estampaba la fecha a hoy) dejó facturas con la
// fecha de hoy que en realidad son de otro día. Esto restaura la fecha real
// desde `createdAt` (el momento de creación, que el bug nunca tocó) y, al
// hacerlo, regenera las comisiones con la quincena correcta.
// SE ELIMINA DESPUÉS DE USARLA. No es una función permanente.

import { useMemo, useState } from "react";
import { useInvoices } from "@/providers/InvoiceProvider";
import { localIsoDate, formatShortDate } from "@/lib/date-utils";
import Button from "@/components/ui/Button";
import Modal from "@/components/ui/Modal";
import { CalendarClock } from "lucide-react";

export default function DateRepairTool() {
  const { invoices, updateInvoice } = useInvoices();
  const [open, setOpen] = useState(false);
  const [applied, setApplied] = useState<number | null>(null);
  const [applying, setApplying] = useState(false);

  const today = localIsoDate();

  // Facturas re-estampadas a HOY cuya creación fue otro día → corromidas.
  // No toca ventas legítimas de hoy (createdAt también hoy) ni el historial
  // (cuya fecha no es hoy).
  const affected = useMemo(() => {
    return invoices
      .filter(
        (inv) =>
          inv.date === today &&
          !!inv.createdAt &&
          localIsoDate(inv.createdAt) !== today
      )
      .map((inv) => ({ inv, corrected: localIsoDate(inv.createdAt) }))
      .sort((a, b) => a.corrected.localeCompare(b.corrected));
  }, [invoices, today]);

  const apply = async () => {
    setApplying(true);
    let n = 0;
    for (const { inv, corrected } of affected) {
      updateInvoice(inv.id, { date: corrected });
      n++;
      // Pequeña pausa para no saturar Firestore con la ráfaga de escrituras
      // (cada factura además regenera sus comisiones).
      // eslint-disable-next-line no-await-in-loop
      await new Promise((r) => setTimeout(r, 60));
    }
    setApplied(n);
    setApplying(false);
  };

  return (
    <>
      <Button variant="secondary" size="sm" onClick={() => setOpen(true)}>
        <CalendarClock size={16} />
        Corregir fechas (una vez)
      </Button>

      <Modal
        isOpen={open}
        onClose={() => !applying && setOpen(false)}
        title="Corregir fechas re-estampadas"
        size="lg"
      >
        {applied !== null ? (
          <div className="space-y-3 text-center py-4">
            <p
              className="text-lg font-semibold"
              style={{ color: "var(--color-text-primary)" }}
            >
              ✅ {applied} factura{applied === 1 ? "" : "s"} corregida
              {applied === 1 ? "" : "s"}
            </p>
            <p className="text-sm" style={{ color: "var(--color-text-secondary)" }}>
              Las fechas y las comisiones (quincenas) ya quedaron en su día real.
            </p>
            <Button variant="primary" size="sm" onClick={() => setOpen(false)}>
              Listo
            </Button>
          </div>
        ) : affected.length === 0 ? (
          <div className="py-6 text-center">
            <p style={{ color: "var(--color-text-secondary)" }}>
              No hay facturas con fecha de hoy que deban corregirse. 🎉
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            <p className="text-sm" style={{ color: "var(--color-text-secondary)" }}>
              Estas <b>{affected.length}</b> facturas tienen fecha de hoy ({formatShortDate(today, "es")})
              pero se crearon otro día. Revisa que la <b>fecha corregida</b> sea
              correcta antes de aplicar:
            </p>
            <div
              className="rounded-lg overflow-hidden max-h-[45vh] overflow-y-auto"
              style={{ border: "1px solid var(--color-border-default)" }}
            >
              <table className="w-full text-sm">
                <thead>
                  <tr style={{ background: "var(--color-bg-input)" }}>
                    <th className="text-left px-3 py-2" style={{ color: "var(--color-text-muted)" }}>Cliente</th>
                    <th className="text-left px-3 py-2" style={{ color: "var(--color-text-muted)" }}>Hoy</th>
                    <th className="text-left px-3 py-2" style={{ color: "var(--color-text-muted)" }}>→ Fecha real</th>
                  </tr>
                </thead>
                <tbody>
                  {affected.map(({ inv, corrected }) => (
                    <tr key={inv.id} style={{ borderTop: "1px solid var(--color-border-subtle)" }}>
                      <td className="px-3 py-2" style={{ color: "var(--color-text-primary)" }}>
                        {inv.clientName}
                      </td>
                      <td className="px-3 py-2" style={{ color: "var(--color-text-muted)" }}>
                        {formatShortDate(inv.date, "es")}
                      </td>
                      <td className="px-3 py-2 font-medium" style={{ color: "var(--color-accent)" }}>
                        {formatShortDate(corrected, "es")}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex gap-2 justify-end">
              <Button variant="ghost" size="sm" onClick={() => setOpen(false)} disabled={applying}>
                Cancelar
              </Button>
              <Button variant="primary" size="sm" onClick={apply} disabled={applying}>
                {applying ? "Aplicando…" : `Aplicar a ${affected.length}`}
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </>
  );
}
