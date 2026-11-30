import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import {
  CheckCircle2,
  Eye,
  EyeOff,
  Pencil,
  Plus,
  Radio,
  Search,
  Trash2,
  XCircle,
} from "lucide-react";
import usePaginated from "@/hooks/usePaginated";
import Pagination from "@/components/ui/Pagination";
import Modal from "@/components/ui/Modal";
import Input from "@/components/ui/Input";
import Button from "@/components/ui/Button";
import { EmptyState, ErrorState, ListSkeleton } from "@/components/ui/StateViews";
import { API_ENDPOINTS } from "@/utils/endpoints";
import { del, get, post, put } from "@/utils/request";
import { digitsOnly, formatRupiah } from "@/utils/format";
import { confirmToast } from "@/utils/confirm";

const E = API_ENDPOINTS.ADMIN.LIVE_DISBURSEMENTS;

const INITIAL_FORM = {
  name: "",
  amount: "50000000",
  is_active: 1,
  sort_order: 0,
};

export default function AdminLiveDisbursements() {
  const list = usePaginated(E.LIST, { initialLimit: 10 });
  const [modal, setModal] = useState(null); // null | { mode: "create" | "edit", item?: object }
  const [values, setValues] = useState(INITIAL_FORM);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  const [enabled, setEnabled] = useState(true);
  const [togglingGlobal, setTogglingGlobal] = useState(false);

  useEffect(() => {
    get(API_ENDPOINTS.SETTINGS.PUBLIC)
      .then((res) => {
        const val = res?.data?.live_disbursements_enabled;
        setEnabled(val === undefined ? true : String(val) !== "0");
      })
      .catch(() => {});
  }, []);

  const handleToggleGlobal = async () => {
    const nextVal = enabled ? "0" : "1";
    setTogglingGlobal(true);
    try {
      await put(API_ENDPOINTS.ADMIN.SETTINGS.UPDATE, {
        live_disbursements_enabled: nextVal,
      });
      setEnabled(nextVal === "1");
      toast.success(
        nextVal === "1"
          ? "Ticker Live Pencairan ditampilkan di Beranda user"
          : "Ticker Live Pencairan disembunyikan dari Beranda user"
      );
    } catch (err) {
      toast.error(err.message || "Gagal mengubah status tampil");
    } finally {
      setTogglingGlobal(false);
    }
  };

  const openCreate = () => {
    setValues(INITIAL_FORM);
    setErrors({});
    setModal({ mode: "create" });
  };

  const openEdit = (item) => {
    setValues({
      name: item.name || "",
      amount: String(Math.round(Number(item.amount) || 0)),
      is_active: item.is_active ? 1 : 0,
      sort_order: item.sort_order || 0,
    });
    setErrors({});
    setModal({ mode: "edit", item });
  };

  const closeModal = () => setModal(null);

  const validate = () => {
    const errs = {};
    if (!values.name.trim()) errs.name = "Nama wajib diisi (contoh: Agus Laxxxx)";
    if (!Number(values.amount) || Number(values.amount) <= 0) {
      errs.amount = "Nominal pencairan wajib lebih dari Rp 0";
    }
    return errs;
  };

  const submit = async (e) => {
    e.preventDefault();
    const errs = validate();
    setErrors(errs);
    if (Object.keys(errs).length) return;

    setSaving(true);
    try {
      const payload = {
        name: values.name.trim(),
        amount: Number(values.amount),
        is_active: Number(values.is_active),
        sort_order: parseInt(values.sort_order) || 0,
      };
      if (modal.mode === "edit") {
        const res = await put(E.DETAIL(modal.item.id), payload);
        toast.success(res.message || "Data Live Pencairan diperbarui");
      } else {
        const res = await post(E.CREATE, payload);
        toast.success(res.message || "Data Live Pencairan ditambahkan");
      }
      closeModal();
      list.reload();
    } catch (err) {
      toast.error(err.message || "Gagal menyimpan data");
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (item) => {
    try {
      const next = item.is_active ? 0 : 1;
      await put(E.DETAIL(item.id), {
        name: item.name,
        amount: Number(item.amount),
        sort_order: item.sort_order || 0,
        is_active: next,
      });
      toast.success(next ? "Diaktifkan" : "Dinonaktifkan");
      list.reload();
    } catch (err) {
      toast.error(err.message);
    }
  };

  const remove = async (item) => {
    const yes = await confirmToast({
      title: "Hapus Data Live Pencairan?",
      message: `"${item.name}" (${formatRupiah(item.amount)}) akan dihapus permanen.`,
      confirmText: "Ya, Hapus",
    });
    if (!yes) return;
    try {
      await toast.promise(del(E.DETAIL(item.id)), {
        loading: "Menghapus...",
        success: (res) => res.message || "Berhasil dihapus",
        error: (err) => err.message,
      });
      list.reload();
    } catch {
      // ditangani toast.promise
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-800 flex items-center gap-2">
            <Radio className="h-6 w-6 text-red-500" />
            <span>Live Pencairan</span>
          </h1>
          <p className="mt-1 text-sm font-semibold text-slate-500">
            Kelola daftar nama &amp; nominal pencairan yang tampil bergantian di Beranda pengguna.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleToggleGlobal}
            disabled={togglingGlobal}
            className={`inline-flex items-center gap-1.5 rounded-2xl px-4 py-2.5 text-xs font-black transition ${
              enabled
                ? "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200 hover:bg-emerald-100"
                : "bg-slate-100 text-slate-600 ring-1 ring-slate-200 hover:bg-slate-200"
            }`}
          >
            {enabled ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
            <span>{enabled ? "Tampil di User" : "Disembunyikan"}</span>
          </button>
          <Button icon={Plus} onClick={openCreate}>
            Tambah Data
          </Button>
        </div>
      </div>

      <div className="rounded-3xl bg-white shadow-sm ring-1 ring-slate-100">
        <div className="flex flex-wrap items-center justify-between gap-3 p-4 border-b border-slate-100">
          <div className="relative min-w-0 flex-1 sm:max-w-xs">
            <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={list.search}
              onChange={(e) => list.setSearch(e.target.value)}
              placeholder="Cari nama penerima..."
              className="w-full rounded-2xl border border-slate-100 bg-slate-50 py-2.5 pl-10 pr-4 text-sm font-semibold focus:border-primary-500 focus:outline-none"
            />
          </div>
          <span className="text-xs font-bold text-slate-400">
            Total: {list.pagination.total} Entri
          </span>
        </div>

        {list.loading ? (
          <div className="p-6">
            <ListSkeleton count={4} />
          </div>
        ) : list.error ? (
          <div className="p-6">
            <ErrorState message={list.error} onRetry={list.reload} />
          </div>
        ) : list.rows.length === 0 ? (
          <div className="p-10">
            <EmptyState
              title="Belum Ada Data"
              message="Tambahkan nama dan nominal pencairan untuk ditampilkan pada ticker Live Pencairan."
            />
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {list.rows.map((row) => (
              <div
                key={row.id}
                className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 hover:bg-slate-50/70 transition"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="rounded-lg bg-slate-100 px-2 py-0.5 text-[11px] font-black text-slate-500">
                      #{row.sort_order}
                    </span>
                    <p className="font-extrabold text-slate-900 truncate">{row.name}</p>
                  </div>
                  <p className="mt-1 text-sm font-black text-emerald-600">
                    {formatRupiah(row.amount)}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => toggleActive(row)}
                    className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-extrabold transition ${
                      row.is_active
                        ? "bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                        : "bg-slate-100 text-slate-500 hover:bg-slate-200"
                    }`}
                  >
                    {row.is_active ? (
                      <>
                        <CheckCircle2 className="h-3.5 w-3.5" /> Aktif
                      </>
                    ) : (
                      <>
                        <XCircle className="h-3.5 w-3.5" /> Nonaktif
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => openEdit(row)}
                    aria-label="Edit"
                    className="rounded-xl p-2 text-primary-700 hover:bg-primary-50 transition"
                  >
                    <Pencil className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => remove(row)}
                    aria-label="Hapus"
                    className="rounded-xl p-2 text-rose-500 hover:bg-rose-50 transition"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        <Pagination
          pagination={list.pagination}
          onPage={list.setPage}
          limit={list.limit}
          onLimit={list.setLimit}
        />
      </div>

      <Modal
        open={!!modal}
        onClose={closeModal}
        title={modal?.mode === "edit" ? "Edit Live Pencairan" : "Tambah Live Pencairan"}
      >
        <form onSubmit={submit} className="space-y-4" noValidate>
          <Input
            label="Nama Penerima (Disarankan Disamarkan)"
            placeholder="Contoh: Agus Laxxxx"
            value={values.name}
            error={errors.name}
            onChange={(e) => setValues((v) => ({ ...v, name: e.target.value }))}
          />
          <div>
            <Input
              label="Nominal Pencairan (Rp)"
              inputMode="numeric"
              placeholder="50000000"
              value={values.amount}
              error={errors.amount}
              onChange={(e) => setValues((v) => ({ ...v, amount: digitsOnly(e.target.value) }))}
            />
            {values.amount && (
              <p className="mt-1 text-xs font-extrabold text-emerald-600">
                Preview: {formatRupiah(values.amount)}
              </p>
            )}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Urutan Tampil"
              type="number"
              value={values.sort_order}
              onChange={(e) => setValues((v) => ({ ...v, sort_order: e.target.value }))}
            />
            <div>
              <label className="block text-xs font-extrabold uppercase tracking-wider text-slate-400 mb-1.5">
                Status
              </label>
              <select
                value={values.is_active}
                onChange={(e) => setValues((v) => ({ ...v, is_active: Number(e.target.value) }))}
                className="w-full rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm font-bold text-slate-800 focus:border-primary-600 focus:outline-none"
              >
                <option value={1}>Aktif</option>
                <option value={0}>Nonaktif</option>
              </select>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <Button type="button" variant="ghost" onClick={closeModal} disabled={saving}>
              Batal
            </Button>
            <Button type="submit" loading={saving}>
              {modal?.mode === "edit" ? "Simpan Perubahan" : "Tambahkan"}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
