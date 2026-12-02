import React, { useRef, useState } from 'react';
import { DEFAULT_RETRO_ARTWORK } from '../../contexts/LibraryContext';
import { usePlayback } from '../../hooks/usePlayback';
import { formatDuration } from '../../services/storage';
import './VinylPlayer.css';

const EQ_ROWS = 10;
const SECONDS_PER_ROTATION = 40;

const RPM_SPIN_DURATION: Record<number, string> = {
  16: '9s',
  24: '6s',
  33: '3.8s',
  45: '2.4s',
  78: '1.4s',
};

const RPM_KNOB_ANGLE: Record<number, number> = {
  16: -55,
  24: -25,
  33: 0,
  45: 32,
  78: 62,
};

export const VinylPlayer: React.FC = () => {
  const {
    isPlaying,
    eqBars,
    turntableRpm,
    togglePlayPause,
    toggleRpm,
    animationsEnabled,
    vinylBgMode,
    vinylBgBlur,
    vinylCustomBgUrl,
    currentTrack,
    position,
    duration,
    seekTo,
    notify,
  } = usePlayback();

  const spinDuration = RPM_SPIN_DURATION[turntableRpm] ?? '3.8s';
  const knobAngle = RPM_KNOB_ANGLE[turntableRpm] ?? 0;
  const coverUrl = currentTrack?.artworkUrl || DEFAULT_RETRO_ARTWORK;
  const customBgImageUrl =
    vinylBgMode === 'album'
      ? coverUrl
      : vinylBgMode === 'custom' && vinylCustomBgUrl
        ? vinylCustomBgUrl
        : null;
  const auraSrc =
    vinylBgMode === 'custom' && vinylCustomBgUrl ? vinylCustomBgUrl : coverUrl;

  const discRef = useRef<HTMLDivElement | null>(null);
  const scrubRef = useRef<{
    active: boolean;
    moved: boolean;
    startX: number;
    startY: number;
    lastAngle: number;
    accumulatedRad: number;
    startPos: number;
    latestPos: number;
    lastSeekSentAt: number;
  } | null>(null);
  const [scrubDeg, setScrubDeg] = useState(0);
  const [isScrubbing, setIsScrubbing] = useState(false);
  const [scrubReadout, setScrubReadout] = useState<string | null>(null);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    const el = discRef.current;
    if (!el) return;
    el.setPointerCapture(e.pointerId);
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const angle = Math.atan2(e.clientY - cy, e.clientX - cx);

    scrubRef.current = {
      active: true,
      moved: false,
      startX: e.clientX,
      startY: e.clientY,
      lastAngle: angle,
      accumulatedRad: 0,
      startPos: position,
      latestPos: position,
      lastSeekSentAt: 0,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const state = scrubRef.current;
    const el = discRef.current;
    if (!state || !state.active || !el) return;

    if (!state.moved && Math.hypot(e.clientX - state.startX, e.clientY - state.startY) < 8) {
      return;
    }

    if (!state.moved) {
      state.moved = true;
      setIsScrubbing(true);
    }

    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const angle = Math.atan2(e.clientY - cy, e.clientX - cx);

    let delta = angle - state.lastAngle;
    if (delta > Math.PI) delta -= 2 * Math.PI;
    else if (delta < -Math.PI) delta += 2 * Math.PI;

    state.lastAngle = angle;
    state.accumulatedRad += delta;
    setScrubDeg((state.accumulatedRad * 180) / Math.PI);

    const deltaSeconds = (state.accumulatedRad / (2 * Math.PI)) * SECONDS_PER_ROTATION;
    const maxDur = duration > 0 ? duration : Math.max(position + 60, 180);
    const targetPos = Math.max(0, Math.min(maxDur, state.startPos + deltaSeconds));
    state.latestPos = targetPos;

    const sign = deltaSeconds >= 0 ? '+' : '';
    const readoutText = `${sign}${Math.round(deltaSeconds)}s · ${formatDuration(targetPos)}`;
    setScrubReadout(readoutText);
    notify(`${deltaSeconds >= 0 ? 'FORWARD' : 'REWIND'} ${readoutText}`);

    const now = Date.now();
    if (now - state.lastSeekSentAt >= 180) {
      state.lastSeekSentAt = now;
      void seekTo(targetPos);
    }
  };

  const finishScrub = (e: React.PointerEvent<HTMLDivElement>) => {
    const state = scrubRef.current;
    if (!state || !state.active) return;
    scrubRef.current = null;
    try {
      discRef.current?.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore if pointer already released
    }

    setIsScrubbing(false);
    setScrubDeg(0);
    setScrubReadout(null);

    if (!state.moved) {
      void togglePlayPause();
    } else {
      void seekTo(state.latestPos);
    }
  };

  return (
    <section className="deck-bay vinyl-bay" aria-label="Vinyl Turntable">
      {/* Editable Turntable & Screen Saver Backdrop */}
      {vinylBgMode === 'void' ? (
        <div className="vinyl-void-backdrop" aria-hidden="true" />
      ) : customBgImageUrl ? (
        <img
          src={customBgImageUrl}
          alt=""
          className="vinyl-custom-backdrop"
          style={{ filter: `blur(${vinylBgBlur}px)` }}
          aria-hidden="true"
        />
      ) : (
        <svg
          className="mario-backdrop-svg"
          style={{ filter: `blur(${vinylBgBlur}px)` }}
          viewBox="0 0 160 120"
          preserveAspectRatio="xMidYMid slice"
          shapeRendering="crispEdges"
          aria-hidden="true"
        >
        {/* 8-bit sky */}
        <rect width="160" height="120" fill="#2a3d72" />
        <rect width="160" height="36" fill="#233360" />

        {/* Pixel clouds */}
        <g fill="#d9e4f5">
          <rect x="18" y="14" width="16" height="6" />
          <rect x="22" y="10" width="8" height="4" />
          <rect x="14" y="16" width="24" height="4" />
          <rect x="106" y="18" width="18" height="6" />
          <rect x="111" y="14" width="8" height="4" />
          <rect x="102" y="20" width="26" height="4" />
        </g>
        <g fill="#9fb5db">
          <rect x="14" y="19" width="24" height="2" />
          <rect x="102" y="23" width="26" height="2" />
        </g>

        {/* Brick & Question blocks */}
        <g>
          {/* Floating bricks */}
          <rect x="14" y="42" width="10" height="10" fill="#a85028" />
          <rect x="14" y="42" width="10" height="1" fill="#d47b4a" />
          <rect x="14" y="47" width="10" height="1" fill="#3a190a" />
          <rect x="19" y="42" width="1" height="5" fill="#3a190a" />
          <rect x="16" y="47" width="1" height="5" fill="#3a190a" />

          {/* ? Mystery block */}
          <rect x="24" y="42" width="10" height="10" fill="#d99a26" />
          <rect x="24" y="42" width="10" height="1" fill="#f7cf63" />
          <rect x="24" y="51" width="10" height="1" fill="#6b440c" />
          <rect x="27" y="44" width="4" height="2" fill="#4f2c08" />
          <rect x="30" y="45" width="2" height="2" fill="#4f2c08" />
          <rect x="28" y="47" width="2" height="2" fill="#4f2c08" />
          <rect x="28" y="50" width="2" height="1" fill="#4f2c08" />

          <rect x="34" y="42" width="10" height="10" fill="#a85028" />
          <rect x="34" y="42" width="10" height="1" fill="#d47b4a" />
          <rect x="34" y="47" width="10" height="1" fill="#3a190a" />
          <rect x="39" y="42" width="1" height="5" fill="#3a190a" />

          {/* Floating gold coin */}
          <rect x="27" y="30" width="4" height="6" fill="#f4c430" />
          <rect x="28" y="31" width="1" height="4" fill="#fff0a6" />
        </g>

        {/* Stepped 8-bit green hill */}
        <g>
          <rect x="2" y="96" width="38" height="10" fill="#2d7a36" />
          <rect x="6" y="90" width="30" height="6" fill="#2d7a36" />
          <rect x="12" y="84" width="18" height="6" fill="#2d7a36" />
          <rect x="16" y="80" width="10" height="4" fill="#3b9946" />
          <rect x="12" y="92" width="3" height="3" fill="#1b4f21" />
          <rect x="24" y="95" width="3" height="3" fill="#1b4f21" />
        </g>

        {/* Pixelated green warp pipe (right side) */}
        <g>
          <rect x="132" y="84" width="22" height="6" fill="#2e8b38" />
          <rect x="132" y="84" width="22" height="1" fill="#6fd46f" />
          <rect x="135" y="84" width="3" height="6" fill="#6fd46f" />
          <rect x="149" y="84" width="5" height="6" fill="#1b5422" />
          <rect x="134" y="90" width="18" height="16" fill="#2e8b38" />
          <rect x="136" y="90" width="3" height="16" fill="#6fd46f" />
          <rect x="148" y="90" width="4" height="16" fill="#1b5422" />
        </g>

        {/* Classic 8-bit brick ground floor */}
        <g>
          <rect x="0" y="106" width="160" height="14" fill="#8f4222" />
          <rect x="0" y="106" width="160" height="2" fill="#c96b41" />
          <rect x="0" y="112" width="160" height="1" fill="#3a190a" />
          {Array.from({ length: 16 }).map((_, i) => (
            <React.Fragment key={i}>
              <rect x={i * 10} y="107" width="1" height="5" fill="#3a190a" />
              <rect x={i * 10 + 5} y="113" width="1" height="7" fill="#3a190a" />
            </React.Fragment>
          ))}
        </g>
        </svg>
      )}
      <div className="mario-scrim" aria-hidden="true" />
      <div className="screensaver-ambient-backdrop" aria-hidden="true">
        {vinylBgMode !== 'void' && (
          <img
            src={auraSrc}
            alt=""
            className={`screensaver-aura-img ${isPlaying ? 'is-breathing' : ''}`}
          />
        )}
      </div>
      <div className={`stereo-indicator ${isPlaying ? 'is-active' : ''}`}>
        <span className="stereo-triangle" aria-hidden="true" />
        <span>STEREO</span>
      </div>
      {isScrubbing && scrubReadout && (
        <div className="vinyl-scrub-pill" aria-live="polite">
          {scrubReadout}
        </div>
      )}

      {/* Left 2-column pixelated audio equalizer */}
      <div className="pixel-eq" aria-hidden="true">
        {[0, 1].map((colIdx) => {
          const level = isPlaying ? eqBars[colIdx] ?? 3 : 1;
          return (
            <div key={colIdx} className="pixel-eq-col">
              {Array.from({ length: EQ_ROWS }).map((_, rowIdx) => {
                const lit = rowIdx < level;
                const peak = lit && rowIdx >= EQ_ROWS - 2;
                return (
                  <span
                    key={rowIdx}
                    className={`pixel-eq-cell ${lit ? 'is-lit' : ''} ${peak ? 'is-peak' : ''
                      } ${lit && isPlaying && animationsEnabled ? 'eq-segment-active' : ''}`}
                  />
                );
              })}
            </div>
          );
        })}
      </div>

      {/* Interactive turntable platter & pixelated vinyl record */}
      <div className="turntable-motion-wrap">
        <div className="turntable-platter">
          <div
            ref={discRef}
            role="button"
            tabIndex={0}
            className={`vinyl-disc-btn ${isScrubbing ? 'is-scrubbing' : ''}`}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={finishScrub}
            onPointerCancel={finishScrub}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                void togglePlayPause();
              }
            }}
          aria-label={
            isPlaying
              ? 'Vinyl record — tap to pause, rotate to forward or rewind'
              : 'Vinyl record — tap to play, rotate to forward or rewind'
          }
          title={
            currentTrack
              ? `${currentTrack.title} — Tap to ${isPlaying ? 'Pause' : 'Play'} · Rotate to Forward/Rewind`
              : 'Tap to Play · Rotate to Forward/Rewind'
          }
        >
          <div
            className="vinyl-scrub-layer"
            style={{ transform: `rotate(${scrubDeg}deg)` }}
          >
            <svg
              viewBox="0 0 200 200"
              className={`vinyl-disc-svg ${animationsEnabled
                ? isPlaying && !isScrubbing
                  ? 'vinyl-spinning'
                  : 'vinyl-paused'
                : ''
                }`}
              style={{ animationDuration: spinDuration }}
              shapeRendering="crispEdges"
            >
              <defs>
                <clipPath id="vinyl-full-disc-clip">
                  <circle cx="100" cy="100" r="95" />
                </clipPath>
              </defs>
              {/* Outer vinyl rim */}
              <circle cx="100" cy="100" r="98" fill="#110f0e" />

              {/* Full-disc album artwork (picture-disc vinyl) */}
              <image
                href={coverUrl}
                x="5"
                y="5"
                width="190"
                height="190"
                preserveAspectRatio="xMidYMid slice"
                clipPath="url(#vinyl-full-disc-clip)"
              />

              {/* Subtle vinyl tint & diagonal specular sheen over cover */}
              <circle cx="100" cy="100" r="95" fill="rgba(14, 12, 11, 0.2)" />
              <path
                d="M100 100 L30 22 A95 95 0 0 1 74 8 Z"
                fill="#ffffff"
                opacity="0.1"
              />
              <path
                d="M100 100 L170 178 A95 95 0 0 1 126 192 Z"
                fill="#ffffff"
                opacity="0.08"
              />

              {/* Solid red center label */}
              <circle
                cx="100"
                cy="100"
                r="28"
                fill="var(--vinyl-label)"
                stroke="var(--vinyl-label-ring)"
                strokeWidth="2.5"
              />
              <circle
                cx="100"
                cy="100"
                r="20"
                fill="none"
                stroke="var(--vinyl-label-trim)"
                strokeWidth="1"
                opacity="0.55"
              />
              <rect x="89" y="81" width="22" height="2.5" fill="var(--vinyl-label-mark)" opacity="0.7" />
              <rect x="91" y="117" width="18" height="2" fill="var(--vinyl-label-ring)" opacity="0.85" />

              {/* Metallic center spindle */}
              <circle cx="100" cy="100" r="6.5" fill="#181512" />
              <circle cx="100" cy="100" r="4" fill="#cfc1ae" />
              <circle cx="99" cy="99" r="1.5" fill="#ffffff" opacity="0.75" />
            </svg>
          </div>
          </div>

          {/* Tonearm pivot turret */}
        <svg viewBox="0 0 48 48" className="tonearm-pivot" aria-hidden="true">
          <circle cx="24" cy="24" r="20" fill="#171412" stroke="#362f29" strokeWidth="2" />
          <circle cx="24" cy="24" r="13" fill="#4f453c" stroke="#0c0a09" strokeWidth="2" />
          <circle cx="24" cy="24" r="7" fill="#9c8f7f" />
        </svg>

        {/* Tonearm shaft + headshell + stylus accent */}
        <div className={`tonearm-arm-wrapper ${isPlaying ? 'is-playing' : ''}`} aria-hidden="true">
          <svg
            width="92"
            height="170"
            viewBox="-70 -10 92 170"
            style={{ overflow: 'visible', transform: 'translate(-22px, -10px)' }}
          >
            {/* Drop shadow */}
            <path
              d="M 24 10 L 24 88 Q 24 108 8 122 L -18 145"
              fill="none"
              stroke="rgba(0,0,0,0.65)"
              strokeWidth="7"
              strokeLinecap="square"
            />
            {/* Tonearm tube */}
            <path
              d="M 22 8 L 22 86 Q 22 106 6 120 L -20 143"
              fill="none"
              stroke="#cfc1ae"
              strokeWidth="4.5"
              strokeLinecap="square"
            />
            {/* Headshell */}
            <polygon points="-14,132 -29,147 -21,155 -6,140" fill="#b7a895" stroke="#0c0a09" strokeWidth="1.5" />
            {/* Stylus needle accent */}
            <rect x="-27" y="149" width="4" height="4" fill="var(--accent-red-bright)" />
          </svg>
        </div>
        </div>
      </div>

      {/* Bottom-left turntable RPM knob (16 / 24 / 33 / 45 / 78 RPM) */}
      <button
        type="button"
        className="rpm-knob-btn"
        onClick={toggleRpm}
        title={`Vinyl rotation: ${turntableRpm} RPM (Tap to cycle slower/faster)`}
        aria-label={`Vinyl rotation speed ${turntableRpm} RPM`}
      >
        <span
          className="rpm-knob-dial"
          style={{ transform: `rotate(${knobAngle}deg)` }}
        />
        <span className="rpm-knob-label">{turntableRpm} RPM</span>
      </button>

      <span className="bay-screw" aria-hidden="true" />
    </section>
  );
};

