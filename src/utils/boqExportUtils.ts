import { BOQSummary, BlueprintOption, LandDocumentData } from '../types';

/**
 * Generates an official, beautifully styled HTML document for printing the BOQ
 */
export function generateBOQPrintableHTML(
  boq: BOQSummary,
  activeBlueprint: BlueprintOption,
  landData: LandDocumentData
): string {
  const currentDate = new Date().toLocaleDateString('ar-SA', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  const rowsHTML = boq.items
    .map(
      (item) => `
      <tr>
        <td style="text-align: center; font-family: monospace; font-weight: bold; background: #f8fafc;">${item.itemNumber}</td>
        <td>
          <div style="font-weight: bold; color: #0f172a; margin-bottom: 3px;">${item.name}</div>
          <div style="font-size: 11px; color: #475569; line-height: 1.5;">${item.specifications}</div>
          ${
            item.sbcCodeReference
              ? `<span style="display: inline-block; margin-top: 3px; font-size: 10px; font-family: monospace; padding: 2px 6px; background: #eff6ff; color: #1d4ed8; border: 1px solid #bfdbfe; border-radius: 4px; font-weight: bold;">${item.sbcCodeReference}</span>`
              : ''
          }
        </td>
        <td style="text-align: center; font-weight: bold; color: #334155;">${item.unit}</td>
        <td style="text-align: center; font-family: monospace; font-weight: bold; color: #0f172a;">${item.quantity.toLocaleString('ar-SA')}</td>
        <td style="text-align: center; font-family: monospace; color: #334155;">${item.unitPriceSAR.toLocaleString('ar-SA')}</td>
        <td style="text-align: left; font-family: monospace; font-weight: bold; color: #1e3a8a; direction: ltr;">${item.totalPriceSAR.toLocaleString('ar-SA')} ر.س</td>
      </tr>
    `
    )
    .join('');

  const notesHTML = boq.costNotes
    .map((note) => `<li style="margin-bottom: 4px;">• ${note}</li>`)
    .join('');

  const categoryBreakdownHTML = boq.breakdownByCategory
    .map(
      (cat) => `
      <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 8px; font-size: 11px;">
        <div style="color: #64748b; font-size: 10px;">${cat.category}</div>
        <div style="font-weight: bold; color: #0f172a; font-family: monospace; margin-top: 2px;">${(cat.subtotalSAR / 1000).toFixed(1)} ألف ر.س (${cat.percentage}%)</div>
      </div>
    `
    )
    .join('');

  return `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8">
  <title>جدول الكميات والمواصفات الفنية — ${activeBlueprint.title}</title>
  <style>
    @import url('https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700;800;900&display=swap');
    
    * {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
    }
    
    body {
      font-family: 'Cairo', 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
      direction: rtl;
      text-align: right;
      background: #ffffff;
      color: #0f172a;
      padding: 20px;
      font-size: 12px;
      line-height: 1.4;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }

    @page {
      size: A4 portrait;
      margin: 12mm 12mm 15mm 12mm;
    }

    .header-box {
      border-bottom: 2px solid #2563eb;
      padding-bottom: 12px;
      margin-bottom: 15px;
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
    }

    .title-main {
      font-size: 20px;
      font-weight: 900;
      color: #0f172a;
      margin-bottom: 4px;
    }

    .subtitle {
      font-size: 11px;
      color: #475569;
    }

    .meta-grid {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 8px;
      background: #f1f5f9;
      border: 1px solid #cbd5e1;
      border-radius: 8px;
      padding: 10px;
      margin-bottom: 15px;
      font-size: 11px;
    }

    .meta-item strong {
      display: block;
      color: #0f172a;
      font-size: 12px;
      margin-top: 2px;
    }

    .summary-cards {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 10px;
      margin-bottom: 15px;
    }

    .card {
      border-radius: 8px;
      padding: 8px 12px;
      border: 1px solid #cbd5e1;
    }

    .card-blue {
      background: #eff6ff;
      border-color: #bfdbfe;
    }

    .card-amber {
      background: #fffbeb;
      border-color: #fde68a;
    }

    .card-green {
      background: #059669;
      color: #ffffff;
      border-color: #047857;
    }

    .card-val {
      font-size: 14px;
      font-weight: 900;
      font-family: monospace;
      margin-top: 2px;
      direction: ltr;
      text-align: right;
    }

    .breakdown-grid {
      display: grid;
      grid-template-columns: repeat(6, 1fr);
      gap: 6px;
      margin-bottom: 15px;
    }

    table {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 15px;
      font-size: 11px;
    }

    th {
      background: #f1f5f9;
      color: #1e293b;
      font-weight: 800;
      border: 1px solid #cbd5e1;
      padding: 8px 6px;
      text-align: right;
    }

    td {
      border: 1px solid #e2e8f0;
      padding: 6px 8px;
      vertical-align: middle;
    }

    tr:nth-child(even) td {
      background-color: #fafafa;
    }

    tfoot tr td {
      padding: 8px;
      font-weight: bold;
      border: 1px solid #cbd5e1;
    }

    .notes-box {
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 8px;
      padding: 10px 14px;
      margin-top: 15px;
      font-size: 10.5px;
      color: #475569;
    }

    .footer-stamp {
      margin-top: 20px;
      padding-top: 10px;
      border-top: 1px solid #cbd5e1;
      display: flex;
      justify-content: space-between;
      align-items: center;
      font-size: 10px;
      color: #64748b;
    }

    .stamp-box {
      border: 1.5px dashed #059669;
      padding: 6px 12px;
      border-radius: 6px;
      color: #059669;
      font-weight: bold;
      text-align: center;
    }

    @media print {
      body {
        padding: 0;
      }
      thead {
        display: table-header-group;
      }
      tr {
        page-break-inside: avoid;
      }
    }
  </style>
</head>
<body>

  <!-- Mandatory Conceptual Draft Disclaimer -->
  <div style="background: #fffbeb; border: 1.5px solid #f59e0b; border-radius: 8px; padding: 8px 12px; margin-bottom: 12px; color: #92400e; font-weight: 800; font-size: 11.5px; text-align: center;">
    مسودة مفاهيم أولية — لا تغني عن مراجعة واعتماد مهندس مرخّص
  </div>

  <!-- Header -->
  <div class="header-box">
    <div>
      <div style="color: #2563eb; font-weight: bold; font-size: 11px; margin-bottom: 2px;">المملكة العربية السعودية | إطار كود البناء السعودي SBC 1101 / SBC 201</div>
      <h1 class="title-main">جدول الكميات والمواصفات الفنية التقريبي (BOQ)</h1>
      <div class="subtitle">مسودة مفاهيم أولية وتقدير استرشادي للتكاليف — لا تغني عن تسعير واعتماد مهندس مرخّص</div>
    </div>
    <div style="text-align: left;">
      <div style="font-size: 11px; font-weight: bold; color: #0f172a;">منظومة مُخطّطاتي الهندسية</div>
      <div style="font-size: 10px; color: #64748b; margin-top: 2px;">تاريخ الإصدار: ${currentDate}</div>
      <div style="font-size: 10px; font-family: monospace; color: #2563eb; margin-top: 2px;">DRAFT-BOQ-2026</div>
    </div>
  </div>

  <!-- Project Meta Strip -->
  <div class="meta-grid">
    <div class="meta-item">
      <span style="color: #64748b;">اسم المشروع:</span>
      <strong>${activeBlueprint.title}</strong>
    </div>
    <div class="meta-item">
      <span style="color: #64748b;">المالك والموقع:</span>
      <strong>${landData.ownerName || 'مالك العقار'} (${landData.city} - ${landData.neighborhood})</strong>
    </div>
    <div class="meta-item">
      <span style="color: #64748b;">رقم القطعة / المخطط:</span>
      <strong>قطعة ${landData.plotNumber} / مخطط ${landData.planNumber}</strong>
    </div>
    <div class="meta-item">
      <span style="color: #64748b;">المساحة المبنية الإجمالية:</span>
      <strong style="color: #1d4ed8; font-family: monospace;">${activeBlueprint.builtUpAreaTotal} م²</strong>
    </div>
  </div>

  ${activeBlueprint.selectedFacade ? `
  <div style="background: #fffbeb; border: 1px solid #fde68a; border-radius: 8px; padding: 8px 12px; margin-bottom: 12px; font-size: 11px; color: #78350f;">
    <strong>الواجهة المعمارية المعتمدة في التسعير:</strong> ${activeBlueprint.selectedFacade.name} (${activeBlueprint.selectedFacade.styleTag}) — ${(activeBlueprint.selectedFacade.materials || []).slice(0, 3).join('، ')}
  </div>` : ''}

  <!-- Financial Summary Cards -->
  <div class="summary-cards">
    <div class="card card-blue">
      <div style="font-size: 10px; color: #1e40af; font-weight: bold;">المجموع قبل الضريبة:</div>
      <div class="card-val" style="color: #1e3a8a;">${boq.subtotalBeforeVATSAR.toLocaleString('ar-SA')} ر.س</div>
    </div>
    <div class="card card-amber">
      <div style="font-size: 10px; color: #92400e; font-weight: bold;">ضريبة القيمة المضافة (15% VAT):</div>
      <div class="card-val" style="color: #78350f;">${boq.vatAmountSAR.toLocaleString('ar-SA')} ر.س</div>
    </div>
    <div class="card card-green">
      <div style="font-size: 10px; color: #dcfce7; font-weight: bold;">المجموع الإجمالي شامل الضريبة 15%:</div>
      <div class="card-val" style="color: #ffffff;">${boq.totalWithVATSAR.toLocaleString('ar-SA')} ر.س</div>
    </div>
  </div>

  <!-- Category Breakdown -->
  <div style="margin-bottom: 6px; font-weight: bold; font-size: 11px; color: #334155;">توزيع التكلفة التقديرية حسب التخصصات:</div>
  <div class="breakdown-grid">
    ${categoryBreakdownHTML}
  </div>

  <!-- Main Table -->
  <table>
    <thead>
      <tr>
        <th style="width: 35px; text-align: center;">#</th>
        <th style="width: 42%;">اسم البند والمواصفات الفنية القياسية (SBC)</th>
        <th style="width: 55px; text-align: center;">الوحدة</th>
        <th style="width: 65px; text-align: center;">الكمية</th>
        <th style="width: 85px; text-align: center;">السعر الإفرادي</th>
        <th style="width: 100px; text-align: left;">السعر الإجمالي</th>
      </tr>
    </thead>
    <tbody>
      ${rowsHTML}
    </tbody>
    <tfoot>
      <tr style="background: #f8fafc;">
        <td colspan="4" style="text-align: left; font-weight: bold; color: #334155;">المبلغ الإجمالي قبل الضريبة (Subtotal):</td>
        <td colspan="2" style="text-align: left; font-family: monospace; font-size: 12px; color: #0f172a; direction: ltr;">${boq.subtotalBeforeVATSAR.toLocaleString('ar-SA')} ر.س</td>
      </tr>
      <tr style="background: #fffbeb;">
        <td colspan="4" style="text-align: left; font-weight: bold; color: #92400e;">ضريبة القيمة المضافة (15% VAT):</td>
        <td colspan="2" style="text-align: left; font-family: monospace; font-size: 12px; color: #92400e; direction: ltr;">+ ${boq.vatAmountSAR.toLocaleString('ar-SA')} ر.س</td>
      </tr>
      <tr style="background: #2563eb; color: #ffffff;">
        <td colspan="4" style="text-align: left; font-weight: 900; font-size: 13px; color: #ffffff;">المجموع النهائي الشامل لضريبة القيمة المضافة (Grand Total):</td>
        <td colspan="2" style="text-align: left; font-family: monospace; font-weight: 900; font-size: 14px; color: #ffffff; direction: ltr;">${boq.totalWithVATSAR.toLocaleString('ar-SA')} ر.س</td>
      </tr>
    </tfoot>
  </table>

  <!-- Cost Notes -->
  <div class="notes-box">
    <div style="font-weight: bold; color: #0f172a; margin-bottom: 4px;">ملاحظات فنية واعتمادات كود البناء السعودي:</div>
    <ul style="list-style: none; padding: 0;">
      ${notesHTML}
    </ul>
  </div>

  <!-- Disclaimer Stamp -->
  <div class="footer-stamp">
    <div>
      <div><strong>مسودة مفاهيم أولية — لا تغني عن مراجعة واعتماد مهندس مرخّص</strong></div>
      <div>الأسعار تقريبية استرشادية لأغراض الدراسة المبدئية فقط وليست عرض سعر أو اعتماداً رسمياً.</div>
    </div>
    <div class="stamp-box" style="border-color: #d97706; color: #92400e;">
      <div>مسودة مفاهيم أولية</div>
      <div style="font-size: 9px;">غير معتمد رسمياً</div>
    </div>
  </div>

</body>
</html>`;
}

/**
 * Triggers the browser print dialog directly using a hidden, isolated iframe.
 * This completely avoids iframe sandbox / window.print() blockers and prints cleanly.
 */
export function printBOQDocument(
  boq: BOQSummary,
  activeBlueprint: BlueprintOption,
  landData: LandDocumentData
): void {
  const htmlContent = generateBOQPrintableHTML(boq, activeBlueprint, landData);

  // Remove existing print iframe if any
  const existingFrame = document.getElementById('boq-print-iframe');
  if (existingFrame) {
    existingFrame.remove();
  }

  // Create a hidden iframe
  const iframe = document.createElement('iframe');
  iframe.id = 'boq-print-iframe';
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = 'none';
  document.body.appendChild(iframe);

  const doc = iframe.contentWindow?.document;
  if (!doc) {
    // Fallback: popup window or direct print
    const win = window.open('', '_blank');
    if (win) {
      win.document.write(htmlContent);
      win.document.close();
      win.focus();
      setTimeout(() => {
        win.print();
      }, 500);
    } else {
      window.print();
    }
    return;
  }

  doc.open();
  doc.write(htmlContent);
  doc.close();

  setTimeout(() => {
    try {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } catch (e) {
      console.error('Error printing through iframe:', e);
      window.print();
    }
  }, 400);
}

/**
 * Exports the BOQ to a UTF-8 BOM CSV File that opens seamlessly in Microsoft Excel
 */
export function exportBOQToCSV(
  boq: BOQSummary,
  activeBlueprint: BlueprintOption,
  landData: LandDocumentData
): void {
  const header = [
    'رقم البند',
    'التصنيف',
    'اسم البند',
    'المواصفات الفنية القياسية',
    'مرجع كود البناء SBC',
    'الوحدة',
    'الكمية',
    'السعر الإفرادي (ر.س)',
    'السعر الإجمالي (ر.س)',
  ];

  const escapeCSV = (val: string | number | undefined) => {
    if (val === undefined || val === null) return '""';
    const str = val.toString().replace(/"/g, '""');
    return `"${str}"`;
  };

  const rows = boq.items.map((item) => [
    escapeCSV(item.itemNumber),
    escapeCSV(item.category),
    escapeCSV(item.name),
    escapeCSV(item.specifications),
    escapeCSV(item.sbcCodeReference || ''),
    escapeCSV(item.unit),
    item.quantity,
    item.unitPriceSAR,
    item.totalPriceSAR,
  ]);

  // Summary rows
  const summaryRows = [
    ['', '', '', '', '', '', '', 'المجموع قبل الضريبة:', boq.subtotalBeforeVATSAR],
    ['', '', '', '', '', '', '', 'ضريبة القيمة المضافة 15% VAT:', boq.vatAmountSAR],
    ['', '', '', '', '', '', '', 'المجموع الإجمالي شامل الضريبة:', boq.totalWithVATSAR],
  ];

  const csvLines = [
    escapeCSV('مسودة مفاهيم أولية — لا تغني عن مراجعة واعتماد مهندس مرخّص'),
    escapeCSV(`جدول الكميات والمواصفات الفنية التقديري — ${activeBlueprint.title}`),
    escapeCSV(`المالك: ${landData.ownerName || 'مالك العقار'} | المدينة: ${landData.city} | القطعة: ${landData.plotNumber}`),
    escapeCSV(`المساحة المبنية الإجمالية (BUA): ${activeBlueprint.builtUpAreaTotal} م²`),
    '',
    header.join(','),
    ...rows.map((r) => r.join(',')),
    '',
    ...summaryRows.map((r) => r.join(',')),
  ];

  // UTF-8 BOM (\uFEFF) ensures Arabic text opens properly in Microsoft Excel without garbled characters
  const csvContent = '\uFEFF' + csvLines.join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `BOQ_Table_${activeBlueprint.id}_${new Date().toISOString().slice(0, 10)}.csv`;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

/**
 * Downloads a standalone, self-contained HTML report
 */
export function downloadBOQHTMLReport(
  boq: BOQSummary,
  activeBlueprint: BlueprintOption,
  landData: LandDocumentData
): void {
  const html = generateBOQPrintableHTML(boq, activeBlueprint, landData);
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `BOQ_Report_${activeBlueprint.id}.html`;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}
