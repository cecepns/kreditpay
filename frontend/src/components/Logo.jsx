import logoBaru from "@/assets/logo-baru.png";
import logoBaruIcon from "@/assets/logo-baru-icon.png";

export default function Logo({
  size = "md",
  variant = "horizontal", // "horizontal" | "stacked" | "icon"
  className = "",
  alt = "Fastkredit",
}) {
  const fullLogoHeights = {
    xs: "h-8",
    sm: "h-10 sm:h-12",
    md: "h-14 sm:h-16",
    lg: "h-20 sm:h-24",
    xl: "h-24 sm:h-28",
  };

  const iconSizes = {
    xs: "h-6 w-6",
    sm: "h-8 w-8",
    md: "h-10 w-10",
    lg: "h-14 w-14",
    xl: "h-20 w-20",
  };

  if (variant === "icon") {
    const s = iconSizes[size] || iconSizes.md;
    return (
      <span className={`inline-flex items-center select-none ${className}`}>
        <img
          src={logoBaruIcon}
          alt={alt}
          className={`${s} object-contain transition hover:opacity-95`}
        />
      </span>
    );
  }

  const h = fullLogoHeights[size] || fullLogoHeights.md;
  return (
    <span className={`inline-flex items-center select-none ${className}`}>
      <img
        src={logoBaru}
        alt={alt}
        className={`${h} w-auto object-contain transition hover:opacity-95`}
      />
    </span>
  );
}
