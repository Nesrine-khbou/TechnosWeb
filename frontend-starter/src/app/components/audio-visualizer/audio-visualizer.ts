import { isPlatformBrowser } from '@angular/common';
import { AfterViewInit, Component, DestroyRef, ElementRef, NgZone, PLATFORM_ID, inject, input, viewChild } from '@angular/core';

@Component({
  selector: 'app-audio-visualizer',
  templateUrl: './audio-visualizer.html',
  styleUrl: './audio-visualizer.css',
})
export class AudioVisualizerComponent implements AfterViewInit {
  private static readonly SILENCE_THRESHOLD = 0.025;
  private static readonly TARGET_AMPLITUDE = 0.32;
  private static readonly MAX_DISPLAY_GAIN = 2;

  readonly analyser = input.required<AnalyserNode>();
  readonly fixedGain = input<number | null>(null);
  readonly tone = input<'blue' | 'violet'>('blue');
  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('waveform');
  private readonly platformId = inject(PLATFORM_ID);
  private readonly zone = inject(NgZone);

  private context?: CanvasRenderingContext2D;
  private samples = new Float32Array(0);
  private width = 0;
  private height = 0;
  private pixelRatio = 1;
  private displayGain = 1;
  private frameId = 0;
  private resizeObserver?: ResizeObserver;

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      cancelAnimationFrame(this.frameId);
      this.resizeObserver?.disconnect();
    });
  }

  ngAfterViewInit(): void {
    if (!isPlatformBrowser(this.platformId)) return;

    const canvas = this.canvas().nativeElement;
    this.context = canvas.getContext('2d') ?? undefined;
    if (!this.context) {
      console.error('[AudioVisualizer] Canvas 2D indisponible.');
      return;
    }

    this.samples = new Float32Array(this.analyser().fftSize);
    this.zone.runOutsideAngular(() => {
      this.resizeObserver = new ResizeObserver(() => this.resizeCanvas());
      this.resizeObserver.observe(canvas);
      this.resizeCanvas();
      this.drawFrame();
    });
  }

  private resizeCanvas(): void {
    const canvas = this.canvas().nativeElement;
    const bounds = canvas.getBoundingClientRect();
    if (bounds.width === 0 || bounds.height === 0 || !this.context) return;

    this.width = bounds.width;
    this.height = bounds.height;
    this.pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(this.width * this.pixelRatio);
    canvas.height = Math.round(this.height * this.pixelRatio);
    this.context.setTransform(this.pixelRatio, 0, 0, this.pixelRatio, 0, 0);
  }

  private drawFrame(): void {
    const context = this.context;
    if (!context || this.width === 0 || this.height === 0) return;

    this.analyser().getFloatTimeDomainData(this.samples);
    this.drawGrid(context);
    this.drawWaveform(context);
    this.frameId = requestAnimationFrame(() => this.drawFrame());
  }

  private drawGrid(context: CanvasRenderingContext2D): void {
    context.clearRect(0, 0, this.width, this.height);
    context.beginPath();
    for (const fraction of [0.25, 0.5, 0.75]) {
      const y = Math.round(this.height * fraction) + 0.5;
      context.moveTo(0, y);
      context.lineTo(this.width, y);
    }
    context.strokeStyle = 'rgba(148, 163, 184, 0.12)';
    context.lineWidth = 1;
    context.stroke();

    context.beginPath();
    for (const fraction of [0.2, 0.4, 0.6, 0.8]) {
      const x = Math.round(this.width * fraction) + 0.5;
      context.moveTo(x, 0);
      context.lineTo(x, this.height);
    }
    context.strokeStyle = 'rgba(148, 163, 184, 0.07)';
    context.stroke();

    const center = Math.round(this.height / 2) + 0.5;
    context.beginPath();
    context.moveTo(0, center);
    context.lineTo(this.width, center);
    context.strokeStyle = 'rgba(148, 163, 184, 0.2)';
    context.stroke();
  }

  private drawWaveform(context: CanvasRenderingContext2D): void {
    const center = this.height / 2;
    const amplitude = this.height * 0.44;
    const lastSample = this.samples.length - 1;
    if (lastSample <= 0) return;

    let peak = 0;
    for (const sample of this.samples) peak = Math.max(peak, Math.abs(sample));

    const fixedGain = this.fixedGain();
    if (fixedGain !== null) {
      this.displayGain = fixedGain;
    } else {
      const targetGain = peak < AudioVisualizerComponent.SILENCE_THRESHOLD
        ? 1
        : Math.min(AudioVisualizerComponent.MAX_DISPLAY_GAIN, AudioVisualizerComponent.TARGET_AMPLITUDE / peak);
      const smoothing = targetGain < this.displayGain ? 0.28 : 0.12;
      this.displayGain += (targetGain - this.displayGain) * smoothing;
    }

    context.beginPath();
    context.moveTo(0, center);
    for (let index = 0; index < this.samples.length; index += 1) {
      const x = (index / lastSample) * this.width;
      const scaledSample = Math.max(-0.92, Math.min(0.92, this.samples[index] * this.displayGain));
      context.lineTo(x, center - scaledSample * amplitude);
    }
    context.lineTo(this.width, center);
    context.closePath();
    const fill = context.createLinearGradient(0, center - amplitude, 0, center + amplitude);
    const palette = this.tone() === 'blue'
      ? { fill: 'rgba(96, 165, 250, 0.1)', center: 'rgba(96, 165, 250, 0.02)', stroke: '#93c5fd', glow: 'rgba(56, 189, 248, 0.32)' }
      : { fill: 'rgba(167, 139, 250, 0.08)', center: 'rgba(167, 139, 250, 0.015)', stroke: '#c4b5fd', glow: 'rgba(139, 92, 246, 0.28)' };
    fill.addColorStop(0, palette.fill);
    fill.addColorStop(0.5, palette.center);
    fill.addColorStop(1, palette.fill);
    context.fillStyle = fill;
    context.fill();

    context.beginPath();
    for (let index = 0; index < this.samples.length; index += 1) {
      const x = (index / lastSample) * this.width;
      const scaledSample = Math.max(-0.92, Math.min(0.92, this.samples[index] * this.displayGain));
      const y = center - scaledSample * amplitude;
      if (index === 0) context.moveTo(x, y);
      else context.lineTo(x, y);
    }
    context.strokeStyle = palette.stroke;
    context.lineWidth = 2.2;
    context.lineJoin = 'round';
    context.lineCap = 'round';
    context.shadowColor = palette.glow;
    context.shadowBlur = 5;
    context.stroke();
    context.shadowBlur = 0;
  }
}
