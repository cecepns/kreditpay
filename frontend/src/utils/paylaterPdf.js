import { jsPDF } from "jspdf";
import { fileUrl, formatRupiah } from "@/utils/format";

const ATTACHMENT_SPECS = [
  { key: "ktp_image", docLabel: "Foto KTP", photoLabel: "KTP" },
  { key: "ktp_back_image", docLabel: "Foto KTP Belakang", photoLabel: "KTP Belakang" },
  { key: "selfie_image", docLabel: "Foto Selfie", photoLabel: "Selfie" },
  { key: "kk_image", docLabel: "Kartu Keluarga", photoLabel: "Kartu Keluarga" },
  { key: "slip_gaji_image", docLabel: "Slip Gaji", photoLabel: "Slip Gaji" },
  { key: "npwp_image", docLabel: "NPWP", photoLabel: "NPWP" },
  { key: "bpjs_image", docLabel: "BPJS Ketenagakerjaan", photoLabel: "BPJS Ketenagakerjaan" },
  { key: "ijazah_image", docLabel: "Ijazah Terakhir", photoLabel: "Ijazah Terakhir" },
  { key: "passport_image", docLabel: "Passport", photoLabel: "Passport" },
];

const COLORS = {
  navy: [35, 76, 139],
  teal: [0, 180, 157],
  coral: [220, 53, 40],
  charcoal: [75, 85, 99],
  divider: [51, 65, 85],
  border: [209, 213, 219],
  textDark: [30, 41, 59],
  textMuted: [100, 116, 139],
  textLight: [148, 163, 184],
  successText: [4, 120, 87],
  white: [255, 255, 255],
  placeholderBg: [248, 250, 252],
};

function safeText(val, fallback = "-") {
  if (val === null || val === undefined) return fallback;
  const s = String(val).trim();
  return s.length > 0 ? s : fallback;
}

function formatPdfTimestamp(dateInput) {
  const d = dateInput ? new Date(dateInput) : new Date();
  if (Number.isNaN(d.getTime())) return safeText(dateInput);
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

function formatSignatureDate(dateInput) {
  const d = dateInput ? new Date(dateInput) : new Date();
  if (Number.isNaN(d.getTime())) {
    const now = new Date();
    const pad = (n) => String(n).padStart(2, "0");
    return `${pad(now.getDate())}/${pad(now.getMonth() + 1)}/${now.getFullYear()}`;
  }
  const pad = (n) => String(n).padStart(2, "0");
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
}

function formatCityName(rawCity) {
  const s = safeText(rawCity, "");
  if (!s) return "";
  const cleaned = s.replace(/^(KOTA|KAB\.?|KABUPATEN)\s+/i, "").trim() || s;
  return cleaned
    .toLowerCase()
    .split(/\s+/)
    .map((w) => (w ? w[0].toUpperCase() + w.slice(1) : ""))
    .join(" ");
}

function formatAddress(street, village, district, city, province) {
  const parts = [street, village, district, city, province]
    .map((v) => (v ? String(v).trim() : ""))
    .filter(Boolean);
  return parts.length > 0 ? parts.join(", ") : "-";
}

function formatResidenceYears(val) {
  const s = safeText(val, "");
  if (!s) return "-";
  if (/^\d+$/.test(s)) return `${s} Tahun`;
  return s;
}

function formatBirthTtl(place, date) {
  const p = safeText(place, "");
  const d = safeText(date, "");
  if (p && d) return `${p}, ${d}`;
  return p || d || "-";
}

function sanitizeFileSlug(name) {
  return String(name || "pemohon")
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40) || "pemohon";
}

function loadBitmapOrImage(blob) {
  return new Promise((resolve, reject) => {
    const objUrl = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      try {
        const rawW = img.naturalWidth || img.width || 1;
        const rawH = img.naturalHeight || img.height || 1;
        const maxDim = 1400;
        const scale = Math.min(1, maxDim / Math.max(rawW, rawH));
        const targetW = Math.max(1, Math.round(rawW * scale));
        const targetH = Math.max(1, Math.round(rawH * scale));

        const canvas = document.createElement("canvas");
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext("2d");
        if (!ctx) throw new Error("Canvas context unavailable");

        // White background prevents transparent PNG/WebP areas turning black in JPEG
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, targetW, targetH);
        ctx.drawImage(img, 0, 0, targetW, targetH);

        const dataUrl = canvas.toDataURL("image/jpeg", 0.88);
        resolve({ dataUrl, width: targetW, height: targetH });
      } catch (err) {
        reject(err);
      } finally {
        URL.revokeObjectURL(objUrl);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objUrl);
      reject(new Error("Image decode failed"));
    };
    img.src = objUrl;
  });
}

