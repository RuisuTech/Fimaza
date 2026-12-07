import { Platform } from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';

export function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function downloadOnWeb(filename: string, content: string, mimeType: string) {
  if (Platform.OS !== 'web' || typeof document === 'undefined') return false;

  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
  return true;
}

export async function exportCsv(
  filename: string,
  rows: (string | number)[][],
): Promise<void> {
  const csv = rows
    .map(row =>
      row
        .map(value => `"${String(value ?? '').replace(/"/g, '""')}"`)
        .join(','),
    )
    .join('\r\n');
  const content = `\uFEFF${csv}`;

  if (downloadOnWeb(filename, content, 'text/csv;charset=utf-8')) return;

  const directory = FileSystem.cacheDirectory ?? FileSystem.documentDirectory;
  if (!directory) throw new Error('No hay una carpeta temporal disponible.');

  const uri = `${directory}${filename}`;
  await FileSystem.writeAsStringAsync(uri, content, {
    encoding: FileSystem.EncodingType.UTF8,
  });

  if (!(await Sharing.isAvailableAsync())) {
    throw new Error('La hoja de compartir no está disponible.');
  }

  await Sharing.shareAsync(uri, {
    mimeType: 'text/csv',
    dialogTitle: 'Exportar CSV',
    UTI: 'public.comma-separated-values-text',
  });
}

export async function exportExcel(
  filename: string,
  sheetName: string,
  headers: string[],
  rows: (string | number)[][],
): Promise<void> {
  const safeSheet = sheetName.replace(/[\\/?*[\]:]/g, ' ').slice(0, 31) || 'Reporte';
  const safeFilename = filename.toLowerCase().endsWith('.xls') ? filename : `${filename}.xls`;
  const head = headers
    .map(
      header =>
        `<th style="background:#0B2545;color:#ffffff;padding:8px;border:1px solid #D5DCE6;font-size:12px;text-align:left">${escapeHtml(
          header,
        )}</th>`,
    )
    .join('');
  const body = rows
    .map(
      row =>
        `<tr>${row
          .map(
            value =>
              `<td style="padding:7px;border:1px solid #E8EDF3;font-size:12px">${escapeHtml(
                value,
              )}</td>`,
          )
          .join('')}</tr>`,
    )
    .join('');

  const content = `<!DOCTYPE html>
    <html>
      <head>
        <meta charset="utf-8" />
        <title>${escapeHtml(sheetName)}</title>
      </head>
      <body>
        <table>
          <thead><tr>${head}</tr></thead>
          <tbody>${body}</tbody>
        </table>
      </body>
    </html>`;

  if (downloadOnWeb(safeFilename, content, 'application/vnd.ms-excel;charset=utf-8')) return;

  const directory = FileSystem.cacheDirectory ?? FileSystem.documentDirectory;
  if (!directory) throw new Error('No hay una carpeta temporal disponible.');

  const uri = `${directory}${safeFilename}`;
  await FileSystem.writeAsStringAsync(uri, content, {
    encoding: FileSystem.EncodingType.UTF8,
  });

  if (!(await Sharing.isAvailableAsync())) {
    throw new Error('La hoja de compartir no está disponible.');
  }

  await Sharing.shareAsync(uri, {
    mimeType: 'application/vnd.ms-excel',
    dialogTitle: 'Exportar Excel',
    UTI: 'com.microsoft.excel.xls',
  });
}

export async function exportJson(filename: string, payload: unknown): Promise<void> {
  const safeFilename = filename.toLowerCase().endsWith('.json') ? filename : `${filename}.json`;
  const content = JSON.stringify(payload, null, 2);

  if (downloadOnWeb(safeFilename, content, 'application/json;charset=utf-8')) return;

  const directory = FileSystem.cacheDirectory ?? FileSystem.documentDirectory;
  if (!directory) throw new Error('No hay una carpeta temporal disponible.');

  const uri = `${directory}${safeFilename}`;
  await FileSystem.writeAsStringAsync(uri, content, {
    encoding: FileSystem.EncodingType.UTF8,
  });

  if (!(await Sharing.isAvailableAsync())) {
    throw new Error('La hoja de compartir no está disponible.');
  }

  await Sharing.shareAsync(uri, {
    mimeType: 'application/json',
    dialogTitle: 'Descargar respaldo',
    UTI: 'public.json',
  });
}

