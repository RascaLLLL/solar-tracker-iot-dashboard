export default function Toggle({ on, onChange, size, disabled, label }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={!!on}
      aria-label={label}
      title={label}
      disabled={disabled}
      className={`toggle ${size === 'sm' ? 'sm' : ''} ${on ? 'on' : ''}`}
      onClick={() => onChange?.(!on)}
    />
  );
}
