import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { Invoice, SystemSettings } from '../types/roco';
import { formatCurrency, formatDateES, formatDiscount } from './format';

export function downloadInvoicePdf(invoice: Invoice, settings: SystemSettings): void {
  const doc = new jsPDF({ unit: 'pt', format: 'letter' });
  const sym = settings.currencySymbol;
  const pageWidth = doc.internal.pageSize.getWidth();

  // Header band
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, pageWidth, 88, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(20);
  doc.text(settings.companyName || 'SISTEMA ROCO', 42, 40);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(203, 213, 225);
  doc.text(`NIT/ID: ${settings.companyTaxId}  ·  Tel: ${settings.companyPhone}`, 42, 58);
  doc.text(settings.companyAddress, 42, 72);

  // Invoice badge box on right
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text('FACTURA', pageWidth - 42, 34, { align: 'right' });
  doc.setFontSize(16);
  doc.text(invoice.invoiceNumber, pageWidth - 42, 55, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(203, 213, 225);
  doc.text(`Fecha: ${formatDateES(invoice.date)}`, pageWidth - 42, 72, { align: 'right' });

  // Customer info block
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('DATOS DEL CLIENTE', 42, 118);

  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(1);
  doc.line(42, 124, pageWidth - 42, 124);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text(`Cliente: ${invoice.customerName}`, 42, 144);
  doc.text(`NIT / ID: ${invoice.customerTaxId || 'CF'}`, 42, 160);
  doc.text(`Teléfono: ${invoice.customerPhone || '—'}`, 42, 176);
  doc.text(`Dirección: ${invoice.customerAddress || '—'}`, 42, 192);

  doc.text(`Ruta asignada: ${invoice.routeName}`, pageWidth - 220, 144);
  doc.text(
    `Condición: ${invoice.saleType === 'credito' ? 'Crédito' : `Contado (${invoice.paymentMethod === 'transaccion' ? 'Transacción' : 'Efectivo'})`}`,
    pageWidth - 220,
    160
  );
  doc.text(
    `Estado: ${invoice.status === 'anulada' ? 'ANULADA' : invoice.status === 'pagada' ? 'PAGADA' : 'EMITIDA'}`,
    pageWidth - 220,
    176
  );

  // Items table
  const lineDiscountSum = invoice.items.reduce((acc, it) => acc + (it.discountAmount || 0), 0);
  const tableRows = invoice.items.map((item) => {
    const discLabel =
      (item.discountValue || 0) > 0
        ? formatDiscount(item.discountValue, item.discountType, sym)
        : '—';
    return [
      item.sku || '—',
      item.description,
      String(item.quantity),
      formatCurrency(item.costPrice ?? 0, sym),
      formatCurrency(item.unitPrice, sym),
      discLabel,
      formatCurrency(item.subtotal, sym),
    ];
  });

  autoTable(doc, {
    startY: 215,
    head: [['Código', 'Descripción', 'Cant.', 'P. Costo', 'P. Venta', 'Descuento', 'Subtotal']],
    body: tableRows,
    theme: 'grid',
    styles: {
      fontSize: 8.5,
      cellPadding: 6,
      textColor: [15, 23, 42],
      lineColor: [226, 232, 240],
      lineWidth: 0.7,
    },
    headStyles: {
      fillColor: [241, 245, 249],
      textColor: [15, 23, 42],
      fontStyle: 'bold',
    },
    columnStyles: {
      0: { cellWidth: 54 },
      2: { halign: 'right', cellWidth: 38 },
      3: { halign: 'right', cellWidth: 66 },
      4: { halign: 'right', cellWidth: 66 },
      5: { halign: 'right', cellWidth: 58 },
      6: { halign: 'right', cellWidth: 74 },
    },
    margin: { left: 42, right: 42 },
  });

  const finalY =
    (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 340;

  // Totals box
  const totalsX = pageWidth - 242;
  let y = finalY + 26;

  doc.setFontSize(10);
  if (lineDiscountSum > 0) {
    doc.setTextColor(71, 85, 105);
    doc.text('Desc. en productos:', totalsX, y);
    doc.setTextColor(15, 23, 42);
    doc.text(`- ${formatCurrency(lineDiscountSum, sym)}`, pageWidth - 42, y, { align: 'right' });
    y += 18;
  }

  doc.setTextColor(71, 85, 105);
  doc.text('Subtotal:', totalsX, y);
  doc.setTextColor(15, 23, 42);
  doc.text(formatCurrency(invoice.subtotal, sym), pageWidth - 42, y, { align: 'right' });

  if (invoice.discount > 0) {
    y += 18;
    doc.setTextColor(71, 85, 105);
    doc.text('Descuento:', totalsX, y);
    doc.setTextColor(15, 23, 42);
    doc.text(`- ${formatCurrency(invoice.discount, sym)}`, pageWidth - 42, y, { align: 'right' });
  }

  if (invoice.taxAmount > 0) {
    y += 18;
    doc.setTextColor(71, 85, 105);
    doc.text(`Impuesto (${invoice.taxRate}%):`, totalsX, y);
    doc.setTextColor(15, 23, 42);
    doc.text(formatCurrency(invoice.taxAmount, sym), pageWidth - 42, y, { align: 'right' });
  }

  y += 14;
  doc.setDrawColor(15, 23, 42);
  doc.setLineWidth(1.2);
  doc.line(totalsX, y, pageWidth - 42, y);

  y += 22;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(15, 23, 42);
  doc.text('TOTAL:', totalsX, y);
  doc.text(formatCurrency(invoice.total, sym), pageWidth - 42, y, { align: 'right' });

  if (invoice.notes) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(71, 85, 105);
    doc.text(`Observaciones: ${invoice.notes}`, 42, finalY + 34, { maxWidth: 270 });
  }

  // Footer
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(148, 163, 184);
  doc.text(
    `Documento generado por SISTEMA ROCO · ${settings.companyName}`,
    pageWidth / 2,
    doc.internal.pageSize.getHeight() - 32,
    { align: 'center' }
  );

  doc.save(`${invoice.invoiceNumber}.pdf`);
}
