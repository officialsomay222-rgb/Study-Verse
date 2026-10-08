import React, { useEffect, useRef } from 'react';

export const ParticleStar: React.FC<{ show: boolean, isDark: boolean }> = ({ show, isDark }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!show) return; // Do not animate when not showing to save GPU on mobile!
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animationFrameId: number;
    let particles: {x: number, y: number, r: number, vx: number, vy: number, hue: number}[] = [];

    const initParticles = () => {
       particles = [];
       // Optimized particle count for high frame rate on mobile
       const count = 45;
       for(let i=0; i<count; i++) {
          particles.push({
             x: Math.random() * canvas.width,
             y: Math.random() * canvas.height,
             r: Math.random() * 1.5 + 0.5,
             vx: (Math.random() - 0.5) * 0.4,
             vy: (Math.random() * -1.2) - 0.4, // Move upwards
             hue: isDark ? 210 + Math.random() * 60 : 200 + Math.random() * 50
          });
       }
    };

    initParticles();

    const render = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      
      particles.forEach(p => {
         p.x += p.vx;
         p.y += p.vy;
         
         // Wrap around at top
         if (p.y < 0) {
             p.y = canvas.height;
             p.x = Math.random() * canvas.width;
         }
         // Wrap horizontally
         if (p.x < 0) p.x = canvas.width;
         if (p.x > canvas.width) p.x = 0;

         ctx.beginPath();
         ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
         ctx.fillStyle = `hsla(${p.hue}, 90%, 65%, ${isDark ? 0.75 : 0.55})`;
         ctx.fill();
      });

      animationFrameId = requestAnimationFrame(render);
    };

    render();

    return () => cancelAnimationFrame(animationFrameId);
  }, [show, isDark]);

  // SVG for a square with hemispheres cut out (4-pointed star)
  const starSvg = "data:image/svg+xml,%3Csvg viewBox='0 0 24 24' xmlns='http://www.w3.org/2000/svg'%3E%3Cpath d='M12 0C12 6.627 17.373 12 24 12C17.373 12 12 17.373 12 24C12 17.373 6.627 12 0 12C6.627 12 12 6.627 12 0Z' /%3E%3C/svg%3E";

  return (
    <div 
       className={`absolute top-[-100px] left-1/2 -translate-x-1/2 w-[80px] h-[80px] transition-all duration-[2000ms] cubic-bezier(0.4, 0, 0.2, 1) pointer-events-none z-0 ${show ? 'opacity-100 translate-y-0 scale-100' : 'opacity-0 translate-y-[80px] scale-75'}`}
    >
       <div 
         className="w-full h-full relative"
         style={{
           WebkitMaskImage: `url("${starSvg}")`,
           WebkitMaskSize: 'contain',
           WebkitMaskRepeat: 'no-repeat',
           WebkitMaskPosition: 'center',
           maskImage: `url("${starSvg}")`,
           maskSize: 'contain',
           maskRepeat: 'no-repeat',
           maskPosition: 'center',
           background: isDark ? 'linear-gradient(to top, #0A4BBF, #9333ea, #db2777)' : 'linear-gradient(to top, #3b82f6, #a855f7, #ec4899)'
         }}
       >
          {/* Liquid flow fill overlay */}
          <div className={`absolute inset-0 bg-white/30 mix-blend-overlay transition-transform duration-[2500ms] ease-out ${show ? 'translate-y-[-100%]' : 'translate-y-0'}`} />
          <canvas 
             ref={canvasRef}
             width={160} 
             height={160} 
             className="w-full h-full opacity-90 mix-blend-screen"
          />
       </div>
       {/* Outer Glow */}
       <div className={`absolute inset-0 blur-2xl rounded-full mix-blend-screen ${isDark ? 'bg-blue-500/40' : 'bg-blue-400/30'}`} />
    </div>
  );
};
