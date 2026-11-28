import { jsPDF } from 'jspdf';
import { LanguageCode } from '../types';

export interface PdfSection {
  heading: string;
  lines: string[];
}

/**
 * Renders Telugu, Hindi, and English Unicode text cleanly onto a high-DPI canvas
 * using loaded Noto Sans Telugu / Noto Sans Devanagari / Plus Jakarta Sans fonts,
 * then packages it into a genuine downloadable PDF via jsPDF styled in JANAVAANI's
 * White & Green design system.
 */
export async function downloadUnicodePdf(options: {
  fileName: string;
  title: string;
  subtitle: string;
  language: LanguageCode;
  sections: PdfSection[];
  footerNote: string;
}): Promise<void> {
  if (document.fonts && document.fonts.ready) {
    await document.fonts.ready;
  }

  const width = 1240;
  const paddingX = 76;
  const maxTextWidth = width - paddingX * 2;
  const fontStack =
    '"Plus Jakarta Sans", "Noto Sans Telugu", "Noto Sans Devanagari", sans-serif';

  const measureCanvas = document.createElement('canvas');
  measureCanvas.width = width;
  measureCanvas.height = 1754;
  const mCtx = measureCanvas.getContext('2d')!;

  const wrapText = (ctx: CanvasRenderingContext2D, text: string, maxW: number): string[] => {
    const paragraphs = text.split('\n');
    const out: string[] = [];
    for (const para of paragraphs) {
      if (!para.trim()) {
        out.push('');
        continue;
      }
      const words = para.split(' ');
      let current = '';
      for (const word of words) {
        const candidate = current ? `${current} ${word}` : word;
        if (ctx.measureText(candidate).width > maxW && current) {
          out.push(current);
          current = word;
        } else {
          current = candidate;
        }
      }
      if (current) out.push(current);
    }
    return out;
  };

  let estimatedY = 230;
  for (const sec of options.sections) {
    estimatedY += 56;
    mCtx.font = `400 25px ${fontStack}`;
    for (const line of sec.lines) {
      const wrapped = wrapText(mCtx, line, maxTextWidth - 16);
      estimatedY += wrapped.length * 36 + 10;
    }
    estimatedY += 24;
  }
  estimatedY += 160;

  const height = Math.max(1754, estimatedY);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  // Clean White background
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);

  // Header bar in Primary Green (#00635C) + Secondary Green (#15803D) accent strip
  ctx.fillStyle = '#00635C';
  ctx.fillRect(0, 0, width, 168);
  ctx.fillStyle = '#15803D';
  ctx.fillRect(0, 168, width, 10);

  // Brand + Title
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `700 38px ${fontStack}`;
  ctx.fillText('JANAVAANI · జనవాణి', paddingX, 68);

  ctx.font = `600 26px ${fontStack}`;
  ctx.fillStyle = '#E8F5E9';
  ctx.fillText(options.title, paddingX, 114);

  ctx.font = `400 20px ${fontStack}`;
  ctx.fillStyle = '#D1FAE5';
  ctx.fillText(options.subtitle, paddingX, 148);

  let y = 232;
  for (const sec of options.sections) {
    ctx.fillStyle = '#064E3B';
    ctx.font = `700 28px ${fontStack}`;
    ctx.fillText(sec.heading, paddingX, y);
    y += 14;

    ctx.strokeStyle = '#DCE8DF';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(paddingX, y);
    ctx.lineTo(width - paddingX, y);
    ctx.stroke();
    y += 38;

    ctx.fillStyle = '#17251D';
    ctx.font = `400 25px ${fontStack}`;
    for (const line of sec.lines) {
      const wrapped = wrapText(ctx, line, maxTextWidth - 16);
      for (const wLine of wrapped) {
        ctx.fillText(wLine, paddingX + 8, y);
        y += 36;
      }
      y += 8;
    }
    y += 22;
  }

  // Disclaimer footer box in Light Green surface (#F4FAF6) with Green border
  const footerY = height - 120;
  ctx.fillStyle = '#F4FAF6';
  ctx.fillRect(paddingX, footerY - 28, maxTextWidth, 88);
  ctx.strokeStyle = '#00635C';
  ctx.lineWidth = 2;
  ctx.strokeRect(paddingX, footerY - 28, maxTextWidth, 88);

  ctx.fillStyle = '#064E3B';
  ctx.font = `600 21px ${fontStack}`;
  const footerLines = wrapText(ctx, options.footerNote, maxTextWidth - 36);
  footerLines.slice(0, 2).forEach((fl, idx) => {
    ctx.fillText(fl, paddingX + 18, footerY + 6 + idx * 30);
  });

  const imgData = canvas.toDataURL('image/png', 1.0);
  const pdf = new jsPDF({
    orientation: 'portrait',
    unit: 'pt',
    format: 'a4',
  });

  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const renderHeight = (height * pageWidth) / width;

  if (renderHeight <= pageHeight) {
    pdf.addImage(imgData, 'PNG', 0, 0, pageWidth, renderHeight);
  } else {
    let remaining = renderHeight;
    let positionY = 0;
    while (remaining > 0) {
      pdf.addImage(imgData, 'PNG', 0, positionY, pageWidth, renderHeight);
      remaining -= pageHeight;
      positionY -= pageHeight;
      if (remaining > 0) pdf.addPage();
    }
  }

  pdf.save(options.fileName);
}
