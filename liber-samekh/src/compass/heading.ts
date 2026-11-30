import { Emitter } from '../core/emitter';
import { isNative, LsNative } from '../native/bridge';
import { normDeg } from './geo';

/**
 * Heading service.  Native: rotation-vector sensor (fallback accelerometer +
 * magnetometer), remapped for screen rotation (portrait/landscape), true north via
 * Android GeomagneticField declination once the location is known (ported from
 * Celestial Above's CelestialCompassPlugin).  Browser: deviceorientationabsolute.
 * Manual override: the user can declare "I am facing <bearing>" and the service
 * then reports that bearing plus relative rotation, or a fixed heading.
 */
export type Quality = 'good' | 'fair' | 'poor' | 'unavailable' | 'calibrating' | 'manual';
export interface HeadingState { heading: number | null; reference: 'true north' | 'magnetic north' | 'manual'; quality: Quality; status: string; declination: number | null; manual: boolean; }

export class HeadingService {
  readonly events = new Emitter<{ heading: HeadingState }>();
  state: HeadingState = { heading: null, reference: 'magnetic north', quality: 'unavailable', status: 'Compass off', declination: null, manual: false };
  private manualOffset: number | null = null; private fixed: number | null = null; private raw: number | null = null; private started = false;
  private webHandler = (e: DeviceOrientationEvent & { webkitCompassHeading?: number }) => {
    const h = e.webkitCompassHeading ?? (e.alpha !== null ? normDeg(360 - (e.alpha ?? 0)) : null);
    this.onRaw(h, e.absolute ? 'fair' : 'poor', 'magnetic north', 'Browser orientation sensor');
  };
  async start() {
    if (this.started) return; this.started = true;
    if (isNative()) {
      await LsNative.addListener('heading', (h) => {
        const q: Quality = h.heading === undefined ? (h.status.startsWith('Calibrating') ? 'calibrating' : 'unavailable') : (h.accuracy ?? 0) >= 3 ? 'good' : (h.accuracy ?? 0) === 2 ? 'fair' : 'poor';
        if (h.declination !== undefined) this.state.declination = h.declination;
        this.onRaw(h.heading ?? null, q, h.reference ?? 'magnetic north', h.status);
      });
      await LsNative.compassStart();
    } else window.addEventListener('deviceorientationabsolute' in window ? 'deviceorientationabsolute' : 'deviceorientation', this.webHandler as EventListener);
  }
  async stop() { this.started = false; if (isNative()) await LsNative.compassStop(); else window.removeEventListener('deviceorientation', this.webHandler as EventListener); }
  async calibrate() { if (isNative()) await LsNative.compassCalibrate(); this.state = { ...this.state, quality: 'calibrating', status: 'Move the phone in a slow figure-eight' }; this.emit(); }
  async setLocation(lat: number, lon: number) { if (isNative()) { const r = await LsNative.compassSetLocation({ latitude: lat, longitude: lon }); this.state.declination = r.declination; } }
  /** Manual override: "the direction I am facing now is `bearing`". */
  setManualFacing(bearing: number) { this.manualOffset = this.raw !== null ? normDeg(bearing - this.raw) : null; this.fixed = this.raw === null ? bearing : null; this.emit(); }
  clearManual() { this.manualOffset = null; this.fixed = null; this.emit(); }
  private onRaw(h: number | null, quality: Quality, reference: 'true north' | 'magnetic north', status: string) {
    this.raw = h; this.state = { ...this.state, heading: h, quality, reference, status, manual: false }; this.emit();
  }
  private emit() {
    if (this.fixed !== null) this.state = { ...this.state, heading: this.fixed, reference: 'manual', quality: 'manual', manual: true, status: 'Manual orientation (fixed)' };
    else if (this.manualOffset !== null && this.raw !== null) this.state = { ...this.state, heading: normDeg(this.raw + this.manualOffset), reference: 'manual', quality: 'manual', manual: true, status: 'Manual orientation (sensor-relative)' };
    this.events.emit('heading', { ...this.state });
  }
}
export const headingService = new HeadingService();
