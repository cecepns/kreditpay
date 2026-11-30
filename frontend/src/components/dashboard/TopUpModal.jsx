import { useEffect, useRef, useState } from "react";
import toast from "react-hot-toast";
import { ArrowLeft, Check, Copy, Landmark, QrCode, TriangleAlert, UploadCloud, X } from "lucide-react";
import Modal from "@/components/ui/Modal";
import Input from "@/components/ui/Input";
import Button from "@/components/ui/Button";
import LoadingTransition from "@/components/ui/LoadingTransition";
import useAuth from "@/hooks/useAuth";
import { API_ENDPOINTS } from "@/utils/endpoints";
import { get, upload } from "@/utils/request";
import { digitsOnly, fileUrl, formatRupiah } from "@/utils/format";

const PRESET_AMOUNTS = [1000000, 2500000, 3500000, 5000000, 10000000, 20000000];
const generateUniqueCode = () => Math.floor(100 + Math.random() * 900);

export default function TopUpModal({ open, onClose, onDone, initialAmount = "" }) {
  const { user } = useAuth();
  const [step, setStep] = useState("form"); // "form" | "confirm" | "upload"
  const [amount, setAmount] = useState("");
  const [uniqueCode, setUniqueCode] = useState(generateUniqueCode);
  const [banks, setBanks] = useState([]);
  const [selectedBankId, setSelectedBankId] = useState(null);
  const [methodMode, setMethodMode] = useState("bank"); // "bank" | "qris" | "both"
  const [paymentMethod, setPaymentMethod] = useState("bank"); // "bank" | "qris"
  const [qrisImage, setQrisImage] = useState("");
  const [qrisLabel, setQrisLabel] = useState("QRIS Fastkredit");
  const [loadingBanks, setLoadingBanks] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [loadingStage, setLoadingStage] = useState(null);
  const [reference, setReference] = useState("");

  // Bukti pembayaran
  const [proofFile, setProofFile] = useState(null);
  const [proofPreview, setProofPreview] = useState(null);
  const fileInputRef = useRef(null);
  const transitionTimerRef = useRef(null);
  const isOpenRef = useRef(open);

  isOpenRef.current = open;

  const clearTransition = () => {
    if (transitionTimerRef.current) {
      clearTimeout(transitionTimerRef.current);
      transitionTimerRef.current = null;
    }
    setLoadingStage(null);
  };

  // Ambil daftar rekening bank aktif & acak kode unik 3 digit otomatis saat masuk menu topup
  useEffect(() => {
    if (!open) {
      clearTransition();
      return;
    }
    clearTransition();
    setStep("form");
    setAmount(initialAmount ? String(initialAmount) : "");
    setUniqueCode(generateUniqueCode());
    setProofFile(null);
    setProofPreview(null);
    setSubmitting(false);
    setLoadingBanks(true);
    Promise.all([
      get(API_ENDPOINTS.BANKS.LIST),
      get(API_ENDPOINTS.SETTINGS.PUBLIC).catch(() => ({ data: {} })),
    ])
      .then(([banksRes, settingsRes]) => {
        const list = banksRes.data || [];
        setBanks(list);
        if (list.length > 0) setSelectedBankId(list[0].id);

        const s = settingsRes?.data || {};
        const qImg = s.topup_qris_image || "";
        const mode = s.topup_method_mode || "bank";
        setQrisImage(qImg);
        setQrisLabel(s.topup_qris_label || "QRIS Fastkredit");
        setMethodMode(mode);

        if (mode === "qris" && qImg) {
          setPaymentMethod("qris");
        } else {
          setPaymentMethod("bank");
        }
      })
      .catch((err) => toast.error(err.message))
      .finally(() => setLoadingBanks(false));

    return () => {
      if (transitionTimerRef.current) {
        clearTimeout(transitionTimerRef.current);
        transitionTimerRef.current = null;
      }
    };
  }, [open, initialAmount]);

  const isLocked = step === "confirm" || step === "upload";

  const handleClose = () => {
    if (submitting || isLocked) return;
    clearTransition();
    onClose?.();
  };

  const selectedBank = banks.find((b) => b.id === Number(selectedBankId)) || banks[0];
  const baseAmount = Number(amount) || 0;
  const totalAmount = baseAmount > 0 ? baseAmount + uniqueCode : 0;
  const formattedTotal = formatRupiah(totalAmount);
  const totalMainPart = formattedTotal.length > 3 ? formattedTotal.slice(0, -3) : formattedTotal;
  const totalUniqueDigits = formattedTotal.length > 3 ? formattedTotal.slice(-3) : "";

  const handleCopy = (text, fieldName) => {
    if (!text) return;
    navigator.clipboard.writeText(String(text));
    toast.success(`${fieldName} disalin ke clipboard`);
  };

  const handleProceedToConfirm = (e) => {
    e.preventDefault();
    const n = Number(amount);
    if (!n) return toast.error("Masukkan nominal top up");
    if (n < 10000) return toast.error("Minimal top up Rp 10.000");
    if (n > 50000000) return toast.error("Maksimal top up Rp 50.000.000");
    if (paymentMethod === "qris") {
      if (!qrisImage) return toast.error("Gambar QRIS belum tersedia");
    } else if (!selectedBank) {
      return toast.error("Pilih rekening bank tujuan");
    }

    const random10 = Math.floor(1000000000 + Math.random() * 9000000000);
    setReference(`USR${random10}`);

    clearTransition();
    setLoadingStage({
      key: `topup_confirm_${Date.now()}`,
      title: "Menyiapkan Konfirmasi Top Up...",
      subtitle: "Sistem sedang membuat rincian pembayaran dan kode unik Anda.",
    });
    transitionTimerRef.current = setTimeout(() => {
      transitionTimerRef.current = null;
      setLoadingStage(null);
      setStep("confirm");
    }, 5000);
  };

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 4 * 1024 * 1024) {
      return toast.error("Ukuran foto maksimal 4MB");
    }
    setProofFile(file);
    const reader = new FileReader();
    reader.onload = () => setProofPreview(reader.result);
    reader.readAsDataURL(file);
  };

  const handleRemoveProof = () => {
    setProofFile(null);
    setProofPreview(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleSubmitWithProof = async () => {
    if (!proofFile) {
      return toast.error("Silakan pilih foto bukti transfer terlebih dahulu");
    }

    setSubmitting(true);
    setLoadingStage({
      key: `topup_upload_${Date.now()}`,
      title: "Mengirim Bukti Pembayaran...",
      subtitle: "Mohon tunggu, sistem sedang memproses dan menyimpan bukti transfer Anda.",
    });

    const startTime = Date.now();
    try {
      const fd = new FormData();
      fd.append("amount", totalAmount);
      if (paymentMethod === "qris") {
        fd.append("bank_name", qrisLabel || "QRIS");
        fd.append("account_number", "QRIS");
        fd.append("account_name", qrisLabel || "QRIS");
      } else {
        fd.append("bank_id", selectedBank?.id);
        fd.append("bank_name", selectedBank?.bank_name);
        fd.append("account_number", selectedBank?.account_number);
        fd.append("account_name", selectedBank?.account_name);
      }
      fd.append("reference", reference);
      fd.append("proof", proofFile);

      const res = await upload(API_ENDPOINTS.WALLET.TOPUP, fd);
      const elapsed = Date.now() - startTime;
      const remaining = Math.max(0, 5000 - elapsed);
      if (remaining > 0) {
        await new Promise((resolve) => {
          transitionTimerRef.current = setTimeout(resolve, remaining);
        });
      }
      if (!isOpenRef.current) return;
      toast.success(res.message || "Bukti pembayaran berhasil diunggah! Menunggu verifikasi admin.");
      onDone?.();
      clearTransition();
      onClose?.();
    } catch (err) {
      clearTransition();
      toast.error(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  if (!open) return null;

  return (
    <Modal
      open={open}
      onClose={handleClose}
      closable={!loadingStage && !isLocked}
      title={!loadingStage && step === "form" ? "Top Up Saldo" : undefined}
    >
      {loadingStage ? (
        <LoadingTransition
          title={loadingStage.title}
          subtitle={loadingStage.subtitle}
          progressKey={loadingStage.key}
        />
      ) : (
        <>
          {step === "form" && (
        <form onSubmit={handleProceedToConfirm} className="space-y-5" noValidate>
          <div>
            <label className="mb-2 block text-xs font-extrabold uppercase tracking-wide text-slate-400">
              Pilih Nominal Cepat
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {PRESET_AMOUNTS.map((nom) => (
                <button
                  key={nom}
                  type="button"
                  onClick={() => setAmount(String(nom))}
                  className={`rounded-2xl border px-2 py-2.5 text-xs font-extrabold transition whitespace-nowrap ${
                    Number(amount) === nom
                      ? "border-primary-600 bg-primary-50 text-primary-700 shadow-sm"
                      : "border-slate-100 bg-slate-50 text-slate-700 hover:bg-slate-100"
                  }`}
                >
                  {formatRupiah(nom)}
                </button>
              ))}
            </div>
          </div>

          <div>
            <Input
              label="Nominal Lainnya"
              placeholder="Minimal Rp 10.000"
              inputMode="numeric"
              value={amount}
              onChange={(e) => setAmount(digitsOnly(e.target.value))}
            />
            {amount ? (
              <p className="mt-1.5 text-sm font-extrabold text-primary-700">
                Total: {formatRupiah(amount)}
              </p>
            ) : null}
          </div>

          <div>
            {methodMode === "both" && qrisImage && (
              <div className="mb-4">
                <label className="mb-2 block text-xs font-extrabold uppercase tracking-wide text-slate-400">
                  Pilih Metode Pembayaran
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setPaymentMethod("bank")}
                    className={`flex items-center justify-center gap-2 rounded-2xl border p-3 text-xs font-extrabold transition ${
                      paymentMethod === "bank"
                        ? "border-primary-600 bg-primary-50 text-primary-700 ring-1 ring-primary-600"
                        : "border-slate-100 bg-slate-50 text-slate-600 hover:bg-slate-100"
                    }`}
                  >
                    <Landmark className="h-4 w-4" />
                    <span>Nomor Rekening</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPaymentMethod("qris")}
                    className={`flex items-center justify-center gap-2 rounded-2xl border p-3 text-xs font-extrabold transition ${
                      paymentMethod === "qris"
                        ? "border-primary-600 bg-primary-50 text-primary-700 ring-1 ring-primary-600"
                        : "border-slate-100 bg-slate-50 text-slate-600 hover:bg-slate-100"
                    }`}
                  >
                    <QrCode className="h-4 w-4" />
                    <span>QRIS</span>
                  </button>
                </div>
              </div>
            )}

            {paymentMethod === "qris" && qrisImage ? (
              <div className="rounded-2xl border border-primary-200 bg-primary-50/50 p-4 flex items-center gap-3">
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-primary-700 text-white">
                  <QrCode className="h-6 w-6" />
                </span>
                <div>
                  <p className="text-sm font-black text-slate-900">Pembayaran via QRIS</p>
                  <p className="text-xs font-semibold text-slate-500">
                    Kode QRIS ({qrisLabel}) akan tampil di halaman konfirmasi.
                  </p>
                </div>
              </div>
            ) : !loadingBanks && banks.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50 p-4 text-center text-sm font-semibold text-slate-500">
                Belum ada rekening bank yang aktif. Silakan hubungi admin.
              </div>
            ) : null}
          </div>

          <Button
            type="submit"
            disabled={!amount || loadingBanks || (paymentMethod === "qris" ? !qrisImage : banks.length === 0)}
            className="w-full"
          >
            Lanjut ke Konfirmasi
          </Button>
        </form>
      )}

      {step === "confirm" && (
        /* STEP 2: KONFIRMASI TOP UP (Gaya Kartu Virtual Account Modern) */
        <div className="space-y-4">
          {/* Header Status & No Transaksi */}
          <div className="text-center space-y-1.5">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-3 py-1 text-[11px] font-black text-amber-700 ring-1 ring-amber-200/80">
              <span className="h-2 w-2 rounded-full bg-amber-500 animate-pulse" />
              <span>Menunggu Pembayaran</span>
            </span>
            <h2 className="text-xl font-black text-slate-900">Konfirmasi Top Up</h2>
            <button
              type="button"
              onClick={() => handleCopy(reference, "No Transaksi")}
              className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1 text-xs font-bold text-slate-600 hover:bg-slate-200 transition"
              title="Salin No Transaksi"
            >
              <span>No. Transaksi: <b className="text-slate-900">{reference}</b></span>
              <Copy className="h-3 w-3 text-slate-400" />
            </button>
          </div>

          {/* Hero Card: Kartu Virtual Account / QRIS Modern */}
          {paymentMethod === "qris" && qrisImage ? (
            <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#3B2676] via-primary-800 to-indigo-950 p-4 text-white shadow-xl shadow-primary-900/20 space-y-3">
              <div className="pointer-events-none absolute -top-12 -right-12 h-32 w-32 rounded-full bg-white/10 blur-xl" />
              <div className="relative flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-black backdrop-blur-xs">
                  <QrCode className="h-3.5 w-3.5" />
                  <span>{qrisLabel}</span>
                </span>
                <button
                  type="button"
                  onClick={() =>
                    handleCopy(
                      user?.account_id || selectedBank?.account_name || (user?.id ? `USR${String(user.id).padStart(6, "0")}` : "-"),
                      "ID Akun"
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[11px] font-extrabold hover:bg-white/25 transition"
                >
                  <span>ID: {user?.account_id || selectedBank?.account_name || (user?.id ? `USR${String(user.id).padStart(6, "0")}` : "-")}</span>
                  <Copy className="h-3 w-3" />
                </button>
              </div>

              <div className="relative rounded-2xl bg-white p-3 text-center shadow-inner">
                <img
                  src={fileUrl(qrisImage)}
                  alt={qrisLabel}
                  className="max-h-56 w-auto mx-auto rounded-xl object-contain"
                />
                <p className="mt-2 text-[11px] font-bold text-slate-500">
                  Scan QRIS di atas melalui M-Banking atau E-Wallet sesuai Total Bayar
                </p>
              </div>
            </div>
          ) : (
            <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#3B2676] via-primary-800 to-indigo-950 p-5 text-white shadow-xl shadow-primary-900/25 space-y-4">
              <div className="pointer-events-none absolute -top-16 -right-14 h-40 w-40 rounded-full bg-white/10 blur-xl" />
              <div className="pointer-events-none absolute -bottom-16 -left-14 h-36 w-36 rounded-full bg-indigo-400/15 blur-xl" />

              {/* Baris Atas: Nama Bank + Tag */}
              <div className="relative flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className="grid h-9 w-9 place-items-center rounded-xl bg-white/15 backdrop-blur-xs ring-1 ring-white/20">
                    <Landmark className="h-5 w-5 text-white" />
                  </span>
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-wider text-white/65">
                      Bank Tujuan
                    </p>
                    <p className="text-base font-black tracking-wide uppercase">
                      {selectedBank?.bank_name}
                    </p>
                  </div>
                </div>
                <span className="rounded-full bg-white/15 px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wider text-white/90">
                  Transfer Bank
                </span>
              </div>

              {/* Nomor Rekening Besar + Tombol Salin */}
              <div className="relative rounded-2xl bg-white/10 p-3.5 backdrop-blur-xs ring-1 ring-white/15 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-white/70">
                    Nomor Rekening Tujuan
                  </p>
                  <p className="mt-0.5 font-mono text-lg sm:text-xl font-black tracking-wider truncate">
                    {selectedBank?.account_number}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleCopy(selectedBank?.account_number, "No Rekening")}
                  className="shrink-0 inline-flex items-center gap-1.5 rounded-xl bg-white px-3 py-2 text-xs font-black text-primary-800 shadow-sm hover:bg-slate-100 active:scale-95 transition"
                >
                  <Copy className="h-3.5 w-3.5" />
                  <span>Salin</span>
                </button>
              </div>

              {/* Baris Bawah: ID Akun */}
              <div className="relative flex items-center justify-between border-t border-white/15 pt-3 text-xs">
                <span className="font-bold text-white/70">ID Akun</span>
                <button
                  type="button"
                  onClick={() =>
                    handleCopy(
                      user?.account_id || selectedBank?.account_name || (user?.id ? `USR${String(user.id).padStart(6, "0")}` : "-"),
                      "ID Akun"
                    )
                  }
                  className="inline-flex items-center gap-1.5 font-black text-white hover:text-emerald-300 transition"
                >
                  <span>{user?.account_id || selectedBank?.account_name || (user?.id ? `USR${String(user.id).padStart(6, "0")}` : "-")}</span>
                  <Copy className="h-3.5 w-3.5 text-white/75" />
                </button>
              </div>
            </div>
          )}

          {/* Kartu Highlight Total Pembayaran */}
          <div className="rounded-2xl border border-emerald-200/80 bg-gradient-to-r from-emerald-50/80 via-white to-teal-50/70 p-4 shadow-xs">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-xs font-extrabold uppercase tracking-wide text-slate-500">
                  Total Bayar
                </p>
                {uniqueCode > 0 && (
                  <p className="text-[11px] font-bold text-emerald-700 mt-0.5">
                    Termasuk kode unik ({uniqueCode})
                  </p>
                )}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className="text-lg sm:text-xl font-black text-slate-900">
                  {totalMainPart}
                  {totalUniqueDigits && (
                    <span className="ml-0.5 inline-block rounded-lg bg-emerald-100 px-1.5 py-0.5 text-emerald-700 ring-1 ring-emerald-300">
                      {totalUniqueDigits}
                    </span>
                  )}
                </span>
                <button
                  type="button"
                  onClick={() => handleCopy(totalAmount, "Total Bayar")}
                  className="shrink-0 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-black text-white shadow-xs hover:bg-emerald-700 active:scale-95 transition"
                >
                  Salin
                </button>
              </div>
            </div>
          </div>

          {/* Kotak Peringatan Ringkas */}
          <div className="flex items-start gap-2.5 rounded-2xl border border-rose-200/80 bg-rose-50/80 px-4 py-3 text-left">
            <TriangleAlert className="h-5 w-5 shrink-0 text-rose-500 mt-0.5" />
            <p className="text-xs font-bold leading-relaxed text-rose-700">
              Pastikan sebelum transfer, Nama rekening tujuan sudah sesuai dengan nomor ID Akun Anda di bagian menu akun
            </p>
          </div>

          {/* Tombol Aksi: Lanjutkan (Menuju Step Upload Bukti) */}
          <div className="pt-1">
            <button
              type="button"
              onClick={() => setStep("upload")}
              className="w-full rounded-2xl bg-gradient-to-r from-[#00c9a7] to-[#00b596] py-3.5 text-center text-base font-black text-white shadow-lg shadow-[#00c9a7]/30 transition hover:brightness-105 active:scale-[0.99]"
            >
              Lanjutkan
            </button>
          </div>
        </div>
      )}

      {step === "upload" && (
        /* STEP 3: UPLOAD BUKTI BAYAR */
        <div className="space-y-4">
          <div className="text-center">
            <h2 className="text-xl font-extrabold text-slate-900">
              Upload Bukti Pembayaran
            </h2>
            <p className="mt-1 text-xs font-semibold text-slate-500">
              Unggah struk atau bukti transfer m-banking Anda untuk diverifikasi admin.
            </p>
          </div>

          {/* Ringkasan Singkat Transaksi */}
          <div className="flex items-center justify-between rounded-2xl border border-slate-100 bg-slate-50 p-3.5 text-xs">
            <div>
              <p className="text-slate-400 font-bold">No Transaksi</p>
              <p className="font-extrabold text-slate-800">{reference}</p>
            </div>
            <div className="text-right">
              <p className="text-slate-400 font-bold">Total Transfer</p>
              <p className="font-black text-primary-700 text-sm">{formattedTotal}</p>
            </div>
          </div>

          {/* Upload Area Box */}
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={handleFileChange}
            className="hidden"
          />

          {!proofPreview ? (
            <div
              onClick={() => fileInputRef.current?.click()}
              className="group flex flex-col items-center justify-center rounded-3xl border-2 border-dashed border-slate-200 bg-slate-50/70 p-6 text-center cursor-pointer transition hover:border-primary-500 hover:bg-primary-50/20"
            >
              <span className="grid h-14 w-14 place-items-center rounded-2xl bg-primary-100 text-primary-700 transition group-hover:scale-105">
                <UploadCloud className="h-7 w-7" />
              </span>
              <p className="mt-3 text-sm font-extrabold text-slate-800">
                Pilih Foto Bukti Transfer
              </p>
              <p className="mt-1 text-xs font-semibold text-slate-400">
                Format JPG, PNG, atau WEBP (Maksimal 4MB)
              </p>
              <button
                type="button"
                className="mt-4 rounded-xl bg-white px-4 py-2 text-xs font-black text-primary-700 shadow-sm ring-1 ring-slate-200 hover:bg-slate-50"
              >
                Pilih File dari Galeri
              </button>
            </div>
          ) : (
            <div className="relative rounded-3xl border border-slate-200 bg-white p-3 shadow-sm">
              <div className="relative overflow-hidden rounded-2xl bg-slate-100 max-h-56 flex justify-center">
                <img
                  src={proofPreview}
                  alt="Pratinjau Bukti Transfer"
                  className="max-h-56 w-auto object-contain"
                />
                <button
                  type="button"
                  onClick={handleRemoveProof}
                  className="absolute top-2 right-2 grid h-8 w-8 place-items-center rounded-full bg-slate-900/70 text-white hover:bg-slate-900 transition"
                  title="Hapus foto"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="mt-2.5 flex items-center justify-between px-1 text-xs">
                <span className="truncate max-w-[200px] font-bold text-slate-700">
                  {proofFile?.name}
                </span>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="font-extrabold text-primary-700 hover:underline"
                >
                  Ganti Foto
                </button>
              </div>
            </div>
          )}

          {/* Tombol Aksi */}
          <div className="flex items-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => setStep("confirm")}
              disabled={submitting}
              className="flex items-center justify-center gap-1.5 rounded-2xl bg-slate-100 py-3.5 px-4 font-extrabold text-slate-700 transition hover:bg-slate-200 disabled:opacity-60"
            >
              <ArrowLeft className="h-4 w-4" />
              Kembali
            </button>
            <button
              type="button"
              onClick={handleSubmitWithProof}
              disabled={submitting || !proofFile}
              className="flex-1 rounded-2xl bg-primary-700 py-3.5 text-center font-extrabold text-white shadow-lg shadow-primary-700/30 transition hover:bg-primary-800 disabled:opacity-50 flex items-center justify-center gap-2"
            >
              {submitting ? "Mengunggah..." : "Kirim Bukti Pembayaran"}
            </button>
          </div>
        </div>
      )}
        </>
      )}
    </Modal>
  );
}
