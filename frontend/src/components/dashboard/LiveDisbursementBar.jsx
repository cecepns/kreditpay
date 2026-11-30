import { CheckCircle2 } from "lucide-react";
import { formatRupiah } from "@/utils/format";

/** Logo badge merah bergaya Live Streaming (sesuai referensi desain). */
function LiveBadgeLogo() {
  return (
    <svg
      viewBox="0 0 185 68"
      className="h-8 sm:h-9 w-auto shrink-0 drop-shadow-xs select-none"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-label="LIVE PENCAIRAN"
    >
      {/* Top white skewed banner: LIVE */}
      <path
        d="M36 9 L144 9 L136 33 L36 33 Z"
        fill="#FFFFFF"
        stroke="#1E293B"
        strokeWidth="3.2"
        strokeLinejoin="round"
      />
      <text
        x="86"
        y="26"
        textAnchor="middle"
        fill="#EF2323"
        fontSize="18"
        fontWeight="900"
        fontStyle="italic"
        fontFamily="system-ui, -apple-system, sans-serif"
      >
        LIVE
      </text>

      {/* Bottom red skewed banner: PENCAIRAN */}
      <path
        d="M36 33 L166 33 L176 57 L36 57 Z"
        fill="#EF2323"
        stroke="#1E293B"
        strokeWidth="3.2"
        strokeLinejoin="round"
      />
      <text
        x="109"
        y="49.5"
        textAnchor="middle"
        fill="#FFFFFF"
        fontSize="13.5"
        fontWeight="900"
        fontFamily="system-ui, -apple-system, sans-serif"
        letterSpacing="0.4"
      >
        PENCAIRAN
      </text>

      {/* Left red circle with white play triangle */}
      <circle
        cx="32"
        cy="34"
        r="26"
        fill="#EF2323"
        stroke="#1E293B"
        strokeWidth="3.5"
      />
      <polygon points="24,20 46,34 24,48" fill="#FFFFFF" />
    </svg>
  );
}

/** Ticker Live Pencairan dana memanjang ke samping (marquee) di Beranda user. */
export default function LiveDisbursementBar({ items = [], loading = false }) {
  if (loading) {
    return (
      <div className="h-14 animate-pulse rounded-2xl bg-white shadow-sm ring-1 ring-slate-100" />
    );
  }

  if (!Array.isArray(items) || items.length === 0) {
    return null;
  }

  // Duplikasi 2x agar loop marquee mulus tanpa jeda
  const trackItems = [...items, ...items];
  const durationSec = Math.max(14, items.length * 4.5);

  return (
    <section
      aria-label="Live Pencairan"
      className="flex items-center gap-3.5 rounded-2xl bg-white px-3.5 py-3 shadow-sm ring-1 ring-slate-100 overflow-hidden"
    >
      <div className="shrink-0 pr-3 border-r border-slate-100">
        <LiveBadgeLogo />
      </div>

      <div className="relative min-w-0 flex-1 overflow-hidden [mask-image:linear-gradient(to_right,transparent,black_5%,black_95%,transparent)]">
        <div
          style={{ animationDuration: `${durationSec}s` }}
          className="animate-live-marquee flex w-max items-center gap-5 pr-5 hover:[animation-play-state:paused]"
        >
          {trackItems.map((item, idx) => (
            <div
              key={`${item.id}-${idx}`}
              className="inline-flex shrink-0 items-center gap-3 whitespace-nowrap rounded-xl bg-slate-50 px-3.5 py-2 ring-1 ring-slate-100"
            >
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 shrink-0" />
              <span className="text-xs font-extrabold text-slate-800">{item.name}</span>
              <span className="inline-flex items-center gap-1.5 text-xs font-black text-emerald-600 tabular-nums">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                {formatRupiah(item.amount)}
              </span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
