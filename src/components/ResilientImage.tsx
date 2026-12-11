import { useState } from 'react';
import { Package } from 'lucide-react';

interface ResilientImageProps {
  src: string;
  alt: string;
  label?: string;
  className?: string;
}

export function ResilientImage({
  src,
  alt,
  label,
  className = '',
}: ResilientImageProps) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div
        className="flex h-full w-full flex-col items-center justify-center gap-2 bg-[#F4F4F5] p-6 text-center text-[#52525B]"
        role="img"
        aria-label={alt}
      >
        <Package className="h-7 w-7 stroke-[1.5] text-[#71717A]" aria-hidden="true" />
        <span className="text-xs font-medium tracking-tight text-[#3F3F46]">
          {label || alt}
        </span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`h-full w-full object-cover transition-transform duration-300 ease-out ${className}`}
    />
  );
}
