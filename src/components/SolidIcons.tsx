import React from 'react';

import type { PlatformType } from '../types';

interface IconProps {
  className?: string;
}

/** Brand Logo: App Store style vibrant blue rounded square with woven white "A.i" mark */
export function BrandLogo({ className = 'w-12 h-12' }: IconProps) {
  const uid = React.useId().replace(/:/g, '');
  const bgId = `ai-bg-${uid}`;
  const sheenId = `ai-sheen-${uid}`;
  const depthId = `ai-depth-${uid}`;
  const whiteId = `ai-white-${uid}`;
  const shadowId = `ai-shadow-${uid}`;
  const maskHId = `ai-mask-h-${uid}`;
  const maskRId = `ai-mask-r-${uid}`;

  return (
    <svg
      viewBox="0 0 512 512"
      className={`${className} shrink-0 select-none`}
      role="img"
      aria-label="A.i Store"
    >
      <defs>
        <linearGradient id={bgId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#22C4FF" />
          <stop offset="50%" stopColor="#1486FC" />
          <stop offset="100%" stopColor="#0A4EE4" />
        </linearGradient>
        <radialGradient id={sheenId} cx="50%" cy="6%" r="65%">
          <stop offset="0%" stopColor="#80E4FF" stopOpacity="0.42" />
          <stop offset="68%" stopColor="#22C4FF" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={depthId} cx="50%" cy="100%" r="70%">
          <stop offset="0%" stopColor="#042B98" stopOpacity="0.34" />
          <stop offset="72%" stopColor="#042B98" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={whiteId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="100%" stopColor="#EAF3FF" />
        </linearGradient>
        <filter id={shadowId} x="-15%" y="-15%" width="130%" height="140%">
          <feDropShadow dx="0" dy="9" stdDeviation="11" floodColor="#042882" floodOpacity="0.32" />
        </filter>
        <mask id={maskHId}>
          <rect width="512" height="512" fill="white" />
          <line x1="168" y1="146" x2="270" y2="342" stroke="black" strokeWidth="64" strokeLinecap="round" />
        </mask>
        <mask id={maskRId}>
          <rect width="512" height="512" fill="white" />
          <line x1="204" y1="146" x2="102" y2="342" stroke="black" strokeWidth="64" strokeLinecap="round" />
        </mask>
      </defs>
      <rect width="512" height="512" rx="116" fill={`url(#${bgId})`} />
      <rect width="512" height="512" rx="116" fill={`url(#${sheenId})`} />
      <rect width="512" height="512" rx="116" fill={`url(#${depthId})`} />
      <rect
        x="2"
        y="2"
        width="508"
        height="508"
        rx="114"
        fill="none"
        stroke="#FFFFFF"
        strokeOpacity="0.18"
        strokeWidth="4"
      />
      <g transform="translate(9, 12)" filter={`url(#${shadowId})`} strokeLinecap="round">
        <line
          x1="88"
          y1="288"
          x2="284"
          y2="288"
          stroke={`url(#${whiteId})`}
          strokeWidth="42"
          mask={`url(#${maskHId})`}
        />
        <line
          x1="168"
          y1="146"
          x2="270"
          y2="342"
          stroke={`url(#${whiteId})`}
          strokeWidth="42"
          mask={`url(#${maskRId})`}
        />
        <line x1="204" y1="146" x2="102" y2="342" stroke={`url(#${whiteId})`} strokeWidth="42" />
        <circle cx="342" cy="342" r="22" fill={`url(#${whiteId})`} />
        <line x1="406" y1="240" x2="406" y2="342" stroke={`url(#${whiteId})`} strokeWidth="42" />
        <circle cx="406" cy="178" r="22.5" fill={`url(#${whiteId})`} />
      </g>
    </svg>
  );
}

/** Solid Filled Icons */
export function SolidHomeIcon({ className = 'w-5 h-5' }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M12.71 2.29a1 1 0 0 0-1.42 0l-9 9A1 1 0 0 0 3 13h1v7a2 2 0 0 0 2 2h4a1 1 0 0 0 1-1v-5h2v5a1 1 0 0 0 1 1h4a2 2 0 0 0 2-2v-7h1a1 1 0 0 0 .71-1.71l-9-9Z" />
    </svg>
  );
}

export function SolidCompassIcon({ className = 'w-5 h-5' }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M12 2C6.477 2 2 6.477 2 12s4.477 10 10 10 10-4.477 10-10S17.523 2 12 2Zm4.26 6.24a.75.75 0 0 1 .2.8l-2 5.5a.75.75 0 0 1-.46.46l-5.5 2a.75.75 0 0 1-.96-.96l2-5.5a.75.75 0 0 1 .46-.46l5.5-2a.75.75 0 0 1 .76.16ZM12 13a1 1 0 1 0 0-2 1 1 0 0 0 0 2Z"
      />
    </svg>
  );
}

