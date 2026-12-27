import rocoHeaderBanner from '../assets/images/roco_header_official.jpg';

interface RocoHeaderBannerProps {
  /** Compact height variant for printed invoices, reports, and order sheets */
  compact?: boolean;
  /** Optional rounded corners for print sheets */
  rounded?: boolean;
}

/**
 * Clean centered official ROCO header image.
 * No extra background bars, borders, or colored wrappers around the image.
 */
export function RocoHeaderBanner({ compact = false, rounded = false }: RocoHeaderBannerProps) {
  const maxHeightClass = compact ? 'max-h-[120px]' : 'max-h-[180px]';

  return (
    <div className="w-full m-0 p-0 flex items-center justify-center bg-transparent">
      <img
        src={rocoHeaderBanner}
        alt="ROCO — Fuerza y Firmeza en tu camino"
        className={`block max-w-full w-auto h-auto ${maxHeightClass} object-contain object-center m-0 p-0 select-none ${
          rounded ? 'rounded-xl' : ''
        }`}
      />
    </div>
  );
}
