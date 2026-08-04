import React, { useState } from 'react';
import { User, Image as ImageIcon } from 'lucide-react';

interface ImageWithFallbackProps extends React.ImgHTMLAttributes<HTMLImageElement> {
  fallbackText?: string;
  fallbackType?: 'user' | 'icon';
  containerClassName?: string;
}

export const ImageWithFallback: React.FC<ImageWithFallbackProps> = ({
  src,
  alt,
  className = '',
  containerClassName = '',
  fallbackText,
  fallbackType = 'user',
  ...props
}) => {
  const [hasError, setHasError] = useState(!src);

  if (hasError || !src) {
    return (
      <div className={`flex items-center justify-center bg-gradient-to-tr from-indigo-600 via-purple-600 to-pink-500 text-white font-bold select-none ${containerClassName || className}`}>
        {fallbackText ? (
          <span className="text-sm tracking-wider uppercase">{fallbackText.slice(0, 2)}</span>
        ) : fallbackType === 'user' ? (
          <User className="w-1/2 h-1/2 opacity-90" />
        ) : (
          <ImageIcon className="w-1/2 h-1/2 opacity-90" />
        )}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt || 'Image'}
      onError={() => setHasError(true)}
      className={className}
      referrerPolicy="no-referrer"
      {...props}
    />
  );
};
