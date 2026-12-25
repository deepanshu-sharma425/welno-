export type AlertAccess = 'on' | 'off' | 'late' | 'blocked';
// Browsers can't wake up for a timer without a push server, so the web version only counts down on screen.
export const alertAccess = async (): Promise<AlertAccess> => 'on';
export const allowAlerts = alertAccess;
export const setTimerOnScreen = (_on: boolean) => {};
export const setRestAlert = (_until: number | null, _upNext?: string) => {};
