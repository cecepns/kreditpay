import { useEffect, useRef, useState } from "react";
import toast from "react-hot-toast";
import { Landmark, Layers, QrCode, UploadCloud, Save } from "lucide-react";
import ResourcePage from "@/components/admin/ResourcePage";
import Button from "@/components/ui/Button";
import Input from "@/components/ui/Input";
import { API_ENDPOINTS } from "@/utils/endpoints";
import { del, get, post, put, upload } from "@/utils/request";
import { fileUrl, formatDateTime } from "@/utils/format";

const E = API_ENDPOINTS.ADMIN.BANKS;

const columns = [
  { key: "bank_name", label: "Nama Bank", sortable: true },
  { key: "account_number", label: "Nomor Rekening" },
  {
    key: "account_name",
    label: "Atas Nama (ID User)",
    sortable: true,
    render: (r) => <span className="font-bold text-slate-800">{r.account_name}</span>,
  },
  {
    key: "is_active",
    label: "Status",
    render: (r) => (
      <span
        className={`rounded-lg px-2.5 py-1 text-xs font-extrabold ${
          r.is_active ? "bg-emerald-100 text-emerald-700" : "bg-slate-100 text-slate-500"
        }`}
      >
        {r.is_active ? "Aktif" : "Nonaktif"}
      </span>
    ),
  },
  { key: "created_at", label: "Dibuat", sortable: true, render: (r) => formatDateTime(r.created_at) },
];

const form = {
  notice:
    "PERINGATAN ADMIN: Mengubah Nomor Rekening atau Atas Nama Rekening dan menekan Simpan akan otomatis mengubah ID Akun seluruh user di database mengikuti Atas Nama ini.",
  initial: { bank_name: "", account_number: "", account_name: "", is_active: "1" },
  toValues: (b) => ({
    bank_name: b.bank_name,
    account_number: b.account_number,
    account_name: b.account_name,
    is_active: String(b.is_active ?? 1),
  }),
  fields: [
    { name: "bank_name", label: "Nama Bank", placeholder: "Contoh: BCA, Mandiri, BRI" },
    { name: "account_number", label: "Nomor Rekening", placeholder: "Contoh: 123456789" },
    {
      name: "account_name",
      label: "Atas Nama Rekening (ID User)",
      placeholder: "Contoh: MAS KU",
      helper: "Otomatis menjadi ID Akun untuk seluruh user ketika disimpan.",
    },
    {
      name: "is_active",
      label: "Status Rekening",
      as: "select",
      options: [
        { value: "1", label: "Aktif (Ditampilkan ke user & sinkron ID User)" },
        { value: "0", label: "Nonaktif (Disembunyikan)" },
      ],
    },
  ],
  validate: (v) => {
    const e = {};
    if (v.bank_name.trim().length < 2) e.bank_name = "Nama bank minimal 2 karakter";
    if (v.account_number.trim().length < 4) e.account_number = "Nomor rekening minimal 4 digit";
    if (v.account_name.trim().length < 3) e.account_name = "Atas nama minimal 3 karakter";
    return e;
  },
};

const api = {
  create: (v) => post(E.LIST, { ...v, is_active: Number(v.is_active) }),
  update: (id, v) => put(E.DETAIL(id), { ...v, is_active: Number(v.is_active) }),
  remove: (id) => del(E.DETAIL(id)),
};

const METHOD_OPTIONS = [
  { id: "bank", label: "Nomor Rekening", desc: "Transfer manual ke rekening bank", icon: Landmark },
  { id: "qris", label: "QRIS", desc: "Scan kode QRIS gambar", icon: QrCode },
  { id: "both", label: "Keduanya", desc: "User bebas pilih Rekening / QRIS", icon: Layers },
];