export function SolidAppsIcon({ className = 'w-5 h-5' }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <rect x="3" y="3" width="8" height="8" rx="2.5" />
      <rect x="13" y="3" width="8" height="8" rx="2.5" />
      <rect x="3" y="13" width="8" height="8" rx="2.5" />
      <rect x="13" y="13" width="8" height="8" rx="2.5" />
    </svg>
  );
}

export function SolidGameIcon({ className = 'w-5 h-5' }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M17.5 6h-11C3.47 6 1 8.47 1 11.5v3.26C1 16.55 2.45 18 4.24 18c.9 0 1.75-.37 2.36-1.02L8.4 15h7.2l1.8 1.98c.61.65 1.46 1.02 2.36 1.02 1.79 0 3.24-1.45 3.24-3.24V11.5C23 8.47 20.53 6 17.5 6ZM9.5 11.75H8.25V13a.75.75 0 0 1-1.5 0v-1.25H5.5a.75.75 0 0 1 0-1.5h1.25V9a.75.75 0 0 1 1.5 0v1.25H9.5a.75.75 0 0 1 0 1.5ZM15.5 13a1 1 0 1 1 0-2 1 1 0 0 1 0 2Zm2.5-2a1 1 0 1 1 0-2 1 1 0 0 1 0 2Z" />
    </svg>
  );
}

export function SolidPlusSquareIcon({ className = 'w-5 h-5' }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M6 3a3 3 0 0 0-3 3v12a3 3 0 0 0 3 3h12a3 3 0 0 0 3-3V6a3 3 0 0 0-3-3H6Zm6 4.25a.75.75 0 0 1 .75.75v3.25H16a.75.75 0 0 1 0 1.5h-3.25V16a.75.75 0 0 1-1.5 0v-3.25H8a.75.75 0 0 1 0-1.5h3.25V8a.75.75 0 0 1 .75-.75Z" />
    </svg>
  );
}

export function SolidSearchIcon({ className = 'w-4 h-4' }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M10.5 3a7.5 7.5 0 1 0 4.61 13.42l4.23 4.24a1 1 0 0 0 1.42-1.42l-4.24-4.23A7.5 7.5 0 0 0 10.5 3ZM5.5 10.5a5 5 0 1 1 10 0 5 5 0 0 1-10 0Z"
      />
    </svg>
  );
}

export function SolidTrophyIcon({ className = 'w-5 h-5' }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M7 2a1 1 0 0 0-1 1v1H3a1 1 0 0 0-1 1v2a5 5 0 0 0 4.2 4.94A6.01 6.01 0 0 0 11 16.92V19H8a1 1 0 1 0 0 2h8a1 1 0 1 0 0-2h-3v-2.08a6.01 6.01 0 0 0 4.8-4.98A5 5 0 0 0 22 7V5a1 1 0 0 0-1-1h-3V3a1 1 0 0 0-1-1H7ZM4 6h2v3.83A3 3 0 0 1 4 7V6Zm16 1a3 3 0 0 1-2 2.83V6h2v1Z" />
    </svg>
  );
}

