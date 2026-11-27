/**
 * Shared Icons for StatusBar Strategies
 *
 * Common icon components and utilities used by iOS and Android strategies.
 */

import React from "react";

interface ScaledIconProps {
  color?: string;
  scale?: number;
}

// =============================================================================
// SIGNAL BARS
// Explicit paths keep rounded bars stable across independent Chromium renders.
// =============================================================================

export const SignalBarsIcon: React.FC<ScaledIconProps & { strength?: number }> = ({
  color = "currentColor",
  strength = 4, // 0-4
  scale = 1,
}) => (
  <svg width={17 * scale} height={11 * scale} viewBox="0 0 17 11" fill={color}>
    <path
      d="M.5 8h2a.5.5 0 0 1 .5.5v2a.5.5 0 0 1-.5.5h-2a.5.5 0 0 1-.5-.5v-2a.5.5 0 0 1 .5-.5Z"
      opacity={strength >= 1 ? 1 : 0.3}
    />
    <path
      d="M5 5.5h2a.5.5 0 0 1 .5.5v4.5a.5.5 0 0 1-.5.5H5a.5.5 0 0 1-.5-.5V6a.5.5 0 0 1 .5-.5Z"
      opacity={strength >= 2 ? 1 : 0.3}
    />
    <path
      d="M9.5 3h2a.5.5 0 0 1 .5.5v7a.5.5 0 0 1-.5.5h-2a.5.5 0 0 1-.5-.5v-7a.5.5 0 0 1 .5-.5Z"
      opacity={strength >= 3 ? 1 : 0.3}
    />
    <path
      d="M14 0h2a.5.5 0 0 1 .5.5v10a.5.5 0 0 1-.5.5h-2a.5.5 0 0 1-.5-.5V.5A.5.5 0 0 1 14 0Z"
      opacity={strength >= 4 ? 1 : 0.3}
    />
  </svg>
);

// =============================================================================
// WIFI
// =============================================================================

export const WifiIcon: React.FC<ScaledIconProps & { strength?: number }> = ({
  color = "currentColor",
  strength = 3, // 0-3
  scale = 1,
}) => (
  <svg
    width={16 * scale}
    height={12 * scale}
    viewBox="0 0 16 12"
    fill="none"
    stroke={color}
    strokeWidth="1.5"
    strokeLinecap="round"
  >
    <path d="M1 4C4 1 12 1 15 4" opacity={strength >= 3 ? 1 : 0.3} />
    <path d="M3.5 6.5C5.5 4.5 10.5 4.5 12.5 6.5" opacity={strength >= 2 ? 1 : 0.3} />
    <path d="M6 9C7 8 9 8 10 9" opacity={strength >= 1 ? 1 : 0.3} />
    <circle cx="8" cy="11" r="1" fill={color} stroke="none" />
  </svg>
);

// =============================================================================
// BATTERY
// =============================================================================

export const BatteryIcon: React.FC<
  ScaledIconProps & { percentage?: number; charging?: boolean }
> = ({ color = "currentColor", percentage = 100, charging = false, scale = 1 }) => (
  <svg width={25 * scale} height={12 * scale} viewBox="0 0 25 12" fill="none">
    {/* Battery body */}
    <rect x="0.5" y="0.5" width="21" height="11" rx="2.5" stroke={color} strokeWidth="1" />
    {/* Battery fill */}
    <rect
      x="2"
      y="2"
      width={Math.max(0, (percentage / 100) * 18)}
      height="8"
      rx="1"
      fill={percentage > 20 ? (charging ? "#34C759" : color) : "#FF3B30"}
    />
    {/* Battery cap */}
    <path d="M23 4V8C24 8 25 7 25 6C25 5 24 4 23 4Z" fill={color} opacity="0.4" />
    {/* Charging bolt */}
    {charging && <path d="M11 2L8 6H11L10 10L13 6H10L11 2Z" fill="white" />}
  </svg>
);

// =============================================================================
// NETWORK TYPE LABEL
// =============================================================================

export const NetworkTypeLabel: React.FC<{
  network: string;
  color: string;
  fontSize?: number;
  fontFamily: string;
}> = ({ network, color, fontSize = 12, fontFamily }) => {
  const label = network === "wifi" ? null : network.toUpperCase();
  if (!label) return null;
  return (
    <span
      style={{
        fontSize,
        fontWeight: 600,
        fontFamily,
        marginRight: fontSize * 0.16,
        color,
      }}
    >
      {label}
    </span>
  );
};

// =============================================================================
// DND MOON
// =============================================================================

export const DNDIcon: React.FC<{ color: string; scale?: number }> = ({ color, scale = 1 }) => (
  <svg width={12 * scale} height={12 * scale} viewBox="0 0 24 24" fill={color}>
    <path d="M12 3C7.03 3 3 7.03 3 12C3 16.97 7.03 21 12 21C16.97 21 21 16.97 21 12C21 11.54 20.96 11.09 20.89 10.65C20.16 12.36 18.46 13.52 16.5 13.52C13.74 13.52 11.5 11.28 11.5 8.52C11.5 6.56 12.66 4.86 14.37 4.13C13.93 4.05 13.47 4 13 4C12.34 4 12 3.66 12 3Z" />
  </svg>
);

// =============================================================================
// UTILITIES
// =============================================================================

/** Format timestamp to HH:MM */
export function formatTime(timestamp: number): string {
  const date = new Date(timestamp);
  const hours = date.getUTCHours();
  const minutes = date.getUTCMinutes();
  return `${hours.toString()}:${minutes.toString().padStart(2, "0")}`;
}
