import type { SVGProps } from 'react';

/**
 * Tool icons for the left toolbar. All icons use currentColor and a
 * 16x16 viewBox so they inherit hover/active state from the parent button.
 * Stroke 1.5, round caps and joins keep them visually consistent.
 */

interface IconProps extends Omit<SVGProps<SVGSVGElement>, 'viewBox' | 'xmlns'> {
  size?: number;
}

function Svg({ size = 16, children, ...rest }: IconProps & { children: React.ReactNode }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 16 16"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      {...rest}
    >
      {children}
    </svg>
  );
}

export function PanIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M8 2v3.5M8 14v-3.5M2 8h3.5M14 8h-3.5" />
      <path d="M8 2L6.5 3.5M8 2l1.5 1.5M8 14l-1.5-1.5M8 14l1.5-1.5M2 8l1.5-1.5M2 8l1.5 1.5M14 8l-1.5 1.5M14 8l-1.5-1.5" />
    </Svg>
  );
}

export function SelectAreaIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <rect x="2.5" y="2.5" width="11" height="11" strokeDasharray="2 1.6" rx="1" />
    </Svg>
  );
}

export function SketchBrushIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M11.5 2.5l2 2L7 11l-3 1 1-3 6.5-6.5z" />
      <path d="M9.5 4.5l2 2" />
    </Svg>
  );
}

export function CollisionIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M2.5 13.5L8 2.5l5.5 11z" />
    </Svg>
  );
}

export function PlaceSpawnIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M8 14s4-4.4 4-7.5a4 4 0 10-8 0c0 3.1 4 7.5 4 7.5z" />
      <circle cx="8" cy="6.5" r="1.5" />
    </Svg>
  );
}

export function ClearIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M3 4.5h10M6.5 4.5V3a.5.5 0 01.5-.5h2a.5.5 0 01.5.5v1.5M4.5 4.5l.6 8.2a.5.5 0 00.5.5h4.8a.5.5 0 00.5-.5l.6-8.2" />
      <path d="M7 7v4M9 7v4" />
    </Svg>
  );
}

export function PolygonIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M2.5 13.5L8 2.5l5.5 11z" />
    </Svg>
  );
}

export function RectangleIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <rect x="2.5" y="3.5" width="11" height="9" rx="0.5" />
    </Svg>
  );
}

export function CircleIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <circle cx="8" cy="8" r="5.5" />
    </Svg>
  );
}

export function ChevronRightIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M6 3.5L10.5 8L6 12.5" />
    </Svg>
  );
}

export function ArrowLeftIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M13 8H3M3 8l4-4M3 8l4 4" />
    </Svg>
  );
}