export function SolidArrowRightIcon({ className = 'w-4 h-4' }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M13.29 5.29a1 1 0 0 0 0 1.42L17.59 11H4a1 1 0 1 0 0 2h13.59l-4.3 4.29a1 1 0 0 0 1.42 1.42l6-6a1 1 0 0 0 0-1.42l-6-6a1 1 0 0 0-1.42 0Z" />
    </svg>
  );
}

export function SolidBackIcon({ className = 'w-5 h-5' }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M10.71 5.29a1 1 0 0 1 0 1.42L6.41 11H20a1 1 0 1 1 0 2H6.41l4.3 4.29a1 1 0 0 1-1.42 1.42l-6-6a1 1 0 0 1 0-1.42l6-6a1 1 0 0 1 1.42 0Z" />
    </svg>
  );
}

export function SolidCloseIcon({ className = 'w-5 h-5' }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M6.71 5.29a1 1 0 1 0-1.42 1.42L10.59 12l-5.3 5.29a1 1 0 1 0 1.42 1.42L12 13.41l5.29 5.3a1 1 0 0 0 1.42-1.42L13.41 12l5.3-5.29a1 1 0 0 0-1.42-1.42L12 10.59 6.71 5.29Z" />
    </svg>
  );
}

export function SolidPinIcon({ className = 'w-4 h-4' }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M16 3a1 1 0 0 1 1 1v2l1.7 1.7a1 1 0 0 1 .3.7V11a1 1 0 0 1-1 1h-5v7.5a1 1 0 1 1-2 0V12H6a1 1 0 0 1-1-1V8.4a1 1 0 0 1 .3-.7L7 6V4a1 1 0 0 1 1-1h8Z" />
    </svg>
  );
}

export function SolidBoltIcon({ className = 'w-6 h-6' }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M13.5 2a1 1 0 0 0-.82.43l-7 10A1 1 0 0 0 6.5 14H11v7a1 1 0 0 0 1.82.57l7-10A1 1 0 0 0 19 10h-4.5V3a1 1 0 0 0-1-1Z" />
    </svg>
  );
}

export function SolidWrenchIcon({ className = 'w-6 h-6' }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M21.4 6.2a1 1 0 0 0-1.6-.4l-2.6 2.6-2.6-2.6 2.6-2.6a1 1 0 0 0-.4-1.6A6 6 0 0 0 9.4 9.1L3.3 15.2a2.83 2.83 0 0 0 4 4l6.1-6.1a6 6 0 0 0 8-6.9Z" />
    </svg>
  );
}

export function SolidBookIcon({ className = 'w-6 h-6' }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M5 3a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h13a2 2 0 0 0 2-2V5a2 2 0 0 0-2-2H5Zm2 4h9a1 1 0 1 1 0 2H7a1 1 0 0 1 0-2Zm0 4h9a1 1 0 1 1 0 2H7a1 1 0 0 1 0-2Zm0 4h6a1 1 0 1 1 0 2H7a1 1 0 0 1 0-2Z" />
    </svg>
  );
}

export function SolidPaletteIcon({ className = 'w-6 h-6' }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M12 2C6.49 2 2 6.49 2 12s4.49 10 10 10c1.38 0 2.5-1.12 2.5-2.5 0-.61-.23-1.2-.64-1.67a.528.528 0 0 1-.13-.33c0-.28.22-.5.5-.5H16c3.31 0 6-2.69 6-6 0-4.96-4.49-9-10-9ZM6.5 13a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3Zm3-4a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3Zm5 0a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3Zm3 4a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3Z" />
    </svg>
  );
}

