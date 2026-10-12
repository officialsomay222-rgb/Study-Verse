import React, { useState, useEffect } from 'react';
import { User, Image as ImageIcon } from 'lucide-react';
import { isImageCached, markImageCached } from '../utils/dynamicCache';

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
  const [isLoaded, setIsLoaded] = useState(() => (src ? isImageCached(src) : false));

  useEffect(() => {
    if (!src) {
      setHasError(true);
      return;
    }
    setHasError(false);
    if (isImageCached(src)) {
      setIsLoaded(true);
    }
  }, [src]);

  const handleLoad = () => {
    if (src) {
      markImageCached(src);
    }
    setIsLoaded(true);
  };

  const handleError = () => {
    setHasError(true);
  };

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
      loading="lazy"
      decoding="async"
      onLoad={handleLoad}
      onError={handleError}
      className={`${className} transition-opacity duration-150 ${isLoaded ? 'opacity-100' : 'opacity-90'}`}
      referrerPolicy="no-referrer"
      {...props}
    />
  );
};
