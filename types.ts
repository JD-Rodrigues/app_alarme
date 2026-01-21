
export interface AlarmState {
  time: string; // HH:mm
  isActive: boolean;
  isRinging: boolean;
  lastDismissedAt: Date | null;
}

export interface LightReading {
  brightness: number; // 0 to 255
  threshold: number;
}