export function SolidSparkleIcon({ className = 'w-6 h-6' }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M12 2a1 1 0 0 1 .95.69l1.9 5.76 5.76 1.9a1 1 0 0 1 0 1.9l-5.76 1.9-1.9 5.76a1 1 0 0 1-1.9 0l-1.9-5.76-5.76-1.9a1 1 0 0 1 0-1.9l5.76-1.9 1.9-5.76A1 1 0 0 1 12 2Z" />
    </svg>
  );
}

export function SolidPuzzleIcon({ className = 'w-6 h-6' }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M11 2a2.5 2.5 0 0 0-2.45 3H5a2 2 0 0 0-2 2v3.55a2.5 2.5 0 1 1 0 4.9V19a2 2 0 0 0 2 2h3.55a2.5 2.5 0 1 1 4.9 0H17a2 2 0 0 0 2-2v-3.55a2.5 2.5 0 1 0 0-4.9V7a2 2 0 0 0-2-2h-3.55A2.5 2.5 0 0 0 11 2Z" />
    </svg>
  );
}

export function SolidShieldIcon({ className = 'w-6 h-6' }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M12 2a1 1 0 0 1 .38.08l7.5 3A1 1 0 0 1 20.5 6v5.75c0 4.86-3.25 9.15-8.2 10.22a1 1 0 0 1-.42 0C6.75 20.9 3.5 16.61 3.5 11.75V6a1 1 0 0 1 .62-.92l7.5-3A1 1 0 0 1 12 2Z" />
    </svg>
  );
}

export function SolidCoffeeIcon({ className = 'w-6 h-6' }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M4 5a1 1 0 0 0-1 1v7a6 6 0 0 0 6 6h4a6 6 0 0 0 5.66-4H19a3 3 0 0 0 0-6V6a1 1 0 0 0-1-1H4Zm15 6a1 1 0 0 1 0 2v-2ZM5 21a1 1 0 1 0 0 2h12a1 1 0 1 0 0-2H5Z" />
    </svg>
  );
}

export function CategorySolidIcon({
  name,
  type,
  className = 'w-7 h-7',
}: {
  name: string;
  type: 'app' | 'game';
  className?: string;
}) {
  const lower = name.toLowerCase();
  if (lower.includes('công cụ') || lower.includes('tool') || lower.includes('tiện ích')) {
    return <SolidWrenchIcon className={className} />;
  }
  if (lower.includes('năng suất') || lower.includes('nhanh') || lower.includes('làm việc')) {
    return <SolidBoltIcon className={className} />;
  }
  if (lower.includes('học') || lower.includes('giáo dục') || lower.includes('sách')) {
    return <SolidBookIcon className={className} />;
  }
  if (lower.includes('thiết kế') || lower.includes('ảnh') || lower.includes('sáng tạo')) {
    return <SolidPaletteIcon className={className} />;
  }
  if (lower.includes('ai') || lower.includes('tự động')) {
    return <SolidSparkleIcon className={className} />;
  }
  if (lower.includes('giải đố') || lower.includes('puzzle') || lower.includes('trí tuệ')) {
    return <SolidPuzzleIcon className={className} />;
  }
  if (lower.includes('chiến thuật') || lower.includes('hành động')) {
    return <SolidShieldIcon className={className} />;
  }
  if (lower.includes('thư giãn') || lower.includes('chill') || lower.includes('nhẹ nhàng')) {
    return <SolidCoffeeIcon className={className} />;
  }
  if (type === 'game') {
    return <SolidGameIcon className={className} />;
  }
  return <SolidAppsIcon className={className} />;
}