export default function AdminBanks() {
  const [methodMode, setMethodMode] = useState("bank");
  const [qrisImage, setQrisImage] = useState("");
  const [qrisLabel, setQrisLabel] = useState("QRIS Fastkredit");
  const [savingMode, setSavingMode] = useState(false);
  const [uploadingQris, setUploadingQris] = useState(false);
  const [savingLabel, setSavingLabel] = useState(false);
  const fileInputRef = useRef(null);

  useEffect(() => {
    get(API_ENDPOINTS.SETTINGS.PUBLIC)
      .then((res) => {
        const d = res?.data || {};
        if (d.topup_method_mode) setMethodMode(d.topup_method_mode);
        if (d.topup_qris_image) setQrisImage(d.topup_qris_image);
        if (d.topup_qris_label) setQrisLabel(d.topup_qris_label);
      })
      .catch(() => {});
  }, []);

  const handleModeChange = async (nextMode) => {
    if (nextMode === methodMode || savingMode) return;
    if ((nextMode === "qris" || nextMode === "both") && !qrisImage) {
      toast("Upload gambar QRIS terlebih dahulu agar QRIS tampil di user.", { icon: "ℹ️" });
    }
    setSavingMode(true);
    try {
      await put(API_ENDPOINTS.ADMIN.SETTINGS.UPDATE, { topup_method_mode: nextMode });
      setMethodMode(nextMode);
      toast.success("Metode Top Up berhasil diperbarui");
    } catch (err) {
      toast.error(err.message || "Gagal mengubah metode Top Up");
    } finally {
      setSavingMode(false);
    }
  };

  const handleQrisFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      return toast.error("Ukuran gambar QRIS maksimal 5 MB");
    }
    setUploadingQris(true);
    try {
      const fd = new FormData();
      fd.append("qris", file);
      const res = await upload(E.QRIS, fd);
      if (res?.data?.qris_image) {
        setQrisImage(res.data.qris_image);
      }
      toast.success(res?.message || "Gambar QRIS berhasil diupload");
    } catch (err) {
      toast.error(err.message || "Gagal mengupload gambar QRIS");
    } finally {
      setUploadingQris(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleSaveQrisLabel = async (e) => {
    e.preventDefault();
    setSavingLabel(true);
    try {
      await put(API_ENDPOINTS.ADMIN.SETTINGS.UPDATE, {
        topup_qris_label: qrisLabel.trim() || "QRIS Fastkredit",
      });
      toast.success("Nama QRIS berhasil disimpan");
    } catch (err) {
      toast.error(err.message || "Gagal menyimpan nama QRIS");
    } finally {
      setSavingLabel(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Pengaturan Metode Top Up (Nomor Rekening vs QRIS) */}
      <section className="rounded-3xl bg-white p-5 sm:p-6 shadow-sm ring-1 ring-slate-100 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-black text-slate-900">Metode Pembayaran Top Up</h2>
            <p className="text-xs font-semibold text-slate-500">
              Pilih opsi pembayaran Top Up yang ditampilkan kepada pengguna (Nomor Rekening, QRIS, atau keduanya).
            </p>
          </div>
          <span className="rounded-full bg-primary-50 px-3 py-1 text-xs font-black text-primary-700 ring-1 ring-primary-200">
            Aktif:{" "}
            {methodMode === "qris"
              ? "QRIS"
              : methodMode === "both"
              ? "Rekening & QRIS"
              : "Nomor Rekening"}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {METHOD_OPTIONS.map((opt) => {
            const Icon = opt.icon;
            const active = methodMode === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                disabled={savingMode}
                onClick={() => handleModeChange(opt.id)}
                className={`flex items-center gap-3 rounded-2xl border-2 p-3.5 text-left transition ${
                  active
                    ? "border-primary-700 bg-primary-50/50 shadow-xs"
                    : "border-slate-200 bg-white hover:border-slate-300"
                }`}
              >
                <span
                  className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${
                    active ? "bg-primary-700 text-white" : "bg-slate-100 text-slate-500"
                  }`}
                >
                  <Icon className="h-5 w-5" />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-black text-slate-900">{opt.label}</p>
                  <p className="text-[11px] font-semibold text-slate-500">{opt.desc}</p>
                </div>
              </button>
            );
          })}
        </div>

        {/* Upload & Preview Gambar QRIS */}
        <div className="rounded-2xl border border-slate-100 bg-slate-50/70 p-4 sm:p-5 grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
          <div className="md:col-span-5 flex flex-col items-center justify-center">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={handleQrisFileChange}
            />
            {qrisImage ? (
              <div className="space-y-2 text-center w-full">
                <div className="mx-auto inline-block overflow-hidden rounded-2xl border border-slate-200 bg-white p-2 shadow-xs">
                  <img
                    src={fileUrl(qrisImage)}
                    alt="Gambar QRIS"
                    className="h-40 w-auto mx-auto object-contain"
                  />
                </div>
                <div>
                  <Button
                    type="button"
                    variant="soft"
                    icon={UploadCloud}
                    loading={uploadingQris}
                    onClick={() => fileInputRef.current?.click()}
                    className="!px-4 !py-2 text-xs"
                  >
                    {uploadingQris ? "Mengupload..." : "Ganti Gambar QRIS"}
                  </Button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                disabled={uploadingQris}
                onClick={() => fileInputRef.current?.click()}
                className="flex h-40 w-full flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-slate-200 bg-white p-4 text-center hover:border-primary-400 hover:bg-primary-50/30 transition"
              >
                <QrCode className="h-9 w-9 text-primary-600" />
                <span className="text-xs font-extrabold text-slate-700">
                  {uploadingQris ? "Mengupload QRIS..." : "Upload Gambar QRIS"}
                </span>
                <span className="text-[11px] font-semibold text-slate-400">
                  JPG, PNG, atau WebP (Maks 5 MB)
                </span>
              </button>
            )}
          </div>

          <form onSubmit={handleSaveQrisLabel} className="md:col-span-7 space-y-3">
            <div>
              <h3 className="text-sm font-black text-slate-800">Pengaturan QRIS</h3>
              <p className="text-xs font-semibold text-slate-500">
                Upload gambar QRIS yang akan di-scan oleh pengguna saat memilih metode Top Up QRIS.
              </p>
            </div>
            <Input
              label="Nama / Keterangan QRIS"
              value={qrisLabel}
              onChange={(e) => setQrisLabel(e.target.value)}
              placeholder="Contoh: QRIS Fastkredit"
            />
            <Button type="submit" icon={Save} loading={savingLabel} className="!py-2.5 text-xs">
              Simpan Nama QRIS
            </Button>
          </form>
        </div>
      </section>

      <ResourcePage
        title="Rekening Bank"
        subtitle="Hanya 1 rekening bank aktif. Mengubah nomor & nama rekening otomatis mengubah ID seluruh user."
        listUrl={E.LIST}
        columns={columns}
        form={form}
        api={api}
        canCreate={(list) => !list.loading && !list.search && Number(list.pagination?.total ?? list.rows.length) === 0}
      />
    </div>
  );
}
