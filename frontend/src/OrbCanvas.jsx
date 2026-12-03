export default function OrbCanvas({ state, isPaused, onPreviewListening }) {
  return (
    <section className={`orb-console ${isPaused ? "is-paused" : ""}`} aria-label="Elliot system orb">
      <div className={`orb-visual orb-${state.mode}`} role="img" aria-label={`System state: ${state.label}`}>
        <svg className="orb-svg" viewBox="0 0 220 220" aria-hidden="true">
          <circle className="orb-halo" cx="110" cy="110" r="91" />
          <circle className="orb-ripple orb-ripple-one" cx="110" cy="110" r="64" />
          <circle className="orb-ripple orb-ripple-two" cx="110" cy="110" r="64" />
          <g className="orb-orbits">
            <circle className="orb-orbit orb-orbit-outer" cx="110" cy="110" r="77" />
            <ellipse className="orb-orbit orb-orbit-tilt" cx="110" cy="110" rx="76" ry="39" />
            <circle className="orb-orbit orb-orbit-inner" cx="110" cy="110" r="58" />
            <path className="orb-arc orb-arc-one" d="M 54 74 A 67 67 0 0 1 152 51" />
            <path className="orb-arc orb-arc-two" d="M 166 133 A 59 59 0 0 1 82 164" />
          </g>
          <circle className="orb-core-ring" cx="110" cy="110" r="39" />
          <circle className="orb-core" cx="110" cy="110" r="25" />
          <circle className="orb-core-point" cx="110" cy="110" r="5" />
        </svg>
      </div>
      <div className="orb-copy">
        <p className="eyebrow">CORE INTERFACE</p>
        <p className={`orb-state orb-state-${state.mode}`} role="status" aria-live="polite">{state.label}</p>
        <p className="orb-detail">{state.detail}</p>
        <button className="orb-preview" type="button" onClick={onPreviewListening}>
          Preview listening state
        </button>
        <small>MIC INPUT NOT CONNECTED - PREVIEW ONLY</small>
      </div>
    </section>
  );
}