export function getCategoryBannerGradient(name: string, type: 'app' | 'game'): string {
  const lower = name.toLowerCase();
  if (lower.includes('công cụ')) return 'from-[#1D4ED8] to-[#172554]';
  if (lower.includes('năng suất')) return 'from-[#0F766E] to-[#111827]';
  if (lower.includes('học')) return 'from-[#4338CA] to-[#1E1B4B]';
  if (lower.includes('thiết kế')) return 'from-[#BE185D] to-[#1F172A]';
  if (lower.includes('ai') || lower.includes('tự động')) return 'from-[#2563EB] to-[#0F172A]';
  if (lower.includes('giải đố')) return 'from-[#B45309] to-[#1C1917]';
  if (lower.includes('arcade')) return 'from-[#DC2626] to-[#18181B]';
  if (lower.includes('chiến thuật')) return 'from-[#0369A1] to-[#0F172A]';
  if (lower.includes('thư giãn')) return 'from-[#047857] to-[#111827]';
  return type === 'game' ? 'from-[#334155] to-[#0F172A]' : 'from-[#1E3A8A] to-[#0F172A]';
}

export function SolidHeartIcon({ className = 'w-5 h-5' }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z" />
    </svg>
  );
}

export function SolidCommentIcon({ className = 'w-5 h-5' }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M4 4h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H8.41L4.71 21.71A1 1 0 0 1 3 21V6a2 2 0 0 1 1-1.73V4Z" />
    </svg>
  );
}

export function SolidShareIcon({ className = 'w-5 h-5' }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M18 16.08c-.76 0-1.44.3-1.96.77L8.91 12.7c.05-.23.09-.46.09-.7s-.04-.47-.09-.7l7.05-4.11A2.99 2.99 0 0 0 21 5a3 3 0 1 0-5.91.7l-7.05 4.11a3 3 0 1 0 0 4.38l7.12 4.16A2.99 2.99 0 1 0 18 16.08Z" />
    </svg>
  );
}

export function SolidStarIcon({ className = 'w-4 h-4' }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M12 2l2.92 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l7.08-1.01L12 2z" />
    </svg>
  );
}

export function SolidDesktopIcon({ className = 'w-3.5 h-3.5' }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M4 3a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h6v2H7.5a1 1 0 1 0 0 2h9a1 1 0 1 0 0-2H14v-2h6a2 2 0 0 0 2-2V5a2 2 0 0 0-2-2H4Z" />
    </svg>
  );
}

export function SolidMobileIcon({ className = 'w-3.5 h-3.5' }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M7.5 2A2.5 2.5 0 0 0 5 4.5v15A2.5 2.5 0 0 0 7.5 22h9a2.5 2.5 0 0 0 2.5-2.5v-15A2.5 2.5 0 0 0 16.5 2h-9ZM12 19.25a1.1 1.1 0 1 1 0-2.2 1.1 1.1 0 0 1 0 2.2Z" />
    </svg>
  );
}

export function SolidTabletIcon({ className = 'w-3.5 h-3.5' }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M5.5 2A2.5 2.5 0 0 0 3 4.5v15A2.5 2.5 0 0 0 5.5 22h13a2.5 2.5 0 0 0 2.5-2.5v-15A2.5 2.5 0 0 0 18.5 2h-13ZM12 19.25a1.1 1.1 0 1 1 0-2.2 1.1 1.1 0 0 1 0 2.2Z" />
    </svg>
  );
}

export function PlatformIcons({
  platforms,
  className = 'w-3 h-3',
}: {
  platforms?: PlatformType[];
  className?: string;
}) {
  const list: PlatformType[] =
    platforms && platforms.length > 0 ? platforms : ['mobile', 'desktop'];
  return (
    <span className="inline-flex items-center gap-0.5 shrink-0 align-middle" aria-label="Thiết bị hỗ trợ">
      {list.includes('desktop') && <SolidDesktopIcon className={className} />}
      {list.includes('mobile') && <SolidMobileIcon className={className} />}
      {list.includes('tablet') && <SolidTabletIcon className={className} />}
    </span>
  );
}

