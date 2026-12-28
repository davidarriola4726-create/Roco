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
  const heightClass = compact
    ? 'h-[110px]'
    : 'h-[135px] sm:h-[168px] md:h-[190px] lg:h-[205px] xl:h-[220px]';

  return (
    <img
      src={rocoHeaderBanner}
      alt="ROCO — Fuerza y Firmeza en tu camino"
      className={`block w-full ${heightClass} object-cover object-center m-0 p-0 border-0 outline-none select-none ${
        rounded ? 'rounded-xl' : ''
      }`}
    />
  );
}
