export default function Button({
  children,
  variant = 'primary',
  size = 'md',
  className = '',
  icon: Icon,
  disabled = false,
  onClick,
  type = 'button',
  ...props
}) {
  const baseClass = variant === 'secondary' ? 'secondary-button' : 'primary-button';
  const customClass = `${baseClass} btn-${size} ${className}`.trim();

  return (
    <button
      type={type}
      className={customClass}
      disabled={disabled}
      onClick={onClick}
      {...props}
    >
      {Icon && <Icon size={size === 'lg' ? 20 : 17} className="btn-icon" />}
      <span>{children}</span>
    </button>
  );
}