/** Solid calendar/today card icon for the renamed "Hôm nay" tab */
export function SolidTodayIcon({ className = 'w-5 h-5' }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M7 2a1 1 0 0 1 1 1v1h8V3a1 1 0 1 1 2 0v1h1a3 3 0 0 1 3 3v12a3 3 0 0 1-3 3H5a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3h1V3a1 1 0 0 1 1-1Zm13 8H4v9a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-9Zm-8.25 2.5a.75.75 0 0 1 .75.75V15h1.75a.75.75 0 0 1 0 1.5h-2.5a.75.75 0 0 1-.75-.75v-2.5a.75.75 0 0 1 .75-.75Z" />
    </svg>
  );
}

export function SolidInboxIcon({ className = 'w-5 h-5' }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M5.25 3A2.75 2.75 0 0 0 2.5 5.75v12.5A2.75 2.75 0 0 0 5.25 21h13.5a2.75 2.75 0 0 0 2.75-2.75V5.75A2.75 2.75 0 0 0 18.75 3H5.25Zm-.75 10.5h3.75a1 1 0 0 1 .9.55l.35.7a1 1 0 0 0 .9.55h3.2a1 1 0 0 0 .9-.55l.35-.7a1 1 0 0 1 .9-.55h3.75V5.75c0-.41-.34-.75-.75-.75H5.25a.75.75 0 0 0-.75.75v7.75Z" />
    </svg>
  );
}

export function SolidTrashIcon({ className = 'w-4 h-4' }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M9.5 3a1 1 0 0 0-1 1v1H4a1 1 0 0 0 0 2h1v12a3 3 0 0 0 3 3h8a3 3 0 0 0 3-3V7h1a1 1 0 1 0 0-2h-4.5V4a1 1 0 0 0-1-1h-5Zm.5 7a1 1 0 0 1 1 1v6a1 1 0 1 1-2 0v-6a1 1 0 0 1 1-1Zm4 0a1 1 0 0 1 1 1v6a1 1 0 1 1-2 0v-6a1 1 0 0 1 1-1Z" />
    </svg>
  );
}

export function SolidRestoreIcon({ className = 'w-4 h-4' }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M12 4a8 8 0 1 1-7.45 10.92 1 1 0 1 1 1.86-.74A6 6 0 1 0 7.75 7.76L9.7 9.7H4V4l2.33 2.33A7.97 7.97 0 0 1 12 4Z" />
    </svg>
  );
}

export function SolidSendIcon({ className = 'w-4 h-4' }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M3.4 20.4 21 12 3.4 3.6a1 1 0 0 0-1.4 1.1L3.6 11H12a1 1 0 1 1 0 2H3.6l-1.6 6.3a1 1 0 0 0 1.4 1.1Z" />
    </svg>
  );
}

export function SolidChevronRightIcon({ className = 'w-5 h-5' }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M9.29 6.71a1 1 0 0 0 0 1.42L13.17 12l-3.88 3.88a1 1 0 0 0 1.42 1.41l4.58-4.58a1 1 0 0 0 0-1.42L10.71 6.7a1 1 0 0 0-1.42 0Z" />
    </svg>
  );
}

export function SolidRefreshIcon({ className = 'w-4 h-4' }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M12 4a8 8 0 0 1 6.32 3.09L20.5 5v6h-6l2.38-2.38A6 6 0 1 0 17.92 13a1 1 0 1 1 1.94.48A8 8 0 1 1 12 4Z" />
    </svg>
  );
}

export function SolidFacebookIcon({ className = 'w-5 h-5' }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M22 12c0-5.52-4.48-10-10-10S2 6.48 2 12c0 4.99 3.66 9.13 8.44 9.88v-6.99H7.9V12h2.54V9.8c0-2.51 1.49-3.89 3.78-3.89 1.09 0 2.24.19 2.24.19v2.46h-1.26c-1.24 0-1.63.77-1.63 1.56V12h2.78l-.44 2.89h-2.34v6.99C18.34 21.13 22 16.99 22 12Z" />
    </svg>
  );
}


