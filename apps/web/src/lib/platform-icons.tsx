const NAMES: Record<string, string> = { youtube: "YouTube", instagram: "Instagram", facebook: "Facebook", x: "X", reddit: "Reddit" };
const COLORS: Record<string, string> = { youtube: "#e62117", instagram: "#c13584", facebook: "#1877f2", x: "#111111", reddit: "#ff4500" };

export const platformName = (p: string) => NAMES[p] ?? p;

export function PlatformIcon({ platform }: { platform: string }) {
  const c = COLORS[platform] ?? "#5d6877";
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
      {platform === "youtube" ? (<><rect x="1" y="4.5" width="22" height="15" rx="4" fill={c} /><path d="M10 8.7l5.8 3.3-5.8 3.3z" fill="#fff" /></>)
      : platform === "instagram" ? (<g fill="none" stroke={c} strokeWidth="2"><rect x="3" y="3" width="18" height="18" rx="5" /><circle cx="12" cy="12" r="4" /><circle cx="17" cy="7" r="0.6" fill={c} /></g>)
      : (<><circle cx="12" cy="12" r="11" fill={c} /><text x="12" y="16.5" textAnchor="middle" fontSize="13" fontWeight="700" fill="#fff">{platformName(platform)[0].toLowerCase()}</text></>)}
    </svg>
  );
}
