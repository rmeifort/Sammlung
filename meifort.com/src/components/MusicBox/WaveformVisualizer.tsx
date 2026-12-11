import { useEffect, useRef, useState } from 'react';

interface WaveformVisualizerProps {
  audioUrl: string | undefined;
  currentTime: number;
  duration: number;
  onSeek: (time: number) => void;
  height?: number;
  barColor?: string;
  progressColor?: string;
}

export default function WaveformVisualizer({
  audioUrl,
  currentTime,
  duration,
  onSeek,
  height = 40,
  barColor = 'rgba(255,255,255,0.3)',
  progressColor = 'rgb(var(--color-primary))'
}: WaveformVisualizerProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [waveformData, setWaveformData] = useState<number[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isDragging, setIsDragging] = useState(false);

  // Generate waveform data from audio
  useEffect(() => {
    if (!audioUrl) return;

    const generateWaveform = async () => {
      setIsLoading(true);
      try {
        const response = await fetch(audioUrl);
        const arrayBuffer = await response.arrayBuffer();
        const audioContext = new (window.AudioContext || (window as unknown as {webkitAudioContext: typeof AudioContext;}).webkitAudioContext)();
        const audioBuffer = await audioContext.decodeAudioData(arrayBuffer);

        const channelData = audioBuffer.getChannelData(0);
        const samples = 100; // Number of bars
        const blockSize = Math.floor(channelData.length / samples);
        const filteredData: number[] = [];

        for (let i = 0; i < samples; i++) {
          let sum = 0;
          for (let j = 0; j < blockSize; j++) {
            sum += Math.abs(channelData[i * blockSize + j]);
          }
          filteredData.push(sum / blockSize);
        }

        // Normalize
        const max = Math.max(...filteredData);
        const normalized = filteredData.map((v) => v / max);

        setWaveformData(normalized);
        audioContext.close();
      } catch (err) {
        console.error('Error generating waveform:', err);
        // Fallback: generate fake waveform
        const fakeData = Array.from({ length: 100 }, () => Math.random() * 0.5 + 0.2);
        setWaveformData(fakeData);
      }
      setIsLoading(false);
    };

    generateWaveform();
  }, [audioUrl]);

  // Draw waveform
  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container || waveformData.length === 0) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Set canvas size
    const dpr = window.devicePixelRatio || 1;
    const rect = container.getBoundingClientRect();
    canvas.width = rect.width * dpr;
    canvas.height = height * dpr;
    canvas.style.width = `${rect.width}px`;
    canvas.style.height = `${height}px`;
    ctx.scale(dpr, dpr);

    // Clear
    ctx.clearRect(0, 0, rect.width, height);

    const barWidth = rect.width / waveformData.length;
    const gap = 2;
    const progress = duration > 0 ? currentTime / duration : 0;
    const progressX = progress * rect.width;

    waveformData.forEach((value, index) => {
      const x = index * barWidth;
      const barHeight = value * (height - 4);
      const y = (height - barHeight) / 2;

      // Set color based on progress
      ctx.fillStyle = x < progressX ? progressColor : barColor;

      // Draw bar with rounded corners
      const radius = Math.min(2, (barWidth - gap) / 2);
      ctx.beginPath();
      ctx.roundRect(x + gap / 2, y, barWidth - gap, barHeight, radius);
      ctx.fill();
    });
  }, [waveformData, currentTime, duration, height, barColor, progressColor]);

  // Handle click/drag to seek
  const handleSeek = (e: React.MouseEvent<HTMLDivElement> | React.TouchEvent<HTMLDivElement>) => {
    const container = containerRef.current;
    if (!container || duration <= 0) return;

    const rect = container.getBoundingClientRect();
    let clientX: number;

    if ('touches' in e) {
      clientX = e.touches[0].clientX;
    } else {
      clientX = e.clientX;
    }

    const x = clientX - rect.left;
    const percent = Math.max(0, Math.min(1, x / rect.width));
    onSeek(percent * duration);
  };

  const handleMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    setIsDragging(true);
    handleSeek(e);
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (isDragging) {
      handleSeek(e);
    }
  };

  const handleMouseUp = () => {
    setIsDragging(false);
  };

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    setIsDragging(true);
    handleSeek(e);
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (isDragging) {
      handleSeek(e);
    }
  };

  const handleTouchEnd = () => {
    setIsDragging(false);
  };

  return (
    <div data-ev-id="ev_548bdaa6e9"
    ref={containerRef}
    className="relative w-full cursor-pointer select-none"
    style={{ height }}
    onMouseDown={handleMouseDown}
    onMouseMove={handleMouseMove}
    onMouseUp={handleMouseUp}
    onMouseLeave={handleMouseUp}
    onTouchStart={handleTouchStart}
    onTouchMove={handleTouchMove}
    onTouchEnd={handleTouchEnd}>

      {isLoading ?
      <div data-ev-id="ev_9fb1d8aa7b" className="h-full flex items-center justify-center">
          <div data-ev-id="ev_d930e733d5" className="flex gap-1">
            {Array.from({ length: 20 }).map((_, i) =>
          <div data-ev-id="ev_4110a53fc9"
          key={i}
          className="w-1 bg-muted rounded-full animate-pulse"
          style={{
            height: `${Math.random() * 60 + 20}%`,
            animationDelay: `${i * 50}ms`
          }} />

          )}
          </div>
        </div> :

      <canvas data-ev-id="ev_1f91978c5d"
      ref={canvasRef}
      className="w-full h-full" />

      }
    </div>);

}