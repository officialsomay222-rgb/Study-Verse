import React, { useEffect, useState } from 'react';

interface TopBarProps {
  isLoading: boolean;
  accentColor?: string;
}

export const TopProgressBar: React.FC<TopBarProps> = ({
  isLoading,
  accentColor = '#6366F1', // Elegant theme indigo accent
}) => {
  const [progress, setProgress] = useState(0);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    let timer1: NodeJS.Timeout;
    let timer2: NodeJS.Timeout;
    let timer3: NodeJS.Timeout;

    if (isLoading) {
      setVisible(true);
      setProgress(15);
      timer1 = setTimeout(() => {
        setProgress(65);
      }, 100);
      timer2 = setTimeout(() => {
        setProgress(88);
      }, 240);
    } else {
      setProgress(100);
      timer3 = setTimeout(() => {
        setVisible(false);
        setProgress(0);
      }, 280);
    }

    return () => {
      clearTimeout(timer1);
      clearTimeout(timer2);
      clearTimeout(timer3);
    };
  }, [isLoading]);

  if (!visible && progress === 0) return null;

  return (
    <div
      className="fixed top-0 left-0 right-0 z-50 pointer-events-none h-[2.5px] overflow-hidden"
      aria-hidden="true"
    >
      <div
        className="h-full yt-progress-glow transition-all duration-300 ease-out"
        style={{
          width: `${progress}%`,
          backgroundColor: accentColor,
          opacity: visible ? 1 : 0,
        }}
      >
        {/* Glowing leading edge pulse */}
        <div
          className="absolute right-0 top-0 bottom-0 w-8 blur-[3px]"
          style={{ backgroundColor: accentColor }}
        />
      </div>
    </div>
  );
};

export const YouTubeTopBar = TopProgressBar;