async function fetchImageAsJpeg(relativePath) {
  const url = fileUrl(relativePath);
  if (!url) return null;

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 12000);

  try {
    // cache: "no-store" avoids Chrome cached non-CORS <img> collisions
    const res = await fetch(url, {
      mode: "cors",
      cache: "no-store",
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const blob = await res.blob();
    if (!blob || blob.size === 0) return null;
    return await loadBitmapOrImage(blob);
  } catch {
    return null;
  } finally {
    clearTimeout(timeoutId);
  }
}

/**
 * Menghasilkan & mengunduh dokumen PDF Verifikasi PayLater lengkap beserta lampiran foto.
 * @param {Object} app Data pengajuan dari API admin paylater
 * @returns {Promise<string>} Nama file PDF yang diunduh
 */
export async function generatePayLaterPdf(app) {
  if (!app) throw new Error("Data pengajuan tidak ditemukan");

  const doc = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: "a4",
    compress: true,
  });

  const pageW = doc.internal.pageSize.getWidth(); // 210
  const pageH = doc.internal.pageSize.getHeight(); // 297
  const marginX = 15;
  const marginTop = 12;
  const marginBottom = 13;
  const contentW = pageW - marginX * 2; // 180

  let y = marginTop;

  const ensureSpace = (neededHeight) => {
    if (y + neededHeight > pageH - marginBottom) {
      doc.addPage();
      y = marginTop;
      return true;
    }
    return false;
  };

  const drawSectionHeader = (title, fillRgb, minBodyFollow = 14) => {
    const barH = 6.6;
    ensureSpace(barH + minBodyFollow);
    doc.setFillColor(...fillRgb);
    doc.rect(marginX, y, contentW, barH, "F");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9.5);
    doc.setTextColor(...COLORS.white);
    doc.text(title, marginX + 2.8, y + 4.5);
    y += barH;
  };

  const drawKeyValueTable = (rows, options = {}) => {
    const labelColW = 54;
    const valueColW = contentW - labelColW;
    const padX = 2.8;
    const padY = 1.55;
    const lineH = 3.7;
    const colonX = marginX + labelColW + padX;
    const valueTextX = colonX + 2.6;
    const maxValTextW = valueColW - padX * 2 - 2.6;

    doc.setFontSize(8.5);
    const preparedRows = rows.map((row) => {
      const labelLines = doc.splitTextToSize(safeText(row.label), labelColW - padX * 2);
      const valueLines = doc.splitTextToSize(safeText(row.value), maxValTextW);
      const numLines = Math.max(labelLines.length, valueLines.length, 1);
      const rowH = padY * 2 + numLines * lineH;
      return { ...row, labelLines, valueLines, rowH };
    });

    if (options.sectionTitle && options.sectionColor) {
      const firstRowH = preparedRows[0]?.rowH || 10;
      drawSectionHeader(options.sectionTitle, options.sectionColor, firstRowH);
    }

    preparedRows.forEach((row) => {
      ensureSpace(row.rowH);

      // Cell border & vertical column divider
      doc.setDrawColor(...COLORS.border);
      doc.setLineWidth(0.2);
      doc.rect(marginX, y, contentW, row.rowH, "S");
      doc.line(marginX + labelColW, y, marginX + labelColW, y + row.rowH);

      // Label cell
      doc.setFont("helvetica", "normal");
      doc.setTextColor(...COLORS.textDark);
      const labelBaselineY = y + padY + 2.7;
      row.labelLines.forEach((line, idx) => {
        doc.text(line, marginX + padX, labelBaselineY + idx * lineH);
      });

      // Colon & Value cell
      doc.setFont("helvetica", row.boldValue ? "bold" : "normal");
      const valueColor = row.valueColor || COLORS.textDark;
      doc.setTextColor(...valueColor);
      doc.text(":", colonX, labelBaselineY);
      row.valueLines.forEach((line, idx) => {
        doc.text(line, valueTextX, labelBaselineY + idx * lineH);
      });

      y += row.rowH;
    });

    if (options.gapAfter !== 0) {
      y += options.gapAfter ?? 4.0;
    }
  };

  // ─── HEADER DOKUMEN ────────────────────────────────────────────────────────────
  doc.setFont("helvetica", "bold");
  doc.setFontSize(14.5);
  doc.setTextColor(...COLORS.navy);
  doc.text("FORMULIR VERIFIKASI PAYLATER", pageW - marginX, y + 4.5, { align: "right" });

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(...COLORS.textMuted);
  doc.text(
    `ID Pengajuan: ${app.id || "-"} | Tanggal: ${formatPdfTimestamp(app.created_at)}`,
    pageW - marginX,
    y + 9.5,
    { align: "right" }
  );
  y += 14.5;

  // ─── I. DATA PRIBADI ───────────────────────────────────────────────────────────
  const fullName = safeText(app.full_name || app.user_name || app.username);
  const ktpAddr = formatAddress(
    app.ktp_address,
    app.ktp_village,
    app.ktp_district,
    app.ktp_city,
    app.ktp_province
  );
  const domAddr = formatAddress(
    app.domicile_address,
    app.domicile_village,
    app.domicile_district,
    app.domicile_city,
    app.domicile_province
  );
  const statusMap = {
    approved: "Disetujui",
    rejected: "Ditolak",
    pending: "Menunggu Verifikasi",
  };
  const statusLabel = statusMap[app.status] || safeText(app.status);

  drawKeyValueTable(
    [
      { label: "Nama Lengkap", value: fullName },
      { label: "NIK KTP", value: safeText(app.nik) },
      { label: "TTL", value: formatBirthTtl(app.birth_place, app.birth_date) },
      { label: "Alamat KTP", value: ktpAddr },
      { label: "Domisili", value: domAddr },
      { label: "Lama Menempati", value: formatResidenceYears(app.residence_years) },
      { label: "Nama Ibu Kandung", value: safeText(app.mother_name) },
      {
        label: "No. HP / Email",
        value: [app.user_phone, app.user_email].filter(Boolean).join(" / ") || "-",
      },
      {
        label: "Status Pengajuan",
        value:
          app.status === "approved" && Number(app.paylater_limit) > 0
            ? `${statusLabel} (Limit: ${formatRupiah(app.paylater_limit)})`
            : statusLabel,
      },
    ],
    { sectionTitle: "I. DATA PRIBADI", sectionColor: COLORS.navy }
  );

  // ─── II. PEKERJAAN & PENGHASILAN ───────────────────────────────────────────────
  const reqAmount = Number(app.requested_amount) || 0;
  const reqTenor = Number(app.requested_tenor) || 12;
  const estInstallment =
    Number(app.monthly_installment) ||
    (reqAmount > 0 ? Math.round((reqAmount * (1 + 0.02 * (reqTenor / 12))) / reqTenor) : 0);

  drawKeyValueTable(
    [
      { label: "Perusahaan", value: safeText(app.company_name) },
      { label: "Jabatan", value: safeText(app.job_type) },
      { label: "Lama Bekerja", value: safeText(app.work_duration) },
      { label: "Penghasilan", value: formatRupiah(app.monthly_income) },
      {
        label: "Nilai Pengajuan",
        value: reqAmount > 0 ? formatRupiah(reqAmount) : "-",
      },
      {
        label: "Tenor & Estimasi Cicilan",
        value:
          reqAmount > 0
            ? `${reqTenor} Bulan (${formatRupiah(estInstallment)} / bulan)`
            : "-",
      },
    ],
    { sectionTitle: "II. PEKERJAAN & PENGHASILAN", sectionColor: COLORS.teal }
  );

  // ─── III. KONTAK DARURAT ───────────────────────────────────────────────────────
  drawKeyValueTable(
    [
      { label: "Nama Kerabat", value: safeText(app.emergency_name) },
      { label: "Hubungan", value: safeText(app.emergency_relation) },
      { label: "No. HP", value: safeText(app.emergency_phone) },
      { label: "Alamat", value: safeText(app.emergency_address) },
    ],
    { sectionTitle: "III. KONTAK DARURAT", sectionColor: COLORS.coral }
  );

  // ─── IV. KELENGKAPAN DOKUMEN ───────────────────────────────────────────────────
  drawKeyValueTable(
    ATTACHMENT_SPECS.map((spec) => {
      const hasFile = Boolean(app[spec.key]);
      return {
        label: spec.docLabel,
        value: hasFile ? "Ada (Terlampir)" : "Tidak Ada",
        valueColor: hasFile ? COLORS.successText : COLORS.textMuted,
        boldValue: hasFile,
      };
    }),
    { sectionTitle: "IV. KELENGKAPAN DOKUMEN", sectionColor: COLORS.charcoal }
  );

  // ─── V. LAMPIRAN FOTO ──────────────────────────────────────────────────────────
  const attachedItems = ATTACHMENT_SPECS.filter((spec) => Boolean(app[spec.key]));

  // Ambil seluruh gambar secara paralel agar proses cepat
  const loadedImages = await Promise.all(
    attachedItems.map(async (spec) => ({
      ...spec,
      image: await fetchImageAsJpeg(app[spec.key]),
    }))
  );

  const colGap = 8;
  const colW = (contentW - colGap) / 2; // 86mm
  const maxBoxH = 48;
  const captionH = 4.8;
  const rowGap = 5.5;

  const getRowDims = (pair) =>
    pair.map((item) => {
      if (!item.image) return { drawW: colW, drawH: 34 };
      const scale = Math.min(colW / item.image.width, maxBoxH / item.image.height);
      return {
        drawW: item.image.width * scale,
        drawH: item.image.height * scale,
      };
    });

  const firstPair = [loadedImages[0], loadedImages[1]].filter(Boolean);
  const firstRowMinFollow =
    firstPair.length > 0
      ? 8.5 + captionH + Math.max(...getRowDims(firstPair).map((d) => d.drawH)) + rowGap
      : 22;

  drawSectionHeader("V. LAMPIRAN FOTO", COLORS.charcoal, firstRowMinFollow);
  y += 3.5;
  doc.setDrawColor(...COLORS.divider);
  doc.setLineWidth(0.9);
  doc.line(marginX, y, pageW - marginX, y);
  y += 5.0;

  if (loadedImages.length === 0) {
    ensureSpace(12);
    doc.setFont("helvetica", "italic");
    doc.setFontSize(9);
    doc.setTextColor(...COLORS.textMuted);
    doc.text("Tidak ada lampiran foto yang diunggah pemohon.", marginX, y + 4);
    y += 12;
  } else {
    for (let i = 0; i < loadedImages.length; i += 2) {
      const pair = [loadedImages[i], loadedImages[i + 1]].filter(Boolean);
      const dims = getRowDims(pair);

      const rowImgH = Math.max(...dims.map((d) => d.drawH));
      const rowTotalH = captionH + rowImgH + rowGap;

      ensureSpace(rowTotalH);

      pair.forEach((item, colIdx) => {
        const cellX = marginX + colIdx * (colW + colGap);
        const { drawW, drawH } = dims[colIdx];

        // Bold caption label
        doc.setFont("helvetica", "bold");
        doc.setFontSize(9.5);
        doc.setTextColor(...COLORS.textDark);
        doc.text(item.photoLabel, cellX, y + 3.5);

        const imgY = y + captionH;

        if (item.image) {
          doc.addImage(item.image.dataUrl, "JPEG", cellX, imgY, drawW, drawH, undefined, "FAST");
          doc.setDrawColor(...COLORS.border);
          doc.setLineWidth(0.2);
          doc.rect(cellX, imgY, drawW, drawH, "S");
        } else {
          doc.setFillColor(...COLORS.placeholderBg);
          doc.setDrawColor(...COLORS.border);
          doc.setLineWidth(0.2);
          doc.rect(cellX, imgY, colW, 34, "FD");
          doc.setFont("helvetica", "italic");
          doc.setFontSize(8);
          doc.setTextColor(...COLORS.textMuted);
          doc.text("Gambar gagal dimuat", cellX + colW / 2, imgY + 18, { align: "center" });
        }
      });

      y += captionH + rowImgH + rowGap;
    }
  }

  // ─── BLOK TANDA TANGAN PEMOHON ─────────────────────────────────────────────────
  const sigBlockW = 58;
  const sigX = pageW - marginX - sigBlockW;
  const cityRaw = app.domicile_city || app.ktp_city;
  const cityFormatted = formatCityName(cityRaw);
  const dateFormatted = formatSignatureDate(app.created_at);
  const locationDateLine = cityFormatted ? `${cityFormatted}, ${dateFormatted}` : dateFormatted;
  const signerName = (app.full_name || app.user_name || app.username || "-").toUpperCase();
  const signerNameLines = doc.splitTextToSize(signerName, sigBlockW);

  const neededSigH = 34 + signerNameLines.length * 4.2;
  ensureSpace(neededSigH);

  y += 4;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  doc.setTextColor(...COLORS.textDark);
  doc.text(locationDateLine, sigX, y);
  doc.text("Pemohon,", sigX, y + 5);

  const lineY = y + 24;
  doc.setDrawColor(...COLORS.border);
  doc.setLineWidth(0.3);
  doc.line(sigX, lineY, sigX + sigBlockW, lineY);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(9.5);
  doc.setTextColor(...COLORS.textDark);
  signerNameLines.forEach((line, idx) => {
    doc.text(line, sigX, lineY + 4.8 + idx * 4.2);
  });

  // ─── FOOTER HALAMAN ────────────────────────────────────────────────────────────
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p += 1) {
    doc.setPage(p);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.setTextColor(...COLORS.textLight);
    doc.text(
      `Dokumen Verifikasi PayLater - ID #${app.id || "-"}`,
      marginX,
      pageH - 7
    );
    doc.text(`Halaman ${p} dari ${totalPages}`, pageW - marginX, pageH - 7, {
      align: "right",
    });
  }

  const filename = `Verifikasi-PayLater-${app.id || "0"}-${sanitizeFileSlug(fullName)}.pdf`;
  doc.save(filename);
  return filename;
}