export interface ReportHtmlOptions {
  title: string;
  subtitle?: string;
  headers: string[];
  rows: (string | number)[][];
  summary?: { label: string; value: string }[];
  footer?: string;
  generatedAt?: Date;
}

export function buildReportHtml({
  title,
  subtitle,
  headers,
  rows,
  summary,
  footer,
  generatedAt = new Date(),
}: ReportHtmlOptions): string {
  const head = headers
    .map(
      header =>
        `<th style="background:#EEF4FB;color:#334155;font-size:10px;text-transform:uppercase;letter-spacing:.3px;text-align:left;padding:9px;border-bottom:1px solid #D5DCE6">${escapeHtml(
          header,
        )}</th>`,
    )
    .join('');
  const body =
    rows.length > 0
      ? rows
          .map(
            row =>
              `<tr>${row
                .map(
                  value =>
                    `<td style="padding:8px;border-bottom:1px solid #E8EDF3;font-size:11px;color:#1f2937">${escapeHtml(
                      value,
                    )}</td>`,
                )
                .join('')}</tr>`,
          )
          .join('')
      : `<tr><td colspan="${headers.length}" style="padding:24px;text-align:center;color:#6b7280;font-size:12px">No se encontraron resultados para los filtros seleccionados.</td></tr>`;

  const summaryHtml = summary?.length
    ? `<div style="margin-top:18px;margin-left:auto;width:280px">
        ${summary
          .map(
            item =>
              `<div style="display:flex;justify-content:space-between;padding:5px 0;font-size:11px;color:#334155">
                <span>${escapeHtml(item.label)}</span>
                <strong>${escapeHtml(item.value)}</strong>
              </div>`,
          )
          .join('')}
      </div>`
    : '';

  const generated = `${String(generatedAt.getDate()).padStart(2, '0')}/${String(
    generatedAt.getMonth() + 1,
  ).padStart(2, '0')}/${generatedAt.getFullYear()} ${String(generatedAt.getHours()).padStart(
    2,
    '0',
  )}:${String(generatedAt.getMinutes()).padStart(2, '0')}`;

  return `<!DOCTYPE html>
    <html>
      <head>
        <meta charset="utf-8" />
        <style>
          body { font-family: Helvetica, Arial, sans-serif; color: #0B2545; padding: 28px; }
          h1 { margin: 0 0 4px; font-size: 22px; }
          .muted { color: #64748b; font-size: 11px; }
          .header { border-bottom: 2px solid #255bb3; padding-bottom: 12px; margin-bottom: 16px; display:flex; justify-content:space-between; gap:20px; }
          .meta { margin-bottom: 14px; }
          table { width: 100%; border-collapse: collapse; }
          .footer { margin-top: 26px; padding-top: 12px; border-top: 1px solid #E8EDF3; text-align: center; color: #64748b; font-size: 10px; }
        </style>
      </head>
      <body>
        <div class="header">
          <div>
            <h1>${escapeHtml(title)}</h1>
            <div class="muted">${escapeHtml(subtitle ?? 'Fimaza Multiplataforma')}</div>
          </div>
          <div class="muted" style="text-align:right">
            <strong>FIMAZA</strong><br />
            Generado: ${escapeHtml(generated)}
          </div>
        </div>
        <div class="meta" style="color:#64748b;font-size:11px">${rows.length} registro(s) encontrados.</div>
        <table>
          <thead><tr>${head}</tr></thead>
          <tbody>${body}</tbody>
        </table>
        ${summaryHtml}
        <div class="footer">${escapeHtml(footer ?? 'Fimaza Multiplataforma · Reporte generado por el sistema')}</div>
      </body>
    </html>`;
}

export async function exportPdf(html: string): Promise<void> {
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    const printWindow = window.open('', '_blank');
    if (!printWindow) {
      throw new Error('El navegador bloqueó la ventana de impresión.');
    }
    printWindow.document.open();
    printWindow.document.write(html);
    printWindow.document.close();
    printWindow.setTimeout(() => {
      printWindow.focus();
      printWindow.print();
    }, 300);
    return;
  }

  const { uri } = await Print.printToFileAsync({ html });
  if (!(await Sharing.isAvailableAsync())) {
    throw new Error('La hoja de compartir no está disponible.');
  }

  await Sharing.shareAsync(uri, {
    mimeType: 'application/pdf',
    dialogTitle: 'Descargar PDF',
    UTI: 'com.adobe.pdf',
  });
}
