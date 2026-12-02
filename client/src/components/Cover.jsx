import { themeFor } from './theme';

/** Decorative event artwork: a category gradient with soft light blobs and a large icon. */
export default function Cover({ category, className = '', iconSize = 72, children }) {
  const { gradient, icon: Icon } = themeFor(category);
  return (
    <div className={`relative overflow-hidden bg-gradient-to-br ${gradient} ${className}`}>
      <div className="absolute -top-10 -right-10 h-40 w-40 rounded-full bg-white/20 blur-2xl" />
      <div className="absolute -bottom-16 -left-8 h-48 w-48 rounded-full bg-black/20 blur-2xl" />
      <Icon
        size={iconSize}
        strokeWidth={1.25}
        className={`absolute right-5 bottom-4 text-white/30 ${iconSize > 100 ? 'max-sm:hidden' : ''}`}
        aria-hidden
      />
      {children}
    </div>
  );
}
