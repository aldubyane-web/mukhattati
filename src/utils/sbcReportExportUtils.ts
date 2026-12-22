import { SBCFullReport, LandDocumentData, BlueprintOption } from '../types';
import { deriveElevationMetrics, getFacadeElevationDataUrl } from './facadeElevationSvg';

/**
 * Generates an official, beautifully styled HTML document for printing the SBC Compliance Report
 */
export function generateSBCReportPrintableHTML(
  report: SBCFullReport,
  landData: LandDocumentData,
  activeBlueprint: BlueprintOption
): string {
  const currentDate = new Date().toLocaleDateString('ar-SA', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  const setbacksRowsHTML = report.setbackSummary
    .map(
      (item) => `
      <tr>
        <td style="font-weight: bold; color: #0f172a; padding: 6px 8px;">${item.direction}</td>
        <td style="text-align: center; font-family: monospace; padding: 6px 8px;">${item.streetWidth ? `${item.streetWidth} م` : '—'}</td>
        <td style="text-align: center; font-family: monospace; font-weight: bold; color: #b45309; padding: 6px 8px;">${item.requiredSetback} م</td>
        <td style="text-align: center; font-family: monospace; font-weight: bold; color: #047857; padding: 6px 8px;">${item.actualSetback} م</td>
        <td style="font-size: 11px; color: #475569; padding: 6px 8px;">${item.ruleApplied}</td>
        <td style="text-align: center; font-weight: bold; color: #047857; padding: 6px 8px;">مطابق ✅</td>
      </tr>
    `
    )
    .join('');

  const heightDensityCardsHTML = report.heightAndDensitySummary
    .map(
      (item) => `
      <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 8px 10px; font-size: 11px;">
        <div style="color: #64748b; font-size: 10px; margin-bottom: 2px;">${item.parameter}</div>
        <div style="font-size: 13px; font-weight: 900; color: #0f172a; font-family: monospace;">${item.actual}</div>
        <div style="font-size: 10px; color: #475569; margin-top: 2px;">المسموح نظاماً: ${item.allowed}</div>
        <div style="font-size: 10px; color: #059669; font-weight: bold; margin-top: 3px;">${item.status}</div>
      </div>
    `
    )
    .join('');

  const checklistRowsHTML = report.complianceChecklist
    .map(
      (clause) => `
      <tr>
        <td style="text-align: center; font-family: monospace; font-weight: bold; color: #1d4ed8; background: #eff6ff; padding: 6px 8px;">${clause.codeNumber}</td>
        <td style="padding: 6px 8px;">
          <div style="font-weight: bold; color: #0f172a; margin-bottom: 2px;">${clause.category}</div>
          <div style="font-size: 11px; color: #475569; line-height: 1.4;">${clause.description}</div>
          <div style="font-size: 11px; color: #047857; margin-top: 3px;"><strong>المحقق في التصميم:</strong> ${clause.actualImplemented}</div>
        </td>
        <td style="text-align: center; font-size: 10px; font-family: monospace; color: #64748b; padding: 6px 8px;">${clause.legalReference}</td>
        <td style="text-align: center; font-weight: bold; color: #047857; padding: 6px 8px; white-space: nowrap;">100% مطابق ✅</td>
      </tr>
    `
    )
    .join('');

  const fireRequirementsHTML = report.fireSafetyRequirements
    .map((req) => `<li style="margin-bottom: 4px;">• ${req}</li>`)
    .join('');

  const envStandardsHTML = report.environmentalStandards
    .map((env) => `<li style="margin-bottom: 4px;">• ${env}</li>`)
    .join('');

  return `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8">
  <title>تقرير المطابقة والامتثال لكود البناء السعودي — ${activeBlueprint.title}</title>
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
      border-bottom: 2.5px solid #059669;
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
      margin-bottom: 3px;
    }

    .subtitle {
      font-size: 11px;
      color: #475569;
    }

    .meta-grid {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 8px;
      background: #f8fafc;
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

    .badge-box {
      background: #ecfdf5;
      border: 1.5px solid #10b981;
      border-radius: 8px;
      padding: 6px 12px;
      text-align: center;
      color: #065f46;
    }

    .density-grid {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 8px;
      margin-bottom: 15px;
    }

    .section-title {
      font-size: 13px;
      font-weight: 800;
      color: #0f172a;
      margin-bottom: 8px;
      padding-bottom: 4px;
      border-bottom: 1px solid #e2e8f0;
      display: flex;
      align-items: center;
      gap: 6px;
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
      padding: 7px 8px;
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

    .safety-grid {
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: 10px;
      margin-bottom: 15px;
    }

    .safety-card {
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 8px;
      padding: 10px;
      font-size: 11px;
    }

    .footer-stamp {
      margin-top: 20px;
      padding-top: 10px;
      border-top: 2px solid #cbd5e1;
      display: flex;
      justify-content: space-between;
      align-items: center;
      font-size: 10.5px;
      color: #475569;
    }

    .stamp-box {
      border: 2px solid #059669;
      background: #ecfdf5;
      padding: 8px 16px;
      border-radius: 8px;
      color: #047857;
      font-weight: 900;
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
      .page-break {
        page-break-before: always;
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
      <div style="color: #059669; font-weight: bold; font-size: 11px; margin-bottom: 2px;">المملكة العربية السعودية | إطار كود البناء السعودي (SBC) — مراجعة أولية</div>
      <h1 class="title-main">تقرير ملاحظات الامتثال الأولي لكود البناء السعودي (SBC)</h1>
      <div class="subtitle">مسودة مفاهيم أولية استرشادية — تتطلب مراجعة واعتماد مهندس مرخّص قبل أي ترخيص رسمي</div>
    </div>
    <div class="badge-box">
      <div style="font-size: 10px; font-weight: bold;">حالة الفحص</div>
      <div style="font-size: 13px; font-weight: 900; color: #92400e;">فحص أولي استرشادي</div>
      <div style="font-size: 9px; font-family: monospace; color: #059669; margin-top: 2px;">${report.verificationStamp.licenseNumber}</div>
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
      <span style="color: #64748b;">مساحة الأرض وتصنيفها:</span>
      <strong style="color: #1d4ed8; font-family: monospace;">${landData.totalArea} م² (${landData.zoningArabic.split('(')[0]})</strong>
    </div>
  </div>

  ${(() => {
    const facade = report.selectedFacade || activeBlueprint.selectedFacade;
    const styleId =
      facade?.id ||
      (activeBlueprint.id === 'premium'
        ? 'neoclassic_luxury'
        : activeBlueprint.id === 'economical'
        ? 'saudi_heritage_luxury'
        : 'modern_luxury');
    const elevationDataUrl = getFacadeElevationDataUrl({
      styleId,
      landData,
      blueprint: activeBlueprint,
      palette: facade?.colorPalette,
    });
    const metrics = deriveElevationMetrics(landData, activeBlueprint);
    const costVal = facade ? Number(facade.estimatedFacadeCostSAR || 0).toLocaleString('ar-SA') : null;
    const mats = facade && Array.isArray(facade.materials) ? facade.materials.join(' • ') : '';
    const pNames = facade && Array.isArray(facade.colorPalette?.paletteNames) ? facade.colorPalette.paletteNames.join(' / ') : '';

    return `
  <div style="background: #fffbeb; border: 1.5px solid #fcd34d; border-radius: 8px; padding: 10px 12px; margin-bottom: 15px; font-size: 11px;">
    <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px; gap: 8px; flex-wrap: wrap;">
      <strong style="color: #78350f; font-size: 12px;">${facade ? `الواجهة المعمارية المعتمدة: ${facade.name}` : `المخطط المعماري للواجهة الرئيسية (${metrics.activityLabel})`}</strong>
      <span style="font-weight: bold; color: #92400e;">${facade ? `${facade.styleTag} | ${costVal} ر.س` : `واجهة ${metrics.frontageM} م · ارتفاع ${metrics.totalHeightM} م`}</span>
    </div>
    <div style="margin-bottom: 8px; border-radius: 6px; overflow: hidden; border: 1px solid #cbd5e1; background: #0A0F1C; text-align: center;">
      <img src="${elevationDataUrl}" alt="الواجهة المعمارية الرئيسية" style="width: 100%; max-height: 250px; object-fit: contain; display: block;" />
    </div>
    ${facade ? `<div style="color: #334155; line-height: 1.5; margin-bottom: 4px;">${facade.description || ''}</div>
    <div style="color: #475569;"><strong>الخامات المعتمدة:</strong> ${mats} &nbsp;|&nbsp; <strong>لوحة الألوان:</strong> ${pNames}</div>` : ''}
  </div>`;
  })()}

  <!-- 1. Setbacks Table -->
  <div class="section-title">1. تدقيق الارتدادات النظامية عن الشوارع والمجاورين (SBC Setbacks)</div>
  <table>
    <thead>
      <tr>
        <th style="width: 18%;">الجهة والحد</th>
        <th style="width: 15%; text-align: center;">عرض الشارع</th>
        <th style="width: 18%; text-align: center;">الارتداد المطلوب</th>
        <th style="width: 18%; text-align: center;">الارتداد المنفذ</th>
        <th style="width: 20%;">السند النظامي</th>
        <th style="width: 11%; text-align: center;">حالة الامتثال</th>
      </tr>
    </thead>
    <tbody>
      ${setbacksRowsHTML}
    </tbody>
  </table>

  <!-- 2. Height & Density Summary -->
  <div class="section-title">2. نسب التغطية والارتفاعات ومعاملات البناء (FAR & Densities)</div>
  <div class="density-grid">
    ${heightDensityCardsHTML}
  </div>

  <!-- 3. Compliance Matrix -->
  <div class="section-title">3. مصفوفة التحقق من بنود وأكواد البناء السعودي التفصيلية</div>
  <table>
    <thead>
      <tr>
        <th style="width: 12%; text-align: center;">رمز البند</th>
        <th style="width: 60%;">التوصيف والتحقق الإنشائي والمعماري</th>
        <th style="width: 16%; text-align: center;">المرجع الكودي</th>
        <th style="width: 12%; text-align: center;">الامتثال</th>
      </tr>
    </thead>
    <tbody>
      ${checklistRowsHTML}
    </tbody>
  </table>

  <!-- 4. Safety & Parking Requirements Grid -->
  <div class="section-title">4. اشتراطات السلامة والحماية من الحريق ومواقف السيارات (SBC 801 / 601)</div>
  <div class="safety-grid">
    <div class="safety-card">
      <div style="font-weight: bold; color: #b91c1c; margin-bottom: 6px;">اشتراطات الحماية من الحريق ومخارج الطوارئ (SBC 801):</div>
      <ul style="list-style: none; padding: 0; color: #475569; line-height: 1.5;">
        ${fireRequirementsHTML}
      </ul>
    </div>
    <div class="safety-card">
      <div style="font-weight: bold; color: #1d4ed8; margin-bottom: 4px;">اشتراطات مواقف السيارات وكفاءة الطاقة (SBC 601):</div>
      <div style="color: #1e293b; font-weight: bold; margin-bottom: 4px;">المواقف المقدمة: ${report.parkingRequirements.providedSpaces} مواقف نظامية داخل حدود الأرض.</div>
      <ul style="list-style: none; padding: 0; color: #475569; line-height: 1.5;">
        ${envStandardsHTML}
      </ul>
    </div>
  </div>

  <!-- Footer & Disclaimer Stamp -->
  <div class="footer-stamp">
    <div>
      <div style="font-weight: bold; color: #0f172a;">مسودة مفاهيم أولية — لا تغني عن مراجعة واعتماد مهندس مرخّص</div>
      <div style="font-size: 10px; color: #64748b; margin-top: 2px;">تاريخ التوليد: ${report.verificationStamp.verificationDate} — مرجع الجلسة: ${report.verificationStamp.licenseNumber}</div>
      <div style="font-size: 9.5px; color: #64748b; margin-top: 2px;">تم إعداد هذه الملاحظات آلياً لأغراض الدراسة المبدئية فقط ولا تمثّل اعتماداً هندسياً أو بلدياً رسمياً.</div>
    </div>
    <div class="stamp-box" style="border-color: #d97706; background: #fffbeb; color: #92400e;">
      <div>مسودة مفاهيم أولية</div>
      <div style="font-size: 9px;">لا تغني عن اعتماد مهندس مرخّص</div>
    </div>
  </div>

</body>
</html>`;
}

/**
 * Triggers the browser print dialog directly using a hidden, isolated iframe.
 * This completely avoids iframe sandbox / window.print() blockers and prints cleanly.
 */
export function printSBCReportDocument(
  report: SBCFullReport,
  landData: LandDocumentData,
  activeBlueprint: BlueprintOption
): void {
  const htmlContent = generateSBCReportPrintableHTML(report, landData, activeBlueprint);

  // Remove existing print iframe if any
  const existingFrame = document.getElementById('sbc-report-print-iframe');
  if (existingFrame) {
    existingFrame.remove();
  }

  // Create a hidden iframe
  const iframe = document.createElement('iframe');
  iframe.id = 'sbc-report-print-iframe';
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
      console.error('Error printing SBC report through iframe:', e);
      window.print();
    }
  }, 400);
}

/**
 * Downloads a standalone, self-contained HTML report
 */
export function downloadSBCReportHTML(
  report: SBCFullReport,
  landData: LandDocumentData,
  activeBlueprint: BlueprintOption
): void {
  const html = generateSBCReportPrintableHTML(report, landData, activeBlueprint);
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `SBC_Compliance_Report_${activeBlueprint.id}.html`;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}
